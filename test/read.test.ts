import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import fc from 'fast-check';
import { read, readLines, type LinesEnd, type ReadOptions } from '../src/reader/read.ts';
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

type StreamPart =
  | { type: 'text'; start?: string; deltas: string[] }
  | { type: 'thinking' }
  | { type: 'event'; event: string; data: unknown };

type StreamAnswer = { parts: StreamPart[]; stopReason: string | null };

const sse = (event: string, data: unknown, lineEnd: string) =>
  `event: ${event}${lineEnd}data: ${JSON.stringify(data)}${lineEnd}${lineEnd}`;

const blockEvents = (part: StreamPart, index: number): Array<[string, unknown]> => {
  if (part.type === 'event') return [[part.event, part.data]];
  const start =
    part.type === 'text'
      ? { type: 'text', text: part.start ?? '' }
      : { type: 'thinking', thinking: '', signature: '' };
  const deltas =
    part.type === 'text'
      ? part.deltas.map((text) => ({ type: 'text_delta', text }))
      : [
          { type: 'thinking_delta', thinking: '' },
          { type: 'signature_delta', signature: 'c2lnbmF0dXJl' },
        ];
  return [
    ['content_block_start', { type: 'content_block_start', index, content_block: start }],
    ...deltas.map((delta): [string, unknown] => ['content_block_delta', { type: 'content_block_delta', index, delta }]),
    ['content_block_stop', { type: 'content_block_stop', index }],
  ];
};

const eventText = (answer: StreamAnswer, lineEnd = '\n'): string => {
  const message = { id: 'msg_test', type: 'message', role: 'assistant', content: [], model: 'claude-opus-5-5', stop_reason: null };
  const events: Array<[string, unknown]> = [['message_start', { type: 'message_start', message }]];
  let index = 0;
  for (const part of answer.parts) events.push(...blockEvents(part, part.type === 'event' ? index : index++));
  if (answer.stopReason !== null) {
    events.push(['message_delta', { type: 'message_delta', delta: { stop_reason: answer.stopReason, stop_sequence: null } }]);
  }
  events.push(['message_stop', { type: 'message_stop' }]);
  return events.map(([event, data]) => sse(event, data, lineEnd)).join('');
};

const eventBytes = (answer: StreamAnswer, lineEnd = '\n'): Uint8Array => new TextEncoder().encode(eventText(answer, lineEnd));

const cutAt = (bytes: Uint8Array, cuts: number[]): Uint8Array[] => {
  const ends = [...new Set(cuts.filter((cut) => cut > 0 && cut < bytes.length))].sort((a, b) => a - b);
  return [0, ...ends].map((from, i) => bytes.slice(from, ends[i] ?? bytes.length));
};

const streamed = (chunks: Uint8Array[]) => {
  let pulls = 0;
  const answer = () => {
    let next = 0;
    const stream = new ReadableStream<Uint8Array>(
      {
        pull(controller) {
          pulls += 1;
          if (next < chunks.length) controller.enqueue(chunks[next++]!);
          else controller.close();
        },
      },
      { highWaterMark: 0 },
    );
    return new Response(stream, { status: 200 });
  };
  return { answer, pulls: () => pulls };
};

const streamFetch = (answer: StreamAnswer, cuts: number[] = []) => {
  const stream = streamed(cutAt(eventBytes(answer), cuts));
  return { ...fakeFetch(stream.answer), pulls: stream.pulls };
};

const textAnswer = (stopReason: string | null, ...deltas: string[]): StreamAnswer => ({
  parts: [{ type: 'text', deltas }],
  stopReason,
});

type Drained = { lines: string[]; complete?: boolean; error?: Error & { status?: number } };

