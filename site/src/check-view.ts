import { message } from '../../src/messages.ts';
import type { Reason } from '../../src/counter/reasons.ts';
import type { Colour, LineResult, Result, Settlement, SizeResult } from '../../src/counter/result.ts';
import type { Checked } from '../../src/number-check/index.ts';
import type { LineKind, Source } from '../../src/notation/types.ts';
import { bandLines, bands, entryBands, type Band } from './bands.ts';
import {
  columnHead,
  countsLine,
  foldButton,
  headline,
  noRedLine,
  ownPageLink,
  paperHeads,
  pastedTitleLine,
  savedTitleLine,
  slateHeads,
} from './words.ts';

export type Under = { kind: 'saved'; by: string; edition: string; page: string } | { kind: 'pasted'; lines: number; sizes: number };
export type NoteWords = { label: string; words: string };
export type Chip = { words: string; red: boolean };
export type Note = ({ slip: NoteWords; box?: undefined } | { box: NoteWords; slip?: undefined }) & { chip: Chip };
export type Notes = Record<string, Note>;
export type Fold = { from: number; to: number; words: string };

export type View = {
  title: string;
  under: Under;
  sizeNames: string[];
  words: string[];
  checked: Checked[];
  result: Result;
  notes: Notes;
  fold?: Fold;
  reading?: { at: number };
};

export function sizeNames(sizes: string[], n: number): string[] {
  return sizes.length === n ? sizes : Array.from({ length: n }, (_, i) => String(i + 1));
}

type Worked = Extract<SizeResult, { worked: true }>;

const isWorked = (size: SizeResult): size is Worked => size.worked;

const workedColours = (line: LineResult): (Colour | null)[] => line.sizes.filter(isWorked).map((size) => size.colour);

export type LineCounts = { addUp: number; cantFollow: number; dontAddUp: number };

export function lineCounts(result: Result): LineCounts {
  let addUp = 0;
  let cantFollow = 0;
  let dontAddUp = 0;
  for (const line of result.lines) {
    const colours = workedColours(line);
    if (colours.includes('red')) dontAddUp += 1;
    else if (colours.includes('grey')) cantFollow += 1;
    else if (colours.includes('green')) addUp += 1;
  }
  return { addUp, cantFollow, dontAddUp };
}

export type FoundRow = { index: number; band: number; last: number; source?: Source };

export function foundRows(checked: Checked[], result: Result): FoundRow[] {
  const of = entryBands(checked);
  return result.lines
    .map((line, index) => ({ line, index }))
    .filter(({ line }) => workedColours(line).includes('red'))
    .map(({ index }) => {
      const band = of[index]!;
      const source = checked[index]?.source;
      const row = { index, band: band.line, last: band.last };
      return source === undefined ? row : { ...row, source };
    });
}

export function bandName(band: { line: number; last: number }): string {
  return band.last > band.line ? `lines ${band.line}–${band.last}` : `line ${band.line}`;
}

export function chipFor(row: FoundRow, notes: Notes): Chip | undefined {
  if (row.source === undefined) return undefined;
  const from = row.source.from;
  const to = row.source.to ?? from;
  const entry = Object.entries(notes).find(([line]) => {
    const n = Number(line);
    return n >= from && n <= to;
  });
  return entry?.[1].chip;
}

export type Sentence = { lead: string; text: string; tone: 'red' | 'grey' | 'settled' };

const capitalize = (text: string): string => (text === '' ? text : text[0]!.toUpperCase() + text.slice(1));

function settledMessage(settled: Settlement, bandOf: number[]): string {
  const line = bandOf[settled.line - 1] ?? settled.line;
  return settled.kept === 'own'
    ? message('settled-own', { made: settled.made, printed: settled.printed, line })
    : message('settled-printed', { printed: settled.printed, line });
}

function greyMessage(size: Worked, replaced: boolean): string {
  if (replaced) return message('number-not-printed', {});
  return size.reason ? message(size.reason.code, size.reason.values) : '';
}

type Group = { tone: Sentence['tone']; text: string; indices: number[] };

