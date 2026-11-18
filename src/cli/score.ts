import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { check } from '../counter/check.ts';
import { formatScore, hasRed, isHit, parseExpected } from '../score/score.ts';
import type { Expected, PatternScore } from '../score/score.ts';

type Pattern =
  | { set: 'small' | 'garments'; name: string; expected: Expected; original: string; corrected: string }
  | { set: 'clean'; name: string; expected: Expected; reading: string };

const problem = (error: unknown): string => (error instanceof Error ? error.message : String(error));

function fail(message: string): never {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

function readText(path: string): string {
  try {
    return readFileSync(path, { encoding: 'utf8', flag: 'r' });
  } catch (error) {
    return fail(`${path}: ${problem(error)}`);
  }
}

function readExpected(path: string): Expected {
  const text = readText(path);
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (error) {
    return fail(`${path}: ${problem(error)}`);
  }
  try {
    return parseExpected(json, path);
  } catch (error) {
    return fail(problem(error));
  }
}

function folders(set: string): string[] {
  const path = join('sets', set);
  try {
    return readdirSync(path, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  } catch (error) {
    return fail(`${path}: ${problem(error)}`);
  }
}

function readPatterns(): Pattern[] {
  const withCorrection = (['small', 'garments'] as const).flatMap((set) =>
    folders(set).map((name): Pattern => {
      const at = join('sets', set, name);
      return {
        set,
        name,
        expected: readExpected(join(at, 'expected.json')),
        original: readText(join(at, 'original.txt')),
        corrected: readText(join(at, 'corrected.txt')),
      };
    }),
  );
  const clean = folders('clean').map((name): Pattern => {
    const at = join('sets', 'clean', name);
    return { set: 'clean', name, expected: readExpected(join(at, 'expected.json')), reading: readText(join(at, 'reading.txt')) };
  });
  return [...withCorrection, ...clean];
}

const scoreOf = (pattern: Pattern): PatternScore =>
  pattern.set === 'clean'
    ? { set: 'clean', name: pattern.name, red: hasRed(check(pattern.reading)) }
    : {
        set: pattern.set,
        name: pattern.name,
        hit: isHit(pattern.expected, check(pattern.original), check(pattern.corrected)),
      };

process.stdout.write(`${formatScore(readPatterns().map(scoreOf))}\n`);
