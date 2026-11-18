import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { PerSize } from '../src/notation/types.ts';

test('a PerSize value for several sizes has kind sizes', () => {
  const value: PerSize = { kind: 'sizes', values: [80, 88, '-', 96] };
  assert.equal(value.kind, 'sizes');
});
