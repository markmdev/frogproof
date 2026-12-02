import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type { Db, Param } from '../worker/db.ts';
import { migrations } from './migrations.ts';
import { book, DAY_LIMIT, limitsOf, realCost, setAside, setAsideRow, stateNow, type Limits } from '../worker/ledger.ts';
import { instructions } from '../src/reader/instructions.ts';

const wranglerConfig = JSON.parse(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8'));
const TOTAL_LIMIT = Number(wranglerConfig.vars.PUBLIC_TOTAL_LIMIT);
const EARLY_LIMIT = Number(wranglerConfig.vars.EARLY_LIMIT);
const EARLY_UNTIL = new Date(wranglerConfig.vars.EARLY_UNTIL);
const PUBLIC: Limits = { bucket: 'public', day: DAY_LIMIT, total: TOTAL_LIMIT };


const sqliteDb = (): { db: Db; rows: () => Record<string, SQLInputValue>[] } => {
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
      .map((row) => ({ ...row }) as Record<string, SQLInputValue>);
  return { db, rows };
};

const room = Buffer.byteLength(instructions, 'utf8') * 4 + 640_000;

const at = (day: number, hour = 12, minute = 0): number => Date.UTC(2025, 5, day, hour, minute);

const insert = (db: Db, day: string, cost: number, started = 0, booked: number | null = null, noCredit = 0) =>
  db.run(
    'INSERT INTO ledger (day, started, booked, cost, no_credit) VALUES (?, ?, ?, ?, ?)',
    day,
    started,
    booked,
    cost,
    noCredit,
  );

test('a Set_Aside fits the Day_Limit up to 3,000,000 and not one micro-dollar past it', async () => {
  const { db, rows } = sqliteDb();
  assert.notEqual(await setAsideRow(db, 2_000_000, at(10), PUBLIC), null);
  assert.equal(await setAsideRow(db, 1_000_001, at(10), PUBLIC), null);
  assert.notEqual(await setAsideRow(db, 1_000_000, at(10), PUBLIC), null);
  assert.equal(await setAsideRow(db, 1, at(10), PUBLIC), null);
  assert.deepEqual(
    rows().map((row) => [row.day, row.cost]),
    [
      ['2025-06-10', 2_000_000],
      ['2025-06-10', 1_000_000],
    ],
  );
});

test('the Day_Limit starts again at 00:00 UTC', async () => {
  const { db, rows } = sqliteDb();
  assert.notEqual(await setAsideRow(db, DAY_LIMIT, Date.UTC(2025, 5, 10, 23, 59, 59, 999), PUBLIC), null);
  assert.equal(await setAsideRow(db, 1, Date.UTC(2025, 5, 10, 23, 59, 59, 999), PUBLIC), null);
  assert.notEqual(await setAsideRow(db, DAY_LIMIT, Date.UTC(2025, 5, 11), PUBLIC), null);
  assert.deepEqual(
    rows().map((row) => row.day),
    ['2025-06-10', '2025-06-11'],
  );
});

test('a Set_Aside fits the Total_Limit and not one micro-dollar past it', async () => {
  const { db, rows } = sqliteDb();
  for (let day = 1; day <= 3; day++) assert.notEqual(await setAsideRow(db, 3_000_000, at(day), PUBLIC), null);
  assert.equal(await setAsideRow(db, 1_000_001, at(4), PUBLIC), null);
  assert.notEqual(await setAsideRow(db, 1_000_000, at(4), PUBLIC), null);
  assert.equal(await setAsideRow(db, 1, at(5), PUBLIC), null);
  assert.equal(rows().length, 4);
  assert.equal(rows().reduce((sum, row) => sum + Number(row.cost), 0), TOTAL_LIMIT);
});

test('two Set_Asides asked at once where only one fits make exactly one row', async () => {
  const { db, rows } = sqliteDb();
  await insert(db, '2025-06-10', 1_000_000);
  const ids = await Promise.all([
    setAsideRow(db, 2_000_000, at(10), PUBLIC),
    setAsideRow(db, 2_000_000, at(10), PUBLIC),
  ]);
  assert.equal(ids.filter((id) => id !== null).length, 1);
  assert.equal(rows().length, 2);
});

test('a row is booked at its Real_Cost', async () => {
  const { db, rows } = sqliteDb();
  const id = await setAsideRow(db, 900_000, at(10), PUBLIC);
  assert.notEqual(id, null);
  await book(db, id!, realCost({ input: 1_000, output: 500 }), false, at(10, 12, 1));
  assert.deepEqual(rows()[0], {
    id,
    day: '2025-06-10',
    started: at(10),
    booked: at(10, 12, 1),
    cost: 14_000,
    no_credit: 0,
    bucket: 'public',
  });
});

test('a row whose Usage is unknown keeps its Set_Aside', async () => {
  const { db, rows } = sqliteDb();
  const id = await setAsideRow(db, 900_000, at(10), PUBLIC);
  assert.deepEqual(rows()[0], { id, day: '2025-06-10', started: at(10), booked: null, cost: 900_000, no_credit: 0, bucket: 'public' });
});

test('a No_Credit row is booked at 0 with no_credit = 1', async () => {
  const { db, rows } = sqliteDb();
  const id = await setAsideRow(db, 900_000, at(10), PUBLIC);
  await book(db, id!, 0, true, at(10, 12, 1));
  assert.deepEqual(rows()[0], { id, day: '2025-06-10', started: at(10), booked: at(10, 12, 1), cost: 0, no_credit: 1, bucket: 'public' });
});

test('the state is open on an empty ledger', async () => {
  const { db } = sqliteDb();
  assert.deepEqual(await stateNow(db, at(10), PUBLIC), { state: 'open' });
});

test('the state is paused when the cap in force is set aside in full', async () => {
  const { db } = sqliteDb();
  await insert(db, '2025-06-01', TOTAL_LIMIT - room);
  assert.deepEqual(await stateNow(db, at(10), PUBLIC), { state: 'open' });
  await insert(db, '2025-06-02', 1);
  assert.deepEqual(await stateNow(db, at(10), PUBLIC), { state: 'paused' });
});

test('the state is paused during the No_Credit_Pause and open once 10 minutes have passed', async () => {
  const { db } = sqliteDb();
  const id = await setAsideRow(db, 900_000, at(10), PUBLIC);
  await book(db, id!, 0, true, at(10));
  assert.deepEqual(await stateNow(db, at(10) + 599_999, PUBLIC), { state: 'paused' });
  assert.equal(await setAsideRow(db, 900_000, at(10) + 599_999, PUBLIC), null);
  assert.deepEqual(await stateNow(db, at(10) + 600_000, PUBLIC), { state: 'open' });
  assert.notEqual(await setAsideRow(db, 900_000, at(10) + 600_000, PUBLIC), null);
});

test('the state is day while the Day_Limit leaves no room, opening at the next 00:00 UTC', async () => {
  const { db } = sqliteDb();
  await insert(db, '2025-06-10', DAY_LIMIT - room);
  assert.deepEqual(await stateNow(db, at(10, 15, 30), PUBLIC), { state: 'open' });
  await insert(db, '2025-06-10', 1);
  assert.deepEqual(await stateNow(db, at(10, 15, 30), PUBLIC), { state: 'day', opens: '2025-06-11T00:00:00.000Z' });
  assert.deepEqual(await stateNow(db, at(11, 0, 0), PUBLIC), { state: 'open' });
});

test('the Set_Aside counts UTF-8 bytes, not JavaScript characters', () => {
  assert.equal(setAside(''), room);
  assert.equal('ñ'.length, 1);
  assert.equal(setAside('ñ'), room + 5 * 4);
  assert.equal('🧶'.length, 2);
  assert.equal(setAside('🧶'), room + 7 * 4);
  assert.equal(setAside('k2 🧶\np2 é'), room + (10 + 1 + 8) * 4);
});

test('before EARLY_UNTIL the public cap is EARLY_LIMIT and from EARLY_UNTIL on it is PUBLIC_TOTAL_LIMIT', async () => {
  const { db } = sqliteDb();
  const before = EARLY_UNTIL.getTime() - 1;
  const at = EARLY_UNTIL.getTime();
  const later = at + 4 * 86400000;
  await insert(db, '2026-12-14', EARLY_LIMIT - room);
  assert.deepEqual(await stateNow(db, before, limitsOf('public', wranglerConfig.vars, before)), { state: 'open' });
  await insert(db, '2026-12-14', 1);
  assert.deepEqual(await stateNow(db, before, limitsOf('public', wranglerConfig.vars, before)), { state: 'paused' });
  assert.deepEqual(await stateNow(db, at, limitsOf('public', wranglerConfig.vars, at)), { state: 'open' });
  await insert(db, '2026-12-16', 1_500_000);
  await insert(db, '2026-12-17', 1_500_000);
  await insert(db, '2026-12-18', 1_500_000);
  await insert(db, '2026-12-19', 1_500_000);
  await insert(db, '2026-12-20', TOTAL_LIMIT - EARLY_LIMIT - 6_000_000 - 1);
  assert.deepEqual(await stateNow(db, later, limitsOf('public', wranglerConfig.vars, later)), { state: 'open' });
  await insert(db, '2026-12-20', 1);
  assert.deepEqual(await stateNow(db, later, limitsOf('public', wranglerConfig.vars, later)), { state: 'paused' });
});
