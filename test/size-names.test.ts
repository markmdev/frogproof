import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { pastedSizeNames } from '../site/src/size-names.ts';

describe('pastedSizeNames', () => {
  test('extracts size names from "Sizes: Child (Adult)" with 2 sizes', () => {
    const result = pastedSizeNames(['Sizes: Child (Adult)'], 2);
    assert.deepEqual(result, ['Child', 'Adult']);
  });

  test('extracts size names from "Size: S (M, L, XL)" with 4 sizes', () => {
    const result = pastedSizeNames(['Size: S (M, L, XL)'], 4);
    assert.deepEqual(result, ['S', 'M', 'L', 'XL']);
  });

  test('extracts size names from "Sizes XS[S, M, L, XL, 2X]" with 6 sizes', () => {
    const result = pastedSizeNames(['Sizes XS[S, M, L, XL, 2X]'], 6);
    assert.deepEqual(result, ['XS', 'S', 'M', 'L', 'XL', '2X']);
  });

  test('returns empty array when count does not match (Sizes: 32 (36, 40) with 2)', () => {
    const result = pastedSizeNames(['Sizes: 32 (36, 40)'], 2);
    assert.deepEqual(result, []);
  });

  test('returns empty array when no sizes line is present', () => {
    const result = pastedSizeNames(['Row 1: k to end', 'Row 2: p to end'], 2);
    assert.deepEqual(result, []);
  });

  test('handles trailing period in size names', () => {
    const result = pastedSizeNames(['Sizes: S (M, L).'], 3);
    assert.deepEqual(result, ['S', 'M', 'L']);
  });

  test('filters out "only" in size names', () => {
    const result = pastedSizeNames(['Sizes: S (M, L, XL only)'], 4);
    assert.deepEqual(result, ['S', 'M', 'L', 'XL']);
  });

  test('handles slash separator', () => {
    const result = pastedSizeNames(['Size: S/M/L'], 3);
    assert.deepEqual(result, ['S', 'M', 'L']);
  });

  test('returns empty array when count is too high', () => {
    const result = pastedSizeNames(['Size: S (M)'], 3);
    assert.deepEqual(result, []);
  });

  test('uses first matching line', () => {
    const result = pastedSizeNames(['Size: S (M, L)', 'Sizes: 1 (2, 3)'], 3);
    assert.deepEqual(result, ['S', 'M', 'L']);
  });
});
