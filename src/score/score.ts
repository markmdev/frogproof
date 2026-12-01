import type { Result } from '../counter/result.ts';

export type Hit = { part: [number, number]; lines: number[]; sizes: 'all' | number[]; corrected: number[] };
export type Expected = { title: string; source: string; sizes: number; hits?: Hit[] };
export type Miss = 'corrected-red' | 'earlier-red' | 'grey' | 'nothing-red';
export type CorrectedSet = 'small' | 'garments' | 'fresh';
export type Outcome =
  | { set: CorrectedSet; name: string; hit: boolean; miss?: Miss }
  | { set: 'clean'; name: string; red: boolean };
export type PatternScore = Outcome & { title: string; source: string };

type Json = Record<string, unknown>;

const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const isWhole = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 1;
const isWholes = (v: unknown): v is number[] => Array.isArray(v) && v.every(isWhole);

const setOf = (file: string): string | undefined => file.split(/[\\/]/).at(-3);

function parseHit(v: unknown, at: string, fail: (what: string) => never): Hit {
  if (!isObject(v)) fail(`${at} is not an object`);
  const { part, lines, sizes, corrected } = v;
  if (!isWholes(part) || part.length !== 2) fail(`${at}.part is missing or not two line numbers`);
  if (!isWholes(lines)) fail(`${at}.lines is missing or not a list of line numbers`);
  if (sizes !== 'all' && !isWholes(sizes)) fail(`${at}.sizes is missing or neither "all" nor a list of sizes`);
  if (!isWholes(corrected)) fail(`${at}.corrected is missing or not a list of line numbers`);
  return { part: [part[0], part[1]], lines, sizes, corrected };
}

export function parseExpected(json: unknown, file: string): Expected {
  const fail = (what: string): never => {
    throw new Error(`${file}: ${what}`);
  };
  if (!isObject(json)) fail('not an object');
  const { title, source, sizes, hits } = json as Json;
  if (typeof title !== 'string' || title === '') fail('title is missing');
  if (typeof source !== 'string' || source === '') fail('source is missing');
  if (!isWhole(sizes)) fail('sizes is missing or not a number of sizes');
  const set = setOf(file);
  if (set !== 'small' && set !== 'garments' && set !== 'fresh') return { title: title as string, source: source as string, sizes: sizes as number };
  if (!Array.isArray(hits)) fail('hits is missing or not a list');
  const parsed = (hits as unknown[]).map((h, i) => parseHit(h, `hits[${i}]`, fail));
  return { title: title as string, source: source as string, sizes: sizes as number, hits: parsed };
}

const isRed = (result: Result, line: number, size: number): boolean => {
  const at = result.lines.find((l) => l.line === line)?.sizes[size - 1];
  return at?.worked === true && at.colour === 'red';
};

const sizesOf = (hit: Hit, expected: Expected): number[] =>
  hit.sizes === 'all' ? Array.from({ length: expected.sizes }, (_, k) => k + 1) : hit.sizes;

function hitsIn(hit: Hit, size: number, original: Result, corrected: Result): boolean {
  const [first, last] = hit.part;
  const firstRed = original.lines.find((l) => first <= l.line && l.line <= last && isRed(original, l.line, size));
  return (
    firstRed !== undefined &&
    hit.lines.includes(firstRed.line) &&
    !hit.corrected.some((line) => isRed(corrected, line, size))
  );
}

export function isHit(expected: Expected, original: Result, corrected: Result): boolean {
  return (expected.hits ?? []).some((hit) =>
    sizesOf(hit, expected).some((size) => hitsIn(hit, size, original, corrected)),
  );
}

const isGrey = (result: Result, line: number, size: number): boolean => {
  const at = result.lines.find((l) => l.line === line)?.sizes[size - 1];
  return at?.worked === true && at.colour === 'grey';
};

const missOrder: Miss[] = ['corrected-red', 'earlier-red', 'grey', 'nothing-red'];

function missIn(hit: Hit, size: number, original: Result, corrected: Result): Miss {
  const [first, last] = hit.part;
  const firstRed = original.lines.find((l) => first <= l.line && l.line <= last && isRed(original, l.line, size));
  if (firstRed !== undefined && hit.lines.includes(firstRed.line)) return 'corrected-red';
  if (firstRed !== undefined) return 'earlier-red';
  if (hit.lines.some((line) => isGrey(original, line, size))) return 'grey';
  return 'nothing-red';
}

export function missOf(expected: Expected, original: Result, corrected: Result): Miss {
  const found = (expected.hits ?? []).flatMap((hit) =>
    sizesOf(hit, expected).map((size) => missIn(hit, size, original, corrected)),
  );
  return missOrder.find((miss) => found.includes(miss)) ?? 'nothing-red';
}

export function hasRed(result: Result): boolean {
  return result.lines.some((l) => l.sizes.some((s) => s.worked && s.colour === 'red'));
}

const sets = ['small', 'garments', 'fresh', 'clean'] as const;

const outcome = (s: Outcome): string => (s.set === 'clean' ? (s.red ? 'red' : 'no red') : s.hit ? 'hit' : 'miss');

const counted = (s: Outcome): boolean => (s.set === 'clean' ? s.red : s.hit);

export function formatScore(scores: Outcome[]): string {
  const ordered = sets.flatMap((set) =>
    scores.filter((s) => s.set === set).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)),
  );
  const setWidth = Math.max(...sets.map((s) => s.length)) + 2;
  const nameWidth = Math.max(0, ...ordered.map((s) => s.name.length)) + 2;
  const patterns = ordered.map((s) => s.set.padEnd(setWidth) + s.name.padEnd(nameWidth) + outcome(s));
  const totals = sets.map((set) => {
    const inSet = ordered.filter((s) => s.set === set);
    const n = inSet.filter(counted).length;
    const what = set === 'clean' ? 'with a red line' : 'hits';
    return `${set.padEnd(setWidth)}${n} of ${inSet.length} ${what}`;
  });
  return [...patterns, '', ...totals].join('\n');
}
