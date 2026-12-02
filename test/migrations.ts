import { readdirSync, readFileSync } from 'node:fs';

const folder = new URL('../migrations/', import.meta.url);

export const migrationFiles = readdirSync(folder)
  .filter((file) => file.endsWith('.sql'))
  .sort();

export const migrationSql = (file: string): string => readFileSync(new URL(file, folder), 'utf8');

export const migrations = migrationFiles.map(migrationSql).join('\n');
