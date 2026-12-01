import { savedChecks, type SavedCheck } from './saved-checks.ts';
import {
  checkedHead,
  checkedUnder,
  footWords,
  missingWords,
  ownBandWords,
  resultsWords,
  siteDescription,
  slateHeads,
  topWords,
} from './src/words.ts';

const homeTitle = 'Frogproof: does your knitting pattern add up?';

const escapeHtml = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const addressOf = (name: string): string => (name === 'mossbank' ? '/' : `/patterns/${name}/`);

const origin = 'https://frogproof.dev';

const head = (title: string, path: string): string => {
  const words = escapeHtml(title);
  const description = escapeHtml(siteDescription);
  const image = `${origin}/share.png`;
  return `<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${words}</title>
<meta name="description" content="${description}">
<meta property="og:title" content="${words}">
<meta property="og:description" content="${description}">
<meta property="og:image" content="${image}">
<meta property="og:url" content="${origin}${path}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${image}">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/touch-icon.png">
<link rel="stylesheet" href="/style.css">
</head>`;
};

const row = (className: string, paper: string, slate: string, seam = ''): string =>
  `<div class="row ${className}">
<div class="paper">${paper}</div>
<div class="seam">${seam}</div>
<div class="slate">${slate}</div>
</div>`;

const top = (href = '#count-it'): string =>
  row(
    'top',
    `<div class="top-line"><a class="brand" href="/">${escapeHtml(topWords.brand)}</a><span class="tagline">${escapeHtml(topWords.tagline)}</span></div>
<div class="top-why">${escapeHtml(topWords.why)}</div>
<div class="top-frog"><span class="top-frog-label">Frog:</span> ${escapeHtml(topWords.frog.replace('Frog: ', ''))}</div>`,
    `<a class="button" id="top-button" href="${href}">${escapeHtml(topWords.button)}</a>`,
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
    `<p>${escapeHtml(footWords.slate)} <a class="foot-link" href="/results/">${escapeHtml(footWords.results)}</a></p>
<p>${escapeHtml(footWords.kiroween)} · <a class="foot-link" href="${escapeHtml(footWords.sourceHref)}">${escapeHtml(footWords.source)}</a></p>`,
  );

const titleOf = (check: SavedCheck): string =>
  check.name === 'mossbank' ? homeTitle : `${check.info.title} · Frogproof`;

export const checkPage = (current: string, siteKey: string, checks: SavedCheck[]): string => {
  const here = checks.find((check) => check.name === current);
  if (!here) throw new Error(`no saved check named ${current}`);
  return `<!doctype html>
<html lang="en">
${head(titleOf(here), addressOf(current))}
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

const resultsTitleBand = (): string =>
  `<div class="row title-band">
<div class="paper"><div class="paper-head">${escapeHtml(resultsWords.head)}</div>
<h1 class="pattern-title">${escapeHtml(resultsWords.title)}</h1>
<div class="pattern-under">${escapeHtml(resultsWords.under)}</div></div>
<div class="seam"></div>
<div class="slate"></div>
</div>`;

const checkItYourself = (): string =>
  row(
    'results-band',
    `<h2 class="results-set">${escapeHtml(resultsWords.checkHead)}</h2><p class="results-words">${escapeHtml(resultsWords.checkWords)}</p>`,
    `<code class="results-command">${escapeHtml(resultsWords.checkCommand)}</code>`,
  );

export const resultsPage = (siteKey: string): string =>
  `<!doctype html>
<html lang="en">
${head('How well it counts · Frogproof', '/results/')}
<body data-site-key="${escapeHtml(siteKey)}">
<header>
${top('/#count-it')}
</header>
<main>
${resultsTitleBand()}
<div id="results"></div>
${checkItYourself()}
</main>
<footer>
${foot()}
</footer>
<script type="module" src="/app.js"></script>
</body>
</html>
`;

const missingTitleBand = (): string =>
  `<div class="row title-band">
<div class="paper"><div class="paper-head">${escapeHtml(missingWords.head)}</div>
<h1 class="pattern-title">${escapeHtml(missingWords.title)}</h1>
<div class="pattern-under">${escapeHtml(missingWords.under)}</div></div>
<div class="seam">${frog}</div>
<div class="slate"><div class="slate-head">${escapeHtml(slateHeads.count)}</div>
<div class="headline">${escapeHtml(missingWords.headline)}</div>
<a class="button button-quiet" href="/">${escapeHtml(missingWords.button)}</a></div>
</div>`;

export const missingPage = (siteKey: string): string =>
  `<!doctype html>
<html lang="en">
${head('This page got frogged · Frogproof', '/')}
<body class="missing" data-site-key="${escapeHtml(siteKey)}">
<header>
${top('/#count-it')}
</header>
<main>
${missingTitleBand()}
</main>
<footer>
${foot()}
</footer>
</body>
</html>
`;
