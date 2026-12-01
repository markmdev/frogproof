import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatScore, hasRed, isHit, parseExpected, type Expected, type Hit } from '../src/score/score.ts';
import type { Colour, Result, SizeResult } from '../src/counter/result.ts';

// A result of `count` lines (numbered 1 … count) in `sizes` sizes: every line green except the reds given,
// as line → the sizes in which it is red.
function result(sizes: number, count: number, reds: Record<number, number[]> = {}): Result {
  const lines = Array.from({ length: count }, (_, i) => {
    const line = i + 1;
    const at = (size: number): SizeResult => {
      const colour: Colour = reds[line]?.includes(size) ? 'red' : 'green';
      return { worked: true, colour, count: 10 };
    };
    return {
      line,
      text: `Next row: k to end`,
      kind: 'NextRow' as const,
      sizes: Array.from({ length: sizes }, (_, k) => at(k + 1)),
    };
  });
  return { sizes, lines };
}

const hit = (part: [number, number], lines: number[], sizes: Hit['sizes'], corrected: number[]): Hit => ({
  part,
  lines,
  sizes,
  corrected,
});

const expected = (sizes: number, hits: Hit[]): Expected => ({ title: 'A made-up pattern', source: 'https://example.com/made-up', sizes, hits });

test('isHit: the first red inside part is one of lines and the corrected lines are not red', () => {
  const e = expected(1, [hit([2, 8], [4, 5], 'all', [4, 5])]);
  assert.equal(isHit(e, result(1, 10, { 5: [1] }), result(1, 10)), true);
});

test('isHit: an earlier false red inside part makes a later right red a miss', () => {
  const e = expected(1, [hit([2, 8], [5], 'all', [5])]);
  assert.equal(isHit(e, result(1, 10, { 3: [1], 5: [1] }), result(1, 10)), false);
});

test('isHit: a red outside part is ignored', () => {
  const e = expected(1, [hit([4, 8], [5], 'all', [5])]);
  assert.equal(isHit(e, result(1, 10, { 2: [1], 5: [1], 9: [1] }), result(1, 10)), true);
});

test('isHit: no red inside part is a miss', () => {
  const e = expected(1, [hit([4, 8], [5], 'all', [5])]);
  assert.equal(isHit(e, result(1, 10, { 2: [1], 9: [1] }), result(1, 10)), false);
});

test('isHit: a corrected line still red is a miss', () => {
  const e = expected(1, [hit([2, 8], [5], 'all', [5, 6])]);
  assert.equal(isHit(e, result(1, 10, { 5: [1] }), result(1, 10, { 6: [1] })), false);
});

test('isHit: a red in corrected.txt outside the corrected lines does not matter', () => {
  const e = expected(1, [hit([2, 8], [5], 'all', [5])]);
  assert.equal(isHit(e, result(1, 10, { 5: [1] }), result(1, 10, { 7: [1] })), true);
});

test('isHit: "all" means every size from 1 to the number of sizes', () => {
  const e = expected(3, [hit([2, 8], [5], 'all', [5])]);
  assert.equal(isHit(e, result(3, 10, { 5: [3] }), result(3, 10)), true);
  assert.equal(isHit(e, result(3, 10), result(3, 10)), false);
});

test('isHit: a list of sizes looks only at those sizes', () => {
  const e = expected(4, [hit([2, 8], [5], [2, 3], [5])]);
  assert.equal(isHit(e, result(4, 10, { 5: [3] }), result(4, 10)), true);
  assert.equal(isHit(e, result(4, 10, { 5: [1, 4] }), result(4, 10)), false);
});

test('isHit: both rules hold in the same size', () => {
  const e = expected(2, [hit([2, 8], [5], 'all', [5])]);
  // size 1 finds the error but stays red after the correction; size 2 finds nothing
  assert.equal(isHit(e, result(2, 10, { 5: [1] }), result(2, 10, { 5: [1] })), false);
  // size 1 finds it and the correction clears it in size 1, while size 2 stays red in corrected.txt
  assert.equal(isHit(e, result(2, 10, { 5: [1] }), result(2, 10, { 5: [2] })), true);
});

