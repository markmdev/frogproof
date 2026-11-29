import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Checked } from '../src/number-check/index.ts';
import { bands } from '../site/src/bands.ts';

const entry = (from?: number, to?: number): Checked => ({
  text: '',
  written: '',
  replaced: false,
  ...(from !== undefined && { source: to === undefined ? { from } : { from, to } }),
});

const shape = (checked: Checked[], lineCount: number) =>
  bands(checked, lineCount).map((band) => [band.line, band.entries]);

test('one band per pattern line, in order, empty when nothing is read there', () => {
  assert.deepEqual(shape([entry(2)], 4), [[1, []], [2, [0]], [3, []], [4, []]]);
  assert.deepEqual(shape([], 2), [[1, []], [2, []]]);
});

test('an entry goes to the first line of its source', () => {
  assert.deepEqual(shape([entry(1, 3), entry(4)], 4), [[1, [0]], [2, []], [3, []], [4, [1]]]);
});

test('entries that share a source line stay in reading order in one band', () => {
  assert.deepEqual(shape([entry(2), entry(1), entry(2, 3), entry(2)], 3), [[1, [1]], [2, [0, 2, 3]], [3, []]]);
});

test('an unsourced entry goes to the band of the next sourced entry', () => {
  assert.deepEqual(shape([entry(), entry(), entry(3), entry(), entry(5)], 5), [
    [1, []],
    [2, []],
    [3, [0, 1, 2]],
    [4, []],
    [5, [3, 4]],
  ]);
});

test('an unsourced entry after the last sourced one goes to that last sourced entry\'s band', () => {
  assert.deepEqual(shape([entry(2), entry(), entry()], 3), [[1, []], [2, [0, 1, 2]], [3, []]]);
  assert.deepEqual(shape([entry(3), entry(1), entry()], 3), [[1, [1, 2]], [2, []], [3, [0]]]);
});

test('with no sourced entry at all, every entry goes to band 1', () => {
  assert.deepEqual(shape([entry(), entry()], 3), [[1, [0, 1]], [2, []], [3, []]]);
});
