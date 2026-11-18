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

// Feature: counter, Property 10: No red line while a chart's doubt lasts
// **Validates: Requirements 12.3, 13.3, 13.4, 13.5**

// The same reading with a `Note` in place of the `Chart` keeps every line number, and tells what would be red.

const topElement: fc.Arbitrary<string> = fc.oneof(
  leaf.map((f) => f.text),
  fc.tuple(fixedBody(1), fc.nat({ max: 3 })).map(([inner, n]) => `(${inner.text}) x${n}`),
);

const plainStretch: fc.Arbitrary<string> = fc.oneof(
  fc.constant('to end'),
  fc.integer({ min: 1, max: 5 }).map((n) => `to last ${sts(n)}`),
);

const stretch: fc.Arbitrary<string> = fc.oneof(
  fc.tuple(fc.constantFrom('k', 'p'), plainStretch).map(([name, stop]) => `${name} ${stop}`),
  fc.tuple(fixedBody(1), plainStretch).map(([inner, stop]) => `(${inner.text}) ${stop}`),
);

const dividesAt = (text: string): boolean => /^(bo|hold)[1-9]/.test(text);

const undividedBody: fc.Arbitrary<string> = fc
  .tuple(
    fc.array(topElement, { maxLength: 3 }),
    fc.option(stretch, { nil: undefined }),
    fc.array(topElement, { maxLength: 2 }),
  )
  .map(([before, s, after]) => [...before, ...(s === undefined ? [] : [s]), ...after])
  .filter((es) => es.length > 0 && !es.some((e, i) => i > 0 && i < es.length - 1 && dividesAt(e)))
  .map((es) => es.join(', '));

type ChartLine = { text: string; states: boolean };

const statedPart = fc.option(fc.integer({ min: 1, max: 60 }), { nil: undefined });

const withStated = (head: string, stated: number | undefined): ChartLine => ({
  text: stated === undefined ? head : `${head} (${stated} sts)`,
  states: stated !== undefined,
});

const chartLine: fc.Arbitrary<ChartLine> = fc.oneof(
  { arbitrary: fc.tuple(undividedBody, statedPart).map(([b, st]) => withStated(`Next row: ${b}`, st)), weight: 4 },
  {
    arbitrary: fc.tuple(fc.nat({ max: 3 }), undividedBody, statedPart)
      .map(([times, b, st]) => withStated(`Next row x${times}: ${b}`, st)),
    weight: 2,
  },
  {
    arbitrary: fc.tuple(fc.integer({ min: 1, max: 9 }), undividedBody, statedPart)
      .map(([n, b, st]) => withStated(`Row ${n}: ${b}`, st)),
    weight: 2,
  },
  fc.nat({ max: 30 }).map((n) => ({ text: `Set aside ${n} stitches`, states: false })),
  fc.nat({ max: 40 }).map((n) => ({ text: `Bind off the remaining ${n} stitches`, states: false })),
  fc.integer({ min: 1, max: 60 }).map((n) => ({ text: `Count: ${n} sts`, states: true })),
  fc.integer({ min: 1, max: 30 }).map((n) => ({ text: `Count: ${n} sts each side`, states: true })),
  fc.constant({ text: 'Work even: in rib for 2 inches', states: false }),
  fc.constant({ text: 'Note: sleeve', states: false }),
);

const chartReadings = fc.tuple(fc.nat({ max: 40 }), fc.array(chartLine, { minLength: 1, maxLength: 10 }));

