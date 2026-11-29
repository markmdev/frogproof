import type { Checked } from '../../src/number-check/index.ts';

export type Band = { line: number; entries: number[] };

export function bandLines(checked: Checked[]): number[] {
  const lines: number[] = [];
  let next: number | undefined;
  for (let i = checked.length - 1; i >= 0; i--) {
    next = checked[i]?.source?.from ?? next;
    if (next !== undefined) lines[i] = next;
  }
  const lastSourced = checked.findLast((entry) => entry.source !== undefined)?.source?.from ?? 1;
  return checked.map((_, i) => lines[i] ?? lastSourced);
}

export function bands(checked: Checked[], lineCount: number): Band[] {
  const result: Band[] = Array.from({ length: lineCount }, (_, i) => ({ line: i + 1, entries: [] }));
  bandLines(checked).forEach((line, i) => {
    result[Math.min(Math.max(line, 1), lineCount) - 1]?.entries.push(i);
  });
  return result;
}
