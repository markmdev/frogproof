import type {
  Body, Element, Line, OnlyEntry, OpName, PerSize, Prefixes, Reading, Source, Start, Stop, Unit, Value,
} from './types.ts';

type WithoutPrefixes<T> = T extends unknown ? Omit<T, keyof Prefixes> : never;
type Instruction = WithoutPrefixes<Line>;

const NUM = String.raw`(?:\d+|-)(?:\((?:\d+|-)(?:,(?:\d+|-))*\))?`;
const MARKER = String.raw`(?:marker|center st|center stitch)`;
const OPS: readonly OpName[] = [
  'k2tog', 'p2tog', 'ssk', 'ssp', 'dec', 'k3tog', 'p3tog', 'sk2p', 'sssk', 'yo', 'm1l', 'm1r', 'm1p', 'm1', 'kfb', 'pfb',
];

const whole = (pattern: string): RegExp => new RegExp(`^${pattern}$`, 'i');

function squeeze(text: string): string {
  return text.trim().replace(/\s+/g, ' ').replace(/ ?([,()|:+\-]) ?/g, '$1');
}

export function parseReading(text: string): Reading {
  return text
    .split('\n')
    .map((line) => line.replace(/\r$/, ''))
    .filter((line) => line.trim() !== '')
    .map(parseLine);
}

export function parseLine(text: string): Line {
  const { prefixes, rest } = parsePrefixes(text);
  const instruction = rest.trim();
  return { ...prefixes, ...(parseInstruction(instruction) ?? { kind: 'NotNotation', text: instruction }) };
}

function parsePrefixes(text: string): { prefixes: Prefixes; rest: string } {
  const prefixes: Prefixes = {};
  let rest = text;
  const source = /^\s*(\d+)\s*(?:-\s*(\d+)\s*)?\|/.exec(rest);
  if (source) {
    prefixes.source = toSource(source[1], source[2]);
    rest = rest.slice(source[0].length);
  }
  const entry = String.raw`\d+(?:\s*-\s*\d+)?`;
  const only = new RegExp(String.raw`^\s*sizes?\s+(${entry}(?:(?:\s*,\s*|\s+and\s+)${entry})*)\s+only\s*:`, 'i').exec(rest);
  if (only) {
    prefixes.only = only[1].split(/\s*,\s*|\s+and\s+/i).map(toOnlyEntry);
    rest = rest.slice(only[0].length);
  }
  return { prefixes, rest };
}

function toSource(from: string, to: string | undefined): Source {
  return to === undefined ? { from: Number(from) } : { from: Number(from), to: Number(to) };
}

function toOnlyEntry(text: string): OnlyEntry {
  const [from, to] = text.split(/\s*-\s*/);
  return to === undefined ? Number(from) : { from: Number(from), to: Number(to) };
}

function parseInstruction(rest: string): Instruction | null {
  return parseWords(rest) ?? parseFixedLine(squeeze(rest)) ?? parseStatedLine(rest) ?? parseRowLine(rest);
}

function parseWords(rest: string): Instruction | null {
  const match = /^(note|work\s+even|chart|unclear)\s*:(.*)$/is.exec(rest);
  if (!match) return null;
  const words = match[2].trim();
  const keyword = match[1].toLowerCase().replace(/\s+/g, ' ');
  if (keyword === 'note') return { kind: 'Note', words };
  if (keyword === 'work even') return { kind: 'WorkEven', words };
  if (keyword === 'chart') return { kind: 'Chart', words };
  return { kind: 'Unclear', words };
}

