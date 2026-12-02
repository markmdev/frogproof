import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import type { Db, Param } from '../worker/db.ts';
import { isJudge, JUDGE_HEADER } from '../worker/judge.ts';
import { ALL_LIMIT, limitsOf, setAsideRow, stateNow } from '../worker/ledger.ts';
import { readAnswer, stateAnswer, type Vars } from '../worker/routes.ts';
import { migrationFiles, migrationSql, migrations } from './migrations.ts';

const wranglerConfig = JSON.parse(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8'));

const JUDGE_TOKEN = '6f1c0e9a4b2d8e7f3a5c1b9d0e2f4a6c8b0d2e4f6a8c0e1d3b5f7a9c1e3d5b7f';
const KEY = 'anthropic-key-for-tests';
const SECRET = 'turnstile-secret-for-tests';
const VISITOR = 'visitor-token-7f3a';
const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const MESSAGES = 'https://api.anthropic.com/v1/messages';
const PATTERN = 'Cast on 80 (96) sts.\nRnd 1: *K6, k2tog; rep from * around. 70 (84) sts.';

const BEFORE_EARLY_END = Date.UTC(2026, 11, 3, 12);
const JUDGING = Date.UTC(2027, 0, 20, 12);
const JUDGING_DAY = '2027-01-20';

const vars = (overrides: Partial<Vars> = {}): Vars => ({
  ...wranglerConfig.vars,
  ANTHROPIC_API_KEY: KEY,
  TURNSTILE_SECRET: SECRET,
  JUDGE_TOKEN,
  ...overrides,
});

const sqliteDb = () => {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(migrations);
  const db: Db = {
    first: async <T>(sql: string, ...params: Param[]) => (sqlite.prepare(sql).get(...params) ?? null) as T | null,
    run: async (sql: string, ...params: Param[]) => {
      sqlite.prepare(sql).run(...params);
    },
  };
  const rows = () =>
    sqlite
      .prepare('SELECT * FROM ledger ORDER BY id')
      .all()
      .map((row) => ({ ...row }));
  const spend = (day: string, cost: number, bucket: 'public' | 'judge') =>
    sqlite.prepare('INSERT INTO ledger (day, started, cost, bucket) VALUES (?, 0, ?, ?)').run(day, cost, bucket);
  return { db, rows, spend };
};

const sse = (events: object[]): string => events.map((event) => `event: x\ndata: ${JSON.stringify(event)}\n\n`).join('');

const READING = 'CO 80 (96)\nrnd *k6, k2tog* rep around = 70 (84)\n';

type Calls = { siteverify: number; model: number };

const fakeFetch = (turnstilePasses: boolean) => {
  const calls: Calls = { siteverify: 0, model: 0 };
  const fetchFn = (async (input: string | URL | Request) => {
    const url = String(input);
    if (url === SITEVERIFY) {
      calls.siteverify += 1;
      return Response.json({ success: turnstilePasses });
    }
    if (url === MESSAGES) {
      calls.model += 1;
      return new Response(
        sse([
          { type: 'message_start', message: { usage: { input_tokens: 9_000 } } },
          { type: 'content_block_delta', delta: { type: 'text_delta', text: READING } },
          { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 400 } },
        ]),
        { headers: { 'content-type': 'text/event-stream' } },
      );
    }
    throw new Error(`no network in tests: ${url}`);
  }) as typeof fetch;
  return { calls, fetchFn };
};

