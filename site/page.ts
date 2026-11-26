export type PageInput = { title: string; siteKey: string };

const escapeHtml = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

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

export const homePage = (siteKey: string): string =>
  page({ title: 'Frogproof: does your knitting pattern add up?', siteKey });

export const patternPage = (name: string, siteKey: string): string =>
  page({ title: `${name} · Frogproof`, siteKey });

export const resultsPage = (siteKey: string): string =>
  page({ title: 'How well it counts · Frogproof', siteKey });

export const missingPage = (siteKey: string): string =>
  page({ title: 'This page got frogged · Frogproof', siteKey });
