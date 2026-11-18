import type { Body, Element, Line, OnlyEntry, OpName, PerSize, Reading, Start, Stop } from '../notation/types.ts';

export type SizeElement =
  | { kind: 'stitch'; n: number }
  | { kind: 'cable'; n: number }
  | { kind: 'op'; name: OpName }
  | { kind: 'bound'; name: 'bo' | 'co' | 'hold'; n: number }
  | { kind: 'group'; body: SizeElement[]; times: number }
  | { kind: 'stretch'; stop: SizeStop }
  | { kind: 'groupTo'; body: SizeElement[]; stop: SizeStop }
  | { kind: 'unknown'; text: string };

export type SizeStop =
  | { kind: 'end' }
  | { kind: 'last'; n: number }
  | { kind: 'marker'; before: number };

export type SizeBody =
  | { kind: 'elements'; elements: SizeElement[] }
  | { kind: 'rowRef'; from: number; to: number };

export type SizeLine =
  | { kind: 'skipped' }
  | { kind: 'mismatch'; found: number; sizes: number; starts: boolean }
  | { kind: 'start'; count: number | null; stated: number | null }
  | { kind: 'row'; numbers: number[]; times: number; body: SizeBody; stated: number | null; backwards?: { from: number; to: number } }
  | { kind: 'repeat'; lines: number; more: number; stated: number | null }
  | { kind: 'count'; says: number | null; half: number | null }
  | { kind: 'setAside'; n: number }
  | { kind: 'bindOff'; n: number }
  | { kind: 'workEven' }
  | { kind: 'note' }
  | { kind: 'sizes' }
  | { kind: 'chart' }
  | { kind: 'unclear' }
  | { kind: 'notNotation' };

export type ListLengthIssue = { found: number; sizes: number };

export function sizesOf(reading: Reading): number {
  const first = reading[0];
  return first?.kind === 'Sizes' ? first.n : 1;
}

const lengthOf = (p: PerSize): number => (p.kind === 'sizes' ? p.values.length : 1);

const stopLists = (stop: Stop): PerSize[] =>
  stop.kind === 'last' ? [stop.n] : stop.kind === 'marker' && stop.before ? [stop.before] : [];

function elementLists(e: Element): PerSize[] {
  switch (e.kind) {
    case 'stitch':
    case 'bound':
      return [e.n];
    case 'group':
      return [...e.body.flatMap(elementLists), e.times];
    case 'stretch':
      return stopLists(e.stop);
    case 'groupTo':
      return [...e.body.flatMap(elementLists), ...stopLists(e.stop)];
    default:
      return [];
  }
}

const bodyLists = (body: Body): PerSize[] => (body.kind === 'elements' ? body.elements.flatMap(elementLists) : []);
const startLists = (start: Start): PerSize[] => (start.kind === 'sum' ? start.parts : []);
const optional = (p: PerSize | undefined): PerSize[] => (p ? [p] : []);

function lineLists(line: Line): PerSize[] {
  switch (line.kind) {
    case 'CastOn':
    case 'Count':
    case 'CountEachSide':
    case 'SetAside':
    case 'BindOffRemaining':
      return [line.n];
    case 'PickUp':
    case 'StartWith':
      return [...startLists(line.start), ...optional(line.stated)];
    case 'StitchPattern':
      return [line.n, ...optional(line.plus)];
    case 'Row':
    case 'Rows':
    case 'NextRow':
      return [...bodyLists(line.body), ...optional(line.stated)];
    case 'NextRowX':
      return [line.times, ...bodyLists(line.body), ...optional(line.stated)];
    case 'RepeatLastLines':
      return [line.lines, line.more, ...optional(line.stated)];
    default:
      return [];
  }
}

export function listLengthIssue(line: Line, n: number): ListLengthIssue | null {
  const wrong = lineLists(line).find((p) => lengthOf(p) !== 1 && lengthOf(p) !== n);
  return wrong ? { found: lengthOf(wrong), sizes: n } : null;
}

const valueOf = (p: PerSize, i: number): number | null => {
  const v = p.kind === 'single' ? p.value : p.kind === 'sizes' ? p.values[i - 1] : '-';
  return v === undefined || v === '-' ? null : v;
};

const amount = (p: PerSize, i: number): number => valueOf(p, i) ?? 0;
const stated = (p: PerSize | undefined, i: number): number | null => (p ? valueOf(p, i) : null);

const holds = (only: OnlyEntry[], i: number): boolean =>
  only.some((e) => (typeof e === 'number' ? e === i : e.from <= i && i <= e.to));

