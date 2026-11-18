import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseLine, parseReading } from '../src/notation/parse.ts';
import { printLine, printReading } from '../src/notation/print.ts';
import type { Body, Element, Line, PerSize, Stop } from '../src/notation/types.ts';

const one = (value: number): PerSize => ({ kind: 'single', value });
const sizes = (...values: (number | '-')[]): PerSize => ({ kind: 'sizes', values });
const dash: PerSize = { kind: 'dash' };

const elements = (body: string): Element[] => {
  const line = parseLine(`Next row: ${body}`);
  assert.equal(line.kind, 'NextRow');
  if (line.kind !== 'NextRow' || line.body.kind !== 'elements') throw new Error('not an element body');
  return line.body.elements;
};

test('parseReading drops blank lines, strips \\r and keeps the order', () => {
  const reading = parseReading('Sizes: 2\r\n\n   \nNote: Back\r\n\t\nCast on 80 (88) stitches\n');
  assert.deepEqual(reading, [
    { kind: 'Sizes', n: 2 },
    { kind: 'Note', words: 'Back' },
    { kind: 'CastOn', n: sizes(80, 88) },
  ]);
});

test('parseReading of empty text is an empty reading', () => {
  assert.deepEqual(parseReading(''), []);
  assert.deepEqual(parseReading('\n \r\n'), []);
});

test('source and only prefixes', () => {
  assert.deepEqual(parseLine('12| Cast on 80 stitches'), { source: { from: 12 }, kind: 'CastOn', n: one(80) });
  assert.deepEqual(parseLine('12-14|Cast on 80 stitches'), {
    source: { from: 12, to: 14 }, kind: 'CastOn', n: one(80),
  });
  assert.deepEqual(parseLine('Size 2 only: Next row: k to end').only, [2]);
  assert.deepEqual(parseLine('Sizes 1 only: Next row: k to end').only, [1]);
  assert.deepEqual(parseLine('Sizes 1 and 3 only: Next row: k to end').only, [1, 3]);
  assert.deepEqual(parseLine('Sizes 1-4, 9 only: Next row: k to end').only, [{ from: 1, to: 4 }, 9]);
  const both = parseLine('3 | sizes 2 - 3 only : Next row: k to end');
  assert.deepEqual(both.source, { from: 3 });
  assert.deepEqual(both.only, [{ from: 2, to: 3 }]);
  assert.equal(both.kind, 'NextRow');
});

test('per-size numbers: single, list, dash, dash inside a list', () => {
  assert.deepEqual(parseLine('Cast on 80 stitches'), { kind: 'CastOn', n: one(80) });
  assert.deepEqual(parseLine('Cast on 80 (88, 96) stitches'), { kind: 'CastOn', n: sizes(80, 88, 96) });
  assert.deepEqual(parseLine('Cast on - stitches'), { kind: 'CastOn', n: dash });
  assert.deepEqual(parseLine('Cast on - (88, -, 96) stitches'), { kind: 'CastOn', n: sizes('-', 88, '-', 96) });
});