test('isHit: a size not worked on a line is not red there', () => {
  const e = expected(2, [hit([2, 8], [5], 'all', [5])]);
  const original = result(2, 10, { 3: [2], 5: [2] });
  original.lines[2].sizes[1] = { worked: false };
  assert.equal(isHit(e, original, result(2, 10)), true);
});

test('isHit: two entries where only the second hits', () => {
  const e = expected(1, [hit([2, 4], [3], 'all', [3]), hit([6, 9], [7], 'all', [7])]);
  assert.equal(isHit(e, result(1, 10, { 2: [1], 7: [1] }), result(1, 10)), true);
  assert.equal(isHit(e, result(1, 10, { 2: [1], 6: [1], 7: [1] }), result(1, 10)), false);
});

test('isHit: no hits is a miss', () => {
  assert.equal(isHit({ title: 'A made-up pattern', source: 'https://example.com/made-up', sizes: 1 }, result(1, 3, { 1: [1] }), result(1, 3)), false);
});

test('hasRed: any line red in any size', () => {
  assert.equal(hasRed(result(3, 5)), false);
  assert.equal(hasRed(result(3, 5, { 4: [3] })), true);
  const grey = result(2, 2);
  grey.lines[0].sizes[0] = { worked: true, colour: 'grey', count: null };
  grey.lines[1].sizes[1] = { worked: false };
  assert.equal(hasRed(grey), false);
});

const smallFile = 'sets/small/made-up/expected.json';
const garmentFile = 'sets/garments/made-up/expected.json';
const cleanFile = 'sets/clean/made-up/expected.json';

const smallJson = () => ({
  title: 'Made-up Dishcloth',
  by: 'Someone',
  source: 'https://example.com/made-up',
  correction: 'Cast on 30, not 40.',
  hits: [{ part: [2, 12], lines: [2, 3, 4], sizes: 'all', corrected: [2, 3, 4] }],
  sizes: 1,
});

const garmentJson = () => ({
  title: 'Made-up Pullover',
  by: 'Someone',
  source: 'https://example.com/made-up',
  correction: 'Size 2: 88 sts, not 86.',
  sizes: 5,
  hits: [
    { part: [10, 30], lines: [14], sizes: [1, 2, 3, 5], corrected: [14] },
    { part: [40, 60], lines: [41, 42], sizes: 'all', corrected: [41, 42] },
  ],
});

test('parseExpected: the shape of small/', () => {
  assert.deepEqual(parseExpected(smallJson(), smallFile), {
    title: 'Made-up Dishcloth',
    source: 'https://example.com/made-up',
    sizes: 1,
    hits: [{ part: [2, 12], lines: [2, 3, 4], sizes: 'all', corrected: [2, 3, 4] }],
  });
});

test('parseExpected: the shape of garments/, sizes as a list and as "all"', () => {
  assert.deepEqual(parseExpected(garmentJson(), garmentFile), {
    title: 'Made-up Pullover',
    source: 'https://example.com/made-up',
    sizes: 5,
    hits: [
      { part: [10, 30], lines: [14], sizes: [1, 2, 3, 5], corrected: [14] },
      { part: [40, 60], lines: [41, 42], sizes: 'all', corrected: [41, 42] },
    ],
  });
});

test('parseExpected: the shape of clean/, with no hits', () => {
  const json = { title: 'Made-up Hat', by: 'Someone', source: 'https://example.com/made-up', sizes: 7 };
  assert.deepEqual(parseExpected(json, cleanFile), {
    title: 'Made-up Hat',
    source: 'https://example.com/made-up',
    sizes: 7,
  });
  const { source: _, ...noSource } = json;
  assert.throws(() => parseExpected(noSource, cleanFile), /source/);
});

test('parseExpected: the set is the folder two levels above the file, with either separator', () => {
  const { hits: _, ...noHits } = smallJson();
  assert.throws(() => parseExpected(noHits, 'C:\\repo\\sets\\small\\made-up\\expected.json'), /hits/);
  assert.throws(() => parseExpected(noHits, '/repo/sets/garments/made-up/expected.json'), /hits/);
  assert.throws(() => parseExpected(noHits, '/repo/sets/fresh/made-up/expected.json'), /hits/);
  assert.deepEqual(parseExpected(noHits, '/repo/sets/clean/made-up/expected.json'), {
    title: 'Made-up Dishcloth',
    source: 'https://example.com/made-up',
    sizes: 1,
  });
});

