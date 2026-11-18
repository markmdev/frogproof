import { test } from 'node:test';
import assert from 'node:assert/strict';
import { check } from '../src/counter/check.ts';
import type { Colour, Settlement, SizeResult } from '../src/counter/result.ts';

const reading = `Sizes: 7
Cast on 66 (72, 80, 86, 92, 98, 106) stitches
Next row: k1, k2tog, k to last 3 sts, ssk, k1 (64 (70, 78, 84, 90, 96, 104) sts)
Repeat the last 1 lines 4 more times (56 (62, 70, 76, 82, 88, 96) sts)
Next row x2: bo3 (4, 4, 5, 5, 6, 6), k to end (50 (54, 62, 66, 72, 76, 84) sts)
Next row: k1, k2tog, k to last 3 sts, ssk, k1 (48 (52, 60, 64, 70, 74, 82) sts)
Repeat the last 1 lines 5 (5, 3, 3, 2, 2, 0) more times (38 (42, 54, 58, 66, 70, 72) sts)
Next row x2 (4, 9, 11, 15, 16, 22): k1, k2tog, k to last 3 sts, ssk, k1 (24 (24, 36, 36, 36, 38, 38) sts)
Row 1: k1, k2tog, k to marker, bo10 (10, 12, 12, 12, 14, 14), k to last 3 sts, ssk, k1
Count: 11 sts each side
Set aside 11 stitches
Row 3: k1, k2tog, k to last 3 sts, ssk, k1 (9 sts)
Row 5: k to last 3 sts, ssk, k1 (8 sts)
Row 7: k1, k2tog, k to last 3 sts, ssk, k1 (6 sts)
Row 9: k to last 3 sts, ssk, k1 (5 sts)
Row 11: k1, k2tog, k to last 3 sts, ssk, k1 (3 sts)
`;

type Expected = {
  colour: Colour | null;
  count: number | null;
  reason?: { code: string; values: Record<string, number> };
  settles?: Settlement;
};

const none = (count: number | null): Expected => ({ colour: null, count });
const green = (count: number): Expected => ({ colour: 'green', count });
const differs = (count: number, made: number, says: number): Expected => ({
  colour: 'red',
  count,
  reason: { code: 'count-differs', values: { made, says } },
});
const settlesOwn = (count: number, made: number, printed: number, line: number): Expected => ({
  colour: 'green',
  count,
  settles: { kept: 'own', made, printed, line },
});
const all = (e: Expected): Expected[] => Array.from({ length: 7 }, () => e);

const expected: Expected[][] = [
  all(none(null)),
  [66, 72, 80, 86, 92, 98, 106].map(none),
  [64, 70, 78, 84, 90, 96, 104].map(green),
  [56, 62, 70, 76, 82, 88, 96].map(green),
  [50, 54, 62, 66, 72, 76, 84].map(green),
  [48, 52, 60, 64, 70, 74, 82].map(green),
  [...[38, 42, 54, 58, 66, 70].map(green), differs(82, 82, 72)],
  [differs(34, 34, 24), differs(34, 34, 24), green(36), green(36), green(36), green(38), settlesOwn(38, 82, 72, 7)],
  all(green(22)),
  [settlesOwn(22, 34, 24, 8), settlesOwn(22, 34, 24, 8), ...all(green(22)).slice(2)],
  all(green(11)),
  all(green(9)),
  all(green(8)),
  all(green(6)),
  all(green(5)),
  all({ colour: 'red', count: 3, reason: { code: 'needs-at-least', values: { needs: 6, have: 5 } } }),
];

const actual = (r: SizeResult): Expected | 'not worked' => {
  if (!r.worked) return 'not worked';
  return {
    colour: r.colour,
    count: r.count,
    ...(r.reason ? { reason: { code: r.reason.code, values: r.reason.values as Record<string, number> } } : {}),
    ...(r.settles ? { settles: r.settles } : {}),
  };
};

const result = check(reading);

test('the worked example has 16 lines in 7 sizes', () => {
  assert.equal(result.sizes, 7);
  assert.equal(result.lines.length, 16);
});

for (const [index, sizes] of expected.entries()) {
  test(`the worked example, line ${index + 1}`, () => {
    const line = result.lines[index];
    assert.equal(line.line, index + 1);
    for (const [k, want] of sizes.entries()) {
      assert.deepEqual(actual(line.sizes[k]), want, `line ${index + 1}, size ${k + 1}`);
    }
  });
}
