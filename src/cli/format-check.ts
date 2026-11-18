import { message } from '../messages.ts';
import type { LineResult, Result, Settlement, SizeResult } from '../counter/result.ts';

type Row = { label: string; colour: string; count: string; messages: string[] };

const settlement = (settles: Settlement): string =>
  message(settles.kept === 'own' ? 'settled-own' : 'settled-printed', {
    made: settles.made,
    printed: settles.printed,
    line: settles.line,
  });

function messagesOf(size: SizeResult): string[] {
  if (!size.worked) return [message('not-worked', {})];
  const reason =
    size.reason === undefined || (size.colour !== 'red' && size.colour !== 'grey')
      ? []
      : [message(size.reason.code, size.reason.doubt === undefined ? size.reason.values : { ...size.reason.values, doubt: size.reason.doubt })];
  return size.settles === undefined ? reason : [...reason, settlement(size.settles)];
}

const rowOf = (size: SizeResult, index: number): Row => ({
  label: `size ${index + 1}`,
  colour: size.worked ? (size.colour ?? '-') : '-',
  count: size.worked ? (size.count === null ? '?' : String(size.count)) : '',
  messages: messagesOf(size),
});

const widest = (texts: string[]): number => Math.max(...texts.map((text) => text.length));

function formatLine(line: LineResult): string {
  const rows = line.sizes.map(rowOf);
  const labelWidth = widest(rows.map((row) => row.label));
  const countWidth = widest(rows.map((row) => row.count));
  const lines = rows.flatMap((row) => {
    const front = `       ${row.label.padEnd(labelWidth)}  ${row.colour.padEnd(5)}  ${row.count.padEnd(countWidth)}`;
    if (row.messages.length === 0) return [front.trimEnd()];
    const indent = ' '.repeat(front.length);
    return row.messages.map((text, i) => `${i === 0 ? front : indent}  ${text}`);
  });
  return [`${String(line.line).padStart(3)}  ${line.text}`, ...lines].join('\n');
}

export function formatCheck(result: Result): string {
  return result.lines.map(formatLine).join('\n');
}
