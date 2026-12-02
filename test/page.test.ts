import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { checkPage, homePage, missingPage, patternPage, resultsPage } from '../site/page.ts';
import { savedChecks, type SavedCheck } from '../site/saved-checks.ts';

const listing = (html: string): string => html.slice(html.indexOf('<ul class="checked-list">'), html.indexOf('</ul>'));

const items = (html: string): string[] => listing(html).split('<li ').slice(1);

test('home page: all four checks in listing order, the one on screen unlinked, the others linked', () => {
  const rows = items(homePage('KEY'));
  const checks = savedChecks();
  assert.equal(rows.length, 4);
  rows.forEach((row, i) => {
    const { info } = checks[i]!;
    assert.ok(row.includes(`<span class="checked-title">${info.title.replace(/&/g, '&amp;')}</span>`));
    assert.ok(row.includes(info.by.replace(/&/g, '&amp;')));
    assert.ok(row.includes(info.found.replace(/&/g, '&amp;')));
  });
  assert.ok(rows[0]!.startsWith('class="checked-item checked-here"'));
  assert.ok(!rows[0]!.includes('<a '));
  assert.ok(rows[1]!.includes('href="/patterns/bpt/"'));
  assert.ok(rows[2]!.includes('href="/patterns/love-letter/"'));
  assert.ok(rows[3]!.includes('href="/patterns/elf-hat/"'));
});

test('pattern page for bpt: bpt unlinked, mossbank linked to the home page, the shell in place', () => {
  const html = patternPage('bpt', 'KEY');
  const rows = items(html);
  assert.ok(rows[1]!.startsWith('class="checked-item checked-here"'));
  assert.ok(!rows[1]!.includes('<a '));
  assert.ok(rows[0]!.includes('href="/"'));
  assert.ok(rows[2]!.includes('href="/patterns/love-letter/"'));
  assert.ok(rows[3]!.includes('href="/patterns/elf-hat/"'));
  assert.ok(html.includes('<title>BPT, the yoke · Frogproof</title>'));
  assert.ok(html.includes('<body data-site-key="KEY" data-check="bpt">'));
  assert.ok(html.includes('<div id="check"></div>'));
  assert.ok(html.includes('<img class="frog" src="/frog.svg" alt="" width="64" height="46">'));
  assert.ok(html.includes('<link rel="stylesheet" href="/style.css">'));
  assert.ok(html.includes('<script type="module" src="/app.js"></script>'));
  assert.ok(html.includes('<h2 class="own-question">Does yours add up?</h2>'));
  assert.ok(html.includes('<h2 class="own-answer">Count it.</h2>'));
  assert.ok(html.includes('id="count-it"'));
  assert.ok(!/ src="https?:/.test(html), 'no external src attributes');
  assert.ok(html.includes('href="https://github.com/markmdev/frogproof#how-kiro-built-it"'), 'GitHub link in footer');
});

test('every dynamic string is escaped', () => {
  const [first] = savedChecks();
  const hostile = '<script>alert("x")</script> & "q"';
  const checks: SavedCheck[] = [
    { ...first!, info: { ...first!.info, title: hostile, by: hostile, found: hostile } },
    { ...first!, name: 'other', info: { ...first!.info, title: 'Other', by: hostile, found: hostile } },
  ];
  const html = checkPage('other', '"><script>', checks);
  assert.ok(!html.includes('<script>'));
  assert.ok(!html.includes('alert("x")'));
  assert.ok(html.includes('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &quot;q&quot;'));
  assert.ok(html.includes('<body data-site-key="&quot;&gt;&lt;script&gt;" data-check="other">'));
  assert.throws(() => checkPage('missing', 'KEY', checks));
});

test('style.css loads only its own fonts and draws nothing with gradients, shadows or glow', () => {
  const css = readFileSync(new URL('../site/style.css', import.meta.url), 'utf8');
  const urls = [...css.matchAll(/url\(\s*"?([^")]*)"?\s*\)/g)].map((match) => match[1]!);
  const fonts = urls.filter((url) => !url.startsWith('data:image/svg+xml,'));
  assert.deepEqual(fonts.sort(), [
    '/fonts/dm-mono-400.woff2',
    '/fonts/dm-mono-500.woff2',
    '/fonts/hanken-grotesk.woff2',
    '/fonts/newsreader.woff2',
  ]);
  assert.ok(!/gradient|box-shadow|text-shadow|drop-shadow|blur\(/.test(css));
  assert.ok(css.includes('prefers-reduced-motion: reduce'));
  assert.ok(css.includes('outline: 2px solid var(--thread)'));
});

test('every page has the head: title, description, share and icon tags', () => {
  const pages: [string, string][] = [
    [homePage('KEY'), 'Frogproof: does your knitting pattern add up?'],
    [patternPage('bpt', 'KEY'), 'BPT, the yoke · Frogproof'],
    [resultsPage('KEY'), 'How well it counts · Frogproof'],
    [missingPage('KEY'), 'This page got frogged · Frogproof'],
  ];
  pages.forEach(([html, title]) => {
    assert.ok(html.includes(`<title>${title.replace(/&/g, '&amp;')}</title>`));
    assert.ok(html.includes('<meta name="description" content="Paste a knitting pattern. Frogproof counts its stitches row by row, in every size, and shows where the numbers stop adding up.">'));
    assert.ok(html.includes('<meta property="og:image" content="https://frogproof.dev/share.png">'));
    assert.ok(html.includes('<meta name="twitter:card" content="summary_large_image">'));
    assert.ok(html.includes('<meta name="twitter:image" content="https://frogproof.dev/share.png">'));
    assert.ok(html.includes('<link rel="icon" href="/icon.svg" type="image/svg+xml">'));
    assert.ok(html.includes('<link rel="apple-touch-icon" href="/touch-icon.png">'));
    assert.ok(html.includes('<meta property="og:url" content="https://frogproof.dev/'));
  });
});

test('missing page: title band with the frog, no own-pattern band, top button to /#count-it', () => {
  const html = missingPage('KEY');
  assert.ok(html.includes('PAGE NOT FOUND'));
  assert.ok(html.includes('This page got frogged.'));
  assert.ok(html.includes('Ripped back to nothing, the way knitters undo a mistake.'));
  assert.ok(html.includes('THE COUNT SAYS'));
  assert.ok(html.includes('Nothing to count here'));
  assert.ok(html.includes('<a class="button button-quiet" href="/">See a checked pattern</a>'));
  assert.ok(html.includes('id="top-button" href="/#count-it"'));
  assert.equal(html.split('class="frog"').length - 1, 1);
  assert.ok(!html.includes('id="count-it"') && !html.includes('paste-box') && !html.includes('checked-list'));
});

test('results page: its title words, no own-pattern band and no fresh set, the top button to /#count-it', () => {
  const html = resultsPage('KEY');
  assert.ok(html.includes('HOW WELL IT COUNTS'));
  assert.ok(html.includes('Every pattern we tried'));
  assert.ok(html.includes('The first three sets were read and frozen before the counter was built. The fresh set was sealed then, and read and scored on 1 December. The scores below use those fixed readings.'));
  assert.ok(html.includes('Check it yourself'));
  assert.ok(html.includes('npm run score'));
  assert.ok(html.includes('id="results"'));
  assert.ok(html.includes('id="top-button" href="/#count-it"'));
  assert.ok(!html.includes('paste-box'));
  assert.ok(!html.includes('class="frog"'));
  assert.ok(!html.includes('NEVER SEEN'));
});