test('parseExpected: a broken shape throws with the file and what is wrong', () => {
  const broken: [string, unknown, string, RegExp][] = [
    ['not an object', [], smallFile, /not an object/],
    ['null', null, cleanFile, /not an object/],
    ['no title', { ...smallJson(), title: undefined }, smallFile, /title/],
    ['empty title', { ...smallJson(), title: '' }, cleanFile, /title/],
    ['no source', { title: 'X', sizes: 1 }, cleanFile, /source/],
    ['no sizes', { title: 'X', source: 'https://example.com/x' }, cleanFile, /sizes/],
    ['sizes 0', { ...smallJson(), sizes: 0 }, smallFile, /sizes/],
    ['sizes as text', { ...smallJson(), sizes: '1' }, smallFile, /sizes/],
    ['no hits', { ...smallJson(), hits: undefined }, smallFile, /hits is missing/],
    ['hits not a list', { ...smallJson(), hits: {} }, garmentFile, /hits is missing/],
    ['an entry not an object', { ...smallJson(), hits: [3] }, smallFile, /hits\[0\] is not an object/],
  ];
  const entry = { part: [2, 12], lines: [2], sizes: 'all', corrected: [2] };
  const badEntries: [string, Record<string, unknown>, RegExp][] = [
    ['part of three', { part: [1, 2, 3] }, /hits\[1\]\.part/],
    ['no part', { part: undefined }, /hits\[1\]\.part/],
    ['part with 0', { part: [0, 4] }, /hits\[1\]\.part/],
    ['no lines', { lines: undefined }, /hits\[1\]\.lines/],
    ['lines as text', { lines: ['2'] }, /hits\[1\]\.lines/],
    ['sizes as other words', { sizes: 'some' }, /hits\[1\]\.sizes/],
    ['no sizes', { sizes: undefined }, /hits\[1\]\.sizes/],
    ['no corrected', { corrected: undefined }, /hits\[1\]\.corrected/],
    ['corrected with a fraction', { corrected: [2.5] }, /hits\[1\]\.corrected/],
  ];
  for (const [what, change, pattern] of badEntries) {
    broken.push([what, { ...garmentJson(), hits: [entry, { ...entry, ...change }] }, garmentFile, pattern]);
  }
  for (const [what, json, file, pattern] of broken) {
    assert.throws(
      () => parseExpected(json, file),
      (e: unknown) => e instanceof Error && e.message.startsWith(`${file}: `) && pattern.test(e.message),
      what,
    );
  }
});

test('formatScore: patterns by set then folder name, a blank line, then one total per set', () => {
  const out = formatScore([
    { set: 'clean', name: 'hat', red: true },
    { set: 'garments', name: 'pullover', hit: false },
    { set: 'small', name: 'mitts', hit: false },
    { set: 'clean', name: 'cowl', red: false },
    { set: 'small', name: 'dishcloth', hit: true },
    { set: 'garments', name: 'cardigan-long-name', hit: true },
    { set: 'fresh', name: 'vest', hit: true },
  ]);
  assert.equal(
    out,
    [
      'small     dishcloth           hit',
      'small     mitts               miss',
      'garments  cardigan-long-name  hit',
      'garments  pullover            miss',
      'fresh     vest                hit',
      'clean     cowl                no red',
      'clean     hat                 red',
      '',
      'small     1 of 2 hits',
      'garments  1 of 2 hits',
      'fresh     1 of 1 hits',
      'clean     1 of 2 with a red line',
    ].join('\n'),
  );
});

test('formatScore: totals come from the patterns given, and a set with none shows 0 of 0', () => {
  const out = formatScore([
    { set: 'small', name: 'a', hit: true },
    { set: 'small', name: 'b', hit: true },
    { set: 'small', name: 'c', hit: false },
  ]);
  assert.deepEqual(out.split('\n').slice(-5), [
    '',
    'small     2 of 3 hits',
    'garments  0 of 0 hits',
    'fresh     0 of 0 hits',
    'clean     0 of 0 with a red line',
  ]);
});
