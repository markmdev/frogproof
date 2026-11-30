import { check } from '../../src/counter/check.ts';
import { numberCheck } from '../../src/number-check/index.ts';
import { patternLines } from '../../src/pattern-lines.ts';
import { sizeNames, type Fold, type Notes, type View } from './check-view.ts';

export type CheckData = {
  words: string;
  reading: string;
  info: { title: string; by: string; edition: string; page: string; sizes: string[]; notes: Notes; fold?: Fold };
};

export function savedView({ words, reading, info }: CheckData): View {
  const checked = numberCheck(reading, words);
  const result = check(checked.map((entry) => entry.text).join('\n'));
  return {
    title: info.title,
    under: { kind: 'saved', by: info.by, edition: info.edition, page: info.page },
    sizeNames: sizeNames(info.sizes, result.sizes),
    words: patternLines(words),
    checked,
    result,
    notes: info.notes,
    ...(info.fold && { fold: info.fold }),
  };
}
