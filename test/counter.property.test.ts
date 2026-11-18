import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { check } from '../src/counter/check.ts';
import type { SizeResult } from '../src/counter/result.ts';
import { printLine, printReading } from '../src/notation/print.ts';
import type {
  Body, Element, Line, OnlyEntry, OpName, PerSize, Prefixes, Reading, Source, Start, Stop, Unit, Value,
} from '../src/notation/types.ts';

// Feature: counter, Property 2: A fixed row changes the count by its leaves minus takes
// **Validates: Requirements 7.1, 7.4, 7.5, 8.6, 22.2**

// `holds`: a hold that brings the row to rule 3, so not a hold0 nor one inside a group worked 0 times.
type Fixed = { text: string; take: number; leave: number; holds: boolean };

const OPS: Record<string, [take: number, leave: number]> = {
  k2tog: [2, 1], p2tog: [2, 1], ssk: [2, 1], ssp: [2, 1], dec: [2, 1],
  k3tog: [3, 1], p3tog: [3, 1], sk2p: [3, 1], sssk: [3, 1],
  yo: [0, 1], m1: [0, 1], m1l: [0, 1], m1r: [0, 1], m1p: [0, 1],
  kfb: [1, 2], pfb: [1, 2],
};

const sum = (parts: Fixed[]): Fixed => ({
  text: parts.map((p) => p.text).join(', '),
  take: parts.reduce((t, p) => t + p.take, 0),
  leave: parts.reduce((l, p) => l + p.leave, 0),
  holds: parts.some((p) => p.holds),
});

const plain = (text: string, take: number, leave: number): Fixed => ({ text, take, leave, holds: false });

const leaf: fc.Arbitrary<Fixed> = fc.oneof(
  fc.tuple(fc.constantFrom('k', 'p'), fc.nat({ max: 20 })).map(([name, n]) => plain(`${name}${n}`, n, n)),
  fc.integer({ min: 1, max: 20 }).map((n) => plain(`sl${n}`, n, n)),
  fc.tuple(fc.integer({ min: 1, max: 12 }), fc.constantFrom('f', 'b')).map(([n, cross]) => plain(`c${n}${cross}`, n, n)),
  fc.constantFrom(...Object.keys(OPS)).map((name) => plain(name, OPS[name][0], OPS[name][1])),
  fc.nat({ max: 10 }).map((n) => plain(`bo${n}`, n, 0)),
  fc.nat({ max: 10 }).map((n) => ({ text: `hold${n}`, take: n, leave: 0, holds: n > 0 })),
  fc.nat({ max: 10 }).map((n) => plain(`co${n}`, 0, n)),
);

const fixedBody = (depth: number): fc.Arbitrary<Fixed> => {
  const element = depth === 0
    ? leaf
    : fc.oneof(
      leaf,
      fc.tuple(fixedBody(depth - 1), fc.nat({ max: 4 })).map(([inner, n]) => ({
        text: `(${inner.text}) x${n}`,
        take: inner.take * n,
        leave: inner.leave * n,
        holds: inner.holds && n > 0,
      })),
    );
  return fc.array(element, { minLength: 1, maxLength: 5 }).map(sum);
};

const rowResult = (reading: string): SizeResult => check(reading).lines[1].sizes[0];

const green = (count: number): SizeResult => ({ worked: true, colour: 'green', count });

test('Property 2: a fixed row changes the count by its leaves minus takes', () => {
  fc.assert(
    fc.property(fixedBody(2), fc.nat({ max: 50 }), (b, extra) => {
      const change = b.leave - b.take;
      assert.deepEqual(rowResult(`Cast on ${b.take} stitches\nNext row: ${b.text}`), green(b.take + change));
      assert.deepEqual(
        rowResult(`Cast on ${b.take + extra} stitches\nNext row: ${b.text}, k to end`),
        green(b.take + extra + change),
      );
      assert.deepEqual(rowResult(`Start with unknown stitches\nNext row: ${b.text}`), green(b.take + change));
    }),
    { numRuns: 200 },
  );
});

// Feature: counter, Property 7: A fixed row on the wrong count
// **Validates: Requirements 7.2, 7.3, 9.2**

