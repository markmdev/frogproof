import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { build } from '../site/build.ts';

test('the built app.js contains test-hat.txt content', () => {
  const testHatText = readFileSync(new URL('../site/test-hat.txt', import.meta.url), 'utf8');
  const out = 'dist-test';
  
  build('test-site-key', out);
  
  assert.ok(existsSync(`${out}/app.js`), 'app.js should exist');
  
  const appJs = readFileSync(`${out}/app.js`, 'utf8');
  assert.ok(appJs.includes('Frogproof Test Hat'), 'app.js should contain test hat title');
  assert.ok(appJs.includes('Cast on 80 (96) sts'), 'app.js should contain test hat cast-on');
});