test("Property 10: no red line while a chart's doubt lasts", () => {
  fc.assert(
    fc.property(chartReadings, ([c, lines]) => {
      const reading = (middle: string) =>
        [`Cast on ${c} stitches`, middle, ...lines.map((l) => l.text)].join('\n');
      const withChart = check(reading('Chart: rows 1-12 of the chart')).lines;
      const without = check(reading('Note: rows 1-12 of the chart')).lines;
      const first = lines.findIndex((l) => l.states);
      const last = first === -1 ? lines.length - 1 : first;
      for (let j = 2; j <= last + 2; j++) {
        const got = withChart[j].sizes[0];
        const alone = without[j].sizes[0];
        const at = `line ${j + 1}: ${withChart[j].text}`;
        assert.ok(!(got.worked && got.colour === 'red'), at);
        if (alone.worked && alone.colour === 'red') {
          assert.ok(got.worked && got.colour === 'grey', at);
          assert.deepEqual(got.reason, { ...alone.reason, doubt: 'chart' }, at);
        }
      }
    }),
    { numRuns: 300 },
  );
});

// Feature: counter, Property 6: A consistent reading has no red line, and its counts are the model's
// **Validates: Requirements 8.1, 10.1, 10.2, 11.2, 11.4, 12.1, 14.1, 15.4**

// The consistent-reading generator: a fold over random steps that keeps its own count. A row is emitted only if it
// fits that count every time it is worked, and changes it by its leaves minus takes (a plain stretch by 0, a group
// that stretches by its rounds times its change). Every stated count it writes is its count.

type Shape =
  | { kind: 'fixed'; take: number; leave: number }
  | { kind: 'stretch'; before: Fixed; each: Fixed | null; keep: number; after: Fixed | null };

type ModelLine = { head: string; kind: 'row' | 'repeat' | 'count' | 'other'; stated: number | null; count: number };

const modelText = (l: ModelLine, stated: number | null = l.stated): string =>
  l.kind === 'count' ? `Count: ${stated} sts` : stated === null ? l.head : `${l.head} (${stated} sts)`;

const modelReading = (lines: ModelLine[]): string => lines.map((l) => modelText(l)).join('\n');

// Counts are kept small enough that groups which grow the count each time cannot run away.
const MOST = 5000;

const applyShape = (s: Shape, c: number): number | null => {
  if (s.kind === 'fixed') return c === s.take && s.leave <= MOST ? s.leave : null;
  const room = c - s.before.take - s.keep;
  if (room < 0) return null;
  const rounds = s.each === null ? 0 : room / s.each.take;
  if (!Number.isInteger(rounds)) return null;
  const change = (f: Fixed | null, n = 1) => (f === null ? 0 : n * (f.leave - f.take));
  const after = c + change(s.before) + change(s.each, rounds) + change(s.after);
  return after <= MOST ? after : null;
};

const applyAll = (shapes: Shape[], c: number): number | null =>
  shapes.reduce<number | null>((n, s) => (n === null ? null : applyShape(s, n)), c);

const timesFit = (shapes: Shape[], c: number, most: number): { times: number; count: number } => {
  let count = c;
  let times = 0;
  for (; times < most; times++) {
    const next = applyAll(shapes, count);
    if (next === null) break;
    count = next;
  }
  return { times, count };
};

type StretchSpec = {
  before: Fixed | undefined;
  name: string;
  group: Fixed | undefined;
  rounds: number;
  keep: number;
  after: Fixed | undefined;
};

type BodySpec =
  | { kind: 'fixed'; b: Fixed }
  | ({ kind: 'stretch' } & StretchSpec)
  | { kind: 'ref'; pick: number; span: number };

type Form =
  | { kind: 'next' }
  | { kind: 'row'; n: number }
  | { kind: 'rows'; from: number; gap: number }
  | { kind: 'nextX'; times: number };

type StepSpec =
  | { kind: 'row'; body: BodySpec; form: Form; stated: boolean }
  | { kind: 'repeat'; lines: number; more: number; stated: boolean }
  | { kind: 'castOn'; n: number }
  | { kind: 'setAside'; n: number }
  | { kind: 'workEven' }
  | { kind: 'count' };

type Built = { text: string; shape: Shape };

const keepAll = (c: number): Built => ({ text: `k${c}`, shape: { kind: 'fixed', take: c, leave: c } });

const fixedRow = (b: Fixed, c: number): Built =>
  b.take > c
    ? keepAll(c)
    : { text: `${b.text}, k${c - b.take}`, shape: { kind: 'fixed', take: c, leave: b.leave + c - b.take } };

