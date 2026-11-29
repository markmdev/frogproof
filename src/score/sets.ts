import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { check } from '../counter/check.ts';
import { hasRed, isHit, parseExpected } from './score.ts';
import type { Expected, PatternScore } from './score.ts';

const problem = (error: unknown): string => (error instanceof Error ? error.message : String(error));

function readText(path: string): string {
  try {
    return readFileSync(path, { encoding: 'utf8', flag: 'r' });
  } catch (error) {
    throw new Error(`${path}: ${problem(error)}`);
  }
}

function readExpected(path: string): Expected {
  const text = readText(path);
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (error) {
    throw new Error(`${path}: ${problem(error)}`);
  }
  return parseExpected(json, path);
}

function folders(path: string): string[] {
  try {
    return readdirSync(path, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  } catch (error) {
    throw new Error(`${path}: ${problem(error)}`);
  }
}

const corrected = (root: string, set: 'small' | 'garments'): PatternScore[] =>
  folders(join(root, set)).map((name) => {
    const at = join(root, set, name);
    const expected = readExpected(join(at, 'expected.json'));
    const original = readText(join(at, 'original.txt'));
    const fixed = readText(join(at, 'corrected.txt'));
    return {
      set,
      name,
      title: expected.title,
      source: expected.source,
      hit: isHit(expected, check(original), check(fixed)),
    };
  });

const clean = (root: string): PatternScore[] =>
  folders(join(root, 'clean')).map((name) => {
    const at = join(root, 'clean', name);
    const expected = readExpected(join(at, 'expected.json'));
    const reading = readText(join(at, 'reading.txt'));
    return { set: 'clean', name, title: expected.title, source: expected.source, red: hasRed(check(reading)) };
  });

export const scoreSets = (root: string): PatternScore[] => [
  ...corrected(root, 'small'),
  ...corrected(root, 'garments'),
  ...clean(root),
];
