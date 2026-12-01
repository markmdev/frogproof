import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resultsData } from '../site/build.ts';
import { setView, type ResultSet } from '../site/src/results.ts';
import type { PatternScore } from '../src/score/score.ts';
import { scoreSets } from '../src/score/sets.ts';
import { savedChecks } from '../site/saved-checks.ts';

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
    view.patterns.map((p) => [p.title, p.href, p.note, p.bad]),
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

test('resultsData: the sets in the order small, garments, fresh, clean, each pattern with its title and source', () => {
  const scores: PatternScore[] = [
    { set: 'clean', name: 'x', title: 'X', source: 'https://example.com/x', red: false },
    { set: 'garments', name: 'g', title: 'G', source: 'https://example.com/g', hit: false },
    { set: 'fresh', name: 'f', title: 'F', source: 'https://example.com/f', hit: true },
    { set: 'small', name: 's', title: 'S', source: 'https://example.com/s', hit: true },
  ];
  assert.deepEqual(resultsData(scores), {
    sets: [
      { set: 'small', patterns: [{ title: 'S', source: 'https://example.com/s', hit: true }] },
      { set: 'garments', patterns: [{ title: 'G', source: 'https://example.com/g', hit: false }] },
      { set: 'fresh', patterns: [{ title: 'F', source: 'https://example.com/f', hit: true }] },
      { set: 'clean', patterns: [{ title: 'X', source: 'https://example.com/x', red: false }] },
    ],
  });
});

test('resultsData: a pattern with a saved check opens it on Frogproof, and a miss says why it missed', () => {
  const scores: PatternScore[] = [
    { set: 'garments', name: 'bpt', title: 'BPT', source: 'https://knitty.com/ISSUEfall03/PATTbpt.html', hit: true },
    { set: 'garments', name: 'm', title: 'M', source: 'https://example.com/m', hit: false, miss: 'grey' },
  ];
  const data = resultsData(scores, savedChecks());
  const garments = setView(data.sets[1]!);
  assert.deepEqual(
    garments.patterns.map((p) => [p.href, p.away, p.why]),
    [
      ['/patterns/bpt/', false, ''],
      ['https://example.com/m', true, "It couldn't follow the misprinted row, so that row stayed grey."],
    ],
  );
});

test('the scored sets: every miss has a reason, every hit none', () => {
  for (const score of scoreSets('sets')) {
    if (score.set === 'clean') continue;
    assert.equal(score.miss === undefined, score.hit, score.name);
  }
});