const none = plain('', 0, 0);

function stretchRow(s: StretchSpec, c: number): Built {
  let before = s.before ?? none;
  let after = s.after ?? null;
  let keep = after === null ? s.keep : after.take;
  if (before.take + keep > c) [before, after, keep] = [none, null, 0];
  const room = c - before.take - keep;
  const rounds = s.group ? Math.min(s.rounds, Math.floor(room / s.group.take)) : 0;
  const pad = s.group ? room - rounds * s.group.take : 0;
  const lead = pad > 0 ? sum([...(before.text === '' ? [] : [before]), plain(`k${pad}`, pad, pad)]) : before;
  const stop = keep === 0 ? 'to end' : `to last ${sts(keep)}`;
  const stretchText = s.group ? `(${s.group.text}) ${stop}` : `${s.name} ${stop}`;
  const text = [lead.text, stretchText, after?.text ?? ''].filter((t) => t !== '').join(', ');
  return { text, shape: { kind: 'stretch', before: lead, each: s.group ?? null, keep, after } };
}

type Model = {
  count: number;
  rows: ReadonlyMap<number, Shape[]>;
  reach: (Shape[] | 'block')[];
  lines: ModelLine[];
};

const numberRange = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, k) => from + k);

const requestedTimes = (form: Form): number =>
  form.kind === 'rows' ? form.gap + 1 : form.kind === 'nextX' ? form.times : 1;

const formNumbers = (form: Form, times: number): number[] =>
  form.kind === 'row' ? [form.n] : form.kind === 'rows' ? numberRange(form.from, form.from + times - 1) : [];

const formHead = (form: Form, times: number): string => {
  switch (form.kind) {
    case 'next':
      return 'Next row';
    case 'row':
      return `Row ${form.n}`;
    case 'rows':
      return times === 1 ? `Row ${form.from}` : `Rows ${form.from}-${form.from + times - 1}`;
    case 'nextX':
      return `Next row x${times}`;
  }
};

type RefRow = { text: string; bodies: Shape[]; remembered: [number, Shape[]][] };

// Section 4, "Rows by number": the named rows in order, starting again from the first, at least once each.
function refRow(rows: Model['rows'], pick: number, span: number, times: number, numbers: number[]): RefRow | null {
  const known = [...rows.keys()].sort((a, b) => a - b);
  if (known.length === 0) return null;
  const from = known[pick % known.length];
  let to = from;
  while (to - from < span && rows.has(to + 1)) to++;
  const named = numberRange(from, to);
  const worked = Array.from({ length: Math.max(times, named.length) }, (_, j) => named[j % named.length]);
  const bodiesOf = (rs: number[]): Shape[] => rs.flatMap((r) => rows.get(r) ?? []);
  return {
    text: to === from ? `repeat row ${from}` : `repeat rows ${from}-${to}`,
    bodies: times === 0 ? [] : bodiesOf(worked),
    remembered: numbers.map((n, j) => [n, bodiesOf(j === numbers.length - 1 ? worked.slice(j) : [worked[j]])]),
  };
}

const emit = (m: Model, line: Omit<ModelLine, 'count'>, count: number, reach: Shape[] | 'block'): Model => ({
  ...m,
  count,
  reach: [...m.reach, reach],
  lines: [...m.lines, { ...line, count }],
});

