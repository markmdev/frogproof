import type { LinesEnd } from '../src/reader/read.ts';
import { realCost, setAside } from './ledger.ts';

export type Lines = AsyncGenerator<string, LinesEnd, undefined>;

export type StreamDeps = {
  readLines: (pattern: string, signal: AbortSignal) => Lines;
  book: (id: number, cost: number, noCredit: boolean) => Promise<void>;
};

type Item = { line: string } | { end: 'complete' | 'cut' | 'stopped' };

const NO_CREDIT = /credit balance is too low/i;

export const isNoCredit = (error: unknown): boolean => {
  if (!(error instanceof Error)) return false;
  const status = (error as { status?: unknown }).status;
  return (status === 400 || status === 402) && NO_CREDIT.test(error.message);
};

export const isRefusal = (error: unknown): boolean => {
  if (!(error instanceof Error)) return false;
  const status = (error as { status?: unknown }).status;
  return typeof status === 'number' && status >= 400 && status <= 599;
};

const encoder = new TextEncoder();

const itemText = (item: Item): string => JSON.stringify(item) + '\n';

const itemBytes = (item: Item): Uint8Array => encoder.encode(itemText(item));

const streamHeaders = { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store' };

const jsonHeaders = { 'content-type': 'application/json', 'cache-control': 'no-store' };

const stoppedOnly = (): Response => new Response(itemText({ end: 'stopped' }), { headers: streamHeaders });

const paused = (): Response => new Response(JSON.stringify({ state: 'paused' }), { headers: jsonHeaders });

const readStream = (
  lines: Lines,
  first: IteratorResult<string, LinesEnd>,
  abort: AbortController,
  settle: (end: LinesEnd) => Promise<void>,
): ReadableStream<Uint8Array> => {
  let queued: IteratorResult<string, LinesEnd> | undefined = first;
  let cancelled = false;
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const step = queued ?? (await lines.next());
        queued = undefined;
        if (cancelled) return;
        if (!step.done) {
          controller.enqueue(itemBytes({ line: step.value }));
          return;
        }
        await settle(step.value);
        if (cancelled) return;
        controller.enqueue(itemBytes({ end: step.value.complete ? 'complete' : 'cut' }));
        controller.close();
      } catch {
        if (cancelled) return;
        controller.enqueue(itemBytes({ end: 'stopped' }));
        controller.close();
      }
    },
    cancel() {
      cancelled = true;
      abort.abort();
      lines.return({ complete: false }).catch(() => {});
    },
  });
};

export const readResponse = async (pattern: string, id: number, deps: StreamDeps): Promise<Response> => {
  const abort = new AbortController();
  const lines = deps.readLines(pattern, abort.signal);
  let first: IteratorResult<string, LinesEnd>;
  try {
    first = await lines.next();
  } catch (error) {
    if (isNoCredit(error)) {
      await deps.book(id, 0, true);
      return paused();
    }
    if (isRefusal(error)) await deps.book(id, 0, false);
    return stoppedOnly();
  }
  const settle = (end: LinesEnd): Promise<void> =>
    deps.book(id, end.usage === undefined ? setAside(pattern) : realCost(end.usage), false);
  return new Response(readStream(lines, first, abort, settle), { headers: streamHeaders });
};
