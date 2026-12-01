import type { State } from '../../worker/ledger.ts';

export type StreamItem =
  | { line: string }
  | { end: 'complete' | 'cut' | 'stopped' }
  | { refused: 'length' | 'turnstile' }
  | { state: 'day'; opens: string }
  | { state: 'paused' };

export const splitItems = (buffer: string, chunk: string): { items: StreamItem[]; rest: string } => {
  const full = buffer + chunk;
  const lines = full.split('\n');
  const rest = lines.pop() ?? '';
  const items: StreamItem[] = [];
  for (const line of lines) {
    if (line.trim() === '') continue;
    try {
      items.push(JSON.parse(line) as StreamItem);
    } catch {
      throw new Error('Malformed stream line');
    }
  }
  return { items, rest };
};

export type ReadStream = AsyncGenerator<StreamItem, void, undefined>;

export async function* readStream(response: Response): ReadStream {
  if (!response.body) return;
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const { items, rest } = splitItems(buffer, decoder.decode(value, { stream: true }));
      buffer = rest;
      for (const item of items) {
        yield item;
      }
    }
  } finally {
    reader.releaseLock();
  }
}
