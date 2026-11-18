import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseLine } from '../src/notation/parse.ts';
import { projectLine, type SizeElement } from '../src/counter/project.ts';
import { dividesWork, fixedOf, readBody, workBody } from '../src/counter/work.ts';
import { namedDoubt } from '../src/counter/count-size.ts';
import { check } from '../src/counter/check.ts';
import type { SizeResult } from '../src/counter/result.ts';

const elements = (body: string, size = 1): SizeElement[] => {
  const line = projectLine(parseLine(`Next row: ${body}`), size, null);
  if (line.kind !== 'row' || line.body.kind !== 'elements') throw new Error(`not an element body: ${body}`);
  return line.body.elements;
};

test('rule 1: a fixed row that takes exactly the count leaves what it leaves', () => {
  assert.deepEqual(workBody(elements('k1, k2tog, k10, ssk, k1'), 16), { kind: 'worked', after: 14 });
  assert.deepEqual(workBody(elements('k2, yo, k3, m1, kfb, sk2p, c4f, bo2, co3, hold1'), 16), {
    kind: 'worked',
    after: 17,
  });
});

test('rule 1: a fixed row that takes other than the count is wrong with both numbers', () => {
  assert.deepEqual(workBody(elements('k1, k2tog, k10, ssk, k1'), 15), {
    kind: 'wrong',
    reason: { code: 'row-works', values: { works: 16, have: 15 } },
  });
});

test('a group worked n times counts n times, and groups nest', () => {
  const body = elements('k1, (k2, (k2tog, yo, k2tog) x2, p1) x3, k1');
  assert.deepEqual(fixedOf(body), { take: 35, leave: 29 });
  assert.deepEqual(workBody(body, 35), { kind: 'worked', after: 29 });
  assert.deepEqual(workBody(body, 34), {
    kind: 'wrong',
    reason: { code: 'row-works', values: { works: 35, have: 34 } },
  });
});

test('k0, bo0 and a group worked 0 times do nothing', () => {
  assert.deepEqual(workBody(elements('k5, k0, bo0, (k2, p2) x0'), 5), { kind: 'worked', after: 5 });
  assert.deepEqual(workBody(elements('k4, bo- (2), (k1, yo) x- (3)', 1), 4), { kind: 'worked', after: 4 });
});

test('an unknown element at the top level is unreadable with its text', () => {
  assert.deepEqual(workBody(elements('k2, c4 (6)f, k2'), 8), {
    kind: 'unreadable',
    reason: { code: 'unknown-element', values: { text: 'c4 (6)f' } },
  });
});

test('an unknown element inside a group is unreadable with its text, whatever the rest says', () => {
  assert.deepEqual(workBody(elements('k2, (k1, (p1, frob3) x2) x2'), 4), {
    kind: 'unreadable',
    reason: { code: 'unknown-element', values: { text: 'frob3' } },
  });
});

test('a stretch inside a group with none at the top level is unreadable', () => {
  assert.deepEqual(workBody(elements('k2, (k1, k to end) x2'), 10), {
    kind: 'unreadable',
    reason: { code: 'stretch-in-group', values: {} },
  });
  assert.deepEqual(workBody(elements('k1, ((k2, p2) to end) x1'), 9), {
    kind: 'unreadable',
    reason: { code: 'stretch-in-group', values: {} },
  });
});

const wrong = (code: string, values: object) => ({ kind: 'wrong', reason: { code, values } });
const unreadable = (code: string, values: object = {}) => ({ kind: 'unreadable', reason: { code, values } });

test('rule 2: a plain stretch works the room, and the count is before + stretch + after', () => {
  assert.deepEqual(workBody(elements('k1, k2tog, k to last 3 sts, ssk, k1'), 66), { kind: 'worked', after: 64 });
  assert.deepEqual(workBody(elements('bo3, k to end'), 56), { kind: 'worked', after: 53 });
  assert.deepEqual(workBody(elements('k to end'), 0), { kind: 'worked', after: 0 });
});

test('rule 2: to last 0 sts is to end', () => {
  assert.deepEqual(workBody(elements('k2, k to last 0 sts'), 10), workBody(elements('k2, k to end'), 10));
  assert.deepEqual(
    workBody(elements('k2, k to last - (3) sts, k1', 1), 10),
    wrong('stops-then-works', { keep: 0, works: 1 }),
  );
});

test('rule 2: what comes before the stretch must be fixed', () => {
  assert.deepEqual(workBody(elements('(k1, k to end) x1, k to end'), 10), unreadable('before-stretch-not-fixed'));
});

test('rule 2: a fixed after that takes other than keep is wrong', () => {
  assert.deepEqual(
    workBody(elements('k to last 3 sts, ssk, k2'), 20),
    wrong('stops-then-works', { keep: 3, works: 4 }),
  );
  assert.deepEqual(workBody(elements('k to end, k1'), 20), wrong('stops-then-works', { keep: 0, works: 1 }));
});

test('rule 2: an after with another stretch is worked on keep stitches, or unreadable when keep is 0', () => {
  assert.deepEqual(workBody(elements('k1, k to last 4 sts, ssk, k to end'), 20), { kind: 'worked', after: 19 });
  assert.deepEqual(
    workBody(elements('k to last 4 sts, k5, k to end'), 20),
    wrong('needs-at-least', { needs: 5, have: 4 }),
  );
  assert.deepEqual(workBody(elements('k to end, k to end'), 20), unreadable('after-stretch'));
});

test('rule 2: room below 0 is wrong with what the row needs', () => {
  assert.deepEqual(
    workBody(elements('k1, k2tog, k to last 3 sts, ssk, k1'), 5),
    wrong('needs-at-least', { needs: 6, have: 5 }),
  );
});

test('rule 2: the after check comes before the room check', () => {
  assert.deepEqual(workBody(elements('k3, k to last 3 sts, k4'), 2), wrong('stops-then-works', { keep: 3, works: 4 }));
});

test('rule 2: a group that stretches is worked room ÷ its take times', () => {
  assert.deepEqual(workBody(elements('k2, (k2tog, yo, k1) to last 2 sts, k2'), 34), { kind: 'worked', after: 34 });
  assert.deepEqual(workBody(elements('(k2tog, k1) to end'), 12), { kind: 'worked', after: 8 });
});

test('rule 2: a group that stretches must divide the room', () => {
  assert.deepEqual(
    workBody(elements('k1, (k2, p4) to end'), 40),
    wrong('repeat-does-not-divide', { each: 6, left: 39 }),
  );
});

