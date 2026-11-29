import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  columnHead,
  countsLine,
  headline,
  noRedLine,
  pastedTitleLine,
  sizeLead,
} from '../site/src/words.ts';

test('headline: the three forms', () => {
  assert.deepEqual(headline({ reading: false, redLines: 3 }), { text: "3 lines don't add up", tone: 'bad' });
  assert.deepEqual(headline({ reading: false, redLines: 1 }), { text: "1 line doesn't add up", tone: 'bad' });
  assert.deepEqual(headline({ reading: false, redLines: 0 }), { text: 'It adds up', tone: 'good' });
  assert.deepEqual(headline({ reading: true, at: 10, of: 17 }), { text: 'Reading line 10 of 17', tone: 'chalk' });
  assert.equal(noRedLine, 'Nothing to frog: no row to rip back.');
});

test('counts line: numbers apart from words, "so far" at the end', () => {
  const joined = (soFar: boolean): string =>
    countsLine(14, 2, soFar)
      .map((part) => part.text)
      .join('');
  assert.equal(joined(false), "14 add up · 2 it can't follow");
  assert.equal(joined(true), "14 add up · 2 it can't follow so far");
  assert.deepEqual(
    countsLine(14, 2, false).filter((part) => part.number).map((part) => part.text),
    ['14', '2'],
  );
});

test('sentence leads', () => {
  assert.equal(sizeLead(['4X'], 7), 'Size 4X:');
  assert.equal(sizeLead(['S', 'M'], 7), 'Sizes S and M:');
  assert.equal(sizeLead(['S', 'M', 'L'], 7), 'Sizes S, M and L:');
  assert.equal(sizeLead(['S', 'M'], 2), 'Every size:');
  assert.equal(sizeLead(['1'], 1), '');
});

test('column head and pasted title line', () => {
  assert.equal(columnHead(false), 'WHAT THE MODEL READ, AND THE STITCHES AFTER EACH LINE');
  assert.equal(columnHead(true), 'WHAT THE MODEL READ, AND THE STITCHES AFTER EACH LINE, SIZE BY SIZE');
  assert.equal(pastedTitleLine(17, 3), 'Pasted just now · 17 lines, 3 sizes');
  assert.equal(pastedTitleLine(1, 1), 'Pasted just now · 1 line, 1 size');
});