function rowStep(m: Model, spec: Extract<StepSpec, { kind: 'row' }>): Model {
  const c = m.count;
  const { form, body } = spec;
  const requested = requestedTimes(form);
  const statedAt = (count: number) => (spec.stated ? count : null);
  if (body.kind === 'ref') {
    const numbers = formNumbers(form, requested);
    const ref = refRow(m.rows, body.pick, body.span, requested, numbers);
    const after = ref && applyAll(ref.bodies, c);
    if (ref && after !== null && after !== undefined) {
      const head = `${formHead(form, requested)}: ${ref.text}`;
      const next = emit(m, { head, kind: 'row', stated: statedAt(after) }, after, ref.bodies);
      return { ...next, rows: new Map([...m.rows, ...ref.remembered]) };
    }
  }
  let built = body.kind === 'fixed' ? fixedRow(body.b, c) : body.kind === 'stretch' ? stretchRow(body, c) : keepAll(c);
  let fit = timesFit([built.shape], c, requested);
  if (requested > 0 && fit.times === 0) {
    built = keepAll(c);
    fit = timesFit([built.shape], c, requested);
  }
  const numbers = formNumbers(form, fit.times);
  const head = `${formHead(form, fit.times)}: ${built.text}`;
  const bodies = Array.from({ length: fit.times }, () => built.shape);
  const next = emit(m, { head, kind: 'row', stated: statedAt(fit.count) }, fit.count, bodies);
  return { ...next, rows: new Map([...m.rows, ...numbers.map((n): [number, Shape[]] => [n, [built.shape]])]) };
}

function repeatStep(m: Model, spec: Extract<StepSpec, { kind: 'repeat' }>): Model {
  const start = m.reach.lastIndexOf('block') + 1;
  const open = m.reach.length - start;
  if (open === 0) return m;
  const n = 1 + (spec.lines % open);
  const shapes = m.reach.slice(m.reach.length - n).flatMap((e) => (e === 'block' ? [] : e));
  const fit = timesFit(shapes, m.count, spec.more);
  const head = `Repeat the last ${n} lines ${fit.times} more times`;
  return emit(m, { head, kind: 'repeat', stated: spec.stated ? fit.count : null }, fit.count, 'block');
}

const castOnLine = (n: number): ModelLine => ({ head: `Cast on ${n} stitches`, kind: 'other', stated: null, count: n });

function modelStep(m: Model, spec: StepSpec): Model {
  switch (spec.kind) {
    case 'row':
      return rowStep(m, spec);
    case 'repeat':
      return repeatStep(m, spec);
    case 'castOn':
      return { count: spec.n, rows: new Map(), reach: [], lines: [...m.lines, castOnLine(spec.n)] };
    case 'setAside': {
      const n = Math.min(spec.n, m.count);
      return emit(m, { head: `Set aside ${n} stitches`, kind: 'other', stated: null }, m.count - n, 'block');
    }
    case 'workEven':
      return emit(m, { head: 'Work even: in pattern for 2 inches', kind: 'other', stated: null }, m.count, []);
    case 'count':
      if (m.count < 1) return m;
      return { ...m, lines: [...m.lines, { head: 'Count:', kind: 'count', stated: m.count, count: m.count }] };
  }
}

const stretchSpec: fc.Arbitrary<BodySpec> = fc
  .record({
    before: fc.option(fixedBody(1), { nil: undefined }),
    name: fc.constantFrom('k', 'p'),
    group: fc.option(
      fc.array(leaf, { minLength: 1, maxLength: 3 }).map(sum).filter((f) => f.take >= 1 && f.take <= 12),
      { nil: undefined },
    ),
    rounds: fc.nat({ max: 6 }),
    keep: fc.nat({ max: 4 }),
    after: fc.option(fixedBody(1), { nil: undefined }),
  })
  .map((s): BodySpec => ({ kind: 'stretch', ...s }));

const bodySpec: fc.Arbitrary<BodySpec> = fc.oneof(
  { arbitrary: fixedBody(1).map((b): BodySpec => ({ kind: 'fixed', b })), weight: 3 },
  { arbitrary: stretchSpec, weight: 4 },
  {
    arbitrary: fc.tuple(fc.nat({ max: 10 }), fc.nat({ max: 3 })).map(([pick, span]): BodySpec => ({ kind: 'ref', pick, span })),
    weight: 2,
  },
);

