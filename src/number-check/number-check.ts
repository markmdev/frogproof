import { parseLine } from '../notation/parse.ts';
import { printLine } from '../notation/print.ts';
import type { Line, Source } from '../notation/types.ts';
import { patternLines } from '../pattern-lines.ts';
import { earlierPrinted, ownPrinted } from './printed.ts';
import { stitchNumbers } from './stitch-numbers.ts';

export type Checked = { text: string; written: string; source?: Source; replaced: boolean };

export function accepts(line: Line, lines: string[]): boolean {
  const { stated, worked } = stitchNumbers(line);
  const own = ownPrinted(lines, line.source);
  const earlier = earlierPrinted(lines, line.source);
  return stated.every((n) => own.has(n)) && worked.every((n) => earlier.has(n));
}

function sourceWords(lines: string[], source: Source | undefined): string {
  if (source === undefined) return '';
  return lines
    .slice(Math.max(0, source.from - 1), Math.max(0, source.to ?? source.from))
    .map((words) => words.trim())
    .filter((words) => words !== '')
    .join(' ');
}

export function replacement(line: Line, lines: string[]): string {
  const { source, only } = line;
  return printLine({ kind: 'Unclear', words: sourceWords(lines, source), ...(source && { source }), ...(only && { only }) }).trim();
}

function checkLine(written: string, lines: string[]): Checked {
  const line = parseLine(written);
  const base = line.source === undefined ? { text: written, written } : { text: written, written, source: line.source };
  return accepts(line, lines)
    ? { ...base, replaced: false }
    : { ...base, text: replacement(line, lines), replaced: true };
}

export function numberCheck(reading: string, words: string): Checked[] {
  const lines = patternLines(words);
  return reading
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .map((written) => checkLine(written, lines));
}