test('every line kind', () => {
  const cases: [string, Line][] = [
    ['Sizes: 7', { kind: 'Sizes', n: 7 }],
    ['Note:   Shape the  Neck  ', { kind: 'Note', words: 'Shape the  Neck' }],
    ['Cast on 66 (72) stitches', { kind: 'CastOn', n: sizes(66, 72) }],
    ['Pick up 80 stitches', { kind: 'PickUp', start: { kind: 'sum', parts: [one(80)] } }],
    ['Pick up unknown stitches (24 sts)', { kind: 'PickUp', start: { kind: 'unknown' }, stated: one(24) }],
    ['Start with 6 + 16 (16, 18) + 30 stitches', {
      kind: 'StartWith', start: { kind: 'sum', parts: [one(6), sizes(16, 16, 18), one(30)] },
    }],
    ['Start with unknown stitches', { kind: 'StartWith', start: { kind: 'unknown' } }],
    ['Stitch pattern over 12 stitches', { kind: 'StitchPattern', multiple: false, n: one(12) }],
    ['Stitch pattern over a multiple of 4 stitches', { kind: 'StitchPattern', multiple: true, n: one(4) }],
    ['Stitch pattern over a multiple of 2 + 1 stitches', {
      kind: 'StitchPattern', multiple: true, n: one(2), plus: one(1),
    }],
    ['Row 5: k to end', { kind: 'Row', unit: 'row', number: 5, body: { kind: 'elements', elements: [
      { kind: 'stretch', name: 'k', stop: { kind: 'end' } },
    ] } }],
    ['Round 2: p2 (4 sts)', { kind: 'Row', unit: 'round', number: 2, body: { kind: 'elements', elements: [
      { kind: 'stitch', name: 'p', n: one(2) },
    ] }, stated: one(4) }],
    ['Rows 4-7: k4', { kind: 'Rows', unit: 'row', from: 4, to: 7, body: { kind: 'elements', elements: [
      { kind: 'stitch', name: 'k', n: one(4) },
    ] } }],
    ['Rounds 6 - 9: k4', { kind: 'Rows', unit: 'round', from: 6, to: 9, body: { kind: 'elements', elements: [
      { kind: 'stitch', name: 'k', n: one(4) },
    ] } }],
    ['Next round: k4', { kind: 'NextRow', unit: 'round', body: { kind: 'elements', elements: [
      { kind: 'stitch', name: 'k', n: one(4) },
    ] } }],
    ['Next row x2 (4, -): dec, k to end (24 (26, 28) sts)', {
      kind: 'NextRowX', unit: 'row', times: sizes(2, 4, '-'), body: { kind: 'elements', elements: [
        { kind: 'op', name: 'dec' }, { kind: 'stretch', name: 'k', stop: { kind: 'end' } },
      ] }, stated: sizes(24, 26, 28),
    }],
    ['Repeat the last 2 lines 5 (5, 3) more times (38 sts)', {
      kind: 'RepeatLastLines', lines: one(2), more: sizes(5, 5, 3), stated: one(38),
    }],
    ['Repeat the last 1 line 1 more time', { kind: 'RepeatLastLines', lines: one(1), more: one(1) }],
    ['Work even: Work 5 (6) inches …', { kind: 'WorkEven', words: 'Work 5 (6) inches …' }],
    ['Count: 200 sts', { kind: 'Count', n: one(200) }],
    ['Count: 1 st', { kind: 'Count', n: one(1) }],
    ['Count: 11 (12) sts each side', { kind: 'CountEachSide', n: sizes(11, 12) }],
    ['Set aside 27 (29) stitches', { kind: 'SetAside', n: sizes(27, 29) }],
    ['Bind off the remaining 11 stitches', { kind: 'BindOffRemaining', n: one(11) }],
    ['Chart: Work rows 1-24 of Chart A', { kind: 'Chart', words: 'Work rows 1-24 of Chart A' }],
    ['Unclear: wrap and turn', { kind: 'Unclear', words: 'wrap and turn' }],
  ];
  for (const [text, expected] of cases) assert.deepEqual(parseLine(text), expected, text);
});

test('an unknown keyword, or a known keyword in the wrong form, is NotNotation with its text', () => {
  assert.deepEqual(parseLine('Knit 4 rows'), { kind: 'NotNotation', text: 'Knit 4 rows' });
  assert.deepEqual(parseLine('  Cast on 80 stitches (80 sts)  '), {
    kind: 'NotNotation', text: 'Cast on 80 stitches (80 sts)',
  });
  assert.deepEqual(parseLine('Next row:'), { kind: 'NotNotation', text: 'Next row:' });
  assert.deepEqual(parseLine('Stitch pattern over 2 + 1 stitches').kind, 'NotNotation');
  assert.deepEqual(parseLine('Size 2 only: frog it'), { only: [2], kind: 'NotNotation', text: 'frog it' });
});