const formSpec: fc.Arbitrary<Form> = fc.oneof(
  fc.constant<Form>({ kind: 'next' }),
  fc.integer({ min: 1, max: 6 }).map((n): Form => ({ kind: 'row', n })),
  fc.tuple(fc.integer({ min: 1, max: 5 }), fc.integer({ min: 1, max: 3 })).map(([from, gap]): Form => ({ kind: 'rows', from, gap })),
  fc.nat({ max: 4 }).map((times): Form => ({ kind: 'nextX', times })),
);

const castOnCount = fc.oneof(
  { arbitrary: fc.integer({ min: 1, max: 10 }), weight: 1 },
  { arbitrary: fc.integer({ min: 20, max: 200 }), weight: 4 },
);

const stepSpec: fc.Arbitrary<StepSpec> = fc.oneof(
  {
    arbitrary: fc.record({ body: bodySpec, form: formSpec, stated: fc.boolean() }).map((s): StepSpec => ({ kind: 'row', ...s })),
    weight: 8,
  },
  {
    arbitrary: fc.record({ lines: fc.nat({ max: 5 }), more: fc.nat({ max: 3 }), stated: fc.boolean() })
      .map((s): StepSpec => ({ kind: 'repeat', ...s })),
    weight: 3,
  },
  { arbitrary: castOnCount.map((n): StepSpec => ({ kind: 'castOn', n })), weight: 1 },
  { arbitrary: fc.nat({ max: 20 }).map((n): StepSpec => ({ kind: 'setAside', n })), weight: 1 },
  { arbitrary: fc.constant<StepSpec>({ kind: 'workEven' }), weight: 1 },
  { arbitrary: fc.constant<StepSpec>({ kind: 'count' }), weight: 2 },
);

// Each line of a consistent one-size reading, with the model's count after it.
const consistentReading: fc.Arbitrary<ModelLine[]> = fc
  .tuple(castOnCount, fc.array(stepSpec, { maxLength: 30 }))
  .map(([n, steps]) => {
    const first: Model = { count: n, rows: new Map(), reach: [], lines: [castOnLine(n)] };
    return steps.reduce(modelStep, first).lines;
  });

test("Property 6: a consistent reading has no red line, and its counts are the model's", () => {
  fc.assert(
    fc.property(consistentReading, (lines) => {
      const got = check(modelReading(lines)).lines;
      assert.equal(got.length, lines.length);
      lines.forEach((l, j) => {
        const r = got[j].sizes[0];
        const at = `line ${j + 1}: ${got[j].text}`;
        assert.ok(r.worked, at);
        assert.ok(r.colour !== 'red' && r.colour !== 'grey', `${at} is ${r.colour} ${JSON.stringify(r.reason)}`);
        if (l.stated !== null) assert.equal(r.colour, 'green', at);
        assert.equal(r.count, l.count, at);
      });
    }),
    { numRuns: 300 },
  );
});

// Feature: counter, Property 9: One misprint makes one red line
// **Validates: Requirements 12.4, 12.5, 12.6, 17.2**

// Section 6: after a row that divides the work, doubt lasts until a count is stated, and a misprint under doubt is
// grey. So a line is misprinted only if no line of its piece before it has a bo or a hold, whatever the stated
// counts between: a later `Repeat the last` or `repeat rows` can work such a row again.
const mayDivide = (l: ModelLine): boolean => /\b(bo|hold)[1-9]/.test(l.head);

function misprintable(lines: ModelLine[]): number[] {
  const picks: number[] = [];
  let clean = true;
  lines.forEach((l, j) => {
    if (l.head.startsWith('Cast on')) clean = true;
    if (clean && l.stated !== null) picks.push(j);
    if (mayDivide(l)) clean = false;
  });
  return picks;
}

const misprints = consistentReading.chain((lines) => {
  const picks = misprintable(lines);
  if (picks.length === 0) return fc.constant(null);
  return fc.constantFrom(...picks).chain((i) => {
    const made = lines[i].count;
    const near = fc.integer({ min: -3, max: 3 }).map((d) => made + d);
    const far = fc.integer({ min: 1, max: 400 });
    return fc.oneof(near, far).filter((v) => v >= 1 && v !== made).map((v) => ({ lines, i, v }));
  });
});