const red = (code: string, values: object): SizeResult =>
  ({ worked: true, colour: 'red', count: null, reason: { code, values } }) as SizeResult;

const wrongCounts = fc
  .tuple(fixedBody(2), fc.nat({ max: 80 }))
  .filter(([b, c]) => c !== b.take);

test('Property 7: a fixed row on the wrong count', () => {
  fc.assert(
    fc.property(wrongCounts, ([b, c]) => {
      const got = rowResult(`Cast on ${c} stitches\nNext row: ${b.text}`);
      const after = c + b.leave - b.take;
      if (!b.holds) assert.deepEqual(got, red('row-works', { works: b.take, have: c }));
      else if (after < 0) assert.deepEqual(got, red('takes-away', { takes: b.take - b.leave, have: c }));
      else assert.deepEqual(got, green(after));
    }),
    { numRuns: 200 },
  );
});

// Feature: counter, Property 3: Each size counts on its own
// **Validates: Requirements 5.1, 5.2, 5.5, 17.3, 22.3**

// Typed readings with N sizes: every per-size list has length 1 or N, numbers are small so that rows fit often,
// and `only` lists may name sizes above N.

type WithoutPrefixes<T> = T extends unknown ? Omit<T, keyof Prefixes> : never;
type Instruction = WithoutPrefixes<Line>;

const optional = <K extends string, T>(key: K, arb: fc.Arbitrary<T>): fc.Arbitrary<{ [P in K]?: T }> =>
  fc.option(arb, { nil: undefined }).map((v) => (v === undefined ? {} : { [key]: v }) as { [P in K]?: T });

const perSizeOf = (n: number, v: fc.Arbitrary<number>): fc.Arbitrary<PerSize> => {
  const short: fc.Arbitrary<PerSize>[] = [
    v.map((value): PerSize => ({ kind: 'single', value })),
    fc.constant<PerSize>({ kind: 'dash' }),
  ];
  if (n < 2) return fc.oneof(...short);
  const entry: fc.Arbitrary<Value> = fc.oneof(
    { arbitrary: v, weight: 4 },
    { arbitrary: fc.constant('-' as const), weight: 1 },
  );
  const list = fc.array(entry, { minLength: n, maxLength: n }).map((values): PerSize => ({ kind: 'sizes', values }));
  return fc.oneof(...short, list);
};

const source: fc.Arbitrary<Source> = fc.oneof(
  fc.nat({ max: 50 }).map((from): Source => ({ from })),
  fc.tuple(fc.nat({ max: 50 }), fc.integer({ min: 1, max: 5 })).map(([from, gap]): Source => ({ from, to: from + gap })),
);

