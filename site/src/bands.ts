import type { Checked } from '../../src/number-check/index.ts';

export type Band = { line: number; last: number; entries: number[] };

type Span = { from: number; to: number };

function spans(checked: Checked[]): Span[] {
  const found: Span[] = [];
  let next: Span | undefined;
  for (let i = checked.length - 1; i >= 0; i--) {
    const source = checked[i]?.source;
    if (source) next = { from: source.from, to: Math.max(source.from, source.to ?? source.from) };
    if (next) found[i] = next;
  }
  const lastSource = checked.findLast((entry) => entry.source !== undefined)?.source;
  const fallback: Span = lastSource
    ? { from: lastSource.from, to: Math.max(lastSource.from, lastSource.to ?? lastSource.from) }
    : { from: 1, to: 1 };
  return checked.map((_, i) => found[i] ?? fallback);
}

export function bandLines(checked: Checked[]): number[] {
  return spans(checked).map((span) => span.from);
}

export function bands(checked: Checked[], lineCount: number): Band[] {
  const clamp = (line: number): number => Math.min(Math.max(line, 1), lineCount);
  const reach = Array.from({ length: lineCount + 1 }, (_, line) => line);
  const entrySpans = spans(checked).map((span) => ({ from: clamp(span.from), to: clamp(span.to) }));
  for (const span of entrySpans) reach[span.from] = Math.max(reach[span.from]!, span.to);

  const result: Band[] = [];
  const bandAt: number[] = [];
  let line = 1;
  while (line <= lineCount) {
    let last = line;
    for (let at = line; at <= last; at++) last = Math.max(last, reach[at]!);
    for (let at = line; at <= last; at++) bandAt[at] = result.length;
    result.push({ line, last, entries: [] });
    line = last + 1;
  }
  entrySpans.forEach((span, i) => {
    result[bandAt[span.from]!]?.entries.push(i);
  });
  return result;
}

export function entryBands(checked: Checked[]): Band[] {
  const lineCount = Math.max(1, ...spans(checked).map((span) => span.to));
  const of: Band[] = [];
  for (const band of bands(checked, lineCount)) for (const i of band.entries) of[i] = band;
  return checked.map((_, i) => of[i] ?? { line: 1, last: 1, entries: [] });
}
