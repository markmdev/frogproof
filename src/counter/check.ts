import { parseReading } from '../notation/parse.ts';
import type { Line } from '../notation/types.ts';
import { countSize } from './count-size.ts';
import { listLengthIssue, projectLine, sizesOf } from './project.ts';
import type { LineResult, Result, SizeResult } from './result.ts';

const lineTexts = (text: string): string[] =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');

const lineResult = (line: Line, index: number, text: string, sizes: SizeResult[]): LineResult => ({
  line: index + 1,
  ...(line.source ? { source: line.source } : {}),
  text,
  kind: line.kind,
  sizes,
});

export function check(text: string): Result {
  const reading = parseReading(text);
  const texts = lineTexts(text);
  const n = sizesOf(reading);
  const issues = reading.map((line) => listLengthIssue(line, n));
  const bySize = Array.from({ length: n }, (_, k) =>
    countSize(reading.map((line, index) => projectLine(line, k + 1, issues[index]))),
  );
  return {
    sizes: n,
    lines: reading.map((line, index) =>
      lineResult(line, index, texts[index], bySize.map((results) => results[index])),
    ),
  };
}