test('every element', () => {
  assert.deepEqual(elements('k, k1, p3 (3, 4), sl, sl2'), [
    { kind: 'stitch', name: 'k', n: one(1) },
    { kind: 'stitch', name: 'k', n: one(1) },
    { kind: 'stitch', name: 'p', n: sizes(3, 3, 4) },
    { kind: 'stitch', name: 'sl', n: one(1) },
    { kind: 'stitch', name: 'sl', n: one(2) },
  ]);
  assert.deepEqual(elements('c4f, c6b'), [
    { kind: 'cable', n: 4, cross: 'f' },
    { kind: 'cable', n: 6, cross: 'b' },
  ]);
  const ops = ['k2tog', 'p2tog', 'ssk', 'ssp', 'dec', 'k3tog', 'p3tog', 'sk2p', 'sssk',
    'yo', 'm1', 'm1l', 'm1r', 'm1p', 'kfb', 'pfb'] as const;
  assert.deepEqual(elements(ops.join(', ')), ops.map((name) => ({ kind: 'op', name })));
  assert.deepEqual(elements('bo3, co2 (4), hold70 (76, -)'), [
    { kind: 'bound', name: 'bo', n: one(3) },
    { kind: 'bound', name: 'co', n: sizes(2, 4) },
    { kind: 'bound', name: 'hold', n: sizes(70, 76, '-') },
  ]);
  assert.deepEqual(elements('k to end, p to last st, k to last 3 (4) sts, k to marker, k to 3 sts before marker'), [
    { kind: 'stretch', name: 'k', stop: { kind: 'end' } },
    { kind: 'stretch', name: 'p', stop: { kind: 'last', n: one(1) } },
    { kind: 'stretch', name: 'k', stop: { kind: 'last', n: sizes(3, 4) } },
    { kind: 'stretch', name: 'k', stop: { kind: 'marker' } },
    { kind: 'stretch', name: 'k', stop: { kind: 'marker', before: one(3) } },
  ]);
  assert.deepEqual(elements('k to center st, p to 1 st before center stitch'), [
    { kind: 'stretch', name: 'k', stop: { kind: 'marker' } },
    { kind: 'stretch', name: 'p', stop: { kind: 'marker', before: one(1) } },
  ]);
  assert.deepEqual(elements('k to - sts before marker, p to - (2) sts before marker'), [
    { kind: 'stretch', name: 'k', stop: { kind: 'marker', before: { kind: 'dash' } } },
    { kind: 'stretch', name: 'p', stop: { kind: 'marker', before: sizes('-', 2) } },
  ]);
});

test('groups, groups that stretch, and nested groups', () => {
  assert.deepEqual(elements('(k2, p2) x3'), [{ kind: 'group', body: [
    { kind: 'stitch', name: 'k', n: one(2) }, { kind: 'stitch', name: 'p', n: one(2) },
  ], times: one(3) }]);
  assert.deepEqual(elements('(k2, p2) to end'), [{ kind: 'groupTo', body: [
    { kind: 'stitch', name: 'k', n: one(2) }, { kind: 'stitch', name: 'p', n: one(2) },
  ], stop: { kind: 'end' } }]);
  assert.deepEqual(elements('((k1, p1) x2, k2tog) x- (2, 3)'), [{ kind: 'group', body: [
    { kind: 'group', body: [
      { kind: 'stitch', name: 'k', n: one(1) }, { kind: 'stitch', name: 'p', n: one(1) },
    ], times: one(2) },
    { kind: 'op', name: 'k2tog' },
  ], times: sizes('-', 2, 3) }]);
  assert.deepEqual(elements('(k to 1 st before marker, m1, k1) x4, k to end')[0], { kind: 'group', body: [
    { kind: 'stretch', name: 'k', stop: { kind: 'marker', before: one(1) } },
    { kind: 'op', name: 'm1' },
    { kind: 'stitch', name: 'k', n: one(1) },
  ], times: one(4) });
});

test('anything else is an unknown element carrying its text', () => {
  assert.deepEqual(elements('k1 tbl, c4 (6)f, (k2, p2) 5 times, bo'), [
    { kind: 'unknown', text: 'k1 tbl' },
    { kind: 'unknown', text: 'c4 (6)f' },
    { kind: 'unknown', text: '(k2, p2) 5 times' },
    { kind: 'unknown', text: 'bo' },
  ]);
  assert.deepEqual(elements('(k2, Wrap 1) x2'), [{ kind: 'group', body: [
    { kind: 'stitch', name: 'k', n: one(2) }, { kind: 'unknown', text: 'Wrap 1' },
  ], times: one(2) }]);
});