test('rule 2: a group that stretches needs a fixed inside taking at least one stitch', () => {
  assert.deepEqual(workBody(elements('(yo) to end'), 10), unreadable('repeat-not-fixed'));
  assert.deepEqual(workBody(elements('(k2, (k1) x0) to end'), 10), { kind: 'worked', after: 10 });
  assert.deepEqual(workBody(elements('((k1) x0) to end'), 10), unreadable('repeat-not-fixed'));
});

test('rule 2: a row that stops short keeps the stitches it leaves unworked', () => {
  assert.deepEqual(workBody(elements('k1, k2tog, k to last 5 sts'), 20), { kind: 'worked', after: 19 });
  assert.deepEqual(workBody(elements('(k2tog) to last 3 sts'), 13), { kind: 'worked', after: 8 });
});

test('a fixed row followed by k to end changes the count by its net change', () => {
  assert.deepEqual(workBody(elements('k2, yo, k2tog, kfb, bo2, k to end'), 30), { kind: 'worked', after: 29 });
});

test('rule 2: a stretch to a marker that the rest of the row closes is the end of the row', () => {
  assert.deepEqual(workBody(elements('k2, k to marker'), 20), { kind: 'worked', after: 20 });
  assert.deepEqual(workBody(elements('k to 3 sts before marker, k3'), 20), { kind: 'worked', after: 20 });
  assert.deepEqual(workBody(elements('k1, k2tog, k to 3 sts before center st, ssk, k1'), 20), {
    kind: 'worked',
    after: 18,
  });
});

test('rule 2: a marker read as the end of the row can be wrong', () => {
  assert.deepEqual(
    workBody(elements('p3, (k2, p4) to 1 st before marker, p1'), 192),
    wrong('repeat-does-not-divide', { each: 6, left: 188 }),
  );
  assert.deepEqual(workBody(elements('p3, (k2, p4) to 1 st before marker, p1'), 190), { kind: 'worked', after: 190 });
});

test('rule 3: a marker the rest of the row does not close is counted by the row\'s changes', () => {
  assert.deepEqual(workBody(elements('k to marker, k2'), 20), { kind: 'worked', after: 20 });
  assert.deepEqual(workBody(elements('k to marker, m1, k to end'), 20), { kind: 'worked', after: 21 });
  assert.deepEqual(workBody(elements('k1, k2tog, k to marker, bo10, k to last 3 sts, ssk, k1'), 24), {
    kind: 'worked',
    after: 12,
  });
  assert.deepEqual(workBody(elements('k2, (k1, k to marker, yo) x2'), 10), { kind: 'worked', after: 12 });
});

test('rule 3: a row with a hold that rules 1 and 2 call wrong is counted by its changes', () => {
  assert.deepEqual(workBody(elements('k2, hold5, k2tog, k3'), 14), { kind: 'worked', after: 8 });
  assert.deepEqual(workBody(elements('k2, hold5, k2tog, k3'), 12), { kind: 'worked', after: 6 });
  assert.deepEqual(workBody(elements('k2, hold5, k to end, k1'), 14), { kind: 'worked', after: 9 });
});

test('rule 3: a row that takes away more stitches than there are is wrong', () => {
  assert.deepEqual(workBody(elements('hold10, k2'), 5), wrong('takes-away', { takes: 10, have: 5 }));
  assert.deepEqual(workBody(elements('k to marker, bo12, k to end'), 10), wrong('takes-away', { takes: 12, have: 10 }));
});

test('rule 3: a group that stretches counts 0 if a round leaves what it takes, else the rounds are not known', () => {
  assert.deepEqual(workBody(elements('(k2tog, yo) to marker, k2'), 20), { kind: 'worked', after: 20 });
  assert.deepEqual(workBody(elements('k2, (k2tog, k1) to marker, k1'), 20), unreadable('rounds-not-known'));
});

test('rule 3 does not take up a wrong row without a hold, or an unreadable row without a marker', () => {
  assert.deepEqual(
    workBody(elements('k2, (k2, p4) to 1 st before marker, p1'), 20),
    wrong('repeat-does-not-divide', { each: 6, left: 17 }),
  );
  assert.deepEqual(workBody(elements('k2, hold0, k3'), 6), wrong('row-works', { works: 5, have: 6 }));
  assert.deepEqual(workBody(elements('k2, (hold1) x0, k3'), 6), wrong('row-works', { works: 5, have: 6 }));
  assert.deepEqual(workBody(elements('hold2, k to end, k to end'), 6), unreadable('after-stretch'));
  assert.deepEqual(workBody(elements('k to marker, frob, k2'), 6), unreadable('unknown-element', { text: 'frob' }));
});

const counted = (text: string, size = 1): SizeResult[] => check(text).lines.map((line) => line.sizes[size - 1]);
const everySize = (text: string): SizeResult[][] => check(text).lines.map((line) => line.sizes);

const none = (count: number | null) => ({ worked: true, colour: null, count });
const green = (count: number | null) => ({ worked: true, colour: 'green', count });
const coloured = (colour: string, count: number | null, code: string, values: object = {}) => ({
  worked: true,
  colour,
  count,
  reason: { code, values },
});

test('each start begins a piece with its count and has no colour', () => {
  const results = counted(
    [
      'Sizes: 2',
      'Note: the body',
      'Cast on 80 (88) stitches',
      'Pick up 10 + 5 (6) + 3 stitches',
      'Start with unknown stitches',
      'Stitch pattern over 12 stitches',
      'Stitch pattern over a multiple of 6 stitches',
      'Stitch pattern over a multiple of 6 + 2 stitches',
    ].join('\n'),
    2,
  );
  assert.deepEqual(results, [none(null), none(null), none(88), none(19), none(null), none(12), none(6), none(8)]);
});

test('a line outside its only list is not worked and leaves the count alone', () => {
  const results = counted('Sizes: 2\nCast on 10 stitches\nSize 2 only: Next row: k12\nNext row: k10', 1);
  assert.deepEqual(results, [none(null), none(10), { worked: false }, green(10)]);
});

test('a list of the wrong length is grey, and on a start it still begins a piece', () => {
  const results = counted('Sizes: 5\nCast on 10 stitches\nCast on 18 (21) stitches\nNext row: k2tog, k to end');
  assert.deepEqual(results[2], coloured('grey', null, 'sizes-mismatch', { found: 2, sizes: 5 }));
  assert.deepEqual(results[3], coloured('grey', null, 'count-not-known'));
  const row = counted('Sizes: 5\nCast on 10 stitches\nNext row: k2 (3), k to end')[2];
  assert.deepEqual(row, coloured('grey', null, 'sizes-mismatch', { found: 2, sizes: 5 }));
});

test('a line that is not notation, and a Sizes line after line 1, are grey with the count not known', () => {
  const results = counted('Cast on 10 stitches\nknit a while\nSizes: 3\nNext row: k8');
  assert.deepEqual(results.slice(1), [
    coloured('grey', null, 'not-notation'),
    coloured('grey', null, 'not-notation'),
    green(8),
  ]);
});

