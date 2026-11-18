import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { parseLine, parseReading } from '../src/notation/parse.ts';
import { printReading } from '../src/notation/print.ts';
import type {
  Body, Element, Line, OnlyEntry, OpName, PerSize, Prefixes, Reading, Source, Start, Stop, Unit, Value,
} from '../src/notation/types.ts';

// Feature: counter, Property 4: The parser is total
// **Validates: Requirements 2.1, 2.4**

const pieces = fc.oneof(
  fc.constantFrom(
    'Sizes', 'Size', 'only', ':', '|', '(', ')', ',', '-', '+', 'x', ' ', '  ', '\t', '\r', 'and', 'Row', 'Rows',
    'Round', 'Next row', 'Cast on', 'Pick up', 'Start with', 'unknown', 'stitches', 'sts', 'st', 'Count', 'each side',
    'Repeat the last', 'lines', 'more times', 'Note', 'Chart', 'Unclear', 'Work even', 'Set aside', 'Bind off the remaining',
    'Stitch pattern over', 'a multiple of', 'k', 'p', 'sl', 'k2tog', 'yo', 'c4f', 'bo', 'hold', 'to end', 'to last',
    'to marker', 'before', 'repeat rows', '1', '2', '12', '0', '-',
  ),
  fc.string({ unit: 'grapheme', maxLength: 3 }),
);
const lineText = fc.array(pieces, { maxLength: 12 }).map((parts) => parts.join(''));
const blank = fc.constantFrom('', ' ', '\t', '  \t ', '\r', ' \r');

const nonBlankLines = (text: string): string[] =>
  text.split('\n').map((line) => line.replace(/\r$/, '')).filter((line) => line.trim() !== '');

test('Property 4: any text parses without throwing, one line per non-blank line, in order', () => {
  const text = fc.oneof(
    fc.string({ unit: 'binary' }),
    fc.array(lineText, { maxLength: 15 }).map((lines) => lines.join('\n')),
  );
  fc.assert(
    fc.property(text, (t) => {
      const reading = parseReading(t);
      const lines = nonBlankLines(t);
      assert.equal(reading.length, lines.length);
      reading.forEach((line, i) => assert.deepEqual(line, parseLine(lines[i])));
    }),
    { numRuns: 300 },
  );
});

test('Property 4: blank lines inserted anywhere give an equal reading', () => {
  const withBlanks = fc.array(fc.tuple(lineText, fc.array(blank, { maxLength: 3 })), { maxLength: 15 });
  fc.assert(
    fc.property(fc.array(blank, { maxLength: 3 }), withBlanks, (leading, entries) => {
      const plain = entries.map(([line]) => line).join('\n');
      const spaced = [...leading, ...entries.flatMap(([line, blanks]) => [line, ...blanks])].join('\n');
      assert.deepEqual(parseReading(spaced), parseReading(plain));
    }),
    { numRuns: 300 },
  );
});

const KEYWORD_START =
  /^\s*(?:\d|sizes?|note|cast|pick|start|stitch|rows?|rounds?|next|repeat|work|count|set|bind|chart|unclear)/i;

test('Property 4: a line that does not begin with a keyword is NotNotation carrying its text', () => {
  const notKeyword = lineText.filter((line) => line.trim() !== '' && !line.includes('\n') && !KEYWORD_START.test(line));
  fc.assert(
    fc.property(notKeyword, (line) => {
      const expected = { kind: 'NotNotation', text: line.trim() };
      assert.deepEqual(parseLine(line), expected);
      assert.deepEqual(parseReading(line), [expected]);
    }),
    { numRuns: 300 },
  );
});

// The typed-reading arbitrary: canonical values only, so that print then parse can give them back exactly.
// With `words: false` it builds no free words (Note, Work even, Chart and Unclear lines have none), no unknown
// elements and no NotNotation lines.

type ReadingOptions = { words: boolean };

const optional = <K extends string, T>(key: K, arb: fc.Arbitrary<T>): fc.Arbitrary<{ [P in K]?: T }> =>
  fc.option(arb, { nil: undefined }).map((value) => (value === undefined ? {} : { [key]: value }) as { [P in K]?: T });

const int = fc.nat({ max: 200 });
const range = fc.tuple(fc.nat({ max: 100 }), fc.integer({ min: 1, max: 100 }))
  .map(([from, gap]) => ({ from, to: from + gap }));

const value: fc.Arbitrary<Value> = fc.oneof(int, fc.constant('-' as const));
const perSize: fc.Arbitrary<PerSize> = fc.oneof(
  int.map((v): PerSize => ({ kind: 'single', value: v })),
  fc.constant<PerSize>({ kind: 'dash' }),
  fc.array(value, { minLength: 2, maxLength: 5 }).map((values): PerSize => ({ kind: 'sizes', values })),
);