function parseFixedLine(s: string): Instruction | null {
  const sizes = /^sizes:(\d+)$/i.exec(s);
  if (sizes) return { kind: 'Sizes', n: Number(sizes[1]) };
  const castOn = whole(`cast on ?(${NUM}) ?stitches`).exec(s);
  if (castOn) return { kind: 'CastOn', n: parseNum(castOn[1])! };
  const over = whole(`stitch pattern over ?(${NUM}) ?stitches`).exec(s);
  if (over) return { kind: 'StitchPattern', multiple: false, n: parseNum(over[1])! };
  const multiple = whole(`stitch pattern over a multiple of ?(${NUM})(?:\\+(${NUM}))? ?stitches`).exec(s);
  if (multiple) {
    const n = parseNum(multiple[1])!;
    return multiple[2] === undefined
      ? { kind: 'StitchPattern', multiple: true, n }
      : { kind: 'StitchPattern', multiple: true, n, plus: parseNum(multiple[2])! };
  }
  const eachSide = whole(`count:(${NUM}) ?sts? each side`).exec(s);
  if (eachSide) return { kind: 'CountEachSide', n: parseNum(eachSide[1])! };
  const count = whole(`count:(${NUM}) ?sts?`).exec(s);
  if (count) return { kind: 'Count', n: parseNum(count[1])! };
  const setAside = whole(`set aside ?(${NUM}) ?stitches`).exec(s);
  if (setAside) return { kind: 'SetAside', n: parseNum(setAside[1])! };
  const bindOff = whole(`bind off the remaining ?(${NUM}) ?stitches`).exec(s);
  if (bindOff) return { kind: 'BindOffRemaining', n: parseNum(bindOff[1])! };
  return null;
}

function parseStatedLine(rest: string): Instruction | null {
  const { before, stated } = splitStated(rest);
  const s = squeeze(before);
  const withStated = <T extends object>(line: T): T & { stated?: PerSize } =>
    stated === undefined ? line : { ...line, stated };
  const start = /^(pick up|start with) ?(.+?) ?stitches$/i.exec(s);
  if (start) {
    const parsed = parseStart(start[2]);
    if (!parsed) return null;
    return withStated({ kind: start[1].toLowerCase() === 'pick up' ? 'PickUp' : 'StartWith', start: parsed } as const);
  }
  const repeat = whole(`repeat the last ?(${NUM}) ?lines? ?(${NUM}) ?more times?`).exec(s);
  if (repeat) {
    return withStated({ kind: 'RepeatLastLines', lines: parseNum(repeat[1])!, more: parseNum(repeat[2])! } as const);
  }
  return null;
}

function parseStart(text: string): Start | null {
  if (/^unknown$/i.test(text)) return { kind: 'unknown' };
  const parts = text.split('+').map(parseNum);
  return parts.every((part) => part !== null) ? { kind: 'sum', parts: parts as PerSize[] } : null;
}

function parseRowLine(rest: string): Instruction | null {
  const colon = rest.indexOf(':');
  if (colon < 0) return null;
  const head = squeeze(rest.slice(0, colon));
  const { before, stated } = splitStated(rest.slice(colon + 1));
  const body = parseBody(before);
  if (!body) return null;
  const tail = stated === undefined ? { body } : { body, stated };
  const one = /^(row|round) (\d+)$/i.exec(head);
  if (one) return { kind: 'Row', unit: toUnit(one[1]), number: Number(one[2]), ...tail };
  const range = /^(rows|rounds) (\d+)-(\d+)$/i.exec(head);
  if (range) return { kind: 'Rows', unit: toUnit(range[1]), from: Number(range[2]), to: Number(range[3]), ...tail };
  const next = /^next (row|round)$/i.exec(head);
  if (next) return { kind: 'NextRow', unit: toUnit(next[1]), ...tail };
  const times = whole(`next (row|round) ?x ?(${NUM})`).exec(head);
  if (times) return { kind: 'NextRowX', unit: toUnit(times[1]), times: parseNum(times[2])!, ...tail };
  return null;
}

function toUnit(word: string): Unit {
  return word.toLowerCase().startsWith('round') ? 'round' : 'row';
}

function splitStated(text: string): { before: string; stated?: PerSize } {
  const trimmed = text.trim();
  if (!trimmed.endsWith(')')) return { before: trimmed };
  const open = matchingOpen(trimmed, trimmed.length - 1);
  if (open < 0) return { before: trimmed };
  const count = whole(`(${NUM}) ?sts?`).exec(squeeze(trimmed.slice(open + 1, -1)));
  if (!count) return { before: trimmed };
  return { before: trimmed.slice(0, open).trim(), stated: parseNum(count[1])! };
}

function matchingOpen(text: string, close: number): number {
  let depth = 0;
  for (let i = close; i >= 0; i--) {
    if (text[i] === ')') depth++;
    if (text[i] === '(') depth--;
    if (depth === 0) return i;
  }
  return -1;
}

