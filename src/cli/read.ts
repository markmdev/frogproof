import { readFileSync } from 'node:fs';
import { read } from '../reader/read.ts';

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
if (path === undefined || path === '') fail('usage: npm run read -- <pattern.txt>');

const text = readText(path);

const apiKey = process.env.ANTHROPIC_API_KEY;
if (apiKey === undefined || apiKey === '') fail('ANTHROPIC_API_KEY is not set');

const result = await read(text, { apiKey }).catch((error: unknown) => fail(problem(error)));

if (result.complete) {
  process.stdout.write(`${result.reading}\n`);
} else {
  process.stdout.write(result.reading);
  process.stderr.write('the reading stopped at the length limit after the last line printed\n');
}
