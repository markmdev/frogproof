import { test } from 'node:test';
import assert from 'node:assert/strict';
import { check } from '../src/counter/check.ts';
import type { LineResult } from '../src/counter/result.ts';
import { numberCheck } from '../src/number-check/index.ts';
import type { Source } from '../src/notation/types.ts';
import { parseCheckFile, savedCheckNames, savedChecks, type SavedCheck } from '../site/saved-checks.ts';

const covers = (source: Source | undefined, line: number): boolean =>
  source !== undefined && source.from <= line && line <= (source.to ?? source.from);

const redLines = (saved: SavedCheck): LineResult[] => {
  const text = numberCheck(saved.reading, saved.words)
    .map((checked) => checked.text)
    .join('\n');
  return check(text).lines.filter((line) =>
    line.sizes.some((size) => size.worked && size.colour === 'red'),
  );
};

const noteLines = (saved: SavedCheck): number[] => Object.keys(saved.info.notes).map(Number);

test('the four saved checks are listed in order', () => {
  assert.deepEqual(
    savedChecks().map((saved) => saved.name),
    savedCheckNames,
  );
});

for (const saved of savedChecks()) {
  test(`${saved.name}: every red line's Source covers a note's line`, () => {
    const notes = noteLines(saved);
    for (const red of redLines(saved)) {
      assert.ok(
        notes.some((note) => covers(red.source, note)),
        `reading line ${red.line} (${red.text}) is red and its Source covers no note's line (notes: ${notes.join(', ')})`,
      );
    }
  });

  test(`${saved.name}: every note's line is covered by a red line's Source`, () => {
    const reds = redLines(saved);
    for (const note of noteLines(saved)) {
      assert.ok(
        reds.some((red) => covers(red.source, note)),
        `the note on line ${note} is covered by the Source of no red line`,
      );
    }
  });
}

test('parseCheckFile throws on a missing field', () => {
  const whole = {
    title: 'T',
    by: 'B',
    edition: 'E',
    page: 'https://example.com',
    sizes: ['S'],
    found: 'F',
    notes: {},
  };
  assert.doesNotThrow(() => parseCheckFile(JSON.stringify(whole)));
  for (const key of Object.keys(whole)) {
    const { [key as keyof typeof whole]: _removed, ...rest } = whole;
    assert.throws(() => parseCheckFile(JSON.stringify(rest)), new RegExp(`check\\.json\\.${key}`));
  }
});

test('parseCheckFile throws on a note with neither a slip nor a box', () => {
  const json = JSON.stringify({
    title: 'T',
    by: 'B',
    edition: 'E',
    page: 'p',
    sizes: [],
    found: 'F',
    notes: { '3': { chip: { words: 'W', red: true } } },
  });
  assert.throws(() => parseCheckFile(json), /exactly one of slip and box/);
});