test('a row worked once: green, red with the stated count or not known, grey when unreadable', () => {
  assert.deepEqual(counted('Cast on 16 stitches\nNext row: k1, k2tog, k10, ssk, k1')[1], green(14));
  assert.deepEqual(
    counted('Cast on 15 stitches\nNext row: k1, k2tog, k10, ssk, k1 (14 sts)\nNext row: k14')[1],
    coloured('red', 14, 'row-works', { works: 16, have: 15 }),
  );
  assert.deepEqual(
    counted('Cast on 15 stitches\nRow 1: k16')[1],
    coloured('red', null, 'row-works', { works: 16, have: 15 }),
  );
  assert.deepEqual(
    counted('Cast on 8 stitches\nNext row: k2, frob, k2 (8 sts)')[1],
    coloured('grey', 8, 'unknown-element', { text: 'frob' }),
  );
});

test('on a count not known, a fixed row takes its take as the count before; a stretch row is grey', () => {
  assert.deepEqual(counted('Start with unknown stitches\nNext row: k2, k2tog, k2')[1], green(5));
  assert.deepEqual(
    counted('Start with unknown stitches\nNext row: k2tog, k to end (9 sts)')[1],
    coloured('grey', 9, 'count-not-known'),
  );
});

test('rule 3 through check: a hold row on the wrong count is green with its changes, red when it takes away too many', () => {
  assert.deepEqual(counted('Cast on 14 stitches\nNext row: k2, hold5, k2tog, k3')[1], green(8));
  assert.deepEqual(
    counted('Cast on 5 stitches\nNext row: hold10, k2')[1],
    coloured('red', null, 'takes-away', { takes: 10, have: 5 }),
  );
  assert.deepEqual(
    counted('Cast on 192 stitches\nNext round: p3, (k2, p4) to 1 st before marker, p1')[1],
    coloured('red', null, 'repeat-does-not-divide', { each: 6, left: 188 }),
  );
});

test('a new piece forgets what came before', () => {
  const results = counted('Cast on 10 stitches\nNext row: k12\nCast on 6 stitches\nNext row: k6');
  assert.deepEqual(results.slice(2), [none(6), green(6)]);
});

test('namedDoubt names the checked doubt first, else the unread one', () => {
  const state = { count: 1, other: null, doubtChecked: null, doubtUnread: false, rows: new Map(), reach: [] };
  assert.equal(namedDoubt(state), null);
  assert.equal(namedDoubt({ ...state, doubtUnread: true }), 'unreadable');
  assert.equal(namedDoubt({ ...state, doubtUnread: true, doubtChecked: 'chart' }), 'chart');
});

const notWorked = { worked: false };
const all = <T>(n: number, value: T): T[] => Array.from({ length: n }, () => value);

test('check: a reading with no Sizes line is one size', () => {
  const result = check('Cast on 10 stitches\nNext row: k2tog, k to end');
  assert.equal(result.sizes, 1);
  assert.deepEqual(
    result.lines.map((line) => line.sizes),
    [[none(10)], [green(9)]],
  );
});

test('check: a line for a size above the number of sizes is worked in no size', () => {
  const results = everySize('Sizes: 5\nCast on 10 stitches\nSize 6 only: Next row: k12\nNext row: k10');
  assert.deepEqual(results[2], all(5, notWorked));
  assert.deepEqual(results[3], all(5, green(10)));
});

test('check: Sizes 2, 9 only is worked in size 2 only', () => {
  const results = everySize(
    'Sizes: 3\nCast on 10 (12, 14) stitches\nSizes 2, 9 only: Next row: k12\nNext row: k10 (12, 14)',
  );
  assert.deepEqual(results[2], [notWorked, green(12), notWorked]);
  assert.deepEqual(results[3], [green(10), green(12), green(14)]);
});

test('check: a list of the wrong length is grey with the count not known, in the sizes the line is for', () => {
  const mismatch = coloured('grey', null, 'sizes-mismatch', { found: 2, sizes: 3 });
  const results = everySize(
    [
      'Sizes: 3',
      'Cast on 10 stitches',
      'Next row: k2 (3), k to end',
      'Cast on 10 stitches',
      'Size 2 only: Next row: k5 (5), k to end',
    ].join('\n'),
  );
  assert.deepEqual(results[2], all(3, mismatch));
  assert.deepEqual(results[4], [notWorked, mismatch, notWorked]);
});

test('check: Cast on 18 (21) stitches in 5 sizes is grey and starts a piece with a count not known', () => {
  const results = everySize(
    [
      'Sizes: 5',
      'Cast on 10 stitches',
      'Next row: k12',
      'Cast on 18 (21) stitches',
      'Next row: k2tog, k to end',
      'Next row: k6',
    ].join('\n'),
  );
  assert.deepEqual(results[3], all(5, coloured('grey', null, 'sizes-mismatch', { found: 2, sizes: 5 })));
  assert.deepEqual(results[4], all(5, coloured('grey', null, 'count-not-known')));
  assert.deepEqual(results[5], all(5, green(6)));
});

test('check: a line that is not notation and a Sizes line on line 3 are grey not-notation', () => {
  const result = check('Sizes: 2\nCast on 10 stitches\nSizes: 3\nknit a while\nNext row: k8');
  assert.equal(result.sizes, 2);
  assert.deepEqual(
    result.lines.map((line) => line.kind),
    ['Sizes', 'CastOn', 'Sizes', 'NotNotation', 'NextRow'],
  );
  assert.deepEqual(result.lines[2].sizes, all(2, coloured('grey', null, 'not-notation')));
  assert.deepEqual(result.lines[3].sizes, all(2, coloured('grey', null, 'not-notation')));
  assert.deepEqual(result.lines[4].sizes, all(2, green(8)));
});

test('check: each line carries its number, source, trimmed text and kind; sources change no count', () => {
  const withSources = check('Sizes: 2\n\n  3| Cast on 10 (12) stitches\n4-6| Next row: k2tog, k to end  \r\n');
  const without = check('Sizes: 2\nCast on 10 (12) stitches\nNext row: k2tog, k to end');
  assert.deepEqual(
    withSources.lines.map(({ sizes, ...rest }) => rest),
    [
      { line: 1, text: 'Sizes: 2', kind: 'Sizes' },
      { line: 2, source: { from: 3 }, text: '3| Cast on 10 (12) stitches', kind: 'CastOn' },
      { line: 3, source: { from: 4, to: 6 }, text: '4-6| Next row: k2tog, k to end', kind: 'NextRow' },
    ],
  );
  assert.deepEqual(
    withSources.lines.map((line) => line.sizes),
    without.lines.map((line) => line.sizes),
  );
});

