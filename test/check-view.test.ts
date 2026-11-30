import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bandLines } from '../site/src/bands.ts';
import {
  cellContent,
  chipFor,
  changedNumbers,
  foundRows,
  lineCounts,
  marks,
  sentences,
  sizeNames,
  type Notes,
} from '../site/src/check-view.ts';
import { check } from '../src/counter/check.ts';
import { numberCheck, type Checked } from '../src/number-check/index.ts';
import { headline } from '../site/src/words.ts';
import { readSavedCheck } from '../site/saved-checks.ts';

test('sizeNames: the Check_File sizes, or 1, 2, 3 when they are empty', () => {
  assert.deepEqual(sizeNames(['S', 'M'], 2), ['S', 'M']);
  assert.deepEqual(sizeNames([], 3), ['1', '2', '3']);
  assert.deepEqual(sizeNames([], 1), ['1']);
});

const mossbank = readSavedCheck('mossbank');
const mossbankChecked = numberCheck(mossbank.reading, mossbank.words);
const mossbankResult = check(mossbankChecked.map((c) => c.text).join('\n'));
const mossbankNames = sizeNames(mossbank.info.sizes, mossbankResult.sizes);
const mossbankBandOf = bandLines(mossbankChecked);
const mossbankWordsLines = mossbank.words.split('\n');

test('mossbank: lineCounts and the headline', () => {
  const counts = lineCounts(mossbankResult);
  assert.deepEqual(counts, { addUp: 17, cantFollow: 0, dontAddUp: 4 });
  assert.deepEqual(headline({ reading: false, redLines: counts.dontAddUp }), {
    text: "4 lines don't add up",
    tone: 'bad',
  });
});

test('mossbank: foundRows names every red reading line with its band', () => {
  assert.deepEqual(
    foundRows(mossbankChecked, mossbankResult).map((row) => row.band),
    [9, 10, 20, 27],
  );
});

test('mossbank: the 4X red cell on line 9 reads 82 and "says 72"', () => {
  const [row] = foundRows(mossbankChecked, mossbankResult);
  assert.ok(row);
  const fourX = mossbankNames.indexOf('4X');
  const cell = mossbankResult.lines[row.index]!.sizes[fourX]!;
  assert.deepEqual(cellContent(cell), { text: '82', small: 'says 72' });
});

test('mossbank: the sentence for line 9 names the size and both numbers', () => {
  const [row] = foundRows(mossbankChecked, mossbankResult);
  assert.ok(row);
  const checked = mossbankChecked[row.index]!;
  const line = mossbankResult.lines[row.index]!;
  assert.deepEqual(sentences(checked, line, mossbankNames, mossbankBandOf), [
    { lead: 'Size 4X:', text: 'the rows make 82, the pattern says 72.', tone: 'red' },
  ]);
});

test('mossbank: a settled sentence names the pattern\'s own line, not the reading\'s', () => {
  const rows = foundRows(mossbankChecked, mossbankResult);
  const row = rows[1];
  assert.ok(row);
  assert.equal(row.band, 10);
  const checked = mossbankChecked[row.index]!;
  const line = mossbankResult.lines[row.index]!;
  assert.deepEqual(sentences(checked, line, mossbankNames, mossbankBandOf), [
    { lead: 'Sizes S and M:', text: 'the rows make 34, the pattern says 24.', tone: 'red' },
    {
      lead: 'Size 4X:',
      text: 'the rows go on from 82, so the 72 printed on line 9 looks like the misprint.',
      tone: 'settled',
    },
  ]);
});

test('mossbank: chipFor takes the chip of the note the Found_Row\'s Source covers', () => {
  const rows = foundRows(mossbankChecked, mossbankResult);
  assert.deepEqual(
    rows.map((row) => chipFor(row, mossbank.info.notes as Notes)),
    [
      { words: 'Nobody has corrected this', red: true },
      { words: 'Corrected 7 Aug 2023', red: false },
      { words: 'Corrected 15 May 2023', red: false },
      { words: 'Corrected 15 May 2023', red: false },
    ],
  );
});

test('mossbank: marks the printed number a red size disagrees with', () => {
  const [row] = foundRows(mossbankChecked, mossbankResult);
  assert.ok(row);
  const line = mossbankResult.lines[row.index]!;
  const words = mossbankWordsLines[row.band - 1]!;
  const found = marks(words, line);
  assert.deepEqual(found, [{ from: 191, to: 193 }]);
  assert.equal(words.slice(191, 193), '72');
});

test('mossbank: with no printed count to mark, the whole row is marked', () => {
  const rows = foundRows(mossbankChecked, mossbankResult);
  const row = rows[2];
  assert.ok(row);
  const line = mossbankResult.lines[row.index]!;
  const words = mossbankWordsLines[row.band - 1]!;
  assert.deepEqual(marks(words, line), [{ from: 0, to: words.length }]);
});

test('a Replaced_Line is grey with the sentence that it isn\'t counted', () => {
  const words = 'Cast on 40 sts.\nRow 1: k2, p2 to end (40 sts).';
  const reading = '1| Cast on 50 stitches\n2| Row 1: k2, p2 to end (40 sts)';
  const checked = numberCheck(reading, words);
  const result = check(checked.map((c) => c.text).join('\n'));
  const bandOf = bandLines(checked);
  assert.equal(checked[0]!.replaced, true);
  assert.deepEqual(sentences(checked[0]!, result.lines[0]!, ['1'], bandOf), [
    { lead: '', text: "The reading has a number the pattern doesn't print, so this line isn't counted.", tone: 'grey' },
  ]);
});

test('a grey sentence every worked size shares has no lead', () => {
  const text = 'Sizes: 2\nCast on 10 (10) stitches\nChart: foo';
  const checked: Checked[] = text.split('\n').map((line) => ({ text: line, written: line, replaced: false }));
  const result = check(text);
  const bandOf = bandLines(checked);
  assert.deepEqual(sentences(checked[2]!, result.lines[2]!, ['1', '2'], bandOf), [
    { lead: '', text: 'A chart: the count is carried over it, unchecked.', tone: 'grey' },
  ]);
});

test('a check with no red line: lineCounts has nothing that does not add up', () => {
  const words = 'Cast on 10 stitches.\nRow 1: k10 (10 sts).';
  const reading = '1| Cast on 10 stitches\n2| Row 1: k10 (10 sts)';
  const checked = numberCheck(reading, words);
  const result = check(checked.map((c) => c.text).join('\n'));
  assert.deepEqual(lineCounts(result), { addUp: 1, cantFollow: 0, dontAddUp: 0 });
  assert.deepEqual(foundRows(checked, result), []);
  assert.deepEqual(headline({ reading: false, redLines: 0 }), { text: 'It adds up', tone: 'good' });
});

test('bpt: the set-up row is one band over lines 29 and 30, and the numbers Knitty changed on line 30 are marked', () => {
  const saved = readSavedCheck('bpt');
  const checked = numberCheck(saved.reading, saved.words);
  const result = check(checked.map((c) => c.text).join('\n'));
  const [row] = foundRows(checked, result);
  assert.ok(row);
  assert.deepEqual([row.band, row.last], [29, 30]);
  const line30 = saved.words.split('\n')[29]!;
  const changed = changedNumbers(line30, saved.info.notes['30']!.slip!.words);
  assert.deepEqual(
    changed.map((mark) => line30.slice(mark.from - 3, mark.to)),
    ['p4[4', 'p4[4'],
  );
});