const sizedLine = (n: number): fc.Arbitrary<Line> => {
  const small = perSizeOf(n, fc.nat({ max: 8 }));
  const big = perSizeOf(n, fc.nat({ max: 40 }));
  const unit: fc.Arbitrary<Unit> = fc.constantFrom('row', 'round');
  const rowNumber = fc.integer({ min: 1, max: 6 });
  const rowRange = fc.tuple(rowNumber, fc.integer({ min: 1, max: 3 })).map(([from, gap]) => ({ from, to: from + gap }));
  const word = fc.stringMatching(/^[a-z0-9]{1,8}$/);
  const words = fc.array(word, { maxLength: 4 }).map((ws) => ws.join(' '));
  const lead = (first: string[]): fc.Arbitrary<string> =>
    fc.tuple(fc.constantFrom(...first), fc.array(word, { maxLength: 2 })).map(([f, rest]) => [f, ...rest].join(' '));

  const stop: fc.Arbitrary<Stop> = fc.oneof(
    fc.constant<Stop>({ kind: 'end' }),
    small.map((s): Stop => ({ kind: 'last', n: s })),
    fc.constant<Stop>({ kind: 'marker' }),
    small.map((before): Stop => ({ kind: 'marker', before })),
  );
  const opName = fc.constantFrom<OpName>(
    'k2tog', 'p2tog', 'ssk', 'ssp', 'dec', 'k3tog', 'p3tog', 'sk2p', 'sssk', 'yo', 'm1', 'm1l', 'm1r', 'm1p', 'kfb', 'pfb',
  );
  const element = (depth: number): fc.Arbitrary<Element> => {
    const leaves: fc.Arbitrary<Element>[] = [
      fc.tuple(fc.constantFrom('k', 'p', 'sl'), small).map(([name, s]): Element => ({ kind: 'stitch', name, n: s })),
      fc.tuple(fc.integer({ min: 1, max: 8 }), fc.constantFrom('f', 'b'))
        .map(([w, cross]): Element => ({ kind: 'cable', n: w, cross })),
      opName.map((name): Element => ({ kind: 'op', name })),
      fc.tuple(fc.constantFrom('bo', 'co', 'hold'), small).map(([name, s]): Element => ({ kind: 'bound', name, n: s })),
      fc.tuple(fc.constantFrom('k', 'p'), stop).map(([name, s]): Element => ({ kind: 'stretch', name, stop: s })),
      lead(['w&t', 'nupp', 'mb', 'bobble']).map((text): Element => ({ kind: 'unknown', text })),
    ];
    if (depth === 0) return fc.oneof(...leaves);
    const inner = fc.array(element(depth - 1), { minLength: 1, maxLength: 3 });
    return fc.oneof(
      ...leaves,
      fc.tuple(inner, small).map(([b, times]): Element => ({ kind: 'group', body: b, times })),
      fc.tuple(inner, stop).map(([b, s]): Element => ({ kind: 'groupTo', body: b, stop: s })),
    );
  };
  const body: fc.Arbitrary<Body> = fc.oneof(
    { arbitrary: fc.array(element(1), { minLength: 1, maxLength: 4 }).map((es): Body => ({ kind: 'elements', elements: es })), weight: 4 },
    { arbitrary: fc.tuple(unit, rowNumber).map(([u, from]): Body => ({ kind: 'rowRef', unit: u, from })), weight: 1 },
    { arbitrary: fc.tuple(unit, rowRange).map(([u, r]): Body => ({ kind: 'rowRef', unit: u, ...r })), weight: 1 },
  );
  const start: fc.Arbitrary<Start> = fc.oneof(
    fc.array(big, { minLength: 1, maxLength: 3 }).map((parts): Start => ({ kind: 'sum', parts })),
    fc.constant<Start>({ kind: 'unknown' }),
  );
  const stated = optional('stated', big);

  const instruction: fc.Arbitrary<Instruction> = fc.oneof(
    fc.integer({ min: 1, max: 5 }).map((s): Instruction => ({ kind: 'Sizes', n: s })),
    words.map((w): Instruction => ({ kind: 'Note', words: w })),
    big.map((s): Instruction => ({ kind: 'CastOn', n: s })),
    fc.tuple(start, stated).map(([s, st]): Instruction => ({ kind: 'PickUp', start: s, ...st })),
    fc.tuple(start, stated).map(([s, st]): Instruction => ({ kind: 'StartWith', start: s, ...st })),
    small.map((s): Instruction => ({ kind: 'StitchPattern', multiple: false, n: s })),
    fc.tuple(small, optional('plus', small))
      .map(([s, plus]): Instruction => ({ kind: 'StitchPattern', multiple: true, n: s, ...plus })),
    fc.tuple(unit, rowNumber, body, stated)
      .map(([u, number, b, st]): Instruction => ({ kind: 'Row', unit: u, number, body: b, ...st })),
    fc.tuple(unit, rowRange, body, stated)
      .map(([u, r, b, st]): Instruction => ({ kind: 'Rows', unit: u, ...r, body: b, ...st })),
    fc.tuple(unit, body, stated).map(([u, b, st]): Instruction => ({ kind: 'NextRow', unit: u, body: b, ...st })),
    fc.tuple(unit, small, body, stated)
      .map(([u, times, b, st]): Instruction => ({ kind: 'NextRowX', unit: u, times, body: b, ...st })),
    fc.tuple(small, small, stated)
      .map(([lines, more, st]): Instruction => ({ kind: 'RepeatLastLines', lines, more, ...st })),
    words.map((w): Instruction => ({ kind: 'WorkEven', words: w })),
    big.map((s): Instruction => ({ kind: 'Count', n: s })),
    big.map((s): Instruction => ({ kind: 'CountEachSide', n: s })),
    small.map((s): Instruction => ({ kind: 'SetAside', n: s })),
    big.map((s): Instruction => ({ kind: 'BindOffRemaining', n: s })),
    words.map((w): Instruction => ({ kind: 'Chart', words: w })),
    words.map((w): Instruction => ({ kind: 'Unclear', words: w })),
    lead(['purl', 'knit', 'weave', 'block', 'join']).map((text): Instruction => ({ kind: 'NotNotation', text })),
  );

  const onlyEntry: fc.Arbitrary<OnlyEntry> = fc.oneof(
    fc.integer({ min: 1, max: n + 3 }),
    fc.tuple(fc.integer({ min: 1, max: n + 2 }), fc.integer({ min: 1, max: 3 }))
      .map(([from, gap]): OnlyEntry => ({ from, to: from + gap })),
  );
  const prefixes: fc.Arbitrary<Prefixes> = fc
    .tuple(optional('source', source), optional('only', fc.array(onlyEntry, { minLength: 1, maxLength: 3 })))
    .map(([s, o]) => ({ ...s, ...o }));

  return fc.tuple(prefixes, instruction).map(([p, i]) => ({ ...p, ...i }) as Line);
};

