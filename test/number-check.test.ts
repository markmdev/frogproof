import { test } from 'node:test';
import assert from 'node:assert/strict';
import { numberCheck } from '../src/number-check/index.ts';
import { savedChecks } from '../site/saved-checks.ts';

const words = [
  'Cast on 40 sts.',
  'Row 1: k2, p2 to end (40 sts).',
  'Work as before.',
  'Bind off 12 sts, k to end - 28 sts.',
].join('\n');

const one = (reading: string, patternWords = words) => {
  const [checked] = numberCheck(reading, patternWords);
  assert.ok(checked);
  return checked;
};

const unchanged = (reading: string, patternWords = words) => {
  const checked = one(reading, patternWords);
  assert.equal(checked.replaced, false);
  assert.equal(checked.text, reading);
};

test('a line whose numbers are all printed is handed on unchanged', () => {
  unchanged('1| Cast on 40 stitches');
  unchanged('2| Row 1: k2, p2 to end (40 sts)');
  unchanged('4| Next row: bo12, k to end (28 sts)');
});

test('a line with a number the pattern does not print becomes Unclear with its Source and the pattern words', () => {
  const checked = one('1| Cast on 50 stitches');
  assert.equal(checked.replaced, true);
  assert.equal(checked.text, '1| Unclear: Cast on 40 sts.');
  assert.equal(checked.written, '1| Cast on 50 stitches');
  assert.deepEqual(checked.source, { from: 1 });
});

test('a replaced line over several pattern lines keeps its Source range and joins the words', () => {
  const checked = one('1-2| Next row: k99, k to end');
  assert.equal(checked.replaced, true);
  assert.equal(checked.text, '1-2| Unclear: Cast on 40 sts. Row 1: k2, p2 to end (40 sts).');
  assert.deepEqual(checked.source, { from: 1, to: 2 });
});

test('a replaced line keeps its Sizes only prefix', () => {
  const checked = one('4| Sizes 2-3 only: Next row: bo13, k to end');
  assert.equal(checked.replaced, true);
  assert.equal(checked.text, '4| Sizes 2-3 only: Unclear: Bind off 12 sts, k to end - 28 sts.');
});

test('a stated number printed only on an earlier pattern line is replaced', () => {
  const checked = one('4| Next row: k to end (40 sts)');
  assert.equal(checked.replaced, true);
  assert.equal(checked.text, '4| Unclear: Bind off 12 sts, k to end - 28 sts.');
});

test('a stated count line is checked against its own pattern lines', () => {
  unchanged('4| Count: 28 sts');
  assert.equal(one('4| Count: 40 sts').replaced, true);
  assert.equal(one('4| Count: 14 sts each side').replaced, true);
});

test('a worked number printed only on an earlier pattern line is accepted', () => {
  unchanged('4| Next row: k40');
  unchanged('3| Set aside 40 stitches');
  unchanged('4| Bind off the remaining 40 stitches');
});

test('a worked number printed only on a later pattern line is replaced', () => {
  const checked = one('2| Next row: bo12, k to end');
  assert.equal(checked.replaced, true);
  assert.equal(checked.text, '2| Unclear: Row 1: k2, p2 to end (40 sts).');
});

test('a worked number of a stretch stop and of a group is checked', () => {
  unchanged('2| Row 1: (k2, p2) to last 40 sts');
  assert.equal(one('2| Row 1: k to last 7 sts').replaced, true);
  assert.equal(one('2| Row 1: k to 7 sts before marker').replaced, true);
  assert.equal(one('2| Row 1: (k7, p2) to end').replaced, true);
  assert.equal(one('1| Start with 40 + 12 stitches').replaced, true);
});

test('a line with no Source and a stitch number is replaced with a bare Unclear', () => {
  const checked = one('Cast on 40 stitches');
  assert.equal(checked.replaced, true);
  assert.equal(checked.text, 'Unclear:');
  assert.equal(checked.source, undefined);
});

test('a line with no Source and no stitch number is handed on unchanged', () => {
  unchanged('Next row: k to end');
});

test('blank lines are dropped and every other line is checked', () => {
  const checked = numberCheck('\n1| Cast on 40 stitches\n\n  1| Cast on 50 stitches  \n', words);
  assert.deepEqual(
    checked.map((line) => line.replaced),
    [false, true],
  );
});

const exempt: [string, string, string][] = [
  ['a number of times of a row', 'Next row x7: k to end', 'Work the row.'],
  ['a number of times of a group', 'Next row: (k1, p1) x9, k to end', 'k1 p1'],
  ['the row numbers of a row head', 'Rows 8-9: k to end', 'Work the row.'],
  ['the row numbers of rows repeated', 'Rows 8-9: repeat rows 6-7', 'Work the rows again.'],
  ['the N of Sizes', 'Sizes: 5', 'Five sizes.'],
  ['the position of a size in an only part', 'Sizes 7-9 only: Next row: k to end', 'Work the row.'],
  ['the N and M of a Repeat the last line', 'Repeat the last 3 lines 11 more times', 'Work them again.'],
  ['the N of a stop that is followed by more elements', 'Next row: (k2, p2) to last 5 sts, k1', 'k2 p2 k1'],
  ['the N of Stitch pattern over', 'Stitch pattern over 12 stitches', 'A stitch pattern.'],
  ['the N of Stitch pattern over a multiple of', 'Stitch pattern over a multiple of 8 stitches', 'A stitch pattern.'],
  [
    'the N and M of Stitch pattern over a multiple of N + M',
    'Stitch pattern over a multiple of 8 + 3 stitches',
    'A stitch pattern.',
  ],
  ['the digits of a stitch name', 'Next row: k2tog, k3tog, p2tog, sk2p, m1, c6b, c6f, ssk', 'Decrease.'],
  ['the numbers after Note', 'Note: 99 rows, 15 inches', 'Words.'],
  ['the numbers after Work even', 'Work even: 12 rows, 6 inches', 'Words.'],
  ['the numbers after Chart', 'Chart: rows 5-8 over 24 sts', 'Words.'],
  ['the numbers after Unclear', 'Unclear: 77 sts', 'Words.'],
];

for (const [kind, line, patternWords] of exempt) {
  test(`${kind} is left unchecked`, () => {
    unchanged(`1| ${line}`, patternWords);
  });
}

test('the N of a stop that is last in its body is checked where the one followed by more is not', () => {
  assert.equal(one('1| Next row: (k2, p2) to last 5 sts', 'k2 p2').replaced, true);
  unchanged('1| Next row: (k2, p2) to last 5 sts, k2', 'k2 p2');
});

for (const check of savedChecks()) {
  test(`the Saved_Reading of ${check.name} has no Reading_Line replaced`, () => {
    const checked = numberCheck(check.reading, check.words);
    assert.ok(checked.length > 0);
    assert.deepEqual(
      checked.filter((line) => line.replaced).map((line) => line.written),
      [],
    );
  });
}