test('row references', () => {
  assert.deepEqual(parseLine('Rows 3-6: repeat rows 1-2'), {
    kind: 'Rows', unit: 'row', from: 3, to: 6, body: { kind: 'rowRef', unit: 'row', from: 1, to: 2 },
  });
  assert.deepEqual(parseLine('Row 6: repeat row 2'), {
    kind: 'Row', unit: 'row', number: 6, body: { kind: 'rowRef', unit: 'row', from: 2 },
  });
  assert.deepEqual(parseLine('Next round x3: Repeat Rounds 4 - 6 (30 sts)'), {
    kind: 'NextRowX', unit: 'round', times: one(3),
    body: { kind: 'rowRef', unit: 'round', from: 4, to: 6 }, stated: one(30),
  });
});

test('the stated count is found from the last bracket', () => {
  assert.deepEqual(parseLine('Next row: (k2, p2) x3 (24 sts)'), {
    kind: 'NextRow', unit: 'row', body: { kind: 'elements', elements: [{ kind: 'group', body: [
      { kind: 'stitch', name: 'k', n: one(2) }, { kind: 'stitch', name: 'p', n: one(2) },
    ], times: one(3) }] }, stated: one(24),
  });
  const noStated = parseLine('Row 1: k3 (1, 3, 1)');
  assert.ok(noStated.kind === 'Row' && noStated.stated === undefined);
});

test('forms of the frozen sets', () => {
  assert.deepEqual(parseLine('Row 1: k3 (1, 3, 1), (p4, k4) x7 (8, 9, 10), p4, k3 (1, 3, 1)'), {
    kind: 'Row', unit: 'row', number: 1, body: { kind: 'elements', elements: [
      { kind: 'stitch', name: 'k', n: sizes(3, 1, 3, 1) },
      { kind: 'group', body: [
        { kind: 'stitch', name: 'p', n: one(4) }, { kind: 'stitch', name: 'k', n: one(4) },
      ], times: sizes(7, 8, 9, 10) },
      { kind: 'stitch', name: 'p', n: one(4) },
      { kind: 'stitch', name: 'k', n: sizes(3, 1, 3, 1) },
    ] },
  });
  assert.deepEqual(parseLine('Rounds 6-9: p3, (k2, p4) to 1 sts before marker, p1'), {
    kind: 'Rows', unit: 'round', from: 6, to: 9, body: { kind: 'elements', elements: [
      { kind: 'stitch', name: 'p', n: one(3) },
      { kind: 'groupTo', body: [
        { kind: 'stitch', name: 'k', n: one(2) }, { kind: 'stitch', name: 'p', n: one(4) },
      ], stop: { kind: 'marker', before: one(1) } },
      { kind: 'stitch', name: 'p', n: one(1) },
    ] },
  });
  assert.deepEqual(elements('k to 1 st before center stitch, p to last st'), [
    { kind: 'stretch', name: 'k', stop: { kind: 'marker', before: one(1) } },
    { kind: 'stretch', name: 'p', stop: { kind: 'last', n: one(1) } },
  ]);
  assert.deepEqual(parseLine('Sizes 1 only: Row 1: k3, (p4, k4) x3, p4, k3').only, [1]);
  assert.deepEqual(parseLine('Next row x6: repeat rows 1-2').kind, 'NextRowX');
});

test('keywords ignore case and spaces around punctuation', () => {
  assert.deepEqual(
    parseLine('SIZES 1 AND 3 ONLY:NEXT ROW X2(3,4) : K2TOG , ( K2,P2 )X3( 4 ) , K TO LAST 3( 4 )STS (24( 26 )STS )'),
    parseLine('Sizes 1 and 3 only: Next row x2 (3, 4): k2tog, (k2, p2) x3 (4), k to last 3 (4) sts (24 (26) sts)'),
  );
  assert.deepEqual(parseLine('cast ON 80(88)stitches'), { kind: 'CastOn', n: sizes(80, 88) });
  assert.deepEqual(parseLine('count : 6 sts'), { kind: 'Count', n: one(6) });
  assert.deepEqual(parseLine('NOTE : Keep As Written'), { kind: 'Note', words: 'Keep As Written' });
});

