import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { numberCheck } from '../src/number-check/index.ts';
import { check } from '../src/counter/check.ts';
import { foundRows } from '../site/src/check-view.ts';
import { bandLines, bands } from '../site/src/bands.ts';

test('found rows link to their bands by id for bpt', () => {
  const readingText = readFileSync('site/checks/bpt/reading.txt', 'utf8');
  const wordsText = readFileSync('site/checks/bpt/words.txt', 'utf8');
  
  const checked = numberCheck(readingText, wordsText);
  const result = check(checked.map((c) => c.text).join('\n'));
  const words = wordsText.split('\n');
  
  const bandOf = bandLines(checked);
  const rows = foundRows(checked, result);
  const allBands = bands(checked, words.length);
  
  for (const row of rows) {
    const expectedId = `line-${row.band}`;
    
    const bandExists = allBands.some((band) => band.line === row.band);
    assert.ok(bandExists, `Band with line ${row.band} (id "${expectedId}") should exist`);
    
    const matchingBand = allBands.find((band) => band.line === row.band);
    assert.ok(matchingBand, `Found row should have a matching band for line ${row.band}`);
  }
  
  assert.ok(rows.length > 0, 'BPT should have at least one red line');
});