test('check: a dash is 0 as a stitch count, a repeat count and a start, and nothing stated as a stated count', () => {
  const results = everySize(
    [
      'Sizes: 2',
      'Cast on 10 (12) stitches',
      'Next row: k10 (10), k- (2)',
      'Next row: k10 (11), (k1, yo) x- (1)',
      'Cast on - (4) stitches',
      'Next row: k6 (- (6) sts)',
    ].join('\n'),
  );
  assert.deepEqual(results.slice(1), [
    [none(10), none(12)],
    [green(10), green(12)],
    [green(10), green(13)],
    [none(0), none(4)],
    [coloured('red', null, 'row-works', { works: 6, have: 0 }), coloured('red', 6, 'row-works', { works: 6, have: 4 })],
  ]);
});

test('check: Start with A + B + C stitches starts with the sum, a dash adding 0', () => {
  const results = everySize('Sizes: 2\nStart with 10 + 5 (6) + - (3) stitches\nNext row: k2tog, k to end');
  assert.deepEqual(results.slice(1), [
    [none(15), none(19)],
    [green(14), green(18)],
  ]);
});

test('check: the rows of a stitch pattern are checked over one repeat (garments/petrol, lines 2 to 7)', () => {
  const result = check(
    [
      'Sizes: 5',
      'Stitch pattern over a multiple of 7 stitches',
      'Round 1: k to end',
      'Round 2: (k5, p2) to end',
      'Row 1: p to end',
      'Stitch pattern over a multiple of 4 stitches',
      'Round 1: (k2, p2) to end',
    ].join('\n'),
  );
  assert.deepEqual(
    result.lines.map((line) => line.sizes),
    [none(null), none(7), green(7), green(7), green(7), none(4), green(4)].map((r) => all(5, r)),
  );
});

test('dividesWork: a bo or hold between other top-level elements divides the work', () => {
  assert.equal(dividesWork(elements('k2, bo2, k2')), true);
  assert.equal(dividesWork(elements('k2, hold3, k to end')), true);
  assert.equal(dividesWork(elements('bo2, k to end')), false);
  assert.equal(dividesWork(elements('k to last 2 sts, bo2')), false);
  assert.equal(dividesWork(elements('(k2, bo2, k2) x3')), false);
  assert.equal(dividesWork(elements('k2, co2, k2')), false);
  assert.equal(dividesWork(elements('k2, bo0, k2')), false);
});

test('readBody: what cannot be read whatever the count, else null', () => {
  assert.deepEqual(readBody(elements('k2, frob, k to end')), { code: 'unknown-element', values: { text: 'frob' } });
  assert.deepEqual(readBody(elements('(k1, k to end) x1, k to end')), { code: 'before-stretch-not-fixed', values: {} });
  assert.deepEqual(readBody(elements('k to end, k to end')), { code: 'after-stretch', values: {} });
  assert.deepEqual(readBody(elements('k to last 2 sts, (k1, k to end) x1, k to end')), {
    code: 'before-stretch-not-fixed',
    values: {},
  });
  assert.deepEqual(readBody(elements('(yo) to end')), { code: 'repeat-not-fixed', values: {} });
  assert.deepEqual(readBody(elements('k2, (k1, k to end) x2')), { code: 'stretch-in-group', values: {} });
  assert.deepEqual(readBody(elements('k2, (k2tog, k1) to marker, k1')), { code: 'rounds-not-known', values: {} });
  assert.equal(readBody(elements('k to marker, m1, k to end')), null);
  assert.equal(readBody(elements('k2tog, k to end')), null);
  assert.equal(readBody(elements('k to last 3 sts, k4')), null);
  assert.equal(readBody(elements('k2, bo2, k2')), null);
});

test('an unreadable row on a count not known is grey for being unreadable, not for the count', () => {
  assert.deepEqual(
    counted('Start with unknown stitches\nNext row: k2, frob, k to end (9 sts)')[1],
    coloured('grey', 9, 'unknown-element', { text: 'frob' }),
  );
  assert.deepEqual(
    counted('Start with unknown stitches\nNext row: k to end, k to end')[1],
    coloured('grey', null, 'after-stretch'),
  );
  assert.deepEqual(
    counted('Start with unknown stitches\nNext row: k to marker, m1, k to end')[1],
    coloured('grey', null, 'count-not-known'),
  );
});

test('a row that divides the work is still counted', () => {
  assert.deepEqual(counted('Cast on 10 stitches\nNext row: k3, bo4, k3')[1], green(6));
});

// Row 1 takes 10 and leaves 12, row 2 takes 12 and leaves 10, so only 1, 2, 1, … in that order is green.
const twoRows = 'Cast on 10 stitches\nRow 1: k10, m1, m1\nRow 2: k2tog, k2tog, k8';

test('Next row x3: repeat rows 1-2 works rows 1, 2, 1', () => {
  assert.deepEqual(counted(`${twoRows}\nNext row x3: repeat rows 1-2`)[3], green(12));
  assert.deepEqual(counted(`${twoRows}\nNext row: repeat rows 1-2`)[3], green(10));
});

test('Rows 3-6: repeat rows 1-2 works 1, 2, 1, 2 and remembers 3 as 1, 4 as 2, 5 as 1, 6 as 2', () => {
  const results = counted(
    [
      twoRows,
      'Rows 3-6: repeat rows 1-2',
      'Next row: repeat row 3',
      'Next row: repeat row 4',
      'Next row: repeat row 5',
      'Next row: repeat row 6',
    ].join('\n'),
  );
  assert.deepEqual(results.slice(3), [green(10), green(12), green(10), green(12), green(10)]);
});

test('after Row 5: repeat rows 1-2, Next row: repeat row 5 works rows 1 and 2', () => {
  const results = counted(`${twoRows}\nRow 5: repeat rows 1-2\nNext row: repeat row 5\nNext row: k10`);
  assert.deepEqual(results.slice(3), [green(10), green(10), green(10)]);
});

test('a row worked again on a count not known: a fixed first row says the count before', () => {
  const results = counted(`${twoRows}\nUnclear: work the yoke\nNext row: repeat rows 1-2\nNext row: repeat row 2`);
  assert.deepEqual(results.slice(4), [green(10), coloured('red', null, 'row-works', { works: 12, have: 10 })]);
});

test('repeat row to a row never read is grey, with the count stated or not known', () => {
  const results = counted(
    `${twoRows}\nNext row: repeat row 3\nNext row: k10\nNext row: repeat rows 1-4 (10 sts)\nNext row: k10`,
  );
  assert.deepEqual(results.slice(3), [
    coloured('grey', null, 'row-never-read', { row: 3 }),
    green(10),
    coloured('grey', 10, 'row-never-read', { row: 3 }),
    green(10),
  ]);
});

