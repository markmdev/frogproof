export type Tone = 'good' | 'bad' | 'chalk';
export type Headline = { text: string; tone: Tone };
export type CountPart = { text: string; number: boolean };
export type Progress = { reading: true; at: number; of: number };
export type Counted = { reading: false; redLines: number };

const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many);

export const noRedLine = 'Nothing to frog: no row to rip back.';

export const paperHeads = { pattern: 'THE PATTERN SAYS', words: "THE PATTERN'S OWN WORDS" };

export const slateHeads = { count: 'THE COUNT SAYS' };

export const pastedTitle = 'Your pattern';

export const ownPageLink = "the pattern's own page";

export const topWords = {
  brand: 'Frogproof',
  tagline: "Counts a knitting pattern's stitches, row by row, in every size",
  button: 'Check your own pattern',
  buttonAgain: 'Check another pattern',
};

export const ownBandWords = {
  question: 'Does yours add up?',
  answer: 'Count it.',
  button: 'Count the stitches',
  keeps: "Frogproof doesn't keep your pattern.",
};

export const siteDescription =
  'Paste a knitting pattern. Frogproof counts its stitches row by row, in every size, and shows where the numbers stop adding up.';

export const missingWords = {
  head: 'PAGE NOT FOUND',
  title: 'This page got frogged.',
  under: 'Ripped back to nothing, the way knitters undo a mistake.',
  headline: 'Nothing to count here',
  button: 'See a checked pattern',
};

export const checkedHead = 'PATTERNS WE CHECKED';

export function foldButton(lines: number, open: boolean): string {
  return open ? `Hide these ${lines} lines` : `Show these ${lines} lines`;
}

export const footWords = {
  paper: 'Only the lines a check needs are shown. Each pattern belongs to its designer.',
  slate: 'A model reads each line and changes no number. Plain code counts every size.',
  results: 'How well it counts',
  kiroween: 'Built with Kiro for Kiroween 2026',
  source: 'Source on GitHub',
  sourceHref: 'https://github.com/markmdev/frogproof#how-kiro-built-it',
};

export function checkedUnder(by: string, found: string): string {
  return `${by} · ${found}`;
}

export function headline(state: Progress | Counted): Headline {
  if (state.reading) return { text: `Reading line ${state.at} of ${state.of}`, tone: 'chalk' };
  if (state.redLines === 0) return { text: 'It adds up', tone: 'good' };
  return {
    text: `${state.redLines} ${plural(state.redLines, "line doesn't", "lines don't")} add up`,
    tone: 'bad',
  };
}

export function countsLine(addUp: number, cantFollow: number, soFar: boolean): CountPart[] {
  return [
    { text: String(addUp), number: true },
    { text: ' add up · ', number: false },
    { text: String(cantFollow), number: true },
    { text: soFar ? " it can't follow so far" : " it can't follow", number: false },
  ];
}

export function sizeLead(names: string[], total: number): string {
  if (total <= 1) return '';
  if (names.length === total) return 'Every size:';
  if (names.length === 1) return `Size ${names[0]}:`;
  return `Sizes ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}:`;
}

export function columnHead(numbered: boolean): string {
  const head = 'WHAT THE MODEL READ, AND THE STITCHES AFTER EACH LINE';
  return numbered ? `${head}, SIZE BY SIZE` : head;
}

export function savedTitleLine(by: string, edition: string): string {
  return `${by} · ${edition}`;
}

export function pastedTitleLine(lines: number, sizes: number): string {
  return `Pasted just now · ${lines} ${plural(lines, 'line', 'lines')}, ${sizes} ${plural(sizes, 'size', 'sizes')}`;
}

export const resultsWords = {
  head: 'HOW WELL IT COUNTS',
  title: 'Every pattern we tried',
  under:
    'Each pattern was read once, before this counter was written, and the readings were frozen. Every number here is the counter run on them.',
  checkHead: 'Check it yourself',
  checkWords: 'One command in the repository prints the same numbers.',
  checkCommand: 'npm run score',
  missed: ' · missed',
  falseRed: ' · false red',
};

export const missWords = {
  'corrected-red': 'It turned the right row red, but the corrected pattern turned red too.',
  'earlier-red': 'An earlier row turned red first, before the misprinted one.',
  grey: "It couldn't follow the misprinted row, so that row stayed grey.",
  'nothing-red': 'No row turned red: the misprinted rows still add up as read.',
};

export const resultSets = {
  small: {
    name: 'Small patterns',
    words:
      'Fifteen hats, cowls, toys and dishcloths, each with a correction its designer published. A pattern counts as found when the first red line in the piece as first published is the row its correction changed, and the corrected version has no red there.',
  },
  garments: {
    name: 'Garments in several sizes',
    words:
      "Nine garments from Knitty's issues of 2003 and 2004, chosen by a rule written before any was read: every pattern of those issues whose correction changes a count in the written directions.",
  },
  clean: {
    name: 'Patterns with no known error',
    words: 'Five patterns that thousands of people have knitted. Any red line here is a false alarm.',
  },
};