const sizedReading = (n: number): fc.Arbitrary<Reading> =>
  fc.array(sizedLine(n), { maxLength: 14 }).map((lines): Reading => [{ kind: 'Sizes', n }, ...lines]);

const holdsSize = (only: OnlyEntry[], i: number): boolean =>
  only.some((e) => (typeof e === 'number' ? e === i : e.from <= i && i <= e.to));

const isList = (x: object): x is { kind: 'sizes'; values: Value[] } =>
  'kind' in x && x.kind === 'sizes' && 'values' in x && Array.isArray(x.values);

const valueAt = <T>(x: T, i: number): T => {
  if (Array.isArray(x)) return x.map((y) => valueAt(y, i)) as T;
  if (x === null || typeof x !== 'object') return x;
  if (isList(x)) {
    const v = x.values[i - 1];
    return (v === '-' ? { kind: 'dash' } : { kind: 'single', value: v }) as T;
  }
  return Object.fromEntries(Object.entries(x).map(([k, y]) => [k, valueAt(y, i)])) as T;
};

type OneSize = { reading: Reading; lineOf: (number | undefined)[] };

const oneSize = (reading: Reading, i: number): OneSize => {
  const kept: Line[] = [{ kind: 'Sizes', n: 1 }];
  const lineOf: (number | undefined)[] = [1];
  reading.slice(1).forEach((line) => {
    if (line.only && !holdsSize(line.only, i)) {
      lineOf.push(undefined);
      return;
    }
    const { only: _, ...rest } = valueAt(line, i);
    kept.push(rest as Line);
    lineOf.push(kept.length);
  });
  return { reading: kept, lineOf };
};

const withLinesMapped = (r: SizeResult, lineOf: (number | undefined)[]): SizeResult =>
  r.worked && r.settles ? { ...r, settles: { ...r.settles, line: lineOf[r.settles.line - 1] ?? -1 } } : r;

const sizedReadings = fc.integer({ min: 1, max: 5 }).chain((n) => sizedReading(n).map((reading) => ({ n, reading })));

test('Property 3: each size counts on its own', () => {
  fc.assert(
    fc.property(sizedReadings, ({ n, reading }) => {
      const full = check(printReading(reading));
      for (let i = 1; i <= n; i++) {
        const { reading: single, lineOf } = oneSize(reading, i);
        const alone = check(printReading(single));
        full.lines.forEach((line, j) => {
          const at = lineOf[j];
          const got = withLinesMapped(line.sizes[i - 1], lineOf);
          if (at === undefined) assert.deepEqual(got, { worked: false }, `line ${j + 1}, size ${i}`);
          else assert.deepEqual(got, alone.lines[at - 1].sizes[0], `line ${j + 1}, size ${i}`);
        });
      }
    }),
    { numRuns: 300 },
  );
});