function sentenceGroups(checked: Checked, line: LineResult, bandOf: number[]): Group[] {
  const groups: Group[] = [];
  line.sizes.forEach((size, i) => {
    if (!isWorked(size)) return;
    const found: { tone: Sentence['tone']; text: string } | null =
      size.colour === 'red' && size.reason
        ? { tone: 'red', text: message(size.reason.code, size.reason.values) }
        : size.colour === 'grey'
          ? { tone: 'grey', text: greyMessage(size, checked.replaced) }
          : size.colour === 'green' && size.settles
            ? { tone: 'settled', text: settledMessage(size.settles, bandOf) }
            : null;
    if (found === null) return;
    const existing = groups.find((g) => g.tone === found.tone && g.text === found.text);
    if (existing) existing.indices.push(i);
    else groups.push({ tone: found.tone, text: found.text, indices: [i] });
  });
  return groups;
}

function leadFor(group: Group, names: string[]): string {
  const everyShares = group.indices.length === names.length;
  if (group.tone === 'grey' && everyShares) return '';
  if (names.length <= 1) return '';
  if (everyShares) return 'Every size:';
  const groupNames = group.indices.map((i) => names[i]!);
  if (groupNames.length === 1) return `Size ${groupNames[0]}:`;
  return `Sizes ${groupNames.slice(0, -1).join(', ')} and ${groupNames[groupNames.length - 1]}:`;
}

export function sentences(checked: Checked, line: LineResult, names: string[], bandOf: number[]): Sentence[] {
  return sentenceGroups(checked, line, bandOf).map((group) => {
    const lead = leadFor(group, names);
    const text = lead === '' ? `${capitalize(group.text)}.` : `${group.text}.`;
    return { lead, text, tone: group.tone };
  });
}

export type Mark = { from: number; to: number };

function printedNumbers(reason: Reason): number[] {
  if (reason.code === 'count-differs') return [reason.values.says];
  if (reason.code === 'each-side-differs') return [reason.values.whole];
  return [];
}

const numbersIn = (text: string): RegExpMatchArray[] => [...text.matchAll(/[0-9]+/g)];

export function changedNumbers(words: string, corrected: string): Mark[] {
  const printed = numbersIn(words);
  const fixed = numbersIn(corrected);
  if (printed.length !== fixed.length) return [];
  return printed
    .filter((match, i) => match[0] !== fixed[i]![0])
    .map((match) => ({ from: match.index ?? 0, to: (match.index ?? 0) + match[0].length }));
}

export function hasPrintedCount(line: LineResult): boolean {
  return line.sizes.some(
    (size) => isWorked(size) && size.colour === 'red' && size.reason !== undefined && printedNumbers(size.reason).length > 0,
  );
}

export function marks(words: string, line: LineResult, corrected?: string): Mark[] {
  const reds = line.sizes.filter((size): size is Worked => isWorked(size) && size.colour === 'red');
  if (reds.length === 0) return [];
  const printed = reds.flatMap((size) => (size.reason ? printedNumbers(size.reason) : []));
  if (printed.length === 0) {
    const changed = corrected === undefined ? [] : changedNumbers(words, corrected);
    return changed.length > 0 ? changed : [{ from: 0, to: words.length }];
  }
  const target = new Set(printed);
  return numbersIn(words)
    .filter((match) => target.has(Number(match[0])))
    .map((match) => ({ from: match.index ?? 0, to: (match.index ?? 0) + match[0].length }));
}

const quietKinds: LineKind[] = ['Note', 'WorkEven', 'Sizes'];
const startKinds: LineKind[] = ['CastOn', 'PickUp', 'StartWith', 'StitchPattern'];

function isQuietEntry(line: LineResult): boolean {
  if (quietKinds.includes(line.kind)) return true;
  if (startKinds.includes(line.kind)) return false;
  return workedColours(line).every((colour) => colour === null);
}

function isQuietBand(entries: number[], result: Result): boolean {
  return entries.every((i) => isQuietEntry(result.lines[i]!));
}

