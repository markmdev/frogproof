import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { message, plural } from '../src/messages.ts';
import type { ReasonCode } from '../src/counter/reasons.ts';

const wordings: [string, Record<string, number | string>, string][] = [
  ['row-works', { works: 16, have: 15 }, 'the row works 16 stitches, and there are 15'],
  ['stops-then-works', { keep: 3, works: 20 }, 'the row stops 3 stitches before the end and then works 20'],
  ['repeat-does-not-divide', { each: 6, left: 4 }, 'the repeat works 6 stitches at a time, and 4 are left for it'],
  ['needs-at-least', { needs: 12, have: 10 }, 'the row needs at least 12 stitches, and there are 10'],
  ['takes-away', { takes: 8, have: 6 }, 'the row takes away 8 stitches, and there are 6'],
  ['count-differs', { made: 82, says: 72 }, 'the rows make 82, the pattern says 72'],
  ['each-side-differs', { half: 11, whole: 22, made: 24 }, 'it says 11 each side, 22 in all, and the rows make 24'],
  ['sets-aside-too-many', { sets: 30, have: 24 }, 'it sets aside 30 stitches, and there are 24'],
  ['binds-off-wrong', { binds: 20, leave: 22 }, 'it binds off 20 stitches, and the rows before leave 22'],
  ['sizes-mismatch', { found: 3, sizes: 5 }, '3 numbers for 5 sizes'],
  ['count-not-known', {}, 'the count before this row is not known'],
  ['chart', {}, 'a chart: the count is carried over it, unchecked'],
  ['unclear', {}, 'this part could not be read as rows to count'],
  [
    'settled-own',
    { made: 82, printed: 72, line: 7 },
    'the rows go on from 82, so the 72 printed on line 7 looks like the misprint',
  ],
  [
    'settled-printed',
    { printed: 72, line: 7 },
    'the rows go on from the 72 printed on line 7, so a row before line 7 works differently from what is written',
  ],
  ['not-worked', {}, 'not worked in this size'],
  ['unknown-element', { text: 'k2togtbl3' }, 'it cannot follow "k2togtbl3"'],
  ['before-stretch-not-fixed', {}, 'the stitches before the part that runs to the end cannot be counted'],
  ['stops-at-marker', {}, 'the row works to a marker, and where the marker sits is not known'],
  ['after-stretch', {}, 'the row goes on after it has worked to the end'],
  ['repeat-not-fixed', {}, 'the stitches inside the repeat cannot be counted'],
  ['stretch-in-group', {}, 'a repeat holds a part that runs to the end'],
  [
    'rounds-not-known',
    {},
    'the repeat changes the count each time, and how many times it is worked is not known',
  ],
  ['row-never-read', { row: 7 }, 'row 7 is not written out before this line'],
  ['range-backwards', { from: 7, to: 4 }, 'rows 7 to 4 run backwards, so this line was not counted'],
  ['repeat-reaches', {}, 'it repeats a line that could not be followed'],
  ['not-notation', {}, 'this line could not be read'],
  [
    'number-not-printed',
    {},
    "the reading has a number the pattern doesn't print, so this line isn't counted",
  ],
];

test('each code has its exact wording', () => {
  for (const [code, values, expected] of wordings) assert.equal(message(code, values), expected, code);
});

test('a 1 next to a word takes the singular', () => {
  const singular: [string, Record<string, number>, string][] = [
    ['row-works', { works: 1, have: 1 }, 'the row works 1 stitch, and there is 1'],
    ['stops-then-works', { keep: 1, works: 1 }, 'the row stops 1 stitch before the end and then works 1'],
    ['repeat-does-not-divide', { each: 1, left: 1 }, 'the repeat works 1 stitch at a time, and 1 is left for it'],
    ['needs-at-least', { needs: 1, have: 1 }, 'the row needs at least 1 stitch, and there is 1'],
    ['takes-away', { takes: 1, have: 1 }, 'the row takes away 1 stitch, and there is 1'],
    ['count-differs', { made: 1, says: 1 }, 'the rows make 1, the pattern says 1'],
    ['each-side-differs', { half: 1, whole: 1, made: 1 }, 'it says 1 each side, 1 in all, and the rows make 1'],
    ['sets-aside-too-many', { sets: 1, have: 1 }, 'it sets aside 1 stitch, and there is 1'],
    ['binds-off-wrong', { binds: 1, leave: 1 }, 'it binds off 1 stitch, and the rows before leave 1'],
    ['sizes-mismatch', { found: 2, sizes: 1 }, '2 numbers for 1 size'],
    ['sizes-mismatch', { found: 1, sizes: 3 }, '1 number for 3 sizes'],
    ['settled-own', { made: 1, printed: 1, line: 1 }, 'the rows go on from 1, so the 1 printed on line 1 looks like the misprint'],
    [
      'settled-printed',
      { printed: 1, line: 1 },
      'the rows go on from the 1 printed on line 1, so a row before line 1 works differently from what is written',
    ],
    ['row-never-read', { row: 1 }, 'row 1 is not written out before this line'],
  ];
  for (const [code, values, expected] of singular) assert.equal(message(code, values), expected, code);
});