test('a row worked 0 times does nothing and, without a stated count, has no colour', () => {
  const results = everySize(
    [
      'Sizes: 2',
      'Cast on 10 stitches',
      'Next row x0 (1): k12',
      'Next row x- (1): k12',
      'Next row x0 (1): repeat row 9',
    ].join('\n'),
  );
  const red = coloured('red', null, 'row-works', { works: 12, have: 10 });
  assert.deepEqual(results.slice(2), [
    [none(10), red],
    [none(10), green(12)],
    [none(10), coloured('grey', null, 'row-never-read', { row: 9 })],
  ]);
});

test('a Rows line whose range runs backwards is grey range-backwards with its two numbers', () => {
  const results = counted('Cast on 10 stitches\nRows 7-4: k to end\nNext row: repeat row 7');
  assert.deepEqual(results.slice(1), [
    coloured('grey', null, 'range-backwards', { from: 7, to: 4 }),
    coloured('grey', null, 'row-never-read', { row: 7 }),
  ]);
});

test('a row reference whose range runs backwards is grey range-backwards with its two numbers', () => {
  const results = counted(`${twoRows}\nNext row: repeat rows 2-1 (10 sts)\nNext row: k10`);
  assert.deepEqual(results.slice(3), [coloured('grey', 10, 'range-backwards', { from: 2, to: 1 }), green(10)]);
});

test('a backwards Rows line with a stated count keeps that count and sets unread doubt', () => {
  const results = counted('Cast on 10 stitches\nRows 7-4: k to end (24 sts)\nNext row: k30');
  assert.deepEqual(results.slice(1), [
    coloured('grey', 24, 'range-backwards', { from: 7, to: 4 }),
    {
      worked: true,
      colour: 'grey',
      count: null,
      reason: { code: 'row-works', values: { works: 30, have: 24 }, doubt: 'unreadable' },
    },
  ]);
});

test('a Cast on with a list of the wrong length after numbered rows forgets them', () => {
  const results = everySize(`Sizes: 5\n${twoRows}\nCast on 18 (21) stitches\nNext row: repeat row 1`);
  assert.deepEqual(results[5], all(5, coloured('grey', null, 'row-never-read', { row: 1 })));
});

test('Rounds 6-9 on 192 stitches is red on its first time', () => {
  assert.deepEqual(
    counted('Cast on 192 stitches\nRounds 6-9: p3, (k2, p4) to 1 st before marker, p1')[1],
    coloured('red', null, 'repeat-does-not-divide', { each: 6, left: 188 }),
  );
});

test('a line worked several times stops at its first wrong time', () => {
  const results = counted('Cast on 10 stitches\nNext row x3: k2tog, k to end\nRows 1-4: k3tog, k to end');
  assert.deepEqual(results.slice(1), [green(7), coloured('red', null, 'needs-at-least', { needs: 3, have: 1 })]);
});

const doubted = (count: number | null, code: string, values: object, doubt: string) => ({
  worked: true,
  colour: 'grey',
  count,
  reason: { code, values, doubt },
});

test('Work even has no colour and leaves the count', () => {
  const results = counted('Cast on 10 stitches\nWork even: work in rib for 5 inches\nNext row: k10');
  assert.deepEqual(results.slice(1), [none(10), green(10)]);
  assert.deepEqual(counted('Start with unknown stitches\nWork even: 4 rows')[1], none(null));
});

test('Chart is grey and carries the count over it', () => {
  assert.deepEqual(counted('Cast on 10 stitches\nChart: work rows 1-8 of chart A')[1], coloured('grey', 10, 'chart'));
  assert.deepEqual(counted('Start with unknown stitches\nChart: chart A')[1], coloured('grey', null, 'chart'));
});

test('Unclear is grey and the count after it is not known', () => {
  const results = counted('Cast on 10 stitches\nUnclear: work short rows\nNext row: k2tog, k to end');
  assert.deepEqual(results.slice(1), [coloured('grey', null, 'unclear'), coloured('grey', null, 'count-not-known')]);
});

test('Set aside: green and the count goes down, red when it sets aside too many, none on a count not known', () => {
  const results = counted(
    ['Cast on 22 stitches', 'Set aside 11 stitches', 'Set aside 12 stitches', 'Set aside 3 stitches'].join('\n'),
  );
  assert.deepEqual(results.slice(1), [
    green(11),
    coloured('red', null, 'sets-aside-too-many', { sets: 12, have: 11 }),
    none(null),
  ]);
  assert.deepEqual(counted('Cast on 5 stitches\nSet aside 5 stitches\nNext row: k to end')[1], green(0));
});

test('Bind off the remaining: green when it is the count, red when not, the count not known after', () => {
  assert.deepEqual(counted('Cast on 9 stitches\nBind off the remaining 9 stitches\nNext row: k to end').slice(1), [
    green(null),
    coloured('grey', null, 'count-not-known'),
  ]);
  assert.deepEqual(
    counted('Cast on 9 stitches\nBind off the remaining 7 stitches')[1],
    coloured('red', null, 'binds-off-wrong', { binds: 7, leave: 9 }),
  );
  assert.deepEqual(counted('Start with unknown stitches\nBind off the remaining 7 stitches')[1], none(null));
});

test('after a chart, a row that would be red is grey with the same reason and count, naming the chart', () => {
  const results = counted(
    ['Cast on 10 stitches', 'Chart: chart A', 'Next row: k12 (12 sts)', 'Next row: k1, k to last 3 sts, k4'].join('\n'),
  );
  assert.deepEqual(results.slice(2), [
    doubted(12, 'row-works', { works: 12, have: 10 }, 'chart'),
    doubted(null, 'stops-then-works', { keep: 3, works: 4 }, 'chart'),
  ]);
});

test('after a divided row, a row that would be red is grey naming the divided row', () => {
  const results = counted('Cast on 10 stitches\nNext row: k3, bo4, k3\nNext row: k7');
  assert.deepEqual(results.slice(1), [green(6), doubted(null, 'row-works', { works: 7, have: 6 }, 'divided')]);
});

test('after a line that could not be read, a row that would be red is grey naming it, until a row is worked', () => {
  const results = counted(
    [
      'Cast on 10 stitches',
      'Next row: k2, frob, k2 (8 sts)',
      'Next row: k9',
      'Next row: k2, frob (8 sts)',
      'Next row: k8',
      'Next row: k9',
    ].join('\n'),
  );
  assert.deepEqual(results.slice(2), [
    doubted(null, 'row-works', { works: 9, have: 8 }, 'unreadable'),
    coloured('grey', 8, 'unknown-element', { text: 'frob' }),
    green(8),
    coloured('red', null, 'row-works', { works: 9, have: 8 }),
  ]);
  const notNotation = counted('Cast on 10 stitches\nknit a while\nNext row: k2, frob (8 sts)\nNext row: k9')[3];
  assert.deepEqual(notNotation, doubted(null, 'row-works', { works: 9, have: 8 }, 'unreadable'));
});