function bandHasRed(entries: number[], result: Result): boolean {
  return entries.some((i) => workedColours(result.lines[i]!).includes('red'));
}

function isGreyBand(entries: number[], result: Result): boolean {
  const counted = entries.map((i) => workedColours(result.lines[i]!)).filter((colours) => colours.some((c) => c !== null));
  return counted.length > 0 && counted.every((colours) => !colours.includes('red') && colours.includes('grey'));
}

type Large = { large: string; small: string };

function largeSmall(reason: Reason): Large | null {
  switch (reason.code) {
    case 'count-differs':
      return { large: String(reason.values.made), small: `says ${reason.values.says}` };
    case 'each-side-differs':
      return { large: String(reason.values.made), small: `says ${reason.values.half}` };
    case 'row-works':
      return { large: String(reason.values.have), small: `works ${reason.values.works}` };
    case 'stops-then-works':
      return { large: String(reason.values.keep), small: `works ${reason.values.works}` };
    case 'repeat-does-not-divide':
      return { large: '✕', small: `${reason.values.left} over` };
    case 'needs-at-least':
      return { large: String(reason.values.have), small: `needs ${reason.values.needs}` };
    case 'takes-away':
      return { large: String(reason.values.have), small: `takes ${reason.values.takes}` };
    case 'sets-aside-too-many':
      return { large: String(reason.values.have), small: `sets ${reason.values.sets}` };
    case 'binds-off-wrong':
      return { large: String(reason.values.leave), small: `binds ${reason.values.binds}` };
    default:
      return null;
  }
}

type Cell =
  | { kind: 'unworked' }
  | { kind: 'start'; count: number | null }
  | { kind: 'green'; count: number | null; settled: boolean }
  | { kind: 'red'; large: string; small: string }
  | { kind: 'grey'; count: number | null };

export type CellContent = { text: string; small?: string };

export function cellContent(size: SizeResult): CellContent {
  const cell = cellOf(size);
  return cell.kind === 'red' ? { text: cell.large, small: cell.small } : { text: cellText(cell) };
}

function cellOf(size: SizeResult): Cell {
  if (!isWorked(size)) return { kind: 'unworked' };
  if (size.colour === 'red' && size.reason) {
    const ls = largeSmall(size.reason);
    if (ls) return { kind: 'red', large: ls.large, small: ls.small };
  }
  if (size.colour === 'grey') return { kind: 'grey', count: size.count };
  if (size.colour === 'green') return { kind: 'green', count: size.count, settled: size.settles !== undefined };
  return { kind: 'start', count: size.count };
}

function cellText(cell: Cell): string {
  switch (cell.kind) {
    case 'unworked':
      return '–';
    case 'start':
      return cell.count === null ? '' : String(cell.count);
    case 'green':
      return cell.count === null ? '✓' : String(cell.count);
    case 'red':
      return cell.large;
    case 'grey':
      return cell.count === null ? '?' : String(cell.count);
  }
}

function cellClass(cell: Cell): string {
  switch (cell.kind) {
    case 'unworked':
      return 'cell cell-unworked';
    case 'start':
      return 'cell cell-start';
    case 'green':
      return cell.settled ? 'cell cell-green cell-settled' : 'cell cell-green';
    case 'red':
      return 'cell cell-red';
    case 'grey':
      return 'cell cell-grey';
  }
}

function cellKey(cell: Cell): string {
  switch (cell.kind) {
    case 'unworked':
      return 'unworked';
    case 'start':
      return `start:${cell.count}`;
    case 'green':
      return `green:${cell.count}:${cell.settled}`;
    case 'red':
      return `red:${cell.large}:${cell.small}`;
    case 'grey':
      return `grey:${cell.count}`;
  }
}

function barLabel(cell: Cell): string {
  switch (cell.kind) {
    case 'unworked':
      return '–';
    case 'start':
      return cell.count === null ? '' : `${cell.count} in every size`;
    case 'green':
      return cell.count === null ? '✓ in every size' : `${cell.count} in every size`;
    case 'red':
      return `${cell.large} in every size · ${cell.small}`;
    case 'grey':
      return "Can't follow here";
  }
}

