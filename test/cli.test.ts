import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { check } from '../src/counter/check.ts';
import { formatCheck } from '../src/cli/format-check.ts';
import type { Result } from '../src/counter/result.ts';

const workedExample = `Sizes: 7
Cast on 66 (72, 80, 86, 92, 98, 106) stitches
Next row: k1, k2tog, k to last 3 sts, ssk, k1 (64 (70, 78, 84, 90, 96, 104) sts)
Repeat the last 1 lines 4 more times (56 (62, 70, 76, 82, 88, 96) sts)
Next row x2: bo3 (4, 4, 5, 5, 6, 6), k to end (50 (54, 62, 66, 72, 76, 84) sts)
Next row: k1, k2tog, k to last 3 sts, ssk, k1 (48 (52, 60, 64, 70, 74, 82) sts)
Repeat the last 1 lines 5 (5, 3, 3, 2, 2, 0) more times (38 (42, 54, 58, 66, 70, 72) sts)
Next row x2 (4, 9, 11, 15, 16, 22): k1, k2tog, k to last 3 sts, ssk, k1 (24 (24, 36, 36, 36, 38, 38) sts)
`;

const blockOf = (text: string, line: number): string => {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.startsWith(String(line).padStart(3) + '  '));
  const end = lines.findIndex((l, i) => i > start && /^\s{0,2}\d/.test(l));
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
};

test('a green line that settles shows the settlement in the message column (design example 1)', () => {
  assert.equal(
    blockOf(formatCheck(check(workedExample)), 8),
    [
      '  8  Next row x2 (4, 9, 11, 15, 16, 22): k1, k2tog, k to last 3 sts, ssk, k1 (24 (24, 36, 36, 36, 38, 38) sts)',
      '       size 1  red    34  the rows make 34, the pattern says 24',
      '       size 2  red    34  the rows make 34, the pattern says 24',
      '       size 3  green  36',
      '       size 4  green  36',
      '       size 5  green  36',
      '       size 6  green  38',
      '       size 7  green  38  the rows go on from 82, so the 72 printed on line 7 looks like the misprint',
    ].join('\n'),
  );
});

test('a red line that settles shows the settlement under its message (design example 2)', () => {
  const result: Result = {
    sizes: 1,
    lines: [
      {
        line: 13,
        text: 'Next row: k1, k2tog, k31 (30 sts)',
        kind: 'NextRow',
        sizes: [
          {
            worked: true,
            colour: 'red',
            count: 33,
            reason: { code: 'count-differs', values: { made: 33, says: 30 } },
            settles: { kept: 'own', made: 34, printed: 32, line: 12 },
          },
        ],
      },
    ],
  };
  assert.equal(
    formatCheck(result),
    [
      ' 13  Next row: k1, k2tog, k31 (30 sts)',
      '       size 1  red    33  the rows make 33, the pattern says 30',
      '                          the rows go on from 34, so the 32 printed on line 12 looks like the misprint',
    ].join('\n'),
  );
});

test('no colour, an unknown count, a grey reason with its doubt, and a size not worked', () => {
  const result: Result = {
    sizes: 3,
    lines: [
      {
        line: 4,
        text: 'Next row: k to end (20 (-, 30) sts)',
        kind: 'NextRow',
        sizes: [
          { worked: true, colour: null, count: null },
          { worked: false },
          {
            worked: true,
            colour: 'grey',
            count: 30,
            reason: { code: 'count-differs', values: { made: 28, says: 30 }, doubt: 'chart' },
          },
        ],
      },
    ],
  };
  assert.equal(
    formatCheck(result),
    [
      '  4  Next row: k to end (20 (-, 30) sts)',
      '       size 1  -      ?',
      '       size 2  -          not worked in this size',
      '       size 3  grey   30  the rows make 28, the pattern says 30, but a chart came before',
    ].join('\n'),
  );
});

const root = fileURLToPath(new URL('..', import.meta.url));

const runCheck = (...args: string[]) =>
  spawnSync(process.execPath, ['--import', 'tsx', 'src/cli/check.ts', ...args], { cwd: root, encoding: 'utf8' });

test('check with no argument exits non-zero with the usage on stderr', () => {
  const run = runCheck();
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /usage: npm run check -- <reading\.txt>/);
  assert.equal(run.stdout, '');
});

test('check with a missing path exits non-zero and names the path on stderr', () => {
  const missing = '.kiro-run/missing.txt';
  assert.equal(existsSync(new URL(`../${missing}`, import.meta.url)), false);
  const run = runCheck(missing);
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /\.kiro-run\/missing\.txt: .*ENOENT/);
  assert.equal(run.stdout, '');
});
