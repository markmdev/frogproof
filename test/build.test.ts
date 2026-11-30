import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { addressOf, build, checkData, siteKeyFrom } from '../site/build.ts';
import { savedCheckNames, savedChecks } from '../site/saved-checks.ts';
import { lineCounts } from '../site/src/check-view.ts';
import { savedView, type CheckData } from '../site/src/saved-view.ts';
import { headline } from '../site/src/words.ts';

let out = '';

before(() => {
  out = mkdtempSync(join(tmpdir(), 'frogproof-build-'));
  build('TEST-KEY', out);
});

after(() => rmSync(out, { recursive: true, force: true }));

const read = (path: string): string => readFileSync(join(out, path), 'utf8');

test('siteKeyFrom: the given key, or the live key when it is missing or empty', () => {
  assert.equal(siteKeyFrom('1x00000000000000000000AA'), '1x00000000000000000000AA');
  assert.equal(siteKeyFrom(undefined), '0x4AAAAAAGUd6R2Jr9UgPm2-');
  assert.equal(siteKeyFrom(''), '0x4AAAAAAGUd6R2Jr9UgPm2-');
});

test('addressOf: mossbank is the home page, the others are under /patterns/', () => {
  assert.equal(addressOf('mossbank'), 'index.html');
  assert.equal(addressOf('bpt'), 'patterns/bpt/index.html');
});

test('the build writes every page, the bundle, the style sheet, the fonts and the pictures', () => {
  for (const path of [
    'index.html',
    'patterns/bpt/index.html',
    'patterns/love-letter/index.html',
    'patterns/elf-hat/index.html',
    'results/index.html',
    'results.json',
    '404.html',
    'app.js',
    'style.css',
    'icon.svg',
    'touch-icon.png',
    'frog.svg',
    'frog-asleep.svg',
    'share.png',
  ]) {
    assert.ok(existsSync(join(out, path)), `${path} is missing`);
  }
  assert.ok(existsSync(join(out, 'fonts')));
});

test('each saved-check page names its check and carries the site key', () => {
  for (const name of savedCheckNames) {
    const html = read(addressOf(name));
    assert.ok(html.includes(`data-check="${name}"`), name);
    assert.ok(html.includes('data-site-key="TEST-KEY"'), name);
  }
  assert.ok(!read('results/index.html').includes('data-check'));
  assert.ok(!read('404.html').includes('data-check'));
});

test('app.js is a minified ES module with no Node import and no reader', () => {
  const js = read('app.js');
  assert.ok(js.length > 1000);
  assert.ok(!js.includes('node:'));
  assert.ok(!js.includes('ANTHROPIC'));
  assert.ok(!/\bimport\s*\{[^}]*\}\s*from\s*["']\.\.?\//.test(js));
  assert.ok(js.split('\n').length < 20);
});

test('checks JSON holds words, reading and the info the page draws, nothing else', () => {
  for (const saved of savedChecks()) {
    const data = JSON.parse(read(`checks/${saved.name}.json`)) as Record<string, unknown>;
    assert.deepEqual(Object.keys(data).sort(), ['info', 'reading', 'words']);
    const keys = ['by', 'edition', ...(saved.info.fold ? ['fold'] : []), 'notes', 'page', 'sizes', 'title'];
    assert.deepEqual(Object.keys(data.info as object).sort(), keys);
    assert.deepEqual(data, checkData(saved));
    assert.equal(data.words, saved.words);
    assert.equal(data.reading, saved.reading);
  }
});

test('the pipeline on the built JSON gives the headline the saved check gives', () => {
  const data = JSON.parse(read('checks/mossbank.json')) as CheckData;
  const view = savedView(data);
  const counts = lineCounts(view.result);
  assert.deepEqual(counts, { addUp: 17, cantFollow: 0, dontAddUp: 4 });
  assert.equal(headline({ reading: false, redLines: counts.dontAddUp }).text, "4 lines don't add up");
  assert.deepEqual(view.sizeNames, savedChecks()[0]!.info.sizes);
  assert.equal(view.title, savedChecks()[0]!.info.title);
  assert.equal(view.words.length, savedChecks()[0]!.words.trimEnd().split('\n').length);
});