test('Property 9: one misprint makes one red line', () => {
  fc.assert(
    fc.property(misprints, (c) => {
      fc.pre(c !== null);
      const { lines, i, v } = c;
      const made = lines[i].count;
      const got = check(lines.map((l, j) => modelText(l, j === i ? v : l.stated)).join('\n')).lines;
      assert.equal(got.length, lines.length);
      const at = (j: number) => `line ${j + 1}: ${got[j].text}`;
      assert.deepEqual(got[i].sizes[0], { ...red('count-differs', { made, says: v }), count: made }, at(i));
      got.forEach((l, j) => {
        const r = l.sizes[0];
        if (j !== i) assert.ok(!(r.worked && r.colour === 'red'), `${at(j)} is red ${JSON.stringify(r)}`);
      });
      const settling = got.findIndex((l, j) => j > i && l.sizes[0].worked && l.sizes[0].settles !== undefined);
      if (settling === -1) return;
      const r = got[settling].sizes[0];
      assert.ok(r.worked);
      assert.deepEqual(r.settles, { kept: 'own', made, printed: v, line: i + 1 }, at(settling));
    }),
    { numRuns: 300 },
  );
});

// Feature: counter, Property 12: A new piece starts clean
// **Validates: Requirements 6.1, 11.1**

// A ends in any state: typed lines of N sizes (doubts, grey lines, numbered rows 1-6, which B's `repeat row` lines
// may name), and a consistent reading cut just after a misprint, so that two counts are carried into B. B's first
// line starts a piece in every size: it has no `only` list.

const isPieceStart = (line: Line): boolean =>
  line.kind === 'CastOn' || line.kind === 'PickUp' || line.kind === 'StartWith' || line.kind === 'StitchPattern';

const withoutOnly = (line: Line): Line => {
  const { only: _, ...rest } = line;
  return rest as Line;
};

const misprintedTexts: fc.Arbitrary<string[]> = misprints.map((c) => {
  if (c === null) return [];
  const { lines, i, v } = c;
  return lines.slice(0, i + 1).map((l, j) => modelText(l, j === i ? v : l.stated));
});

const typedTexts = (n: number, most: number): fc.Arbitrary<string[]> =>
  fc.array(sizedLine(n), { maxLength: most }).map((lines) => lines.map(printLine));

const pieceTexts = (n: number): fc.Arbitrary<string[]> =>
  fc.tuple(typedTexts(n, 8), misprintedTexts, typedTexts(n, 4), fc.boolean())
    .map(([before, carried, after, cut]) => [...before, ...carried, ...(cut ? [] : after)]);

const newPiece = (n: number): fc.Arbitrary<string[]> =>
  fc.oneof(
    fc.tuple(sizedLine(n).filter(isPieceStart), typedTexts(n, 10))
      .map(([first, rest]) => [printLine(withoutOnly(first)), ...rest]),
    consistentReading.map((lines) => lines.map((l) => modelText(l))),
  );

const pieceCases = fc.integer({ min: 1, max: 4 }).chain((n) =>
  fc.record({ n: fc.constant(n), a: pieceTexts(n), b: newPiece(n) }),
);

const shifted = (r: SizeResult, by: number): SizeResult =>
  r.worked && r.settles ? { ...r, settles: { ...r.settles, line: r.settles.line - by } } : r;

test('Property 12: a new piece starts clean', () => {
  fc.assert(
    fc.property(pieceCases, ({ n, a, b }) => {
      const sizes = printLine({ kind: 'Sizes', n });
      const together = check([sizes, ...a, ...b].join('\n')).lines.slice(1 + a.length);
      const alone = check([sizes, ...b].join('\n')).lines.slice(1);
      assert.equal(together.length, alone.length);
      together.forEach((l, j) => {
        const at = `line ${j + 2} of B: ${l.text}`;
        assert.equal(l.line - a.length, alone[j].line, at);
        assert.deepEqual({ ...l, line: alone[j].line, sizes: l.sizes.map((r) => shifted(r, a.length)) }, alone[j], at);
      });
    }),
    { numRuns: 300 },
  );
});

