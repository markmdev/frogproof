import { readFileSync } from 'node:fs';
import { check } from '../counter/check.ts';
import { formatCheck } from './format-check.ts';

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

const path = process.argv[2];
if (path === undefined || path === '') fail('usage: npm run check -- <reading.txt>');

process.stdout.write(`${formatCheck(check(readText(path)))}\n`);
