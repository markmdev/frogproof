import { buildSync } from 'esbuild';
import { copyFileSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { addressOf as pageAddress, checkPage, missingPage, resultsPage } from './page.ts';
import { scoreSets } from '../src/score/sets.ts';
import type { PatternScore } from '../src/score/score.ts';
import { savedChecks, type SavedCheck } from './saved-checks.ts';
import type { ResultsData } from './src/results.ts';
import type { CheckData } from './src/saved-view.ts';

const liveSiteKey = '0x4AAAAAAGUd6R2Jr9UgPm2-';
const pictures = ['icon.svg', 'touch-icon.png', 'frog.svg', 'frog-asleep.svg', 'share.png'];

export const siteKeyFrom = (value: string | undefined): string => (value ? value : liveSiteKey);

const isFontFile = (name: string): boolean => name.endsWith('.woff2') || /^OFL-.*\.txt$/.test(name);

export const addressOf = (name: string): string => (name === 'mossbank' ? 'index.html' : `patterns/${name}/index.html`);

export const checkData = ({ words, reading, info }: SavedCheck): CheckData => ({
  words,
  reading,
  info: {
    title: info.title,
    by: info.by,
    edition: info.edition,
    page: info.page,
    sizes: info.sizes,
    notes: info.notes,
    ...(info.fold && { fold: info.fold }),
  },
});

const resultSetOrder = ['small', 'garments', 'fresh', 'clean'] as const;

export const resultsData = (scores: PatternScore[], checks: SavedCheck[] = []): ResultsData => ({
  sets: resultSetOrder.map((set) => ({
    set,
    patterns: scores
      .filter((score) => score.set === set)
      .map((score) => {
        const saved = checks.find((check) => check.info.page === score.source);
        const base = { title: score.title, source: score.source, ...(saved && { check: pageAddress(saved.name) }) };
        if (score.set === 'clean') return { ...base, red: score.red };
        return { ...base, hit: score.hit, ...(score.miss && { miss: score.miss }) };
      }),
  })),
});

export const build = (siteKey: string, out = 'dist'): void => {
  const write = (path: string, text: string): void => {
    mkdirSync(dirname(join(out, path)), { recursive: true });
    writeFileSync(join(out, path), text);
  };
  const copy = (from: string, to: string): void => {
    mkdirSync(dirname(join(out, to)), { recursive: true });
    copyFileSync(from, join(out, to));
  };
  const checks = savedChecks();
  rmSync(out, { recursive: true, force: true });
  checks.forEach((saved) => {
    write(addressOf(saved.name), checkPage(saved.name, siteKey, checks));
    write(`checks/${saved.name}.json`, JSON.stringify(checkData(saved)));
  });
  write('results/index.html', resultsPage(siteKey));
  write('results.json', JSON.stringify(resultsData(scoreSets('sets'), checks)));
  write('404.html', missingPage(siteKey));
  buildSync({
    entryPoints: ['site/src/main.ts'],
    outfile: join(out, 'app.js'),
    bundle: true,
    format: 'esm',
    minify: true,
    platform: 'browser',
    loader: { '.txt': 'text' },
  });
  copy('site/style.css', 'style.css');
  readdirSync('site/fonts').filter(isFontFile).forEach((name) => copy(join('site/fonts', name), join('fonts', name)));
  pictures.forEach((name) => copy(join('docs/look', name), name));
};

if (import.meta.main) build(siteKeyFrom(process.env.TURNSTILE_SITE_KEY));