// Feature: counter, Property 11: A list of the wrong length greys its line in the sizes it is for
// **Validates: Requirements 5.4**

// Every wrong list on the line has the same length L, so the reported length does not depend on which comes first.

const isPerSize = (x: object): x is PerSize =>
  'kind' in x && (x.kind === 'single' || x.kind === 'sizes' || x.kind === 'dash');

const slotCount = (x: unknown): number => {
  if (Array.isArray(x)) return x.reduce((t: number, y) => t + slotCount(y), 0);
  if (x === null || typeof x !== 'object') return 0;
  if (isPerSize(x)) return 1;
  return Object.values(x).reduce((t: number, y) => t + slotCount(y), 0);
};

const withLists = <T>(x: T, picked: ReadonlySet<number>, lists: PerSize[]): T => {
  let slot = 0;
  const walk = (y: unknown): unknown => {
    if (Array.isArray(y)) return y.map(walk);
    if (y === null || typeof y !== 'object') return y;
    if (isPerSize(y)) {
      const k = slot++;
      return picked.has(k) ? lists[k] : y;
    }
    return Object.fromEntries(Object.entries(y).map(([key, z]) => [key, walk(z)]));
  };
  return walk(x) as T;
};

const wrongListCases = fc.integer({ min: 1, max: 5 }).chain((n) =>
  fc
    .tuple(
      sizedReading(n),
      sizedLine(n).filter((line) => slotCount(line) > 0),
      fc.integer({ min: 2, max: 7 }).filter((l) => l !== n),
      fc.array(sizedLine(n), { maxLength: 4 }),
    )
    .chain(([before, line, l, after]) => {
      const slots = slotCount(line);
      const entry: fc.Arbitrary<Value> = fc.oneof(
        { arbitrary: fc.nat({ max: 8 }), weight: 4 },
        { arbitrary: fc.constant('-' as const), weight: 1 },
      );
      const list = fc.array(entry, { minLength: l, maxLength: l }).map((values): PerSize => ({ kind: 'sizes', values }));
      return fc
        .tuple(
          fc.uniqueArray(fc.nat({ max: slots - 1 }), { minLength: 1, maxLength: slots }),
          fc.array(list, { minLength: slots, maxLength: slots }),
        )
        .map(([picked, lists]) => ({
          n,
          l,
          at: before.length,
          reading: [...before, withLists(line, new Set(picked), lists), ...after],
        }));
    }),
);

test('Property 11: a list of the wrong length greys its line in the sizes it is for', () => {
  fc.assert(
    fc.property(wrongListCases, ({ n, l, at, reading }) => {
      const line = reading[at];
      const got = check(printReading(reading)).lines[at].sizes;
      const grey: SizeResult = {
        worked: true,
        colour: 'grey',
        count: null,
        reason: { code: 'sizes-mismatch', values: { found: l, sizes: n } },
      };
      assert.equal(got.length, n);
      got.forEach((r, k) => {
        const expected = line.only && !holdsSize(line.only, k + 1) ? { worked: false } : grey;
        assert.deepEqual(r, expected, `size ${k + 1}`);
      });
    }),
    { numRuns: 200 },
  );
});

// Feature: counter, Property 13: The result has one entry per line and size, and sources change nothing
// **Validates: Requirements 17.1, 17.5**

// `text` is the line as written, so its source prefix is the one part of it a new source may change.

const blanks = fc.array(fc.constantFrom('', ' ', '  ', '\t'), { maxLength: 2 });

const withBlanks = (lines: string[], gaps: string[][]): string =>
  lines.flatMap((line, j) => [...(gaps[j] ?? []), line]).concat(gaps[lines.length] ?? []).join('\n');

const sourceText = (s: Source | undefined): string =>
  s === undefined ? '' : s.to === undefined ? `${s.from}| ` : `${s.from}-${s.to}| `;

const withoutSource = (line: Line): Line => {
  const { source: _, ...rest } = line;
  return rest as Line;
};