const nextRow = (...elements: Element[]): Line => ({ kind: 'NextRow', unit: 'row', body: { kind: 'elements', elements } });
const k = (n: PerSize): Element => ({ kind: 'stitch', name: 'k', n });
const p = (n: PerSize): Element => ({ kind: 'stitch', name: 'p', n });

test('printer: source and only prefixes come before the instruction', () => {
  const line: Line = { kind: 'CastOn', n: one(80) };
  assert.equal(printLine({ ...line, source: { from: 12 } }), '12| Cast on 80 stitches');
  assert.equal(printLine({ ...line, source: { from: 12, to: 14 } }), '12-14| Cast on 80 stitches');
  assert.equal(printLine({ ...line, only: [2] }), 'Size 2 only: Cast on 80 stitches');
  assert.equal(printLine({ ...line, only: [{ from: 1, to: 4 }] }), 'Sizes 1-4 only: Cast on 80 stitches');
  assert.equal(printLine({ ...line, only: [1, 3] }), 'Sizes 1 and 3 only: Cast on 80 stitches');
  assert.equal(printLine({ ...line, only: [{ from: 1, to: 4 }, 9, 11] }), 'Sizes 1-4, 9, 11 only: Cast on 80 stitches');
  assert.equal(printLine({ ...line, source: { from: 3 }, only: [2] }), '3| Size 2 only: Cast on 80 stitches');
});

test('printer: per-size numbers', () => {
  assert.equal(printLine({ kind: 'CastOn', n: one(80) }), 'Cast on 80 stitches');
  assert.equal(printLine({ kind: 'CastOn', n: dash }), 'Cast on - stitches');
  assert.equal(printLine({ kind: 'CastOn', n: sizes(80, 88, '-', 96) }), 'Cast on 80 (88, -, 96) stitches');
  assert.equal(printLine({ kind: 'CastOn', n: sizes('-', 88) }), 'Cast on - (88) stitches');
});

test('printer: elements, groups and stretches', () => {
  assert.equal(printLine(nextRow(
    k(one(1)), p(sizes(3, 3, 4)), { kind: 'stitch', name: 'sl', n: one(1) }, { kind: 'cable', n: 6, cross: 'f' },
    { kind: 'bound', name: 'bo', n: one(3) }, { kind: 'bound', name: 'hold', n: sizes(70, 76, '-') },
    { kind: 'op', name: 'k2tog' }, { kind: 'op', name: 'yo' }, { kind: 'unknown', text: 'k1 tbl' },
  )), 'Next row: k1, p3 (3, 4), sl1, c6f, bo3, hold70 (76, -), k2tog, yo, k1 tbl');
  assert.equal(printLine(nextRow(
    { kind: 'group', body: [k(one(2)), p(one(2))], times: one(3) },
    { kind: 'group', body: [{ kind: 'group', body: [k(one(1))], times: one(2) }], times: sizes('-', 2) },
    { kind: 'groupTo', body: [k(one(2)), p(one(2))], stop: { kind: 'end' } },
  )), 'Next row: (k2, p2) x3, ((k1) x2) x- (2), (k2, p2) to end');
  const stretch = (name: 'k' | 'p', stop: Stop): Element => ({ kind: 'stretch', name, stop });
  assert.equal(printLine(nextRow(
    stretch('k', { kind: 'end' }),
    stretch('p', { kind: 'last', n: one(1) }),
    stretch('k', { kind: 'last', n: sizes(3, 4) }),
    stretch('k', { kind: 'marker' }),
    stretch('k', { kind: 'marker', before: one(1) }),
    stretch('k', { kind: 'marker', before: one(3) }),
  )), 'Next row: k to end, p to last st, k to last 3 (4) sts, k to marker, k to 1 st before marker, '
    + 'k to 3 sts before marker');
});

