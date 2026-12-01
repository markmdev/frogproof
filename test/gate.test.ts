import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import type { Db, Param } from '../worker/db.ts';
import { gate } from '../worker/gate.ts';
import { verify } from '../worker/turnstile.ts';
import { book, setAsideRow, stateNow, ROOM } from '../worker/ledger.ts';
import { readResponse } from '../worker/stream.ts';
import { readLines } from '../src/reader/read.ts';

const wranglerConfig = JSON.parse(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8'));
const TOTAL_LIMIT = Number(wranglerConfig.vars.TOTAL_LIMIT);
const EARLY_LIMIT = Number(wranglerConfig.vars.EARLY_LIMIT);
const EARLY_UNTIL = wranglerConfig.vars.EARLY_UNTIL;

const migration = readFileSync(new URL('../migrations/0001_ledger.sql', import.meta.url), 'utf8');

const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const MESSAGES = 'https://api.anthropic.com/v1/messages';
const SECRET = 'turnstile-secret-for-tests';
const KEY = 'anthropic-key-for-tests';
const TOKEN = 'visitor-token-7f3a';
const IP = '203.0.113.9';
const NOW = Date.UTC(2025, 5, 10, 12, 0);

const sqliteDb = (): Db => {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(migration);
  return {
    first: async <T>(sql: string, ...params: Param[]) => (sqlite.prepare(sql).get(...params) ?? null) as T | null,
    run: async (sql: string, ...params: Param[]) => {
      sqlite.prepare(sql).run(...params);
    },
  };
};

type Calls = { siteverify: string[]; ledger: string[]; model: number };

const worker = (accepts: boolean, db: Db = sqliteDb()) => {
  const calls: Calls = { siteverify: [], ledger: [], model: 0 };
  const fakeFetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = String(input);
    if (url === SITEVERIFY) {
      calls.siteverify.push(String(init?.body));
      return Response.json({ success: accepts });
    }
    if (url === MESSAGES) {
      calls.model += 1;
      return new Response('{}', { status: 529 });
    }
    throw new Error(`no network in tests: ${url}`);
  };
  const ask = async (body: string): Promise<string> => {
    const result = await gate(body, IP, {
      verify: (token, ip) => verify(token, ip, SECRET, fakeFetch),
      setAsideRow: (cost, now, totalLimit) => {
        calls.ledger.push('setAsideRow');
        return setAsideRow(db, cost, now, totalLimit);
      },
      stateNow: (now, totalLimit) => {
        calls.ledger.push('stateNow');
        return stateNow(db, now, totalLimit);
      },
      now: NOW,
      totalLimit: String(TOTAL_LIMIT),
      earlyLimit: String(EARLY_LIMIT),
      earlyUntil: EARLY_UNTIL,
    });
    if (!('id' in result)) return JSON.stringify(result);
    const answer = await readResponse(result.pattern, result.id, {
      readLines: (pattern, signal) => readLines(pattern, { apiKey: KEY, fetch: fakeFetch, signal }),
      book: (id, cost, noCredit) => book(db, id, cost, noCredit, NOW),
    });
    return answer.text();
  };
  return { calls, ask, db };
};

const bodyOf = (pattern: string, token = TOKEN): string => JSON.stringify({ pattern, token });

const leaksNothing = (answer: string, pattern: string) => {
  assert.ok(!answer.includes(TOKEN));
  assert.ok(!answer.includes(KEY));
  assert.ok(!answer.includes(SECRET));
  assert.ok(!answer.includes(pattern));
};

const PATTERN = 'Cast on 80 stitches\nRow 1: (k2, p2) to end';

test('a pattern that passes every check is read by the model once', async () => {
  const { calls, ask } = worker(true);
  const answer = await ask(bodyOf(PATTERN));
  assert.equal(calls.siteverify.length, 1);
  assert.deepEqual(calls.ledger, ['setAsideRow']);
  assert.equal(calls.model, 1);
  leaksNothing(answer, PATTERN);
});

test('a pattern over 30,000 characters asks neither Turnstile, the ledger nor the model', async () => {
  const { calls, ask } = worker(true);
  const pattern = 'k'.repeat(30_001);
  const answer = await ask(bodyOf(pattern));
  assert.deepEqual(JSON.parse(answer), { refused: 'length' });
  assert.deepEqual(calls, { siteverify: [], ledger: [], model: 0 });
  leaksNothing(answer, pattern);
});

test('a refused Token asks neither the ledger nor the model', async () => {
  const { calls, ask } = worker(false);
  const answer = await ask(bodyOf(PATTERN));
  assert.deepEqual(JSON.parse(answer), { refused: 'turnstile' });
  assert.equal(calls.siteverify.length, 1);
  const form = new URLSearchParams(calls.siteverify[0]);
  assert.equal(form.get('response'), TOKEN);
  assert.equal(form.get('secret'), SECRET);
  assert.equal(form.get('remoteip'), IP);
  assert.deepEqual(calls.ledger, []);
  assert.equal(calls.model, 0);
  leaksNothing(answer, PATTERN);
});

test('a Set_Aside the Day_Limit refuses answers the day state and does not call the model', async () => {
  const db = sqliteDb();
  await db.run('INSERT INTO ledger (day, started, cost, no_credit) VALUES (?, ?, ?, 0)', '2025-06-10', NOW, 5_000_000 - ROOM - 1);
  const { calls, ask } = worker(true, db);
  const answer = await ask(bodyOf(PATTERN));
  assert.deepEqual(JSON.parse(answer), { state: 'day', opens: '2025-06-11T00:00:00.000Z' });
  assert.equal(calls.siteverify.length, 1);
  assert.deepEqual(calls.ledger, ['setAsideRow', 'stateNow']);
  assert.equal(calls.model, 0);
  leaksNothing(answer, PATTERN);
});

test('a Set_Aside the Total_Limit refuses answers paused and does not call the model', async () => {
  const db = sqliteDb();
  await db.run('INSERT INTO ledger (day, started, cost, no_credit) VALUES (?, ?, ?, 0)', '2025-05-01', NOW, TOTAL_LIMIT);
  const { calls, ask } = worker(true, db);
  const answer = await ask(bodyOf(PATTERN));
  assert.deepEqual(JSON.parse(answer), { state: 'paused' });
  assert.deepEqual(calls.ledger, ['setAsideRow', 'stateNow']);
  assert.equal(calls.model, 0);
  leaksNothing(answer, PATTERN);
});

test('the 30,000 cap counts JavaScript characters, so multi-byte and astral characters pass up to it', async () => {
  const pattern = 'é'.repeat(1_000) + '🧶'.repeat(1_000) + 'k'.repeat(27_000);
  assert.equal(pattern.length, 30_000);
  assert.ok(Buffer.byteLength(pattern, 'utf8') > 30_000);
  const { calls, ask } = worker(true);
  const answer = await ask(bodyOf(pattern));
  assert.equal(calls.siteverify.length, 1);
  assert.equal(calls.model, 1);
  leaksNothing(answer, pattern);
});

test('15,000 astral characters and one more are 30,001 JavaScript characters and are refused', async () => {
  const pattern = '🧶'.repeat(15_000) + 'é';
  assert.equal(pattern.length, 30_001);
  const { calls, ask } = worker(true);
  const answer = await ask(bodyOf(pattern));
  assert.deepEqual(JSON.parse(answer), { refused: 'length' });
  assert.deepEqual(calls, { siteverify: [], ledger: [], model: 0 });
});