const sourceCases = sizedReadings.chain(({ n, reading }) =>
  fc.record({
    n: fc.constant(n),
    reading: fc.constant(reading),
    variant: fc.tuple(
      ...reading.map((line) =>
        fc.oneof(
          fc.constant(line),
          fc.constant(withoutSource(line)),
          source.map((s): Line => ({ ...line, source: s })),
        ),
      ),
    ),
    gaps: fc.array(blanks, { minLength: reading.length + 1, maxLength: reading.length + 1 }),
    variantGaps: fc.array(blanks, { minLength: reading.length + 1, maxLength: reading.length + 1 }),
  }),
);

test('Property 13: the result has one entry per line and size, and sources change nothing', () => {
  fc.assert(
    fc.property(sourceCases, ({ n, reading, variant, gaps, variantGaps }) => {
      const base = check(withBlanks(reading.map(printLine), gaps));
      const changed = check(withBlanks(variant.map(printLine), variantGaps));
      for (const [lines, result] of [[reading, base], [variant, changed]] as const) {
        assert.equal(result.sizes, n);
        assert.deepEqual(result.lines.map((l) => l.line), lines.map((_, j) => j + 1));
        result.lines.forEach((l, j) => {
          assert.equal(l.sizes.length, n, `line ${j + 1}`);
          l.sizes.forEach((r, k) => {
            const flagged = r.worked && (r.colour === 'red' || r.colour === 'grey');
            assert.equal(r.worked && r.reason !== undefined, flagged, `line ${j + 1}, size ${k + 1}`);
          });
          assert.deepEqual(l.source, lines[j].source, `line ${j + 1}`);
          assert.ok(l.text.startsWith(sourceText(lines[j].source)), `line ${j + 1}`);
        });
      }
      changed.lines.forEach((l, j) => {
        const b = base.lines[j];
        const { source: _s, text, ...rest } = l;
        const { source: _b, text: baseText, ...baseRest } = b;
        assert.deepEqual(rest, baseRest, `line ${j + 1}`);
        assert.equal(
          text.slice(sourceText(variant[j].source).length),
          baseText.slice(sourceText(reading[j].source).length),
          `line ${j + 1}`,
        );
      });
    }),
    { numRuns: 300 },
  );
});

// Feature: counter, Property 15: A marker that the rest of the row closes is the end of the row
// **Validates: Requirements 8.7, 8.8**

type MarkerRow = { c: number; marker: string; end: string };

const markerStretch: fc.Arbitrary<{ text: (stop: string) => string; each: number }> = fc.oneof(
  fc.constantFrom('k', 'p').map((name) => ({ text: (stop: string) => `${name} ${stop}`, each: 1 })),
  fixedBody(1)
    .filter((inner) => inner.take >= 1)
    .map((inner) => ({ text: (stop: string) => `(${inner.text}) ${stop}`, each: inner.take })),
);

const markerRows: fc.Arbitrary<MarkerRow> = fc
  .tuple(
    fc.option(fixedBody(2), { nil: undefined }),
    markerStretch,
    fc.option(fixedBody(2), { nil: undefined }),
    fc.constantFrom('marker', 'center st', 'center stitch'),
    fc.oneof(fc.integer({ min: 1, max: 80 }).map((c) => ({ c })), fc.nat({ max: 6 }).map((rounds) => ({ rounds }))),
  )
  .map(([p, s, q, word, size]) => {
    const k = q?.take ?? 0;
    const fits = (p?.take ?? 0) + k + ('rounds' in size ? size.rounds * s.each : 0);
    const c = 'c' in size ? size.c : Math.max(1, fits);
    const toMarker = k === 0 ? `to ${word}` : `to ${k} ${k === 1 ? 'st' : 'sts'} before ${word}`;
    const toEnd = k === 0 ? 'to end' : `to last ${k} ${k === 1 ? 'st' : 'sts'}`;
    const row = (stop: string) => [p?.text, s.text(stop), q?.text].filter((x) => x !== undefined).join(', ');
    return { c, marker: row(toMarker), end: row(toEnd) };
  });

