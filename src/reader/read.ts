import { instructions } from './instructions.ts';
import { numberedPattern } from '../pattern-lines.ts';

export type ReadOptions = { apiKey: string; fetch?: typeof fetch; signal?: AbortSignal };
export type ReadResult = { reading: string; complete: boolean };
export type ReaderError = Error & { status?: number };
export type Usage = { input: number; output: number };
export type LinesEnd = { complete: boolean; usage?: Usage };

const URL = 'https://api.anthropic.com/v1/messages';
const MODEL = 'claude-opus-5-5';
const MAX_TOKENS = 32000;
const VERSION = '2026-10-21';

const UNREADABLE = 'the answer of the Messages API could not be read';

const requestBody = (patternText: string, stream: boolean) => ({
  model: MODEL,
  max_tokens: MAX_TOKENS,
  system: instructions,
  messages: [{ role: 'user', content: numberedPattern(patternText) }],
  ...(stream ? { stream: true } : {}),
});

const scrub = (text: string, key: string): string => (key === '' ? text : text.split(key).join('[key]'));

const readerError = (message: string, key: string, status?: number): ReaderError =>
  Object.assign(new Error(scrub(message, key)), status === undefined ? {} : { status });

const messageOf = (failure: unknown): string => (failure instanceof Error ? failure.message : String(failure));

const send = async (body: object, options: ReadOptions): Promise<Response> => {
  const fetchFn = options.fetch ?? fetch;
  try {
    return await fetchFn(URL, {
      method: 'POST',
      headers: {
        'x-api-key': options.apiKey,
        'anthropic-version': VERSION,
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
      ...(options.signal === undefined ? {} : { signal: options.signal }),
    });
  } catch (failure) {
    throw readerError(messageOf(failure), options.apiKey);
  }
};

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

const apiMessage = (bodyText: string): string | undefined => {
  try {
    const body: unknown = JSON.parse(bodyText);
    if (isObject(body) && isObject(body.error) && typeof body.error.message === 'string') return body.error.message;
  } catch {}
  return undefined;
};

const failedAnswer = async (response: Response, key: string): Promise<ReaderError> => {
  const bodyText = await response.text().catch(() => '');
  const message = apiMessage(bodyText);
  const words = `the Messages API answered ${response.status}` + (message === undefined ? '' : `: ${message}`);
  return readerError(words, key, response.status);
};

const wholeLines = (text: string): string => text.slice(0, text.lastIndexOf('\n') + 1);

const stoppedWith = (stopReason: string, key: string): ReaderError =>
  readerError(`the model stopped with stop_reason ${stopReason}`, key);

const textOf = (content: unknown[]): string =>
  content
    .map((block) => (isObject(block) && block.type === 'text' && typeof block.text === 'string' ? block.text : ''))
    .join('');

const takeLines = (pending: string, text: string): { lines: string[]; rest: string } => {
  const parts = (pending + text).split('\n');
  return { lines: parts.slice(0, -1), rest: parts[parts.length - 1]! };
};

const takeEvents = (buffer: string, text: string): { events: string[]; rest: string } => {
  const parts = (buffer + text).replaceAll('\r\n', '\n').split('\n\n');
  return { events: parts.slice(0, -1), rest: parts[parts.length - 1]! };
};

const eventData = (block: string, key: string): unknown => {
  const data = block
    .split('\n')
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(line.startsWith('data: ') ? 6 : 5));
  if (data.length === 0) return null;
  try {
    return JSON.parse(data.join('\n'));
  } catch {
    throw readerError(UNREADABLE, key);
  }
};

const textOfEvent = (event: unknown): string => {
  if (!isObject(event)) return '';
  const block = event.content_block;
  if (event.type === 'content_block_start' && isObject(block) && block.type === 'text' && typeof block.text === 'string') {
    return block.text;
  }
  const delta = event.delta;
  if (event.type === 'content_block_delta' && isObject(delta) && delta.type === 'text_delta' && typeof delta.text === 'string') {
    return delta.text;
  }
  return '';
};

