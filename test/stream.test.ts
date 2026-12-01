import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { readLines, type LinesEnd } from '../src/reader/read.ts';
import type { Db, Param } from '../worker/db.ts';
import { book, setAside, setAsideRow } from '../worker/ledger.ts';
import { isNoCredit, isRefusal, readResponse, type Lines, type StreamDeps } from '../worker/stream.ts';

const wranglerConfig = JSON.parse(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8'));
const TOTAL_LIMIT = Number(wranglerConfig.vars.TOTAL_LIMIT);

const PATTERN = 'Cast on 24 sts.\nRow 1: k to end.';

const migration = readFileSync(new URL('../migrations/0001_ledger.sql', import.meta.url), 'utf8');

const at = Date.UTC(2025, 5, 10, 12);

const sqliteDb = (): { db: Db; rows: () => Record<string, unknown>[] } => {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(migration);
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
  return { db, rows };
};

const NO_CREDIT_BODY = {
  type: 'error',
  error: {
    type: 'invalid_request_error',
    message:
      'Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits.',
  },
};

type Booking = { id: number; cost: number; noCredit: boolean };

const fakeLines = (lines: string[], end: LinesEnd | Error) =>
  async function* (): Lines {
    yield* lines;
    if (end instanceof Error) throw end;
    return end;
  };

const deps = (readLinesFn: StreamDeps['readLines']) => {
  const bookings: Booking[] = [];
  const book = async (id: number, cost: number, noCredit: boolean) => {
    bookings.push({ id, cost, noCredit });
  };
  return { deps: { readLines: readLinesFn, book }, bookings };
};

const items = async (response: Response): Promise<unknown[]> =>
  (await response.text())
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => JSON.parse(line));

const assertStreamHeaders = (response: Response) => {
  assert.equal(response.headers.get('content-type'), 'application/x-ndjson');
  assert.equal(response.headers.get('cache-control'), 'no-store');
};

test('a complete reading streams each line, books the Real_Cost, then ends complete', async () => {
  const fake = deps(fakeLines(['Sizes: 1', 'Cast on 24 stitches'], { complete: true, usage: { input: 1200, output: 350 } }));
  const response = await readResponse(PATTERN, 7, fake.deps);
  assertStreamHeaders(response);
  assert.deepEqual(await items(response), [
    { line: 'Sizes: 1' },
    { line: 'Cast on 24 stitches' },
    { end: 'complete' },
  ]);
  assert.deepEqual(fake.bookings, [{ id: 7, cost: 11800, noCredit: false }]);
});

test('a reading cut at the token limit ends cut and books the Real_Cost', async () => {
  const fake = deps(fakeLines(['Sizes: 1'], { complete: false, usage: { input: 10, output: 32000 } }));
  const response = await readResponse(PATTERN, 3, fake.deps);
  assertStreamHeaders(response);
  assert.deepEqual(await items(response), [{ line: 'Sizes: 1' }, { end: 'cut' }]);
  assert.deepEqual(fake.bookings, [{ id: 3, cost: 640040, noCredit: false }]);
});

test('a reading that ends with no Usage books its Set_Aside', async () => {
  const fake = deps(fakeLines(['Sizes: 1'], { complete: true }));
  const response = await readResponse(PATTERN, 4, fake.deps);
  assert.deepEqual(await items(response), [{ line: 'Sizes: 1' }, { end: 'complete' }]);
  assert.deepEqual(fake.bookings, [{ id: 4, cost: setAside(PATTERN), noCredit: false }]);
});

test('a stream that breaks after lines ends stopped and keeps the Set_Aside', async () => {
  const fake = deps(fakeLines(['Sizes: 1', 'Cast on 24 stitches'], new Error('the connection was reset')));
  const response = await readResponse(PATTERN, 5, fake.deps);
  assertStreamHeaders(response);
  assert.deepEqual(await items(response), [
    { line: 'Sizes: 1' },
    { line: 'Cast on 24 stitches' },
    { end: 'stopped' },
  ]);
  assert.deepEqual(fake.bookings, []);
});