test('a 0 takes the plural', () => {
  assert.equal(message('row-works', { works: 0, have: 0 }), 'the row works 0 stitches, and there are 0');
});

test('each doubt adds its ending', () => {
  const values = { made: 34, says: 24 };
  assert.equal(
    message('count-differs', { ...values, doubt: 'chart' }),
    'the rows make 34, the pattern says 24, but a chart came before',
  );
  assert.equal(
    message('count-differs', { ...values, doubt: 'divided' }),
    'the rows make 34, the pattern says 24, but a divided row came before',
  );
  assert.equal(
    message('row-works', { works: 16, have: 15, doubt: 'unreadable' }),
    'the row works 16 stitches, and there are 15, but a line that could not be read came before',
  );
});

test('an unknown code throws', () => {
  assert.throws(() => message('no-such-code', {}), new Error('unknown message code: no-such-code'));
});

test('plural picks one for 1 and many otherwise', () => {
  assert.equal(plural(1, 'stitch', 'stitches'), 'stitch');
  assert.equal(plural(0, 'stitch', 'stitches'), 'stitches');
  assert.equal(plural(2, 'is', 'are'), 'are');
});

// Feature: counter, Property 14: Messages use knitters' words, only the reason's numbers, and the singular for 1
// **Validates: Requirements 18.4, 18.5, 18.6**

const numberKeys: Record<ReasonCode, string[]> = {
  'row-works': ['works', 'have'],
  'stops-then-works': ['keep', 'works'],
  'repeat-does-not-divide': ['each', 'left'],
  'needs-at-least': ['needs', 'have'],
  'takes-away': ['takes', 'have'],
  'count-differs': ['made', 'says'],
  'each-side-differs': ['half', 'whole', 'made'],
  'sets-aside-too-many': ['sets', 'have'],
  'binds-off-wrong': ['binds', 'leave'],
  'sizes-mismatch': ['found', 'sizes'],
  'count-not-known': [],
  'chart': [],
  'unclear': [],
  'settled-own': ['made', 'printed', 'line'],
  'settled-printed': ['printed', 'line'],
  'not-worked': [],
  'unknown-element': [],
  'before-stretch-not-fixed': [],
  'stops-at-marker': [],
  'after-stretch': [],
  'repeat-not-fixed': [],
  'stretch-in-group': [],
  'rounds-not-known': [],
  'row-never-read': ['row'],
  'range-backwards': ['from', 'to'],
  'repeat-reaches': [],
  'not-notation': [],
};

const codes = Object.keys(numberKeys) as ReasonCode[];

const count = fc.oneof(fc.nat({ max: 3 }), fc.nat({ max: 200 }), fc.nat());

const elementText = fc.string({ unit: fc.constantFrom('k', 'p', 'b', 'g', 'l', 't', 'y', '-'), minLength: 1 });

const reasonValues = fc.constantFrom(...codes).chain((code) =>
  fc.record({
    code: fc.constant(code),
    numbers: fc.array(count, { minLength: numberKeys[code].length, maxLength: numberKeys[code].length }),
    text: elementText,
    doubt: fc.constantFrom(undefined, 'chart', 'divided', 'unreadable'),
  }),
);

const codeWords = ['token', 'parse', 'node', 'state', 'notation'];

const wrongPlurals = [/\b1 stitches\b/, /\b1 sizes\b/, /\bare 1\b/, /\b1 are\b/];

test('Property 14: messages use knitters\' words, only the reason\'s numbers, and the singular for 1', () => {
  fc.assert(
    fc.property(reasonValues, ({ code, numbers, text, doubt }) => {
      const values: Record<string, number | string> = {};
      numberKeys[code].forEach((key, i) => (values[key] = numbers[i]));
      if (code === 'unknown-element') values.text = text;
      if (doubt !== undefined) values.doubt = doubt;

      const said = message(code, values);
      assert.ok(said.length > 0);
      for (const word of codeWords) assert.ok(!said.toLowerCase().includes(word), `"${word}" in: ${said}`);
      for (const digits of said.match(/\d+/g) ?? []) {
        assert.ok(numbers.includes(Number(digits)), `${digits} was not passed, in: ${said}`);
      }
      for (const wrong of wrongPlurals) assert.ok(!wrong.test(said), `${wrong} in: ${said}`);
    }),
    { numRuns: 300 },
  );
});

test('Property 14: any string that is not a code throws', () => {
  fc.assert(
    fc.property(
      fc.string().filter((s) => !(codes as string[]).includes(s)),
      (code) => {
        assert.throws(() => message(code, {}), new Error(`unknown message code: ${code}`));
      },
    ),
    { numRuns: 300 },
  );
});