test('a worked row keeps the doubt of a chart', () => {
  const results = counted('Cast on 10 stitches\nChart: chart A\nNext row: k10\nNext row: k2tog, k8\nNext row: k10');
  assert.deepEqual(results.slice(2), [
    green(10),
    green(9),
    doubted(null, 'row-works', { works: 10, have: 9 }, 'chart'),
  ]);
});

test('Set aside and Bind off the remaining that would be red are grey under doubt, with the count not known', () => {
  const results = counted(
    [
      'Cast on 10 stitches',
      'Chart: chart A',
      'Set aside 12 stitches',
      'Cast on 9 stitches',
      'Chart: chart A',
      'Bind off the remaining 7 stitches',
    ].join('\n'),
  );
  assert.deepEqual(results[2], doubted(null, 'sets-aside-too-many', { sets: 12, have: 10 }, 'chart'));
  assert.deepEqual(results[5], doubted(null, 'binds-off-wrong', { binds: 7, leave: 9 }, 'chart'));
});

test('the reason names the chart whether it came before or after the line that could not be read', () => {
  const tail = ['Next row: frob (8 sts)', 'Next row: k9'];
  const chartFirst = counted(['Cast on 10 stitches', 'Chart: chart A', 'Unclear: wrap and turn', ...tail].join('\n'));
  const unclearFirst = counted(['Cast on 10 stitches', 'Unclear: wrap and turn', 'Chart: chart A', ...tail].join('\n'));
  for (const results of [chartFirst, unclearFirst]) {
    assert.deepEqual(results[4], doubted(null, 'row-works', { works: 9, have: 8 }, 'chart'));
  }
});

test('a new piece clears both doubts', () => {
  const results = counted('Cast on 10 stitches\nChart: chart A\nUnclear: x\nCast on 10 stitches\nNext row: k9');
  assert.deepEqual(results[4], coloured('red', null, 'row-works', { works: 9, have: 10 }));
});

test('a row whose stated count equals what it makes is green, and the count clears both doubts', () => {
  assert.deepEqual(counted('Cast on 10 stitches\nNext row: k2tog, k to end (9 sts)')[1], green(9));
  const results = counted('Cast on 10 stitches\nChart: chart A\nNext row: k3, frob (4 sts)\nNext row: k4 (4 sts)\nNext row: k5');
  assert.deepEqual(results.slice(3), [green(4), coloured('red', null, 'row-works', { works: 5, have: 4 })]);
});

test('a row whose stated count differs with no doubt is red, and the count stays what the rows make', () => {
  assert.deepEqual(
    counted('Cast on 10 stitches\nNext row: k2tog, k to end (8 sts)')[1],
    coloured('red', 9, 'count-differs', { made: 9, says: 8 }),
  );
  assert.deepEqual(
    counted('Start with unknown stitches\nNext row: k2, k2tog, k2 (4 sts)')[1],
    coloured('red', 5, 'count-differs', { made: 5, says: 4 }),
  );
});

test('a stated count that differs under doubt is grey with the doubt, the count becomes it, and doubt is cleared', () => {
  const results = counted('Cast on 10 stitches\nChart: chart A\nNext row: k2tog, k to end (8 sts)\nNext row: k9');
  assert.deepEqual(results.slice(2), [
    doubted(8, 'count-differs', { made: 9, says: 8 }, 'chart'),
    coloured('red', null, 'row-works', { works: 9, have: 8 }),
  ]);
});

test('a row with a stated count on a count not known is grey, takes the count, and clears both doubts', () => {
  const results = counted(
    'Cast on 10 stitches\nChart: chart A\nUnclear: x\nNext row: k2tog, k to end (9 sts)\nNext row: k10',
  );
  assert.deepEqual(results.slice(3), [
    coloured('grey', 9, 'count-not-known'),
    coloured('red', null, 'row-works', { works: 10, have: 9 }),
  ]);
});

test('an unreadable row takes its stated count without comparing it, and doubt stays', () => {
  const results = counted('Cast on 10 stitches\nNext row: k2, frob (7 sts)\nNext row: k8');
  assert.deepEqual(results.slice(1), [
    coloured('grey', 7, 'unknown-element', { text: 'frob' }),
    doubted(null, 'row-works', { works: 8, have: 7 }, 'unreadable'),
  ]);
});

test('a wrong row with a stated count leaves both doubts', () => {
  const unread = counted('Cast on 10 stitches\nNext row: k2, frob (8 sts)\nNext row: k9 (9 sts)\nNext row: k10');
  assert.deepEqual(unread.slice(2), [
    doubted(9, 'row-works', { works: 9, have: 8 }, 'unreadable'),
    doubted(null, 'row-works', { works: 10, have: 9 }, 'unreadable'),
  ]);
  const chart = counted('Cast on 10 stitches\nChart: chart A\nNext row: k12 (12 sts)\nNext row: k13');
  assert.deepEqual(chart[3], doubted(null, 'row-works', { works: 13, have: 12 }, 'chart'));
});

test('a row that divides the work sets doubt after its stated count is compared', () => {
  const results = counted('Cast on 10 stitches\nNext row: k3, bo4, k3 (6 sts)\nNext row: k7');
  assert.deepEqual(results.slice(1), [green(6), doubted(null, 'row-works', { works: 7, have: 6 }, 'divided')]);
});

test('Count: green when equal, red with the count kept, grey under doubt, no colour on a count not known', () => {
  assert.deepEqual(counted('Cast on 10 stitches\nCount: 10 sts')[1], green(10));
  assert.deepEqual(
    counted('Cast on 10 stitches\nCount: 12 sts')[1],
    coloured('red', 10, 'count-differs', { made: 10, says: 12 }),
  );
  assert.deepEqual(
    counted('Cast on 10 stitches\nChart: chart A\nCount: 12 sts\nNext row: k13').slice(2),
    [doubted(12, 'count-differs', { made: 10, says: 12 }, 'chart'), coloured('red', null, 'row-works', { works: 13, have: 12 })],
  );
  assert.deepEqual(
    counted('Cast on 10 stitches\nChart: chart A\nUnclear: x\nCount: 12 sts\nNext row: k13').slice(3),
    [none(12), coloured('red', null, 'row-works', { works: 13, have: 12 })],
  );
});

