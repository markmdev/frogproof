import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export type NoteWords = { label: string; words: string };
export type Chip = { words: string; red: boolean };
export type Note = ({ slip: NoteWords; box?: undefined } | { box: NoteWords; slip?: undefined }) & { chip: Chip };
export type Fold = { from: number; to: number; words: string };
export type CheckInfo = {
  title: string;
  by: string;
  edition: string;
  page: string;
  sizes: string[];
  found: string;
  notes: Record<string, Note>;
  fold?: Fold;
};
export type SavedCheck = { name: string; words: string; reading: string; info: CheckInfo };

export const savedCheckNames = ['mossbank', 'bpt', 'love-letter', 'elf-hat'];

const checksDirectory = join(import.meta.dirname, 'checks');

const fail = (where: string, what: string): never => {
  throw new Error(`${where}: ${what}`);
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const objectAt = (value: unknown, where: string): Record<string, unknown> =>
  isObject(value) ? value : fail(where, 'is missing or is not an object');

const stringAt = (from: Record<string, unknown>, key: string, where: string): string => {
  const value = from[key];
  return typeof value === 'string' ? value : fail(`${where}.${key}`, 'is missing or is not a string');
};

const booleanAt = (from: Record<string, unknown>, key: string, where: string): boolean => {
  const value = from[key];
  return typeof value === 'boolean' ? value : fail(`${where}.${key}`, 'is missing or is not true or false');
};

const stringListAt = (from: Record<string, unknown>, key: string, where: string): string[] => {
  const value = from[key];
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
    ? value
    : fail(`${where}.${key}`, 'is missing or is not a list of strings');
};

const noteWords = (value: unknown, where: string): NoteWords => {
  const from = objectAt(value, where);
  return { label: stringAt(from, 'label', where), words: stringAt(from, 'words', where) };
};

const chipOf = (value: unknown, where: string): Chip => {
  const from = objectAt(value, where);
  return { words: stringAt(from, 'words', where), red: booleanAt(from, 'red', where) };
};

const noteOf = (value: unknown, where: string): Note => {
  const from = objectAt(value, where);
  const chip = chipOf(from.chip, `${where}.chip`);
  if ('slip' in from === 'box' in from) return fail(where, 'needs exactly one of slip and box');
  return 'slip' in from
    ? { slip: noteWords(from.slip, `${where}.slip`), chip }
    : { box: noteWords(from.box, `${where}.box`), chip };
};

const notesOf = (value: unknown, where: string): Record<string, Note> => {
  const from = objectAt(value, where);
  return Object.fromEntries(
    Object.entries(from).map(([line, note]) => [
      /^[1-9][0-9]*$/.test(line) ? line : fail(`${where}.${line}`, 'is not a line number'),
      noteOf(note, `${where}.${line}`),
    ]),
  );
};

const lineAt = (from: Record<string, unknown>, key: string, where: string): number => {
  const value = from[key];
  return Number.isInteger(value) && (value as number) >= 1 ? (value as number) : fail(`${where}.${key}`, 'is not a line number');
};

const foldOf = (value: unknown, where: string): Fold => {
  const from = objectAt(value, where);
  const fold = { from: lineAt(from, 'from', where), to: lineAt(from, 'to', where), words: stringAt(from, 'words', where) };
  return fold.to > fold.from ? fold : fail(where, 'must end after it starts');
};

export const parseCheckFile = (json: string, where = 'check.json'): CheckInfo => {
  const from = objectAt(JSON.parse(json), where);
  return {
    title: stringAt(from, 'title', where),
    by: stringAt(from, 'by', where),
    edition: stringAt(from, 'edition', where),
    page: stringAt(from, 'page', where),
    sizes: stringListAt(from, 'sizes', where),
    found: stringAt(from, 'found', where),
    notes: notesOf(from.notes, `${where}.notes`),
    ...(from.fold !== undefined && { fold: foldOf(from.fold, `${where}.fold`) }),
  };
};

export const readSavedCheck = (name: string, directory = checksDirectory): SavedCheck => {
  const read = (file: string): string => readFileSync(join(directory, name, file), 'utf8');
  return {
    name,
    words: read('words.txt'),
    reading: read('reading.txt'),
    info: parseCheckFile(read('check.json'), `${name}/check.json`),
  };
};

export const savedChecks = (directory = checksDirectory): SavedCheck[] =>
  savedCheckNames.map((name) => readSavedCheck(name, directory));
