import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitItems } from '../site/src/read-stream.ts';

test('splitItems: empty buffer and chunk', () => {
  const { items, rest } = splitItems('', '');
  assert.deepEqual(items, []);
  assert.equal(rest, '');
});

test('splitItems: single complete item', () => {
  const { items, rest } = splitItems('', '{"line":"Row 1: k to end"}\n');
  assert.deepEqual(items, [{ line: 'Row 1: k to end' }]);
  assert.equal(rest, '');
});

test('splitItems: multiple complete items', () => {
  const { items, rest } = splitItems('', '{"line":"Row 1"}\n{"line":"Row 2"}\n');
  assert.deepEqual(items, [{ line: 'Row 1' }, { line: 'Row 2' }]);
  assert.equal(rest, '');
});

test('splitItems: incomplete item in chunk becomes rest', () => {
  const { items, rest } = splitItems('', '{"line":"Row 1"}');
  assert.deepEqual(items, []);
  assert.equal(rest, '{"line":"Row 1"}');
});

test('splitItems: buffer with partial plus chunk completes item', () => {
  const { items, rest } = splitItems('{"line":"Ro', 'w 1"}\n');
  assert.deepEqual(items, [{ line: 'Row 1' }]);
  assert.equal(rest, '');
});

test('splitItems: item split across multiple chunks', () => {
  let result = splitItems('', '{"li');
  assert.deepEqual(result.items, []);
  assert.equal(result.rest, '{"li');
  
  result = splitItems(result.rest, 'ne":"R');
  assert.deepEqual(result.items, []);
  assert.equal(result.rest, '{"line":"R');
  
  result = splitItems(result.rest, 'ow 1"}\n');
  assert.deepEqual(result.items, [{ line: 'Row 1' }]);
  assert.equal(result.rest, '');
});

test('splitItems: complete item then partial in same chunk', () => {
  const { items, rest } = splitItems('', '{"line":"Row 1"}\n{"line":"Ro');
  assert.deepEqual(items, [{ line: 'Row 1' }]);
  assert.equal(rest, '{"line":"Ro');
});

test('splitItems: end item', () => {
  const { items, rest } = splitItems('', '{"end":"complete"}\n');
  assert.deepEqual(items, [{ end: 'complete' }]);
  assert.equal(rest, '');
});

test('splitItems: refused item', () => {
  const { items, rest } = splitItems('', '{"refused":"turnstile"}\n');
  assert.deepEqual(items, [{ refused: 'turnstile' }]);
  assert.equal(rest, '');
});

test('splitItems: state item with opens', () => {
  const { items, rest } = splitItems('', '{"state":"day","opens":"2025-06-11T00:00:00.000Z"}\n');
  assert.deepEqual(items, [{ state: 'day', opens: '2025-06-11T00:00:00.000Z' }]);
  assert.equal(rest, '');
});

test('splitItems: blank lines are skipped', () => {
  const { items, rest } = splitItems('', '{"line":"Row 1"}\n\n{"line":"Row 2"}\n');
  assert.deepEqual(items, [{ line: 'Row 1' }, { line: 'Row 2' }]);
  assert.equal(rest, '');
});

test('splitItems: malformed JSON is skipped', () => {
  const { items, rest } = splitItems('', '{"line":"Row 1"}\nnot json\n{"line":"Row 2"}\n');
  assert.deepEqual(items, [{ line: 'Row 1' }, { line: 'Row 2' }]);
  assert.equal(rest, '');
});

test('splitItems: newline in middle of chunk splits correctly', () => {
  const { items, rest } = splitItems('', '{"line":"Row 1"}\n{"end":"complete"}\n');
  assert.deepEqual(items, [{ line: 'Row 1' }, { end: 'complete' }]);
  assert.equal(rest, '');
});