test('Count with - or 0 states nothing: no colour, the count and doubt stay', () => {
  const results = everySize('Sizes: 2\nCast on 10 stitches\nChart: chart A\nCount: - (0) sts\nNext row: k9');
  assert.deepEqual(results[3], all(2, none(10)));
  assert.deepEqual(results[4], all(2, doubted(null, 'row-works', { works: 9, have: 10 }, 'chart')));
});

test('Count each side states twice the number, and its reason gives the half, the whole and what the rows make', () => {
  assert.deepEqual(counted('Cast on 24 stitches\nCount: 12 sts each side')[1], green(24));
  assert.deepEqual(
    counted('Cast on 24 stitches\nCount: 11 sts each side')[1],
    coloured('red', 24, 'each-side-differs', { half: 11, whole: 22, made: 24 }),
  );
  const neck = 'Next row: k1, k2tog, k to marker, bo10, k to last 3 sts, ssk, k1\nCount: 11 sts each side';
  assert.deepEqual(counted(`Cast on 34 stitches\n${neck}`)[2], green(22));
  assert.deepEqual(
    counted(`Cast on 36 stitches\n${neck}`)[2],
    doubted(22, 'each-side-differs', { half: 11, whole: 22, made: 24 }, 'divided'),
  );
  assert.deepEqual(counted('Start with unknown stitches\nCount: 11 sts each side')[1], none(22));
});

test('Start with and Pick up unknown stitches with a stated count have no colour and take it', () => {
  assert.deepEqual(counted('Start with unknown stitches (24 sts)\nNext row: k24'), [none(24), green(24)]);
  assert.deepEqual(counted('Pick up unknown stitches (24 sts)\nNext row: k24'), [none(24), green(24)]);
  assert.deepEqual(counted('Start with 20 + 4 stitches (24 sts)')[0], green(24));
  assert.deepEqual(
    counted('Pick up 20 + 4 stitches (26 sts)')[0],
    coloured('red', 24, 'count-differs', { made: 24, says: 26 }),
  );
});

test('a row worked 0 times with a stated count compares it with the count before', () => {
  const right = everySize('Sizes: 2\nCast on 10 (12) stitches\nNext row x0: k3 (10 (12) sts)\nNext row x-: k3 (10 (12) sts)');
  assert.deepEqual(right.slice(2), all(2, [green(10), green(12)]));
  const wrongCount = everySize(
    'Sizes: 2\nCast on 10 stitches\nNext row x0 (-): k3 (9 (10) sts)\nCast on 10 stitches\nNext row x-: k3 (10 (11) sts)',
  );
  assert.deepEqual(
    [wrongCount[2], wrongCount[4]],
    [
      [coloured('red', 10, 'count-differs', { made: 10, says: 9 }), green(10)],
      [green(10), coloured('red', 10, 'count-differs', { made: 10, says: 11 })],
    ],
  );
  assert.deepEqual(
    counted('Start with unknown stitches\nNext row x0: k2 (5 sts)\nNext row: k5'),
    [none(null), coloured('grey', 5, 'count-not-known'), green(5)],
  );
});

// Cast on 10, then a red row: the counter carries its own 9 and the printed 8 (or 10), from line 2.
const carrying = 'Cast on 10 stitches\nNext row: k2tog, k to end (8 sts)';
const carryingMore = 'Cast on 10 stitches\nNext row: k2tog, k to end (10 sts)';
const settled = (result: object, kept: string, made: number, printed: number, line: number) => ({
  ...result,
  settles: { kept, made, printed, line },
});

test('a red stated count carries both counts', () => {
  assert.deepEqual(counted(carrying)[1], coloured('red', 9, 'count-differs', { made: 9, says: 8 }));
});

test('two counts, a row that fits both moves both on', () => {
  const results = counted(`${carrying}\nNext row: k to end\nNext row: k2tog, k to end\nCount: 7 sts`);
  assert.deepEqual(results.slice(2), [green(9), green(8), settled(green(7), 'printed', 9, 8, 2)]);
});

test('two counts, a row that fits only the own count settles own', () => {
  assert.deepEqual(counted(`${carrying}\nNext row: k9`)[2], settled(green(9), 'own', 9, 8, 2));
});

test('two counts, a row that fits only the printed count settles printed', () => {
  const results = counted(`${carrying}\nNext row: k8\nNext row: k8`);
  assert.deepEqual(results.slice(2), [settled(green(8), 'printed', 9, 8, 2), green(8)]);
});

test('two counts, a row wrong on both is red by the own count and forgets the other', () => {
  const results = counted(`${carrying}\nNext row: k7\nCount: 8 sts`);
  assert.deepEqual(results.slice(2), [coloured('red', null, 'row-works', { works: 7, have: 9 }), none(8)]);
});

test('a row that settles and whose stated count then disagrees is red with the settlement', () => {
  const results = counted(`${carrying}\nNext row: k9 (7 sts)\nNext row: k7`);
  assert.deepEqual(results.slice(2), [
    settled(coloured('red', 9, 'count-differs', { made: 9, says: 7 }), 'own', 9, 8, 2),
    settled(green(7), 'printed', 9, 7, 3),
  ]);
});

test('two counts, a row unreadable on the other count is grey and forgets it', () => {
  const results = counted('Cast on 10 stitches\nNext row: k10 (9 sts)\nNext row: hold2, (k2tog) to end\nCount: 4 sts');
  assert.deepEqual(results.slice(2), [coloured('grey', null, 'rounds-not-known'), none(4)]);
});

test('two counts, Set aside settles or moves both on by which count it fits', () => {
  const both = counted(`${carrying}\nSet aside 3 stitches\nCount: 5 sts`);
  assert.deepEqual(both.slice(2), [green(6), settled(green(5), 'printed', 9, 8, 2)]);
  assert.deepEqual(counted(`${carrying}\nSet aside 9 stitches`)[2], settled(green(0), 'own', 9, 8, 2));
  assert.deepEqual(counted(`${carryingMore}\nSet aside 10 stitches`)[2], settled(green(0), 'printed', 9, 10, 2));
  assert.deepEqual(
    counted(`${carrying}\nSet aside 12 stitches`)[2],
    coloured('red', null, 'sets-aside-too-many', { sets: 12, have: 9 }),
  );
});

test('two counts, Bind off the remaining settles or moves both on by which count it fits', () => {
  const both = counted(`${carrying}\nNext row: (bo1) to end\nBind off the remaining 0 stitches`);
  assert.deepEqual(both.slice(2), [green(0), green(null)]);
  assert.deepEqual(counted(`${carrying}\nBind off the remaining 9 stitches`)[2], settled(green(null), 'own', 9, 8, 2));
  assert.deepEqual(
    counted(`${carrying}\nBind off the remaining 8 stitches`)[2],
    settled(green(null), 'printed', 9, 8, 2),
  );
  assert.deepEqual(
    counted(`${carrying}\nBind off the remaining 7 stitches`)[2],
    coloured('red', null, 'binds-off-wrong', { binds: 7, leave: 9 }),
  );
});