function projectStop(stop: Stop, i: number): SizeStop {
  switch (stop.kind) {
    case 'end':
      return { kind: 'end' };
    case 'last':
      return { kind: 'last', n: amount(stop.n, i) };
    case 'marker':
      return { kind: 'marker', before: stop.before ? amount(stop.before, i) : 0 };
  }
}

function projectElement(e: Element, i: number): SizeElement {
  switch (e.kind) {
    case 'stitch':
      return { kind: 'stitch', n: amount(e.n, i) };
    case 'cable':
      return { kind: 'cable', n: e.n };
    case 'op':
      return { kind: 'op', name: e.name };
    case 'bound':
      return { kind: 'bound', name: e.name, n: amount(e.n, i) };
    case 'group':
      return { kind: 'group', body: e.body.map((x) => projectElement(x, i)), times: amount(e.times, i) };
    case 'stretch':
      return { kind: 'stretch', stop: projectStop(e.stop, i) };
    case 'groupTo':
      return { kind: 'groupTo', body: e.body.map((x) => projectElement(x, i)), stop: projectStop(e.stop, i) };
    case 'unknown':
      return { kind: 'unknown', text: e.text };
  }
}

const projectBody = (body: Body, i: number): SizeBody =>
  body.kind === 'elements'
    ? { kind: 'elements', elements: body.elements.map((e) => projectElement(e, i)) }
    : { kind: 'rowRef', from: body.from, to: body.to ?? body.from };

const startCount = (start: Start, i: number): number | null =>
  start.kind === 'sum' ? start.parts.reduce((sum, p) => sum + amount(p, i), 0) : null;

const nothingIfZero = (n: number | null): number | null => (n === 0 ? null : n);

const range = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, k) => from + k);

const startsPiece = (line: Line): boolean =>
  line.kind === 'CastOn' || line.kind === 'PickUp' || line.kind === 'StartWith' || line.kind === 'StitchPattern';

type RowLine = { body: Body; stated?: PerSize };

const projectRow = (line: RowLine, numbers: number[], times: number, i: number): Extract<SizeLine, { kind: 'row' }> => ({
  kind: 'row',
  numbers,
  times,
  body: projectBody(line.body, i),
  stated: stated(line.stated, i),
});

export function projectLine(line: Line, i: number, issue: ListLengthIssue | null): SizeLine {
  if (line.only && !holds(line.only, i)) return { kind: 'skipped' };
  if (issue) return { kind: 'mismatch', found: issue.found, sizes: issue.sizes, starts: startsPiece(line) };
  switch (line.kind) {
    case 'Sizes':
      return { kind: 'sizes' };
    case 'Note':
      return { kind: 'note' };
    case 'CastOn':
      return { kind: 'start', count: amount(line.n, i), stated: null };
    case 'PickUp':
    case 'StartWith':
      return { kind: 'start', count: startCount(line.start, i), stated: stated(line.stated, i) };
    case 'StitchPattern':
      return { kind: 'start', count: amount(line.n, i) + (line.plus ? amount(line.plus, i) : 0), stated: null };
    case 'Row':
      return projectRow(line, [line.number], 1, i);
    case 'Rows': {
      const numbers = range(line.from, line.to);
      const row = projectRow(line, numbers, numbers.length, i);
      return line.from > line.to ? { ...row, backwards: { from: line.from, to: line.to } } : row;
    }
    case 'NextRow':
      return projectRow(line, [], 1, i);
    case 'NextRowX':
      return projectRow(line, [], amount(line.times, i), i);
    case 'RepeatLastLines': {
      const [lines, more] = [amount(line.lines, i), amount(line.more, i)];
      return { kind: 'repeat', lines, more, stated: stated(line.stated, i) };
    }
    case 'WorkEven':
      return { kind: 'workEven' };
    case 'Count':
      return { kind: 'count', says: nothingIfZero(valueOf(line.n, i)), half: null };
    case 'CountEachSide': {
      const half = nothingIfZero(valueOf(line.n, i));
      return { kind: 'count', says: half === null ? null : 2 * half, half };
    }
    case 'SetAside':
      return { kind: 'setAside', n: amount(line.n, i) };
    case 'BindOffRemaining':
      return { kind: 'bindOff', n: amount(line.n, i) };
    case 'Chart':
      return { kind: 'chart' };
    case 'Unclear':
      return { kind: 'unclear' };
    case 'NotNotation':
      return { kind: 'notNotation' };
  }
}
