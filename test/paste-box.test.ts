import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boxState, endState } from '../site/src/paste-box.ts';

test('boxState: empty text with no server state', () => {
  const state = boxState('', null, { kind: 'empty' });
  assert.deepEqual(state, { kind: 'empty' });
});

test('boxState: text under 30,000 with no server state', () => {
  const state = boxState('Cast on 80 stitches', null, { kind: 'empty' });
  assert.deepEqual(state, { kind: 'ready' });
});

test('boxState: text over 30,000 characters', () => {
  const state = boxState('k'.repeat(30_001), null, { kind: 'empty' });
  assert.deepEqual(state, { kind: 'over' });
});

test('boxState: exactly 30,000 characters is ready', () => {
  const state = boxState('k'.repeat(30_000), null, { kind: 'empty' });
  assert.deepEqual(state, { kind: 'ready' });
});

test('boxState: refused turnstile', () => {
  const state = boxState('Cast on 80 stitches', { refused: 'turnstile' }, { kind: 'ready' });
  assert.deepEqual(state, { kind: 'robot' });
});

test('boxState: refused length', () => {
  const state = boxState('Cast on 80 stitches', { refused: 'length' }, { kind: 'ready' });
  assert.deepEqual(state, { kind: 'over' });
});

test('boxState: state day with opens time', () => {
  const opens = '2025-06-11T00:00:00.000Z';
  const state = boxState('Cast on 80 stitches', { state: 'day', opens }, { kind: 'ready' });
  assert.deepEqual(state, { kind: 'day', opens });
});

test('boxState: state paused', () => {
  const state = boxState('Cast on 80 stitches', { state: 'paused' }, { kind: 'ready' });
  assert.deepEqual(state, { kind: 'paused' });
});

test('boxState: state open becomes ready', () => {
  const state = boxState('Cast on 80 stitches', { state: 'open' }, { kind: 'empty' });
  assert.deepEqual(state, { kind: 'ready' });
});

test('boxState: unreachable is replaced when server is reachable again', () => {
  const state = boxState('Cast on 80 stitches', { state: 'open' }, { kind: 'unreachable' });
  assert.deepEqual(state, { kind: 'ready' });
});

test('boxState: unknown server answer becomes unreachable', () => {
  const state = boxState('Cast on 80 stitches', { state: 'unknown' } as any, { kind: 'ready' });
  assert.deepEqual(state, { kind: 'unreachable' });
});

test('endState: complete with coloured lines becomes counted', () => {
  const state = endState('complete', true, 10, 20);
  assert.equal(state, 'counted');
});

test('endState: complete with no coloured lines becomes nothing', () => {
  const state = endState('complete', false, 10, 20);
  assert.deepEqual(state, { kind: 'nothing' });
});

test('endState: cut with last band becomes dropped', () => {
  const state = endState('cut', true, 10, 20);
  assert.deepEqual(state, { kind: 'dropped', at: 10, of: 20 });
});

test('endState: stopped with last band becomes dropped', () => {
  const state = endState('stopped', true, 15, 25);
  assert.deepEqual(state, { kind: 'dropped', at: 15, of: 25 });
});

test('endState: cut with no last band becomes unreachable', () => {
  const state = endState('cut', true, null, 20);
  assert.deepEqual(state, { kind: 'unreachable' });
});

test('endState: stopped with no last band becomes unreachable', () => {
  const state = endState('stopped', false, null, 20);
  assert.deepEqual(state, { kind: 'unreachable' });
});

test('endState: cut before any band (lastBand = 0) becomes unreachable', () => {
  const state = endState('cut', true, 0, 20);
  assert.deepEqual(state, { kind: 'unreachable' });
});

test('boxState: day state persists when typing', () => {
  const opens = '2025-06-11T00:00:00.000Z';
  const dayState = { kind: 'day' as const, opens };
  const state = boxState('Cast on 80 stitches', null, dayState);
  assert.deepEqual(state, dayState);
});

test('boxState: paused state persists when typing', () => {
  const pausedState = { kind: 'paused' as const };
  const state = boxState('Cast on 80 stitches', null, pausedState);
  assert.deepEqual(state, pausedState);
});

test('boxState: unreachable state persists when typing', () => {
  const unreachableState = { kind: 'unreachable' as const };
  const state = boxState('Cast on 80 stitches', null, unreachableState);
  assert.deepEqual(state, unreachableState);
});

test('boxState: ready state changes to empty when text is cleared', () => {
  const readyState = { kind: 'ready' as const };
  const state = boxState('', null, readyState);
  assert.deepEqual(state, { kind: 'empty' });
});

test('boxState: ready state changes to over when text exceeds limit', () => {
  const readyState = { kind: 'ready' as const };
  const state = boxState('k'.repeat(30_001), null, readyState);
  assert.deepEqual(state, { kind: 'over' });
});