const sameAsEnd = ({ c, marker, end }: MarkerRow): SizeResult => {
  const got = rowResult(`Cast on ${c} stitches\nNext row: ${marker}`);
  assert.deepEqual(got, rowResult(`Cast on ${c} stitches\nNext row: ${end}`), `${marker} | ${end} on ${c}`);
  return got;
};

test('Property 15: a marker that the rest of the row closes is the end of the row', () => {
  const pattern = sameAsEnd({
    c: 192,
    marker: 'p3, (k2, p4) to 1 st before marker, p1',
    end: 'p3, (k2, p4) to last 1 st, p1',
  });
  assert.deepEqual(pattern, red('repeat-does-not-divide', { each: 6, left: 188 }));
  fc.assert(fc.property(markerRows, (row) => void sameAsEnd(row)), { numRuns: 300 });
});

// Feature: counter, Property 8: A marker that is not the end of the row is counted by the row's changes
// **Validates: Requirements 8.9, 9.1, 9.4, 9.5**

// R's parts are fixed (a group worked 0 times does nothing, so one holding a stretch is fixed with take 0) or
// stretches: plain, or a group that stretches and leaves what it takes, so rule 3 counts each of them 0.

type Part = { text: string; fixed?: Fixed };

const sts = (n: number): string => `${n} ${n === 1 ? 'st' : 'sts'}`;

const markerWord = fc.constantFrom('marker', 'center st', 'center stitch');

const anyStop: fc.Arbitrary<string> = fc.oneof(
  fc.constant('to end'),
  fc.integer({ min: 1, max: 5 }).map((n) => `to last ${sts(n)}`),
  markerWord.map((w) => `to ${w}`),
  fc.tuple(fc.integer({ min: 1, max: 5 }), markerWord).map(([n, w]) => `to ${sts(n)} before ${w}`),
);

const stretchPart: fc.Arbitrary<Part> = fc.oneof(
  fc.tuple(fc.constantFrom('k', 'p'), anyStop).map(([name, stop]) => ({ text: `${name} ${stop}` })),
  fc.tuple(fixedBody(1).filter((inner) => inner.take === inner.leave), anyStop)
    .map(([inner, stop]) => ({ text: `(${inner.text}) ${stop}` })),
);

const fixedPart: fc.Arbitrary<Part> = fc.oneof(
  { arbitrary: fixedBody(1).map((f) => ({ text: f.text, fixed: f })), weight: 4 },
  {
    arbitrary: fc.tuple(fc.constantFrom('k', 'p'), anyStop)
      .map(([name, stop]) => ({ text: `(${name} ${stop}) x0`, fixed: plain('', 0, 0) })),
    weight: 1,
  },
);

const notEndRows = fc
  .tuple(
    fc.option(fixedBody(2), { nil: undefined }),
    fc.constantFrom('k', 'p'),
    fc.nat({ max: 5 }),
    markerWord,
    fc.array(fc.oneof(fixedPart, stretchPart), { maxLength: 4 }),
    fc.nat({ max: 80 }),
  )
  .filter(([, , k, , r]) => {
    const fixed = r.map((part) => part.fixed);
    if (fixed.some((f) => f === undefined)) return true;
    return fixed.reduce((t, f) => t + f!.take, 0) !== k;
  })
  .map(([p, name, k, word, r, c]) => {
    const m = `${name} ${k === 0 ? `to ${word}` : `to ${sts(k)} before ${word}`}`;
    const fixed = [p, ...r.map((part) => part.fixed)].filter((f) => f !== undefined);
    const net = fixed.reduce((t, f) => t + f.leave - f.take, 0);
    const row = [p?.text, m, ...r.map((part) => part.text)].filter((x) => x !== undefined).join(', ');
    return { c, row, net };
  });

test("Property 8: a marker that is not the end of the row is counted by the row's changes", () => {
  fc.assert(
    fc.property(notEndRows, ({ c, row, net }) => {
      const got = rowResult(`Cast on ${c} stitches\nNext row: ${row}`);
      const expected = c + net < 0 ? red('takes-away', { takes: -net, have: c }) : green(c + net);
      assert.deepEqual(got, expected, `${row} on ${c}`);
    }),
    { numRuns: 300 },
  );
});