const request = (path: string, judgeToken: string | null, body?: object): Request =>
  new Request(`https://frogproof.dev${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: judgeToken === null ? {} : { [JUDGE_HEADER]: judgeToken },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

test('migration 0002 files every existing ledger row under public and allows only public or judge', () => {
  assert.deepEqual(migrationFiles, ['0001_ledger.sql', '0002_judge_bucket.sql']);
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(migrationSql('0001_ledger.sql'));
  sqlite.prepare('INSERT INTO ledger (day, started, booked, cost, no_credit) VALUES (?, ?, ?, ?, 0)').run('2026-12-01', 1, 2, 64_396);
  sqlite.exec(migrationSql('0002_judge_bucket.sql'));
  assert.deepEqual(
    sqlite.prepare('SELECT id, cost, bucket FROM ledger').all().map((row) => ({ ...row })),
    [{ id: 1, cost: 64_396, bucket: 'public' }],
  );
  sqlite.prepare("INSERT INTO ledger (day, started, cost, bucket) VALUES ('2026-12-02', 3, 1, 'judge')").run();
  assert.throws(() => sqlite.prepare("INSERT INTO ledger (day, started, cost, bucket) VALUES ('2026-12-02', 4, 1, 'other')").run());
});

test('the public bucket gets $3 a day and $3 in all before 16 December, $10 after; judges get $5; both together $15', () => {
  assert.deepEqual(limitsOf('public', vars(), BEFORE_EARLY_END), { bucket: 'public', day: 3_000_000, total: 3_000_000 });
  assert.deepEqual(limitsOf('public', vars(), JUDGING), { bucket: 'public', day: 3_000_000, total: 10_000_000 });
  assert.deepEqual(limitsOf('judge', vars(), BEFORE_EARLY_END), { bucket: 'judge', day: 5_000_000, total: 5_000_000 });
  assert.equal(ALL_LIMIT, 15_000_000);
});

test('a spent public budget leaves the judge bucket open', async () => {
  const { db, spend, rows } = sqliteDb();
  for (const day of ['2027-01-10', '2027-01-11', '2027-01-12']) spend(day, 3_000_000, 'public');
  spend('2027-01-13', 1_000_000, 'public');
  const publicLimits = limitsOf('public', vars(), JUDGING);
  const judgeLimits = limitsOf('judge', vars(), JUDGING);
  assert.deepEqual(await stateNow(db, JUDGING, publicLimits), { state: 'paused' });
  assert.equal(await setAsideRow(db, 700_000, JUDGING, publicLimits), null);
  assert.deepEqual(await stateNow(db, JUDGING, judgeLimits), { state: 'open' });
  const id = await setAsideRow(db, 700_000, JUDGING, judgeLimits);
  assert.notEqual(id, null);
  assert.equal(rows().at(-1)!.bucket, 'judge');
});

test("a public day spent in full leaves the judge bucket open the same day", async () => {
  const { db, spend } = sqliteDb();
  spend(JUDGING_DAY, 3_000_000, 'public');
  assert.deepEqual(await stateNow(db, JUDGING, limitsOf('public', vars(), JUDGING)), {
    state: 'day',
    opens: '2027-01-21T00:00:00.000Z',
  });
  assert.deepEqual(await stateNow(db, JUDGING, limitsOf('judge', vars(), JUDGING)), { state: 'open' });
});

test('the judge bucket stops at $5 and never spends the public budget', async () => {
  const { db, spend } = sqliteDb();
  const judgeLimits = limitsOf('judge', vars(), JUDGING);
  const publicLimits = limitsOf('public', vars(), JUDGING);
  spend('2027-01-05', 4_000_000, 'judge');
  assert.equal(await setAsideRow(db, 1_000_001, JUDGING, judgeLimits), null);
  assert.notEqual(await setAsideRow(db, 1_000_000, JUDGING, judgeLimits), null);
  assert.deepEqual(await stateNow(db, JUDGING, judgeLimits), { state: 'paused' });
  assert.deepEqual(await stateNow(db, JUDGING, publicLimits), { state: 'open' });
  assert.notEqual(await setAsideRow(db, 1_000_000, JUDGING, publicLimits), null);
});

test('the $15 ceiling across both buckets holds even when the public cap is set too high', async () => {
  const { db, spend, rows } = sqliteDb();
  const loose = vars({ PUBLIC_TOTAL_LIMIT: '100000000' });
  for (let day = 1; day <= 4; day++) spend(`2027-01-0${day}`, 2_750_000, 'public');
  spend('2027-01-05', 3_000_000, 'judge');
  const publicLimits = limitsOf('public', loose, JUDGING);
  const judgeLimits = limitsOf('judge', loose, JUDGING);
  const ids = await Promise.all([
    setAsideRow(db, 600_000, JUDGING, publicLimits),
    setAsideRow(db, 600_000, JUDGING, judgeLimits),
  ]);
  assert.equal(ids.filter((id) => id !== null).length, 1);
  assert.deepEqual(await stateNow(db, JUDGING, publicLimits), { state: 'paused' });
  assert.deepEqual(await stateNow(db, JUDGING, judgeLimits), { state: 'paused' });
  assert.equal(await setAsideRow(db, 400_001, JUDGING, judgeLimits), null);
  assert.equal(await setAsideRow(db, 400_001, JUDGING, publicLimits), null);
  assert.ok(rows().reduce((sum, row) => sum + Number(row.cost), 0) <= ALL_LIMIT);
});

test('only the exact judge token of at least 16 characters opens judge mode', async () => {
  assert.equal(await isJudge(JUDGE_TOKEN, JUDGE_TOKEN), true);
  assert.equal(await isJudge(JUDGE_TOKEN.slice(0, -1) + '0', JUDGE_TOKEN), false);
  assert.equal(await isJudge(JUDGE_TOKEN + '0', JUDGE_TOKEN), false);
  assert.equal(await isJudge('', JUDGE_TOKEN), false);
  assert.equal(await isJudge(null, JUDGE_TOKEN), false);
  assert.equal(await isJudge(JUDGE_TOKEN, undefined), false);
  assert.equal(await isJudge('', ''), false);
  assert.equal(await isJudge('fifteen-chars!!', 'fifteen-chars!!'), false);
  assert.equal(await isJudge('sixteen-chars!!!', 'sixteen-chars!!!'), true);
});

test('the state answer for a bad judge token is the public answer, byte for byte, and never cached', async () => {
  const { db, spend } = sqliteDb();
  for (const day of ['2027-01-10', '2027-01-11', '2027-01-12', '2027-01-13']) spend(day, 2_500_000, 'public');
  const deps = { db, vars: vars(), fetch: fakeFetch(true).fetchFn, now: () => JUDGING };
  const plain = await stateAnswer(request('/api/state', null), deps);
  const bad = await stateAnswer(request('/api/state', 'not-the-judge-token'), deps);
  const judge = await stateAnswer(request('/api/state', JUDGE_TOKEN), deps);
  for (const answer of [plain, bad, judge]) {
    assert.equal(answer.headers.get('cache-control'), 'private, no-store');
    assert.equal(answer.headers.get('vary'), JUDGE_HEADER);
  }
  const plainText = await plain.text();
  assert.deepEqual(JSON.parse(plainText), { state: 'paused' });
  assert.equal(await bad.text(), plainText);
  const judgeText = await judge.text();
  assert.deepEqual(JSON.parse(judgeText), { state: 'open', judge: true });
  assert.ok(!judgeText.includes(JUDGE_TOKEN));
});

test('a judge token shorter than 16 characters turns judge mode off even when the header matches it', async () => {
  const { db } = sqliteDb();
  const deps = { db, vars: vars({ JUDGE_TOKEN: 'short-token' }), fetch: fakeFetch(true).fetchFn, now: () => JUDGING };
  assert.deepEqual(await (await stateAnswer(request('/api/state', 'short-token'), deps)).json(), { state: 'open' });
  const { calls, fetchFn } = fakeFetch(false);
  const answer = await readAnswer(request('/api/read', 'short-token', { pattern: PATTERN }), { ...deps, fetch: fetchFn });
  assert.deepEqual(await answer.json(), { refused: 'turnstile' });
  assert.equal(calls.model, 0);
});

test('a judge reading skips Turnstile, books against the judge bucket, and keeps no pattern or reading', async () => {
  const { db, rows, spend } = sqliteDb();
  for (const day of ['2027-01-10', '2027-01-11', '2027-01-12', '2027-01-13']) spend(day, 2_500_000, 'public');
  const { calls, fetchFn } = fakeFetch(false);
  const answer = await readAnswer(request('/api/read', JUDGE_TOKEN, { pattern: PATTERN }), {
    db,
    vars: vars(),
    fetch: fetchFn,
    now: () => JUDGING,
  });
  assert.equal(answer.headers.get('content-type'), 'application/x-ndjson');
  const text = await answer.text();
  assert.deepEqual(
    text.trim().split('\n').map((line) => JSON.parse(line)),
    [{ line: 'CO 80 (96)' }, { line: 'rnd *k6, k2tog* rep around = 70 (84)' }, { end: 'complete' }],
  );
  assert.deepEqual(calls, { siteverify: 0, model: 1 });
  const row = rows().at(-1)!;
  assert.deepEqual(Object.keys(row), ['id', 'day', 'started', 'booked', 'cost', 'no_credit', 'bucket']);
  assert.equal(row.bucket, 'judge');
  assert.equal(row.cost, 9_000 * 4 + 400 * 20);
  for (const secret of [JUDGE_TOKEN, KEY, SECRET]) assert.ok(!text.includes(secret));
});

test('a bad judge token gets the public Turnstile flow and is booked as public', async () => {
  const { db, rows } = sqliteDb();
  const refused = fakeFetch(false);
  const deps = { db, vars: vars(), now: () => JUDGING };
  const noTurnstile = await readAnswer(request('/api/read', 'not-the-judge-token', { pattern: PATTERN }), { ...deps, fetch: refused.fetchFn });
  assert.deepEqual(await noTurnstile.json(), { refused: 'turnstile' });
  assert.deepEqual(refused.calls, { siteverify: 0, model: 0 });
  assert.equal(rows().length, 0);
  const passes = fakeFetch(true);
  const withTurnstile = await readAnswer(
    request('/api/read', 'not-the-judge-token', { pattern: PATTERN, token: VISITOR }),
    { ...deps, fetch: passes.fetchFn },
  );
  await withTurnstile.text();
  assert.deepEqual(passes.calls, { siteverify: 1, model: 1 });
  assert.equal(rows()[0]!.bucket, 'public');
});

test('a judge reading still refuses more than 30,000 characters and a spent judge bucket', async () => {
  const { db, rows, spend } = sqliteDb();
  const { calls, fetchFn } = fakeFetch(false);
  const deps = { db, vars: vars(), fetch: fetchFn, now: () => JUDGING };
  const long = await readAnswer(request('/api/read', JUDGE_TOKEN, { pattern: 'k'.repeat(30_001) }), deps);
  assert.deepEqual(await long.json(), { refused: 'length' });
  spend('2027-01-05', 5_000_000, 'judge');
  const spent = await readAnswer(request('/api/read', JUDGE_TOKEN, { pattern: PATTERN }), deps);
  assert.deepEqual(await spent.json(), { state: 'paused' });
  assert.deepEqual(calls, { siteverify: 0, model: 0 });
  assert.equal(rows().length, 1);
});
