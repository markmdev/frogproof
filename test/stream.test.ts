import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readLines, type LinesEnd } from '../src/reader/read.ts';
import { setAside } from '../worker/ledger.ts';
import { isNoCredit, readResponse, type Lines, type StreamDeps } from '../worker/stream.ts';

const PATTERN = 'Cast on 24 sts.\nRow 1: k to end.';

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

test('another error before any line answers stopped only and books nothing', async () => {
  const overloaded = Object.assign(new Error('the Messages API answered 529: Overloaded'), { status: 529 });
  const fake = deps(fakeLines([], overloaded));
  const response = await readResponse(PATTERN, 6, fake.deps);
  assertStreamHeaders(response);
  assert.deepEqual(await items(response), [{ end: 'stopped' }]);
  assert.deepEqual(fake.bookings, []);
});

test('No_Credit before any line, as Anthropic answers it, books 0 and answers paused', async () => {
  const fetchFn = (async () => new Response(JSON.stringify(NO_CREDIT_BODY), { status: 400 })) as typeof fetch;
  const fake = deps((pattern, signal) => readLines(pattern, { apiKey: 'not-a-key', fetch: fetchFn, signal }));
  const response = await readResponse(PATTERN, 9, fake.deps);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), { state: 'paused' });
  assert.deepEqual(fake.bookings, [{ id: 9, cost: 0, noCredit: true }]);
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