test('printer: row references', () => {
  const ref = (unit: 'row' | 'round', from: number, to?: number): Line => ({
    kind: 'NextRow', unit, body: to === undefined ? { kind: 'rowRef', unit, from } : { kind: 'rowRef', unit, from, to },
  });
  assert.equal(printLine(ref('row', 2)), 'Next row: repeat row 2');
  assert.equal(printLine(ref('row', 1, 2)), 'Next row: repeat rows 1-2');
  assert.equal(printLine(ref('round', 4)), 'Next round: repeat round 4');
  assert.equal(printLine(ref('round', 4, 6)), 'Next round: repeat rounds 4-6');
});

test('printer: every line kind, with lines, times, stitches and sts', () => {
  const body: Body = { kind: 'elements', elements: [k(one(4))] };
  const cases: [Line, string][] = [
    [{ kind: 'Sizes', n: 7 }, 'Sizes: 7'],
    [{ kind: 'Note', words: 'Shape the  Neck' }, 'Note: Shape the  Neck'],
    [{ kind: 'PickUp', start: { kind: 'unknown' }, stated: one(24) }, 'Pick up unknown stitches (24 sts)'],
    [{ kind: 'StartWith', start: { kind: 'sum', parts: [one(6), sizes(16, 18), one(30)] } },
      'Start with 6 + 16 (18) + 30 stitches'],
    [{ kind: 'StitchPattern', multiple: false, n: one(12) }, 'Stitch pattern over 12 stitches'],
    [{ kind: 'StitchPattern', multiple: true, n: one(4) }, 'Stitch pattern over a multiple of 4 stitches'],
    [{ kind: 'StitchPattern', multiple: true, n: one(2), plus: one(1) },
      'Stitch pattern over a multiple of 2 + 1 stitches'],
    [{ kind: 'Row', unit: 'round', number: 2, body, stated: one(1) }, 'Round 2: k4 (1 st)'],
    [{ kind: 'Rows', unit: 'row', from: 4, to: 7, body }, 'Rows 4-7: k4'],
    [{ kind: 'NextRowX', unit: 'row', times: sizes(2, 4, '-'), body, stated: sizes(24, 26, 28) },
      'Next row x2 (4, -): k4 (24 (26, 28) sts)'],
    [{ kind: 'RepeatLastLines', lines: one(1), more: one(1) }, 'Repeat the last 1 lines 1 more times'],
    [{ kind: 'RepeatLastLines', lines: one(2), more: sizes(5, 3), stated: one(38) },
      'Repeat the last 2 lines 5 (3) more times (38 sts)'],
    [{ kind: 'WorkEven', words: 'Work 5 inches' }, 'Work even: Work 5 inches'],
    [{ kind: 'Count', n: one(200) }, 'Count: 200 sts'],
    [{ kind: 'Count', n: one(1) }, 'Count: 1 st'],
    [{ kind: 'CountEachSide', n: sizes(11, 12) }, 'Count: 11 (12) sts each side'],
    [{ kind: 'SetAside', n: one(27) }, 'Set aside 27 stitches'],
    [{ kind: 'BindOffRemaining', n: one(11) }, 'Bind off the remaining 11 stitches'],
    [{ kind: 'Chart', words: 'Work rows 1-24 of Chart A' }, 'Chart: Work rows 1-24 of Chart A'],
    [{ kind: 'Unclear', words: 'wrap and turn' }, 'Unclear: wrap and turn'],
    [{ kind: 'NotNotation', text: 'Knit 4 rows' }, 'Knit 4 rows'],
  ];
  for (const [line, expected] of cases) {
    assert.equal(printLine(line), expected);
    assert.deepEqual(parseLine(expected), line, expected);
  }
});

test('printReading joins the lines with a newline', () => {
  assert.equal(printReading([]), '');
  assert.equal(printReading([{ kind: 'Sizes', n: 2 }, { kind: 'CastOn', n: sizes(80, 88) }]),
    'Sizes: 2\nCast on 80 (88) stitches');
});
