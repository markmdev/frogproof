import type { Source } from '../notation/types.ts';

export function digitRuns(text: string): Set<number> {
  return new Set((text.match(/[0-9]+/g) ?? []).map(Number));
}

function printedBetween(lines: string[], first: number, last: number): Set<number> {
  return digitRuns(lines.slice(Math.max(0, first - 1), Math.max(0, last)).join('\n'));
}

export function ownPrinted(lines: string[], source: Source | undefined): Set<number> {
  return source === undefined ? new Set() : printedBetween(lines, source.from, source.to ?? source.from);
}

export function earlierPrinted(lines: string[], source: Source | undefined): Set<number> {
  return source === undefined ? new Set() : printedBetween(lines, 1, source.to ?? source.from);
}