const word = fc.stringMatching(/^[a-z0-9]{1,8}$/);
const freeWords = (options: ReadingOptions): fc.Arbitrary<string> =>
  options.words ? fc.array(word, { maxLength: 5 }).map((ws) => ws.join(' ')) : fc.constant('');
const withWords = (lead: fc.Arbitrary<string>): fc.Arbitrary<string> =>
  fc.tuple(lead, fc.array(word, { maxLength: 3 })).map(([first, rest]) => [first, ...rest].join(' '));
const unknownText = withWords(fc.constantFrom('w&t', 'k1 tbl', 'sl1 wyif', 'nupp', 'mb', 'bobble', 'drop 1'));
const notNotationText = withWords(fc.constantFrom('purl', 'knit', 'weave', 'block', 'wrap and turn', 'join'));

const source: fc.Arbitrary<Source> = fc.oneof(
  int.map((from): Source => ({ from })),
  range,
);
const onlyEntry: fc.Arbitrary<OnlyEntry> = fc.oneof(fc.integer({ min: 1, max: 12 }), range);
const prefixes: fc.Arbitrary<Prefixes> = fc
  .tuple(optional('source', source), optional('only', fc.array(onlyEntry, { minLength: 1, maxLength: 4 })))
  .map(([s, o]) => ({ ...s, ...o }));

const unit: fc.Arbitrary<Unit> = fc.constantFrom('row', 'round');
const stop: fc.Arbitrary<Stop> = fc.oneof(
  fc.constant<Stop>({ kind: 'end' }),
  perSize.map((n): Stop => ({ kind: 'last', n })),
  fc.constant<Stop>({ kind: 'marker' }),
  perSize.map((before): Stop => ({ kind: 'marker', before })),
);
const opName = fc.constantFrom<OpName>(
  'k2tog', 'p2tog', 'ssk', 'ssp', 'dec', 'k3tog', 'p3tog', 'sk2p', 'sssk', 'yo', 'm1', 'm1l', 'm1r', 'm1p', 'kfb', 'pfb',
);

const element = (options: ReadingOptions, depth: number): fc.Arbitrary<Element> => {
  const leaves: fc.Arbitrary<Element>[] = [
    fc.tuple(fc.constantFrom('k', 'p', 'sl'), perSize).map(([name, n]): Element => ({ kind: 'stitch', name, n })),
    fc.tuple(int, fc.constantFrom('f', 'b')).map(([n, cross]): Element => ({ kind: 'cable', n, cross })),
    opName.map((name): Element => ({ kind: 'op', name })),
    fc.tuple(fc.constantFrom('bo', 'co', 'hold'), perSize).map(([name, n]): Element => ({ kind: 'bound', name, n })),
    fc.tuple(fc.constantFrom('k', 'p'), stop).map(([name, s]): Element => ({ kind: 'stretch', name, stop: s })),
  ];
  if (options.words) leaves.push(unknownText.map((text): Element => ({ kind: 'unknown', text })));
  if (depth === 0) return fc.oneof(...leaves);
  const inner = elements(options, depth - 1);
  return fc.oneof(
    ...leaves,
    fc.tuple(inner, perSize).map(([body, times]): Element => ({ kind: 'group', body, times })),
    fc.tuple(inner, stop).map(([body, s]): Element => ({ kind: 'groupTo', body, stop: s })),
  );
};
const elements = (options: ReadingOptions, depth: number): fc.Arbitrary<Element[]> =>
  fc.array(element(options, depth), { minLength: 1, maxLength: 4 });

const body = (options: ReadingOptions): fc.Arbitrary<Body> => fc.oneof(
  elements(options, 2).map((es): Body => ({ kind: 'elements', elements: es })),
  fc.tuple(unit, fc.nat({ max: 100 })).map(([u, from]): Body => ({ kind: 'rowRef', unit: u, from })),
  fc.tuple(unit, range).map(([u, r]): Body => ({ kind: 'rowRef', unit: u, ...r })),
);

const start: fc.Arbitrary<Start> = fc.oneof(
  fc.array(perSize, { minLength: 1, maxLength: 3 }).map((parts): Start => ({ kind: 'sum', parts })),
  fc.constant<Start>({ kind: 'unknown' }),
);
const stated = optional('stated', perSize);

type WithoutPrefixes<T> = T extends unknown ? Omit<T, keyof Prefixes> : never;
type Instruction = WithoutPrefixes<Line>;

