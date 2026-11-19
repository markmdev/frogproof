import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { read, type ReadOptions } from '../src/reader/read.ts';
import { instructions } from '../src/reader/instructions.ts';

const KEY = 'sk-test-KEY-4d1c9';

type Call = { url: string; init: RequestInit };

const fakeFetch = (answer: () => Response | Promise<Response>) => {
  const calls: Call[] = [];
  const fn = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return answer();
  }) as typeof fetch;
  return { fn, calls };
};

const json = (body: unknown, status = 200) => () => new Response(JSON.stringify(body), { status });

const finished = (...texts: string[]) => ({
  content: texts.map((text) => ({ type: 'text', text })),
  stop_reason: 'end_turn',
});

const bodyOf = (call: Call): Record<string, unknown> => JSON.parse(String(call.init.body));

const sentText = async (patternText: string): Promise<string> => {
  const fake = fakeFetch(json(finished('')));
  await read(patternText, { apiKey: KEY, fetch: fake.fn });
  const messages = bodyOf(fake.calls[0]!).messages as Array<{ content: string }>;
  return messages[0]!.content;
};

const rejection = async (options: ReadOptions): Promise<Error & { status?: number }> => {
  try {
    await read('Row 1: k to end', options);
  } catch (error) {
    assert.ok(error instanceof Error);
    return error;
  }
  assert.fail('read resolved');
};

const assertNoKey = (error: Error) => {
  for (const name of Object.getOwnPropertyNames(error)) {
    const value = (error as unknown as Record<string, unknown>)[name];
    assert.ok(!String(value).includes(KEY), `the key is in the error's ${name}`);
  }
  assert.ok(!String(error.stack).includes(KEY), 'the key is in the stack');
  assert.ok(!error.message.includes(KEY), 'the key is in the message');
};

test('lines are numbered from 1, blank lines included', async () => {
  assert.equal(await sentText('Cast on 20\n\nRow 1: k to end'), '1| Cast on 20\n2| \n3| Row 1: k to end');
});

test('\\r\\n line ends give the same numbered text as \\n, with no \\r left', async () => {
  const crlf = await sentText('Cast on 20\r\n\r\nRow 1: k to end');
  assert.equal(crlf, await sentText('Cast on 20\n\nRow 1: k to end'));
  assert.ok(!crlf.includes('\r'));
});

test('the empty text gives the empty numbered text', async () => {
  assert.equal(await sentText(''), '');
});

test('a final line break starts no further line', async () => {
  assert.equal(await sentText('Row 1: k\nRow 2: p\n'), '1| Row 1: k\n2| Row 2: p');
});

test('read calls only the fetch it is given, once', async (t) => {
  const real = globalThis.fetch;
  globalThis.fetch = (() => assert.fail('the global fetch was called')) as typeof fetch;
  t.after(() => {
    globalThis.fetch = real;
  });
  const fake = fakeFetch(json(finished('1| Sizes: 1\n')));
  await read('Sizes: one', { apiKey: KEY, fetch: fake.fn });
  assert.equal(fake.calls.length, 1);
});

test('the given signal reaches fetch', async () => {
  const signal = new AbortController().signal;
  const fake = fakeFetch(json(finished('')));
  await read('x', { apiKey: KEY, fetch: fake.fn, signal });
  assert.equal(fake.calls[0]!.init.signal, signal);
});

test('the request has exactly the four fields, and the key in x-api-key only', async () => {
  const fake = fakeFetch(json(finished('')));
  await read('Row 1: k to end', { apiKey: KEY, fetch: fake.fn });
  const call = fake.calls[0]!;
  assert.equal(call.url, 'https://api.anthropic.com/v1/messages');
  assert.equal(call.init.method, 'POST');
  assert.deepEqual(bodyOf(call), {
    model: 'claude-opus-5-5',
    max_tokens: 32000,
    system: instructions,
    messages: [{ role: 'user', content: '1| Row 1: k to end' }],
  });
  const headers = new Headers(call.init.headers);
  assert.equal(headers.get('x-api-key'), KEY);
  assert.equal(headers.get('anthropic-version'), '2026-10-21');
  assert.equal(headers.get('content-type'), 'application/json');
  for (const [name, value] of headers) if (name !== 'x-api-key') assert.ok(!value.includes(KEY));
  assert.ok(!call.url.includes(KEY));
  assert.ok(!String(call.init.body).includes(KEY));
});

test('an answer cut short gives its whole lines and complete: false', async () => {
  const fake = fakeFetch(
    json({ content: [{ type: 'text', text: '1| Sizes: 1\n3| Cast on 20 stitches\n4| Row 1: k' }], stop_reason: 'max_tokens' }),
  );
  assert.deepEqual(await read('x', { apiKey: KEY, fetch: fake.fn }), {
    reading: '1| Sizes: 1\n3| Cast on 20 stitches\n',
    complete: false,
  });
});