test('a stated count against two counts settles the one it equals, and equal to neither replaces the other', () => {
  assert.deepEqual(counted(`${carrying}\nCount: 9 sts`)[2], settled(green(9), 'own', 9, 8, 2));
  assert.deepEqual(counted(`${carrying}\nCount: 8 sts`)[2], settled(green(8), 'printed', 9, 8, 2));
  const neither = counted(`${carrying}\nCount: 7 sts\nNext row: k7`);
  assert.deepEqual(neither.slice(2), [
    coloured('red', 9, 'count-differs', { made: 9, says: 7 }),
    settled(green(7), 'printed', 9, 7, 3),
  ]);
  assert.deepEqual(counted(`${carrying}\nNext row x0: k3 (8 sts)`)[2], settled(green(8), 'printed', 9, 8, 2));
});

test('under doubt, a stated count still settles, and one equal to neither is grey and forgets the other', () => {
  const divided = `${carrying}\nNext row: k2, bo2, k to end`;
  const equal = counted(`${divided}\nCount: 6 sts\nNext row: k5`);
  assert.deepEqual(equal.slice(2), [
    green(7),
    settled(green(6), 'printed', 9, 8, 2),
    coloured('red', null, 'row-works', { works: 5, have: 6 }),
  ]);
  const neither = counted(`${divided}\nCount: 5 sts\nNext row: k6`);
  assert.deepEqual(neither.slice(3), [
    doubted(5, 'count-differs', { made: 7, says: 5 }, 'divided'),
    coloured('red', null, 'row-works', { works: 6, have: 5 }),
  ]);
});

test('Repeat the last passes over Note, Count and lines outside their only list', () => {
  const results = everySize(
    [
      'Sizes: 2',
      'Cast on 10 stitches',
      'Next row: k2tog, k to end',
      'Note: the decrease row',
      'Count: 9 sts',
      'Size 2 only: Next row: m1, k to end',
      'Repeat the last 1 lines 2 more times (7 (12) sts)',
    ].join('\n'),
  );
  assert.deepEqual(results[6], [green(7), green(12)]);
});

test('Repeat the last counts Work even and a row worked 0 times among its lines, and they do nothing', () => {
  const reading = 'Sizes: 2\nCast on 10 stitches\nNext row: k2tog, k to end\nWork even: 3 rows\nNext row x0 (1): k2tog, k to end';
  assert.deepEqual(everySize(`${reading}\nRepeat the last 3 lines 1 more time`)[5], [green(8), green(6)]);
  assert.deepEqual(everySize(`${reading}\nRepeat the last 2 lines 1 more time`)[5], [green(9), green(7)]);
});

test('Repeat the last works a Next row xK line K times each time over', () => {
  assert.deepEqual(
    counted('Cast on 10 stitches\nNext row x2: k2tog, k to end\nRepeat the last 1 lines 2 more times')[2],
    green(4),
  );
});

test('Repeat the last that reaches any other kind of line, or an unreadable row, is grey', () => {
  const others = [
    'Set aside 1 stitches',
    'Bind off the remaining 10 stitches',
    'Chart: chart A',
    'Unclear: wrap and turn',
    'knit a while',
    'Next row: k5 (5), k to end',
    'Sizes: 1',
    'Next row: k2, frob, k to end',
  ];
  for (const other of others) {
    const results = counted(`Cast on 10 stitches\nNext row: k10\n${other}\nRepeat the last 2 lines 1 more time`);
    assert.deepEqual(results[3], coloured('grey', null, 'repeat-reaches'), other);
  }
});

test('Repeat the last that reaches an earlier Repeat the last or the start of the piece is grey', () => {
  const results = counted(
    [
      'Cast on 10 stitches',
      'Next row: k2tog, k to end',
      'Repeat the last 1 lines 1 more time',
      'Repeat the last 1 lines 1 more time',
      'Repeat the last 3 lines 1 more time',
    ].join('\n'),
  );
  assert.deepEqual(results.slice(2), [green(8), coloured('grey', null, 'repeat-reaches'), coloured('grey', null, 'repeat-reaches')]);
  assert.deepEqual(
    counted('Cast on 10 stitches\nNext row: k10\nCast on 8 stitches\nRepeat the last 1 lines 1 more time')[3],
    coloured('grey', null, 'repeat-reaches'),
  );
});

test('a Repeat the last that cannot reach takes its stated count and sets doubt, before the count is used', () => {
  const results = counted('Start with unknown stitches\nRepeat the last 1 lines 1 more time (8 sts)\nNext row: k9');
  assert.deepEqual(results.slice(1), [
    coloured('grey', 8, 'repeat-reaches'),
    doubted(null, 'row-works', { works: 9, have: 8 }, 'unreadable'),
  ]);
});

test('Repeat the last on a count not known is grey, with the count stated or not known', () => {
  const unknown = 'Cast on 10 stitches\nNext row: k5\nRepeat the last 1 lines 1 more time';
  assert.deepEqual(counted(unknown)[2], coloured('grey', null, 'count-not-known'));
  assert.deepEqual(counted(`${unknown} (5 sts)\nNext row: k5`).slice(2), [coloured('grey', 5, 'count-not-known'), green(5)]);
});

test('Repeat the last works a red row again, on both counts when two are carried', () => {
  const wrongRow = counted('Cast on 10 stitches\nNext row: k9\nCount: 9 sts\nRepeat the last 1 lines 1 more time');
  assert.deepEqual(wrongRow[3], green(9));
  const results = counted(`${carrying}\nRepeat the last 1 lines 1 more time\nCount: 7 sts`);
  assert.deepEqual(results.slice(2), [green(8), settled(green(7), 'printed', 9, 8, 2)]);
});

test('Repeat the last compares only its own stated count, once, after the last time', () => {
  const reading = 'Cast on 10 stitches\nNext row: k2tog, k to end (9 sts)\nRepeat the last 1 lines 3 more times';
  assert.deepEqual(counted(`${reading} (6 sts)`)[2], green(6));
  assert.deepEqual(counted(`${reading} (7 sts)`)[2], coloured('red', 6, 'count-differs', { made: 6, says: 7 }));
});

test('Repeat the last stops at its first wrong time', () => {
  assert.deepEqual(
    counted('Cast on 4 stitches\nNext row: k2tog, k to end\nRepeat the last 1 lines 5 more times')[2],
    coloured('red', null, 'needs-at-least', { needs: 2, have: 1 }),
  );
});