const instruction = (options: ReadingOptions): fc.Arbitrary<Instruction> => {
  const b = body(options);
  const words = freeWords(options);
  const kinds: fc.Arbitrary<Instruction>[] = [
    int.map((n): Instruction => ({ kind: 'Sizes', n })),
    words.map((w): Instruction => ({ kind: 'Note', words: w })),
    perSize.map((n): Instruction => ({ kind: 'CastOn', n })),
    fc.tuple(start, stated).map(([s, st]): Instruction => ({ kind: 'PickUp', start: s, ...st })),
    fc.tuple(start, stated).map(([s, st]): Instruction => ({ kind: 'StartWith', start: s, ...st })),
    perSize.map((n): Instruction => ({ kind: 'StitchPattern', multiple: false, n })),
    fc.tuple(perSize, optional('plus', perSize))
      .map(([n, plus]): Instruction => ({ kind: 'StitchPattern', multiple: true, n, ...plus })),
    fc.tuple(unit, int, b, stated)
      .map(([u, number, bd, st]): Instruction => ({ kind: 'Row', unit: u, number, body: bd, ...st })),
    fc.tuple(unit, range, b, stated)
      .map(([u, r, bd, st]): Instruction => ({ kind: 'Rows', unit: u, ...r, body: bd, ...st })),
    fc.tuple(unit, b, stated).map(([u, bd, st]): Instruction => ({ kind: 'NextRow', unit: u, body: bd, ...st })),
    fc.tuple(unit, perSize, b, stated)
      .map(([u, times, bd, st]): Instruction => ({ kind: 'NextRowX', unit: u, times, body: bd, ...st })),
    fc.tuple(perSize, perSize, stated)
      .map(([lines, more, st]): Instruction => ({ kind: 'RepeatLastLines', lines, more, ...st })),
    words.map((w): Instruction => ({ kind: 'WorkEven', words: w })),
    perSize.map((n): Instruction => ({ kind: 'Count', n })),
    perSize.map((n): Instruction => ({ kind: 'CountEachSide', n })),
    perSize.map((n): Instruction => ({ kind: 'SetAside', n })),
    perSize.map((n): Instruction => ({ kind: 'BindOffRemaining', n })),
    words.map((w): Instruction => ({ kind: 'Chart', words: w })),
    words.map((w): Instruction => ({ kind: 'Unclear', words: w })),
  ];
  if (options.words) kinds.push(notNotationText.map((text): Instruction => ({ kind: 'NotNotation', text })));
  return fc.oneof(...kinds);
};

const typedReading = (options: ReadingOptions): fc.Arbitrary<Reading> =>
  fc.array(
    fc.tuple(prefixes, instruction(options)).map(([p, i]) => ({ ...p, ...i }) as Line),
    { maxLength: 12 },
  );

// Feature: counter, Property 1: Print then parse is the identity
// **Validates: Requirements 1.2, 1.3, 1.5, 1.6, 2.2, 2.3, 2.5, 2.6, 2.7, 3.1, 3.3, 3.4, 4.1, 4.2, 4.3, 22.1**

test('Property 1: print then parse gives back the same reading', () => {
  fc.assert(
    fc.property(typedReading({ words: true }), (reading) => {
      const parsed = parseReading(printReading(reading));
      parsed.forEach((line, i) => {
        if (line.kind === 'NotNotation') assert.equal(reading[i]?.kind, 'NotNotation', `line ${i + 1} became NotNotation`);
      });
      assert.deepEqual(parsed, reading);
    }),
    { numRuns: 300 },
  );
});

// Feature: counter, Property 5: Case and spacing around punctuation do not matter
// **Validates: Requirements 2.8, 2.9**

const PUNCTUATION = /( *[,()|:+-] *)/;

const respace = (line: string, spaces: string[]): string =>
  line.split(PUNCTUATION).map((part, i) => {
    if (i % 2 === 0) return part;
    return spaces[i - 1] + part.trim() + spaces[i];
  }).join('');

const recase = (text: string, upper: boolean[]): string =>
  [...text].map((c, i) => (upper[i] ? c.toUpperCase() : c.toLowerCase())).join('');

const respelled = typedReading({ words: false }).chain((reading) => {
  const lines = printReading(reading).split('\n');
  const spacing = fc.constantFrom('', ' ', '  ');
  const perLine = lines.map((line) =>
    fc.array(spacing, { minLength: line.split(PUNCTUATION).length, maxLength: line.split(PUNCTUATION).length }));
  const text = lines.join('\n');
  return fc
    .tuple(fc.tuple(...perLine), fc.array(fc.boolean(), { minLength: text.length, maxLength: text.length }))
    .map(([spaces, upper]) => ({
      reading,
      text: recase(lines.map((line, i) => respace(line, spaces[i])).join('\n'), upper),
    }));
});

test('Property 5: changing letter case and spaces next to punctuation gives the same reading', () => {
  fc.assert(
    fc.property(respelled, ({ reading, text }) => {
      assert.deepEqual(parseReading(text), reading);
    }),
    { numRuns: 300 },
  );
});