test('a refusal before any line answers stopped only and books 0 with no_credit false', async () => {
  const refusals = [
    Object.assign(new Error('the Messages API answered 500: Internal server error'), { status: 500 }),
    Object.assign(new Error('the Messages API answered 400: max_tokens is too large'), { status: 400 }),
    Object.assign(new Error('the Messages API answered 529: Overloaded'), { status: 529 }),
    Object.assign(new Error('the Messages API answered 401: invalid x-api-key'), { status: 401 }),
    Object.assign(new Error('the Messages API answered 402: payment required'), { status: 402 }),
  ];
  for (const refusal of refusals) {
    const fake = deps(fakeLines([], refusal));
    const response = await readResponse(PATTERN, 6, fake.deps);
    assertStreamHeaders(response);
    assert.deepEqual(await items(response), [{ end: 'stopped' }]);
    assert.deepEqual(fake.bookings, [{ id: 6, cost: 0, noCredit: false }]);
  }
});

test('an error with no status before any line answers stopped only and books nothing', async () => {
  const failures = [
    new Error('the connection failed'),
    new Error('the stream broke before any event'),
    Object.assign(new Error('The operation was aborted'), { name: 'AbortError' }),
    Object.assign(new Error('odd status'), { status: 'x' }),
    Object.assign(new Error('odd status'), { status: 200 }),
  ];
  for (const failure of failures) {
    const fake = deps(fakeLines([], failure));
    const response = await readResponse(PATTERN, 8, fake.deps);
    assertStreamHeaders(response);
    assert.deepEqual(await items(response), [{ end: 'stopped' }]);
    assert.deepEqual(fake.bookings, []);
  }
});

test('a refused request leaves the day and the total as they were before its Set_Aside', async () => {
  const { db, rows } = sqliteDb();
  const sums = async () =>
    (await db.first<{ today: number; total: number }>(
      "SELECT COALESCE(SUM(CASE WHEN day = '2025-06-10' THEN cost END), 0) AS today, COALESCE(SUM(cost), 0) AS total FROM ledger",
    ))!;
  await setAsideRow(db, 700_000, at, TOTAL_LIMIT);
  const before = await sums();
  const id = await setAsideRow(db, setAside(PATTERN), at, TOTAL_LIMIT);
  assert.notEqual(id, null);
  assert.equal((await sums()).today, before.today + setAside(PATTERN));
  const refusal = Object.assign(new Error('the Messages API answered 500: Internal server error'), { status: 500 });
  const response = await readResponse(PATTERN, id!, {
    readLines: fakeLines([], refusal),
    book: (rowId, cost, noCredit) => book(db, rowId, cost, noCredit, at + 1),
  });
  assert.deepEqual(await items(response), [{ end: 'stopped' }]);
  assert.deepEqual(await sums(), before);
  assert.equal(rows().length, 2);
  assert.equal(rows()[1]!.cost, 0);
  assert.equal(rows()[1]!.no_credit, 0);
});

test('No_Credit before any line, as Anthropic answers it, books 0 and answers paused', async () => {
  const fetchFn = (async () => new Response(JSON.stringify(NO_CREDIT_BODY), { status: 400 })) as typeof fetch;
  const fake = deps((pattern, signal) => readLines(pattern, { apiKey: 'not-a-key', fetch: fetchFn, signal }));
  const response = await readResponse(PATTERN, 9, fake.deps);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), { state: 'paused' });
  assert.deepEqual(fake.bookings, [{ id: 9, cost: 0, noCredit: true }]);
});

test('isRefusal takes only an error whose status is a number from 400 to 599', () => {
  const error = (status?: unknown) => Object.assign(new Error('x'), status === undefined ? {} : { status });
  assert.equal(isRefusal(error(400)), true);
  assert.equal(isRefusal(error(599)), true);
  assert.equal(isRefusal(error(399)), false);
  assert.equal(isRefusal(error(600)), false);
  assert.equal(isRefusal(error()), false);
  assert.equal(isRefusal('500'), false);
});

test('isNoCredit takes only a 400 or 402 whose message says the credit balance is too low', () => {
  const error = (status: number | undefined, message: string) =>
    Object.assign(new Error(message), status === undefined ? {} : { status });
  assert.equal(isNoCredit(error(400, 'the Messages API answered 400: Your credit balance is too low')), true);
  assert.equal(isNoCredit(error(402, 'CREDIT BALANCE IS TOO LOW')), true);
  assert.equal(isNoCredit(error(402, 'payment required')), false);
  assert.equal(isNoCredit(error(400, 'You have reached your specified API usage limits')), false);
  assert.equal(isNoCredit(error(529, 'credit balance is too low')), false);
  assert.equal(isNoCredit(error(undefined, 'credit balance is too low')), false);
});
