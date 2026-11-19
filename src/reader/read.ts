import { instructions } from './instructions.ts';

export type ReadOptions = { apiKey: string; fetch?: typeof fetch; signal?: AbortSignal };
export type ReadResult = { reading: string; complete: boolean };
export type ReaderError = Error & { status?: number };

const URL = 'https://api.anthropic.com/v1/messages';
const MODEL = 'claude-opus-5-5';
const MAX_TOKENS = 32000;
const VERSION = '2026-10-21';

const UNREADABLE = 'the answer of the Messages API could not be read';

const numberLines = (text: string): string => {
  if (text === '') return '';
  const lines = text.split(/\r?\n/);
  if (/\r?\n$/.test(text)) lines.pop();
  return lines.map((line, i) => `${i + 1}| ${line}`).join('\n');
};

const requestBody = (patternText: string, stream: boolean) => ({
  model: MODEL,
  max_tokens: MAX_TOKENS,
  system: instructions,
  messages: [{ role: 'user', content: numberLines(patternText) }],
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