test('a finished answer with no text is the empty reading, complete', async () => {
  const fake = fakeFetch(json(finished('')));
  assert.deepEqual(await read('x', { apiKey: KEY, fetch: fake.fn }), { reading: '', complete: true });
});

test('a thinking block is left out and text blocks are joined in order, unchanged', async () => {
  const fake = fakeFetch(
    json({
      content: [
        { type: 'thinking', thinking: '', signature: 'sig' },
        { type: 'text', text: '1| Sizes: 1\n3| Cast on ' },
        { type: 'text', text: '20 stitches ' },
      ],
      stop_reason: 'end_turn',
    }),
  );
  assert.deepEqual(await read('x', { apiKey: KEY, fetch: fake.fn }), {
    reading: '1| Sizes: 1\n3| Cast on 20 stitches ',
    complete: true,
  });
});

test('an error status rejects with the status and the API message, without the key', async () => {
  const fake = fakeFetch(json({ type: 'error', error: { type: 'overloaded_error', message: `Overloaded ${KEY}` } }, 529));
  const error = await rejection({ apiKey: KEY, fetch: fake.fn });
  assert.equal(error.status, 529);
  assert.match(error.message, /529/);
  assert.match(error.message, /Overloaded/);
  assertNoKey(error);
  assert.equal(fake.calls.length, 1);
});

test('fetch rejecting rejects with its message, no status, without the key', async () => {
  const fake = fakeFetch(() => Promise.reject(new TypeError(`fetch failed for ${KEY}`)));
  const error = await rejection({ apiKey: KEY, fetch: fake.fn });
  assert.match(error.message, /fetch failed/);
  assert.equal(error.status, undefined);
  assertNoKey(error);
  assert.equal(fake.calls.length, 1);
});

test('an aborted signal rejects with the abort, no status', async () => {
  const controller = new AbortController();
  controller.abort();
  const calls: Call[] = [];
  const fn = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    init?.signal?.throwIfAborted();
    return new Response('{}');
  }) as typeof fetch;
  const error = await rejection({ apiKey: KEY, fetch: fn, signal: controller.signal });
  assert.match(error.message, /abort/i);
  assert.equal(error.status, undefined);
  assertNoKey(error);
  assert.equal(calls.length, 1);
});

test('a 200 whose body is not an answer rejects as unreadable', async () => {
  for (const body of ['not json', '{}', '{"content": [], "stop_reason": null}']) {
    const fake = fakeFetch(() => new Response(body));
    const error = await rejection({ apiKey: KEY, fetch: fake.fn });
    assert.match(error.message, /could not be read/);
    assert.equal(error.status, undefined);
    assertNoKey(error);
    assert.equal(fake.calls.length, 1);
  }
});

test('a stop reason other than end_turn and max_tokens rejects naming it', async () => {
  for (const stop_reason of ['refusal', 'model_context_window_exceeded']) {
    const fake = fakeFetch(json({ content: [{ type: 'text', text: '1| Sizes: 1\n' }], stop_reason }));
    const error = await rejection({ apiKey: KEY, fetch: fake.fn });
    assert.ok(error.message.includes(stop_reason));
    assert.equal(error.status, undefined);
    assertNoKey(error);
    assert.equal(fake.calls.length, 1);
  }
});

const sourceFiles = (folder: string): Array<{ path: string; text: string }> => {
  const dir = fileURLToPath(new URL(`../src/${folder}/`, import.meta.url));
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((name) => name.endsWith('.ts'))
    .map((name) => ({ path: `src/${folder}/${name}`, text: readFileSync(dir + name, 'utf8') }));
};

const specifiers = (text: string): string[] =>
  [...text.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|^\s*import\s+)['"]([^'"]+)['"]/gm)].map((m) => m[1]!);

test('src/reader imports only itself and src/notation, and uses no Node API', () => {
  const files = sourceFiles('reader');
  assert.ok(files.length > 0);
  for (const { path, text } of files) {
    for (const spec of specifiers(text)) {
      assert.ok(spec.startsWith('./') || spec.startsWith('../notation/'), `${path} imports ${spec}`);
    }
    for (const word of [/node:/, /\bprocess\b/, /\bBuffer\b/, /\brequire\(/, /\b__dirname\b/, /\bconsole\b/]) {
      assert.ok(!word.test(text), `${path} contains ${word}`);
    }
  }
});

test('src/notation and src/counter import nothing from src/reader', () => {
  for (const { path, text } of [...sourceFiles('notation'), ...sourceFiles('counter')]) {
    for (const spec of specifiers(text)) assert.ok(!spec.includes('reader'), `${path} imports ${spec}`);
  }
});