// Feature: counter, Property 16: Lines passed over do not change what `Repeat the last` works
// **Validates: Requirements 10.3, 5.5**

// The reading is cut just after a `Repeat the last` line that works at least once and reaches a row worked at least
// once. Passed-over lines go anywhere between its first reached line and itself.

const repeatSpan = (lines: ModelLine[], r: number): number[] => {
  const n = Number(/^Repeat the last (\d+) lines/.exec(lines[r].head)![1]);
  const reached: number[] = [];
  for (let j = r - 1; j >= 0 && reached.length < n; j--) if (lines[j].kind !== 'count') reached.push(j);
  return reached;
};

const worksARow = (l: ModelLine): boolean => l.kind === 'row' && !l.head.startsWith('Next row x0:');

const repeatsSomething = (lines: ModelLine[], r: number): boolean =>
  lines[r].kind === 'repeat' &&
  Number(/ (\d+) more times/.exec(lines[r].head)![1]) > 0 &&
  repeatSpan(lines, r).some((j) => worksARow(lines[j]));

const noteWords = fc.array(fc.stringMatching(/^[a-z0-9]{1,8}$/), { maxLength: 4 }).map((ws) => ws.join(' '));

const passedOver = (count: number): fc.Arbitrary<string> =>
  fc.oneof(
    noteWords.map((words) => printLine({ kind: 'Note', words })),
    sizedLine(1).map((line) => printLine({ ...withoutOnly(line), only: [2] })),
    ...(count >= 1 ? [fc.constant(`Count: ${count} sts`)] : []),
  );

const endsInRepeat: fc.Arbitrary<ModelLine[]> = fc
  .tuple(
    castOnCount,
    fc.array(stepSpec, { maxLength: 30 }),
    fc.record({ lines: fc.nat({ max: 5 }), more: fc.integer({ min: 1, max: 3 }), stated: fc.boolean() }),
  )
  .map(([n, steps, last]) => {
    const first: Model = { count: n, rows: new Map(), reach: [], lines: [castOnLine(n)] };
    return modelStep(steps.reduce(modelStep, first), { kind: 'repeat', ...last }).lines;
  });

const passedOverCases = endsInRepeat.chain((lines) => {
  const picks = lines.flatMap((_, r) => (repeatsSomething(lines, r) ? [r] : []));
  if (picks.length === 0) return fc.constant(null);
  return fc.constantFrom(...picks).chain((r) => {
    const first = Math.min(...repeatSpan(lines, r));
    return fc
      .array(fc.integer({ min: first + 1, max: r }), { minLength: 1, maxLength: 6 })
      .chain((at) => fc.tuple(...at.map((g) => passedOver(lines[g - 1].count).map((text) => ({ g, text })))))
      .map((inserted) => {
        const kept = lines.slice(0, r + 1);
        const base = kept.map((l) => modelText(l));
        const withPassed = kept.flatMap((l, j) => [
          ...inserted.filter((p) => p.g === j).map((p) => p.text),
          modelText(l),
        ]);
        return { base, withPassed };
      });
  });
});

const outcome = (r: SizeResult) => (r.worked ? { colour: r.colour, count: r.count, reason: r.reason } : r);

test('Property 16: lines passed over do not change what `Repeat the last` works', () => {
  fc.assert(
    fc.property(passedOverCases, (c) => {
      fc.pre(c !== null);
      const { base, withPassed } = c;
      const before = check(base.join('\n')).lines.at(-1)!;
      const after = check(withPassed.join('\n')).lines.at(-1)!;
      assert.deepEqual(outcome(after.sizes[0]), outcome(before.sizes[0]), withPassed.join('\n'));
    }),
    { numRuns: 500 },
  );
});