function matchingClose(text: string, open: number): number {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === '(') depth++;
    if (text[i] === ')') depth--;
    if (depth === 0) return i;
  }
  return -1;
}

function parseNum(text: string): PerSize | null {
  const match = /^(\d+|-)(?:\(((?:\d+|-)(?:,(?:\d+|-))*)\))?$/.exec(squeeze(text));
  if (!match) return null;
  if (match[2] === undefined) return match[1] === '-' ? { kind: 'dash' } : { kind: 'single', value: Number(match[1]) };
  return { kind: 'sizes', values: [match[1], ...match[2].split(',')].map(toValue) };
}

function toValue(text: string): Value {
  return text === '-' ? '-' : Number(text);
}

function parseBody(text: string): Body | null {
  const s = squeeze(text);
  const one = /^repeat (row|round) (\d+)$/i.exec(s);
  if (one) return { kind: 'rowRef', unit: toUnit(one[1]), from: Number(one[2]) };
  const range = /^repeat (rows|rounds) (\d+)-(\d+)$/i.exec(s);
  if (range) return { kind: 'rowRef', unit: toUnit(range[1]), from: Number(range[2]), to: Number(range[3]) };
  const elements = parseElements(text);
  return elements ? { kind: 'elements', elements } : null;
}

function parseElements(text: string): Element[] | null {
  if (text.trim() === '') return null;
  return splitTopLevel(text).map((part) => parseElement(part.trim()));
}

function splitTopLevel(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(') depth++;
    if (text[i] === ')') depth--;
    if (text[i] === ',' && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts;
}

function parseElement(part: string): Element {
  return parseSimple(squeeze(part)) ?? parseGroup(part) ?? { kind: 'unknown', text: part };
}

function parseSimple(s: string): Element | null {
  const lower = s.toLowerCase();
  const op = OPS.find((name) => name === lower);
  if (op) return { kind: 'op', name: op };
  const cable = /^c(\d+)(f|b)$/i.exec(s);
  if (cable) return { kind: 'cable', n: Number(cable[1]), cross: cable[2].toLowerCase() as 'f' | 'b' };
  const bound = whole(`(bo|co|hold) ?(${NUM})`).exec(s);
  if (bound) return { kind: 'bound', name: bound[1].toLowerCase() as 'bo' | 'co' | 'hold', n: parseNum(bound[2])! };
  const stretch = /^(k|p) (to\b.*)$/i.exec(s);
  if (stretch) {
    const stop = parseStop(stretch[2]);
    if (stop) return { kind: 'stretch', name: stretch[1].toLowerCase() as 'k' | 'p', stop };
  }
  const stitch = whole(`(k|p|sl) ?(${NUM})?`).exec(s);
  if (stitch) {
    const n = stitch[2] === undefined ? { kind: 'single', value: 1 } as const : parseNum(stitch[2])!;
    return { kind: 'stitch', name: stitch[1].toLowerCase() as 'k' | 'p' | 'sl', n };
  }
  return null;
}

function parseGroup(part: string): Element | null {
  if (!part.startsWith('(')) return null;
  const close = matchingClose(part, 0);
  if (close < 0) return null;
  const body = parseElements(part.slice(1, close));
  if (!body) return null;
  const tail = squeeze(part.slice(close + 1));
  const times = whole(`x ?(${NUM})`).exec(tail);
  if (times) return { kind: 'group', body, times: parseNum(times[1])! };
  const stop = parseStop(tail);
  return stop ? { kind: 'groupTo', body, stop } : null;
}

function parseStop(s: string): Stop | null {
  if (/^to end$/i.test(s)) return { kind: 'end' };
  if (/^to last st$/i.test(s)) return { kind: 'last', n: { kind: 'single', value: 1 } };
  const last = whole(`to last ?(${NUM}) ?sts?`).exec(s);
  if (last) return { kind: 'last', n: parseNum(last[1])! };
  if (whole(`to ${MARKER}`).test(s)) return { kind: 'marker' };
  const before = whole(`to ?(${NUM}) ?sts? before ${MARKER}`).exec(s);
  if (before) return { kind: 'marker', before: parseNum(before[1])! };
  return null;
}
