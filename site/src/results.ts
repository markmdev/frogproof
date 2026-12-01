import type { CorrectedSet, Miss } from '../../src/score/score.ts';
import { missWords, resultSets, resultsWords } from './words.ts';

export type ResultPattern = { title: string; source: string; check?: string } & (
  | { hit: boolean; miss?: Miss }
  | { red: boolean }
);
export type ResultSet = { set: CorrectedSet | 'clean'; patterns: ResultPattern[] };
export type ResultsData = { sets: ResultSet[] };

export type PatternView = { title: string; href: string; away: boolean; note: string; why: string; bad: boolean };
export type SetView = {
  name: string;
  words: string;
  number: string;
  rest: string;
  tone: 'good' | 'bad';
  patterns: PatternView[];
};

const isBad = (pattern: ResultPattern): boolean => ('hit' in pattern ? !pattern.hit : pattern.red);

const patternView = (set: ResultSet['set'], pattern: ResultPattern): PatternView => ({
  title: pattern.title,
  href: pattern.check ?? pattern.source,
  away: pattern.check === undefined,
  note: isBad(pattern) ? (set === 'clean' ? resultsWords.falseRed : resultsWords.missed) : '',
  why: 'miss' in pattern && pattern.miss ? missWords[pattern.miss] : '',
  bad: isBad(pattern),
});

export function setView({ set, patterns }: ResultSet): SetView {
  const counted = patterns.filter((pattern) => ('hit' in pattern ? pattern.hit : pattern.red)).length;
  const clean = set === 'clean';
  return {
    name: resultSets[set].name,
    words: resultSets[set].words,
    number: String(counted),
    rest: clean ? `of ${patterns.length} with a false red` : `of ${patterns.length} found`,
    tone: clean && counted > 0 ? 'bad' : 'good',
    patterns: patterns.map((pattern) => patternView(set, pattern)),
  };
}

function element(tag: string, className: string, text = ''): HTMLElement {
  const made = document.createElement(tag);
  made.className = className;
  made.textContent = text;
  return made;
}

function band(view: SetView): HTMLElement {
  const row = element('section', 'row results-band');
  row.setAttribute('aria-label', view.name);
  const paper = element('div', 'paper');
  paper.append(element('h2', 'results-set', view.name), element('p', 'results-words', view.words));
  const slate = element('div', 'slate');
  const figure = element('div', `results-figure ${view.tone}`);
  figure.append(element('span', 'results-number', view.number), element('span', 'results-rest', ` ${view.rest}`));
  const list = element('ul', 'results-list');
  const misses = element('ul', 'results-misses');
  view.patterns.forEach((pattern) => {
    const item = element('li', 'results-item');
    const link = element('a', pattern.bad ? 'results-link bad' : 'results-link', pattern.title);
    link.setAttribute('href', pattern.href);
    if (pattern.away) link.append(element('span', 'results-away', ' ↗'));
    item.append(link);
    if (pattern.note) item.append(element('span', 'results-note bad', pattern.note));
    if (pattern.why) item.append(element('span', 'results-why', pattern.why));
    (pattern.bad ? misses : list).append(item);
  });
  slate.append(figure, list);
  if (misses.childElementCount > 0) slate.append(misses);
  row.append(paper, element('div', 'seam'), slate);
  return row;
}

export function drawResults(root: HTMLElement, data: ResultsData): void {
  root.replaceChildren(...data.sets.map((set) => band(setView(set))));
}