const stopOfEvent = (event: unknown): string | undefined =>
  isObject(event) && event.type === 'message_delta' && isObject(event.delta) && typeof event.delta.stop_reason === 'string'
    ? event.delta.stop_reason
    : undefined;

const wholeNumber = (value: unknown): number | undefined =>
  Number.isSafeInteger(value) && (value as number) >= 0 ? (value as number) : undefined;

const inputOfEvent = (event: unknown): number | undefined =>
  isObject(event) && event.type === 'message_start' && isObject(event.message) && isObject(event.message.usage)
    ? wholeNumber(event.message.usage.input_tokens)
    : undefined;

const outputOfEvent = (event: unknown): unknown =>
  isObject(event) && event.type === 'message_delta' && isObject(event.usage) ? event.usage.output_tokens : undefined;

const isMessageDelta = (event: unknown): boolean => isObject(event) && event.type === 'message_delta';

const streamError = (event: unknown, key: string): ReaderError | undefined => {
  if (!isObject(event) || event.type !== 'error') return undefined;
  const error = isObject(event.error) ? event.error : {};
  const words = ['the Messages API sent an error', error.type, error.message].filter((word) => typeof word === 'string');
  return readerError(words.join(': '), key);
};

export async function* readLines(
  patternText: string,
  options: ReadOptions,
): AsyncGenerator<string, LinesEnd, undefined> {
  const key = options.apiKey;
  const response = await send(requestBody(patternText, true), options);
  if (!response.ok) throw await failedAnswer(response, key);
  if (response.body === null) throw readerError(UNREADABLE, key);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let pending = '';
  let stop: string | null = null;
  let input: number | undefined;
  let output: number | undefined;
  const ending = (complete: boolean): LinesEnd =>
    input === undefined || output === undefined ? { complete } : { complete, usage: { input, output } };
  try {
    for (;;) {
      let chunk: Awaited<ReturnType<typeof reader.read>>;
      try {
        chunk = await reader.read();
      } catch (failure) {
        throw readerError(messageOf(failure), key);
      }
      const taken = takeEvents(buffer, chunk.done ? decoder.decode() : decoder.decode(chunk.value, { stream: true }));
      buffer = taken.rest;
      for (const block of taken.events) {
        const event = eventData(block, key);
        const error = streamError(event, key);
        if (error !== undefined) throw error;
        stop = stopOfEvent(event) ?? stop;
        input = inputOfEvent(event) ?? input;
        if (isMessageDelta(event)) output = wholeNumber(outputOfEvent(event));
        const lines = takeLines(pending, textOfEvent(event));
        pending = lines.rest;
        yield* lines.lines;
      }
      if (chunk.done) break;
    }
    if (stop === 'end_turn') {
      if (pending !== '') yield pending;
      return ending(true);
    }
    if (stop === 'max_tokens') return ending(false);
    if (stop === null) throw readerError(UNREADABLE, key);
    throw stoppedWith(stop, key);
  } finally {
    await reader.cancel().catch(() => {});
  }
}

export async function read(patternText: string, options: ReadOptions): Promise<ReadResult> {
  const key = options.apiKey;
  const response = await send(requestBody(patternText, false), options);
  if (!response.ok) throw await failedAnswer(response, key);
  let bodyText: string;
  try {
    bodyText = await response.text();
  } catch (failure) {
    throw readerError(messageOf(failure), key);
  }
  let answer: unknown;
  try {
    answer = JSON.parse(bodyText);
  } catch {
    throw readerError(UNREADABLE, key);
  }
  if (!isObject(answer) || !Array.isArray(answer.content) || typeof answer.stop_reason !== 'string') {
    throw readerError(UNREADABLE, key);
  }
  const text = textOf(answer.content);
  if (answer.stop_reason === 'end_turn') return { reading: text, complete: true };
  if (answer.stop_reason === 'max_tokens') return { reading: wholeLines(text), complete: false };
  throw stoppedWith(answer.stop_reason, key);
}