const stripSource = (written: string): string => written.replace(/^\d+(?:-\d+)?\|\s*/, '');

const el = (doc: Document, tag: string, className: string, text?: string): HTMLElement => {
  const node = doc.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

function markedText(doc: Document, text: string, marksList: Mark[]): DocumentFragment {
  const frag = doc.createDocumentFragment();
  const whole = marksList.find((m) => m.from === 0 && m.to >= text.length);
  const use = whole ? [whole] : [...marksList].sort((a, b) => a.from - b.from);
  let pos = 0;
  for (const mark of use) {
    const from = Math.max(pos, Math.min(mark.from, text.length));
    const to = Math.max(from, Math.min(mark.to, text.length));
    if (from > pos) frag.append(doc.createTextNode(text.slice(pos, from)));
    if (to > from) frag.append(el(doc, 'mark', 'mark', text.slice(from, to)));
    pos = Math.max(pos, to);
  }
  if (pos < text.length) frag.append(doc.createTextNode(text.slice(pos)));
  return frag;
}

const widest = { wide: 10, narrow: 7 };

export function perRow(sizes: number, most: number): number {
  const rows = Math.max(1, Math.ceil(sizes / most));
  return Math.ceil(sizes / rows);
}

function setColumns(node: HTMLElement, sizes: number): void {
  node.style.setProperty('--per-wide', String(perRow(sizes, widest.wide)));
  node.style.setProperty('--per-narrow', String(perRow(sizes, widest.narrow)));
}

function numbered(doc: Document, text: string): DocumentFragment {
  const frag = doc.createDocumentFragment();
  let pos = 0;
  for (const match of text.matchAll(/[0-9]+/g)) {
    const from = match.index ?? 0;
    if (from > pos) frag.append(doc.createTextNode(text.slice(pos, from)));
    frag.append(el(doc, 'span', 'num', match[0]));
    pos = from + match[0].length;
  }
  if (pos < text.length) frag.append(doc.createTextNode(text.slice(pos)));
  return frag;
}

function buildCells(doc: Document, sizes: SizeResult[]): HTMLElement {
  const cells = sizes.map(cellOf);
  const wrap = el(doc, 'div', 'cells');
  setColumns(wrap, sizes.length);
  const keys = cells.map(cellKey);
  const allSame = cells.length > 1 && keys.every((key) => key === keys[0]);
  if (allSame && cells[0]) {
    wrap.append(el(doc, 'div', `${cellClass(cells[0])} cell-bar`, barLabel(cells[0])));
  } else {
    cells.forEach((cell, i) => {
      const content = cellContent(sizes[i]!);
      const node = el(doc, 'div', cellClass(cell), content.text);
      if (content.small !== undefined) node.append(el(doc, 'span', 'cell-small', content.small));
      wrap.append(node);
    });
  }
  return wrap;
}

function buildSentences(doc: Document, built: Sentence[]): HTMLElement {
  const wrap = el(doc, 'div', 'sentences');
  for (const sentence of built) {
    const line = el(doc, 'div', `sentence sentence-${sentence.tone}`);
    if (sentence.lead !== '') line.append(el(doc, 'span', 'sentence-lead', `${sentence.lead} `));
    line.append(sentence.tone === 'red' ? numbered(doc, sentence.text) : doc.createTextNode(sentence.text));
    wrap.append(line);
  }
  return wrap;
}

function buildReadingLine(doc: Document, checked: Checked, line: LineResult, names: string[], bandOf: number[]): HTMLElement {
  const quiet = isQuietEntry(line);
  const row = el(doc, 'div', quiet ? 'reading-line reading-line-quiet' : 'reading-line');
  row.append(el(doc, 'div', checked.replaced ? 'reading-text reading-text-replaced' : 'reading-text', stripSource(checked.written)));
  if (!quiet) {
    row.append(buildCells(doc, line.sizes));
    row.append(buildSentences(doc, sentences(checked, line, names, bandOf)));
  }
  return row;
}

function buildTitleBand(doc: Document, view: View, counts: LineCounts, rows: FoundRow[], bandOf: number[]): HTMLElement {
  const row = el(doc, 'div', 'row title-band');
  const paper = el(doc, 'div', 'paper');
  paper.append(el(doc, 'div', 'paper-head', paperHeads.pattern));
  paper.append(el(doc, 'h1', 'pattern-title', view.title));
  const under = el(doc, 'div', 'pattern-under');
  if (view.under.kind === 'saved') {
    under.append(doc.createTextNode(`${savedTitleLine(view.under.by, view.under.edition)} · `));
    const link = doc.createElement('a');
    link.className = 'pattern-under-link';
    link.href = view.under.page;
    link.textContent = ownPageLink;
    under.append(link);
  } else {
    under.append(doc.createTextNode(pastedTitleLine(view.under.lines, view.under.sizes)));
  }
  paper.append(under);
  row.append(paper, el(doc, 'div', 'seam'));

  const slate = el(doc, 'div', 'slate');
  slate.append(el(doc, 'div', 'slate-head', slateHeads.count));
  const soFar = view.reading !== undefined;
  const head = view.reading
    ? headline({ reading: true, at: view.reading.at, of: view.words.length })
    : headline({ reading: false, redLines: counts.dontAddUp });
  slate.append(el(doc, 'div', `headline ${head.tone}`, head.text));
  const countsRow = el(doc, 'div', 'counts-line');
  for (const part of countsLine(counts.addUp, counts.cantFollow, soFar)) {
    countsRow.append(el(doc, 'span', part.number ? 'count-number' : 'count-words', part.text));
  }
  slate.append(countsRow);
  if (!view.reading) {
    if (counts.dontAddUp === 0) slate.append(el(doc, 'div', 'no-red-line', noRedLine));
    else slate.append(buildFoundList(doc, view, rows, bandOf));
  }
  row.append(slate);
  return row;
}

function buildFoundList(doc: Document, view: View, rows: FoundRow[], bandOf: number[]): HTMLElement {
  const list = el(doc, 'div', 'found-list');
  for (const row of rows) {
    const checked = view.checked[row.index];
    const line = view.result.lines[row.index];
    if (!checked || !line) continue;
    const found = doc.createElement('a');
    found.className = 'found-row';
    found.href = `#line-${row.band}`;
    found.append(el(doc, 'span', 'found-line', `${bandName({ line: row.band, last: row.last })} ↓`));
    const text = el(doc, 'span', 'found-text');
    sentences(checked, line, view.sizeNames, bandOf)
      .filter((sentence) => sentence.tone === 'red')
      .forEach((sentence, i) => {
        if (i > 0) text.append(doc.createTextNode(' '));
        if (sentence.lead !== '') text.append(doc.createTextNode(`${sentence.lead} `));
        text.append(numbered(doc, sentence.text));
      });
    found.append(text);
    const chip = chipFor(row, view.notes);
    if (chip) found.append(el(doc, 'span', chip.red ? 'chip chip-red' : 'chip chip-dim', chip.words));
    list.append(found);
  }
  return list;
}

function buildColumnHeads(doc: Document, view: View): HTMLElement {
  const row = el(doc, 'div', 'row column-heads');
  const paper = el(doc, 'div', 'paper');
  paper.append(el(doc, 'div', 'paper-head', paperHeads.words));
  row.append(paper, el(doc, 'div', 'seam'));

  const slate = el(doc, 'div', 'slate');
  slate.append(el(doc, 'div', 'slate-head', columnHead(view.sizeNames.length > 1)));
  if (view.sizeNames.length > 1) {
    const flags = Array.from({ length: view.sizeNames.length }, () => false);
    for (const line of view.result.lines) line.sizes.forEach((size, i) => { if (isWorked(size) && size.colour === 'red') flags[i] = true; });
    const allRed = flags.every(Boolean);
    const heads = el(doc, 'div', 'size-heads');
    setColumns(heads, view.sizeNames.length);
    view.sizeNames.forEach((name, i) => {
      heads.append(el(doc, 'span', flags[i] && !allRed ? 'size-head bad' : 'size-head', name));
    });
    slate.append(heads);
  }
  row.append(slate);
  return row;
}

function bandNotePlace(doc: Document, note: Note | undefined): HTMLElement | null {
  if (!note) return null;
  if (note.slip) {
    const slip = el(doc, 'div', 'correction-slip');
    slip.append(el(doc, 'div', 'slip-label', note.slip.label));
    slip.append(el(doc, 'div', 'slip-words', note.slip.words));
    return slip;
  }
  const box = el(doc, 'div', 'correction-box');
  box.append(el(doc, 'div', 'box-label', note.box.label));
  box.append(el(doc, 'div', 'box-words', note.box.words));
  return box;
}

function bandAccessibleName(view: View, band: Band, bandOf: number[]): string {
  const sentenceTexts = band.entries.flatMap((i) => {
    const checked = view.checked[i];
    const line = view.result.lines[i];
    if (!checked || !line) return [];
    return sentences(checked, line, view.sizeNames, bandOf).map((s) => (s.lead === '' ? s.text : `${s.lead} ${s.text}`));
  });
  return [`${capitalize(bandName(band))}.`, ...sentenceTexts].join(' ');
}

function bandMarks(view: View, band: Band): Map<number, Mark[]> {
  const found = new Map<number, Mark[]>();
  const add = (n: number, more: Mark[]): void => {
    if (more.length > 0) found.set(n, [...(found.get(n) ?? []), ...more]);
  };
  const wordsOf = (n: number): string => view.words[n - 1] ?? '';
  const slipOf = (n: number): string | undefined => view.notes[String(n)]?.slip?.words;
  for (const i of band.entries) {
    const line = view.result.lines[i];
    if (!line) continue;
    const from = Math.max(band.line, view.checked[i]?.source?.from ?? band.line);
    const to = Math.min(band.last, view.checked[i]?.source?.to ?? view.checked[i]?.source?.from ?? band.last);
    if (hasPrintedCount(line)) {
      for (let n = from; n <= to; n++) add(n, marks(wordsOf(n), line));
      continue;
    }
    let target = to;
    for (let n = from; n <= to; n++) {
      const slip = slipOf(n);
      if (slip !== undefined && changedNumbers(wordsOf(n), slip).length > 0) target = n;
    }
    add(target, marks(wordsOf(target), line, slipOf(target)));
  }
  return found;
}

function buildBand(doc: Document, view: View, band: Band, bandOf: number[]): HTMLElement {
  const quiet = isQuietBand(band.entries, view.result);
  const red = bandHasRed(band.entries, view.result);
  const classes = ['row', 'band'];
  if (quiet) classes.push('band-quiet');
  if (red) classes.push('band-red');
  else if (isGreyBand(band.entries, view.result)) classes.push('band-grey');
  if (view.reading && view.reading.at >= band.line && view.reading.at <= band.last) classes.push('band-reading');
  const row = el(doc, 'div', classes.join(' '));
  row.id = `line-${band.line}`;
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', bandAccessibleName(view, band, bandOf));

  const paper = el(doc, 'div', 'paper');
  const lineMarks = bandMarks(view, band);
  for (let n = band.line; n <= band.last; n++) {
    const part = el(doc, 'div', 'band-line');
    const gutter = el(doc, 'div', 'gutter');
    gutter.append(el(doc, 'span', red ? 'line-number bad' : 'line-number', String(n)));
    const words = el(doc, 'div', 'band-words');
    words.append(markedText(doc, view.words[n - 1] ?? '', lineMarks.get(n) ?? []));
    part.append(gutter, words);
    const note = bandNotePlace(doc, view.notes[String(n)]);
    if (note) part.append(note);
    paper.append(part);
  }
  const seam = el(doc, 'div', 'seam');
  if (red) {
    const frog = el(doc, 'img', 'frog frog-peek');
    frog.setAttribute('src', '/frog.svg');
    frog.setAttribute('alt', '');
    seam.append(frog);
  }
  row.append(paper, seam);

  const slate = el(doc, 'div', 'slate');
  if (view.reading && band.entries.length === 0 && view.reading.at >= band.line && view.reading.at <= band.last) {
    slate.append(el(doc, 'div', 'reading-indicator', 'reading…'));
  }
  for (const index of band.entries) {
    const checked = view.checked[index];
    const line = view.result.lines[index];
    if (checked && line) slate.append(buildReadingLine(doc, checked, line, view.sizeNames, bandOf));
  }
  row.append(slate);
  return row;
}

function foldable(view: View, all: Band[]): Band[] {
  const fold = view.fold;
  if (!fold || view.reading) return [];
  const inside = all.filter((band) => band.line >= fold.from && band.last <= fold.to);
  const covers = inside.length > 0 && inside[0]!.line === fold.from && inside.at(-1)!.last === fold.to;
  return covers && !inside.some((band) => bandHasRed(band.entries, view.result)) ? inside : [];
}

function buildFold(doc: Document, view: View, folded: Band[], bandOf: number[]): HTMLElement {
  const fold = view.fold!;
  const lines = fold.to - fold.from + 1;
  const wrap = el(doc, 'div', 'fold');
  const entries = folded.flatMap((band) => band.entries);
  const colours = entries.map((i) => workedColours(view.result.lines[i]!));
  const addUp = colours.filter((c) => !c.includes('grey') && c.includes('green')).length;
  const cantFollow = colours.filter((c) => c.includes('grey')).length;

  const row = el(doc, 'div', cantFollow > 0 ? 'row band band-fold band-grey' : 'row band band-fold');
  const paper = el(doc, 'div', 'paper');
  const part = el(doc, 'div', 'band-line');
  const gutter = el(doc, 'div', 'gutter');
  const words = el(doc, 'div', 'band-words');
  words.append(el(doc, 'span', 'fold-lines-named', `Lines ${fold.from}–${fold.to}`));
  words.append(el(doc, 'span', 'fold-words', ` · ${fold.words}`));
  const button = el(doc, 'button', 'fold-button', foldButton(lines, false));
  button.setAttribute('type', 'button');
  button.setAttribute('aria-expanded', 'false');
  words.append(button);
  part.append(gutter, words);
  paper.append(part);

  const slate = el(doc, 'div', 'slate');
  const counts = el(doc, 'div', 'counts-line fold-counts');
  for (const piece of countsLine(addUp, cantFollow, false)) {
    counts.append(el(doc, 'span', piece.number ? 'count-number' : 'count-words', piece.text));
  }
  slate.append(counts);
  row.append(paper, el(doc, 'div', 'seam'), slate);

  const inner = el(doc, 'div', 'fold-lines');
  inner.id = `lines-${fold.from}-${fold.to}`;
  inner.hidden = true;
  button.setAttribute('aria-controls', inner.id);
  for (const band of folded) inner.append(buildBand(doc, view, band, bandOf));
  button.addEventListener('click', () => {
    inner.hidden = !inner.hidden;
    button.setAttribute('aria-expanded', String(!inner.hidden));
    button.textContent = foldButton(lines, !inner.hidden);
  });
  wrap.append(row, inner);
  return wrap;
}

export function drawView(root: HTMLElement, view: View): void {
  const doc = root.ownerDocument;
  while (root.firstChild) root.firstChild.remove();
  const wrap = el(doc, 'div', 'check-view');
  const counts = lineCounts(view.result);
  const bandOf = bandLines(view.checked);
  const rows = counts.dontAddUp > 0 ? foundRows(view.checked, view.result) : [];
  wrap.append(buildTitleBand(doc, view, counts, rows, bandOf));
  wrap.append(buildColumnHeads(doc, view));
  const all = bands(view.checked, view.words.length);
  const folded = foldable(view, all);
  for (const band of all) {
    if (folded[0] === band) wrap.append(buildFold(doc, view, folded, bandOf));
    else if (!folded.includes(band)) wrap.append(buildBand(doc, view, band, bandOf));
  }
  root.append(wrap);
}
