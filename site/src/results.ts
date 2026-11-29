import { resultSets, resultsWords } from './words.ts';

export type ResultPattern = { title: string; source: string } & ({ hit: boolean } | { red: boolean });
export type ResultSet = { set: 'small' | 'garments' | 'clean'; patterns: ResultPattern[] };
export type ResultsData = { sets: ResultSet[] };

export type PatternView = { title: string; source: string; note: string; bad: boolean };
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
  source: pattern.source,
  note: isBad(pattern) ? (set === 'clean' ? resultsWords.falseRed : resultsWords.missed) : '',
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
  view.patterns.forEach((pattern) => {
    const item = element('li', 'results-item');
    const link = element('a', pattern.bad ? 'results-link bad' : 'results-link', pattern.title);
    link.setAttribute('href', pattern.source);
    item.append(link);
    if (pattern.note) item.append(element('span', 'results-note bad', pattern.note));
    list.append(item);
  });
  slate.append(figure, list);
  row.append(paper, element('div', 'seam'), slate);
  return row;
}

export function drawResults(root: HTMLElement, data: ResultsData): void {
  root.replaceChildren(...data.sets.map((set) => band(setView(set))));
}
