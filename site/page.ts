import { savedChecks, type SavedCheck } from './saved-checks.ts';
import { checkedHead, checkedUnder, footWords, ownBandWords, topWords } from './src/words.ts';

export type PageInput = { title: string; siteKey: string };

const homeTitle = 'Frogproof: does your knitting pattern add up?';

const escapeHtml = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const addressOf = (name: string): string => (name === 'mossbank' ? '/' : `/patterns/${name}/`);

const page = ({ title, siteKey }: PageInput): string =>
  `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
</head>
<body data-site-key="${escapeHtml(siteKey)}">
<h1>${escapeHtml(title)}</h1>
</body>
</html>
`;

const row = (className: string, paper: string, slate: string, seam = ''): string =>
  `<div class="row ${className}">
<div class="paper">${paper}</div>
<div class="seam">${seam}</div>
<div class="slate">${slate}</div>
</div>`;

const top = (): string =>
  row(
    'top',
    `<a class="brand" href="/">${escapeHtml(topWords.brand)}</a><span class="tagline">${escapeHtml(topWords.tagline)}</span>`,
    `<a class="button" id="top-button" href="#count-it">${escapeHtml(topWords.button)}</a>`,
  );

const frog = `<img class="frog" src="/frog.svg" alt="" width="64" height="46">`;

const listingItem = (current: string, check: SavedCheck): string => {
  const title = `<span class="checked-title">${escapeHtml(check.info.title)}</span>`;
  const under = `<span class="checked-under">${escapeHtml(checkedUnder(check.info.by, check.info.found))}</span>`;
  return check.name === current
    ? `<li class="checked-item checked-here" aria-current="page">${title}${under}</li>`
    : `<li class="checked-item"><a class="checked-link" href="${escapeHtml(addressOf(check.name))}">${title}${under}</a></li>`;
};

const ownBand = (current: string, checks: SavedCheck[]): string =>
  `<section class="row own-band" id="count-it" aria-label="${escapeHtml(ownBandWords.question)}">
<div class="paper"><h2 class="own-question">${escapeHtml(ownBandWords.question)}</h2><div id="paste-box"></div></div>
<div class="seam">${frog}</div>
<div class="slate"><h2 class="own-answer">${escapeHtml(ownBandWords.answer)}</h2><div id="box-state"></div>
<h2 class="checked-head">${escapeHtml(checkedHead)}</h2>
<ul class="checked-list">
${checks.map((check) => listingItem(current, check)).join('\n')}
</ul></div>
</section>`;

const foot = (): string =>
  row(
    'foot',
    `<p>${escapeHtml(footWords.paper)}</p>`,
    `<p>${escapeHtml(footWords.slate)} <a class="foot-link" href="/results/">${escapeHtml(footWords.results)}</a></p>`,
  );

const titleOf = (check: SavedCheck): string =>
  check.name === 'mossbank' ? homeTitle : `${check.info.title} · Frogproof`;

export const checkPage = (current: string, siteKey: string, checks: SavedCheck[]): string => {
  const here = checks.find((check) => check.name === current);
  if (!here) throw new Error(`no saved check named ${current}`);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(titleOf(here))}</title>
<link rel="stylesheet" href="/style.css">
</head>
<body data-site-key="${escapeHtml(siteKey)}" data-check="${escapeHtml(current)}">
<header>
${top()}
</header>
<main>
<div id="check"></div>
${ownBand(current, checks)}
</main>
<footer>
${foot()}
</footer>
<script type="module" src="/app.js"></script>
</body>
</html>
`;
};

export const homePage = (siteKey: string): string => checkPage('mossbank', siteKey, savedChecks());

export const patternPage = (name: string, siteKey: string): string => checkPage(name, siteKey, savedChecks());

export const resultsPage = (siteKey: string): string =>
  page({ title: 'How well it counts · Frogproof', siteKey });

export const missingPage = (siteKey: string): string =>
  page({ title: 'This page got frogged · Frogproof', siteKey });