const drain = async (lines: AsyncGenerator<string, { complete: boolean }, undefined>): Promise<Drained> => {
  const given: string[] = [];
  try {
    for (let step = await lines.next(); ; step = await lines.next()) {
      if (step.done) return { lines: given, complete: step.value.complete };
      given.push(step.value);
    }
  } catch (error) {
    assert.ok(error instanceof Error);
    assert.deepEqual(await lines.next(), { done: true, value: undefined }, 'a line came after the error');
    return { lines: given, error };
  }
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

test('read and readLines call only the fetch they are given, once', async (t) => {
  const real = globalThis.fetch;
  globalThis.fetch = (() => assert.fail('the global fetch was called')) as typeof fetch;
  t.after(() => {
    globalThis.fetch = real;
  });
  const fake = fakeFetch(json(finished('1| Sizes: 1\n')));
  await read('Sizes: one', { apiKey: KEY, fetch: fake.fn });
  assert.equal(fake.calls.length, 1);
  const streamFake = streamFetch(textAnswer('end_turn', '1| Sizes: 1\n'));
  await drain(readLines('Sizes: one', { apiKey: KEY, fetch: streamFake.fn }));
  assert.equal(streamFake.calls.length, 1);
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

test('the streamed request has the four fields and stream: true, and the key in x-api-key only', async () => {
  const fake = streamFetch(textAnswer('end_turn', ''));
  await drain(readLines('Row 1: k to end', { apiKey: KEY, fetch: fake.fn }));
  assert.equal(fake.calls.length, 1);
  const call = fake.calls[0]!;
  assert.equal(call.url, 'https://api.anthropic.com/v1/messages');
  assert.equal(call.init.method, 'POST');
  assert.deepEqual(bodyOf(call), {
    model: 'claude-opus-5-5',
    max_tokens: 32000,
    system: instructions,
    messages: [{ role: 'user', content: '1| Row 1: k to end' }],
    stream: true,
  });
  const headers = new Headers(call.init.headers);
  assert.equal(headers.get('x-api-key'), KEY);
  assert.equal(headers.get('anthropic-version'), '2026-10-21');
  assert.equal(headers.get('content-type'), 'application/json');
  for (const [name, value] of headers) if (name !== 'x-api-key') assert.ok(!value.includes(KEY));
  assert.ok(!call.url.includes(KEY));
  assert.ok(!String(call.init.body).includes(KEY));
});

test('a line is given as soon as the chunk holding its \\n arrives, before the next chunk is read', async () => {
  const answer: StreamAnswer = {
    parts: [
      { type: 'thinking' },
      { type: 'event', event: 'ping', data: { type: 'ping' } },
      { type: 'text', deltas: ['1| Sizes', ': 1\n3| Cast on 20 stitches\n4| Row 1: k'] },
    ],
    stopReason: 'end_turn',
  };
  const text = eventText(answer);
  const firstBreak = text.indexOf('\\n');
  const fake = streamFetch(answer, [firstBreak, text.indexOf('\n\n', firstBreak) + 2]);
  const lines = readLines('x', { apiKey: KEY, fetch: fake.fn });
  assert.deepEqual(await lines.next(), { done: false, value: '1| Sizes: 1' });
  assert.equal(fake.pulls(), 2);
  assert.deepEqual(await lines.next(), { done: false, value: '3| Cast on 20 stitches' });
  assert.equal(fake.pulls(), 2);
  assert.deepEqual(await drain(lines), { lines: ['4| Row 1: k'], complete: true });
});

test('a caller that breaks out after the first line leaves the stream cancelled', async () => {
  const text = eventText(textAnswer('end_turn', '1| Sizes: 1\n', '3| Cast on 20 stitches\n'));
  const chunks = cutAt(new TextEncoder().encode(text), [text.indexOf('\n\n', text.indexOf('\\n')) + 2]);
  let next = 0;
  let cancelled = false;
  const fake = fakeFetch(() => {
    const stream = new ReadableStream<Uint8Array>(
      {
        pull(controller) {
          if (next < chunks.length) controller.enqueue(chunks[next++]!);
          else controller.close();
        },
        cancel() {
          cancelled = true;
        },
      },
      { highWaterMark: 0 },
    );
    return new Response(stream, { status: 200 });
  });
  const given: string[] = [];
  for await (const line of readLines('x', { apiKey: KEY, fetch: fake.fn })) {
    given.push(line);
    break;
  }
  assert.deepEqual(given, ['1| Sizes: 1']);
  assert.ok(next < chunks.length, 'the whole stream was read');
  assert.ok(cancelled, 'the stream was not cancelled');
});

test('a streamed answer cut short gives its whole lines and complete: false', async () => {
  const fake = streamFetch(textAnswer('max_tokens', '1| Sizes: 1\n3| Cast on 20 stitches\n4| Row 1: k'));
  assert.deepEqual(await drain(readLines('x', { apiKey: KEY, fetch: fake.fn })), {
    lines: ['1| Sizes: 1', '3| Cast on 20 stitches'],
    complete: false,
  });
});

test('a streamed finished answer with no text gives no line, complete', async () => {
  const fake = streamFetch(textAnswer('end_turn', ''));
  assert.deepEqual(await drain(readLines('x', { apiKey: KEY, fetch: fake.fn })), { lines: [], complete: true });
});

test('an error event after one whole line gives that line, then the error, then nothing', async () => {
  const fake = streamFetch({
    parts: [
      { type: 'text', deltas: ['1| Sizes: 1\n3| Cast'] },
      {
        type: 'event',
        event: 'error',
        data: { type: 'error', error: { type: 'overloaded_error', message: `Overloaded ${KEY}` } },
      },
    ],
    stopReason: 'end_turn',
  });
  const drained = await drain(readLines('x', { apiKey: KEY, fetch: fake.fn }));
  assert.deepEqual(drained.lines, ['1| Sizes: 1']);
  assert.ok(drained.error);
  assert.match(drained.error.message, /overloaded_error/);
  assert.match(drained.error.message, /Overloaded/);
  assert.equal(drained.error.status, undefined);
  assertNoKey(drained.error);
  assert.equal(fake.calls.length, 1);
});

test('a streamed call answered with an error status ends with the status and the API message, no line', async () => {
  const fake = fakeFetch(json({ type: 'error', error: { type: 'overloaded_error', message: `Overloaded ${KEY}` } }, 529));
  const drained = await drain(readLines('x', { apiKey: KEY, fetch: fake.fn }));
  assert.deepEqual(drained.lines, []);
  assert.ok(drained.error);
  assert.equal(drained.error.status, 529);
  assert.match(drained.error.message, /529/);
  assert.match(drained.error.message, /Overloaded/);
  assertNoKey(drained.error);
  assert.equal(fake.calls.length, 1);
});

test('a streamed call whose fetch rejects ends with its message, no status, no line', async () => {
  const fake = fakeFetch(() => Promise.reject(new TypeError(`fetch failed for ${KEY}`)));
  const drained = await drain(readLines('x', { apiKey: KEY, fetch: fake.fn }));
  assert.deepEqual(drained.lines, []);
  assert.ok(drained.error);
  assert.match(drained.error.message, /fetch failed/);
  assert.equal(drained.error.status, undefined);
  assertNoKey(drained.error);
  assert.equal(fake.calls.length, 1);
});

test('a stream that stops with refusal, or with no stop reason, ends with an error after its whole lines', async () => {
  for (const [stopReason, words] of [
    ['refusal', /refusal/],
    [null, /could not be read/],
  ] as const) {
    const fake = streamFetch(textAnswer(stopReason, '1| Sizes: 1\n3| Cast'));
    const drained = await drain(readLines('x', { apiKey: KEY, fetch: fake.fn }));
    assert.deepEqual(drained.lines, ['1| Sizes: 1']);
    assert.ok(drained.error);
    assert.match(drained.error.message, words);
    assert.equal(drained.error.status, undefined);
    assertNoKey(drained.error);
    assert.equal(fake.calls.length, 1);
  }
});

const recordedStream = [
  'event: message_start',
  'data: {"type":"message_start","message":{"id":"msg_01XFDUDYJgAACzvnptvVoYEL","type":"message","role":"assistant","content":[],"model":"claude-opus-5-5","stop_reason":null,"stop_sequence":null,"usage":{"input_tokens":4721,"cache_creation_input_tokens":0,"cache_read_input_tokens":0,"output_tokens":3}}}',
  '',
  'event: content_block_start',
  'data: {"type":"content_block_start","index":0,"content_block":{"type":"text","text":""}}',
  '',
  'event: ping',
  'data: {"type": "ping"}',
  '',
  'event: content_block_delta',
  'data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"1| Sizes: 1\\n3| Cast on 20 stitches\\n"}}',
  '',
  'event: content_block_stop',
  'data: {"type":"content_block_stop","index":0}',
  '',
  'event: message_delta',
  'data: {"type":"message_delta","delta":{"stop_reason":"end_turn","stop_sequence":null},"usage":{"output_tokens":38}}',
  '',
  'event: message_stop',
  'data: {"type":"message_stop"}',
  '',
  '',
].join('\n');

const reportedTokens = (text: string, eventType: string, field: string): number => {
  const line = text.split('\n').find((l) => l.startsWith(`data: {"type":"${eventType}"`))!;
  return Number(line.match(new RegExp(`"${field}":(\\d+)`))![1]);
};

const linesEnd = async (fn: typeof fetch): Promise<{ lines: string[]; end: LinesEnd }> => {
  const lines: string[] = [];
  const generator = readLines('x', { apiKey: KEY, fetch: fn });
  for (let step = await generator.next(); ; step = await generator.next()) {
    if (step.done) return { lines, end: step.value };
    lines.push(step.value);
  }
};

test('a recorded stream that reports usage ends with its input and output tokens', async () => {
  const fake = fakeFetch(streamed([new TextEncoder().encode(recordedStream)]).answer);
  const { lines, end } = await linesEnd(fake.fn);
  assert.deepEqual(lines, ['1| Sizes: 1', '3| Cast on 20 stitches']);
  assert.deepEqual(end, {
    complete: true,
    usage: {
      input: reportedTokens(recordedStream, 'message_start', 'input_tokens'),
      output: reportedTokens(recordedStream, 'message_delta', 'output_tokens'),
    },
  });
  assert.equal(fake.calls.length, 1);
});

test('a stream that reports no usage ends with no usage', async () => {
  const text = eventText(textAnswer('end_turn', '1| Sizes: 1\n'));
  assert.ok(!text.includes('usage'));
  const fake = fakeFetch(streamed([new TextEncoder().encode(text)]).answer);
  const { lines, end } = await linesEnd(fake.fn);
  assert.deepEqual(lines, ['1| Sizes: 1']);
  assert.deepEqual(end, { complete: true });
  assert.ok(!('usage' in end));
});

const piecesAt = (text: string, cuts: number[]): string[] => {
  const chars = Array.from(text);
  const ends = [...new Set(cuts.map((cut) => cut % (chars.length + 1)))].sort((a, b) => a - b);
  return [...ends, chars.length].map((end, i) => chars.slice(i === 0 ? 0 : ends[i - 1], end).join(''));
};

const answerLine = fc
  .array(fc.constantFrom('k', '2', '|', ' ', '\t', '\r', 'é', '–', '🧶'), { maxLength: 12 })
  .map((chars) => chars.join(''));

const extraEvent = fc.constantFrom<StreamPart>(
  { type: 'event', event: 'ping', data: { type: 'ping' } },
  { type: 'event', event: 'mystery_event', data: { type: 'mystery_event', note: '\n\n' } },
);

const streamCase = fc.record({
  lines: fc.array(answerLine, { maxLength: 50 }),
  finalBreak: fc.boolean(),
  blockCuts: fc.array(fc.nat(), { maxLength: 6 }),
  deltaCuts: fc.array(fc.array(fc.nat(), { maxLength: 4 }), { maxLength: 7 }),
  withStart: fc.array(fc.boolean(), { maxLength: 7 }),
  thinking: fc.nat({ max: 2 }),
  extras: fc.array(fc.tuple(fc.nat(), extraEvent), { maxLength: 5 }),
  stopReason: fc.constantFrom('end_turn', 'max_tokens'),
  lineEnd: fc.constantFrom('\n', '\r\n'),
  byteCuts: fc.array(fc.nat(), { maxLength: 300 }),
});

// Feature: reader, Property 3: The streamed lines are the lines of the reading, however the stream is cut
// **Validates: Requirements 4.6, 4.7, 4.8, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 9.8**
test('Property 3: the streamed lines are the lines of the reading, however the stream is cut', async () => {
  await fc.assert(
    fc.asyncProperty(streamCase, async (c) => {
      const text = c.lines.length === 0 ? '' : c.lines.join('\n') + (c.finalBreak ? '\n' : '');
      const blocks = piecesAt(text, c.blockCuts);
      const parts: StreamPart[] = [
        ...Array.from({ length: c.thinking }, (): StreamPart => ({ type: 'thinking' })),
        ...blocks.map((block, i): StreamPart => {
          const pieces = piecesAt(block, c.deltaCuts[i] ?? []);
          return c.withStart[i] ? { type: 'text', start: pieces[0], deltas: pieces.slice(1) } : { type: 'text', deltas: pieces };
        }),
      ];
      for (const [at, event] of c.extras) parts.splice(at % (parts.length + 1), 0, event);
      const answer: StreamAnswer = { parts, stopReason: c.stopReason };

      const readFake = fakeFetch(
        json({
          content: [
            ...Array.from({ length: c.thinking }, () => ({ type: 'thinking', thinking: '', signature: 'sig' })),
            ...blocks.map((block) => ({ type: 'text', text: block })),
          ],
          stop_reason: c.stopReason,
        }),
      );
      const result = await read('x', { apiKey: KEY, fetch: readFake.fn });
      const finishedAnswer = c.stopReason === 'end_turn';
      assert.equal(result.reading, finishedAnswer ? text : text.slice(0, text.lastIndexOf('\n') + 1));
      assert.equal(result.complete, finishedAnswer);

      const bytes = eventBytes(answer, c.lineEnd);
      const streamFake = fakeFetch(streamed(cutAt(bytes, c.byteCuts.map((cut) => cut % (bytes.length + 1)))).answer);
      const drained = await drain(readLines('x', { apiKey: KEY, fetch: streamFake.fn }));
      assert.equal(drained.error, undefined);
      for (const line of drained.lines) assert.ok(!line.includes('\n'));
      const expected = result.reading.split('\n');
      if (expected[expected.length - 1] === '') expected.pop();
      assert.deepEqual(drained.lines, expected);
      assert.equal(drained.complete, result.complete);
    }),
    { numRuns: 200 },
  );
});

const sourceFiles = (folder: string): Array<{ path: string; text: string }> => {
  const dir = fileURLToPath(new URL(`../src/${folder}/`, import.meta.url));
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((name) => name.endsWith('.ts'))
    .map((name) => ({ path: `src/${folder}/${name}`, text: readFileSync(dir + name, 'utf8') }));
};

const specifiers = (text: string): string[] =>
  [...text.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|^\s*import\s+)['"]([^'"]+)['"]/gm)].map((m) => m[1]!);

test('src/reader imports only itself, src/notation and src/pattern-lines.ts, and uses no Node API', () => {
  const files = sourceFiles('reader');
  assert.ok(files.length > 0);
  for (const { path, text } of files) {
    for (const spec of specifiers(text)) {
      const allowed = spec.startsWith('./') || spec.startsWith('../notation/') || spec === '../pattern-lines.ts';
      assert.ok(allowed, `${path} imports ${spec}`);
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
