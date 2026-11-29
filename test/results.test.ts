import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resultsData } from '../site/build.ts';
import { setView, type ResultSet } from '../site/src/results.ts';
import type { PatternScore } from '../src/score/score.ts';

const small: ResultSet = {
  set: 'small',
  patterns: [
    { title: 'A', source: 'https://example.com/a', hit: true },
    { title: 'B', source: 'https://example.com/b', hit: false },
    { title: 'C', source: 'https://example.com/c', hit: true },
  ],
};

test('setView: the found number is the set\'s own, a miss is in bad and followed by " · missed"', () => {
  const view = setView(small);
  assert.deepEqual([view.name, view.number, view.rest, view.tone], ['Small patterns', '2', 'of 3 found', 'good']);
  assert.deepEqual(
    view.patterns.map((p) => [p.title, p.source, p.note, p.bad]),
    [
      ['A', 'https://example.com/a', '', false],
      ['B', 'https://example.com/b', ' · missed', true],
      ['C', 'https://example.com/c', '', false],
    ],
  );
});

test('setView: a clean set is good while no pattern has a red, bad above, with " · false red"', () => {
  const none = setView({ set: 'clean', patterns: [{ title: 'X', source: 'https://example.com/x', red: false }] });
  assert.deepEqual([none.number, none.rest, none.tone], ['0', 'of 1 with a false red', 'good']);
  const some = setView({
    set: 'clean',
    patterns: [
      { title: 'X', source: 'https://example.com/x', red: true },
      { title: 'Y', source: 'https://example.com/y', red: false },
    ],
  });
  assert.deepEqual([some.number, some.rest, some.tone], ['1', 'of 2 with a false red', 'bad']);
  assert.deepEqual(some.patterns.map((p) => p.note), [' · false red', '']);
});

test('resultsData: the sets in the order small, garments, clean, each pattern with its title and source', () => {
  const scores: PatternScore[] = [
    { set: 'clean', name: 'x', title: 'X', source: 'https://example.com/x', red: false },
    { set: 'garments', name: 'g', title: 'G', source: 'https://example.com/g', hit: false },
    { set: 'small', name: 's', title: 'S', source: 'https://example.com/s', hit: true },
  ];
  assert.deepEqual(resultsData(scores), {
    sets: [
      { set: 'small', patterns: [{ title: 'S', source: 'https://example.com/s', hit: true }] },
      { set: 'garments', patterns: [{ title: 'G', source: 'https://example.com/g', hit: false }] },
      { set: 'clean', patterns: [{ title: 'X', source: 'https://example.com/x', red: false }] },
    ],
  });
});
