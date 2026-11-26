import { copyFileSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { homePage, missingPage, patternPage, resultsPage } from './page.ts';

const liveSiteKey = '0x4AAAAAAGUd6R2Jr9UgPm2-';
const patternNames = ['bpt', 'love-letter', 'elf-hat'];
const pictures = ['icon.svg', 'touch-icon.png', 'frog.svg', 'frog-asleep.svg', 'share.png'];
const dist = 'dist';

const siteKeyFrom = (value: string | undefined): string => (value ? value : liveSiteKey);

const isFontFile = (name: string): boolean => name.endsWith('.woff2') || /^OFL-.*\.txt$/.test(name);

const write = (path: string, text: string): void => {
  mkdirSync(dirname(join(dist, path)), { recursive: true });
  writeFileSync(join(dist, path), text);
};

const copy = (from: string, to: string): void => {
  mkdirSync(dirname(join(dist, to)), { recursive: true });
  copyFileSync(from, join(dist, to));
};

const build = (siteKey: string): void => {
  rmSync(dist, { recursive: true, force: true });
  write('index.html', homePage(siteKey));
  patternNames.forEach((name) => write(`patterns/${name}/index.html`, patternPage(name, siteKey)));
  write('results/index.html', resultsPage(siteKey));
  write('404.html', missingPage(siteKey));
  readdirSync('site/fonts').filter(isFontFile).forEach((name) => copy(join('site/fonts', name), join('fonts', name)));
  pictures.forEach((name) => copy(join('docs/look', name), name));
};

build(siteKeyFrom(process.env.TURNSTILE_SITE_KEY));
