import type { OpName } from '../notation/types.ts';
import type { SizeElement, SizeStop } from './project.ts';
import type { Reason } from './reasons.ts';

export type Fixed = { take: number; leave: number };

export type Work =
  | { kind: 'worked'; after: number }
  | { kind: 'wrong'; reason: Reason }
  | { kind: 'unreadable'; reason: Reason };

// Section 4: what one element takes and leaves; stitch, cable, bo, co and hold are per stitch of their n.
const TAKES_LEAVES: Record<'stitch' | 'cable' | 'bo' | 'co' | 'hold' | OpName, Fixed> = {
  stitch: { take: 1, leave: 1 },
  cable: { take: 1, leave: 1 },
  k2tog: { take: 2, leave: 1 },
  p2tog: { take: 2, leave: 1 },
  ssk: { take: 2, leave: 1 },
  ssp: { take: 2, leave: 1 },
  dec: { take: 2, leave: 1 },
  k3tog: { take: 3, leave: 1 },
  p3tog: { take: 3, leave: 1 },
  sk2p: { take: 3, leave: 1 },
  sssk: { take: 3, leave: 1 },
  yo: { take: 0, leave: 1 },
  m1: { take: 0, leave: 1 },
  m1l: { take: 0, leave: 1 },
  m1r: { take: 0, leave: 1 },
  m1p: { take: 0, leave: 1 },
  kfb: { take: 1, leave: 2 },
  pfb: { take: 1, leave: 2 },
  bo: { take: 1, leave: 0 },
  hold: { take: 1, leave: 0 },
  co: { take: 0, leave: 1 },
};

const times = (f: Fixed, n: number): Fixed => ({ take: f.take * n, leave: f.leave * n });

type Plain = Extract<SizeElement, { kind: 'stitch' | 'cable' | 'op' | 'bound' }>;

function fixedOfPlain(e: Plain): Fixed {
  switch (e.kind) {
    case 'stitch':
    case 'cable':
      return times(TAKES_LEAVES[e.kind], e.n);
    case 'op':
      return TAKES_LEAVES[e.name];
    case 'bound':
      return times(TAKES_LEAVES[e.name], e.n);
  }
}

function fixedOfElement(e: SizeElement): Fixed | null {
  switch (e.kind) {
    case 'stitch':
    case 'cable':
    case 'op':
    case 'bound':
      return fixedOfPlain(e);
    case 'group': {
      if (e.times === 0) return { take: 0, leave: 0 };
      const inner = fixedOf(e.body);
      return inner && times(inner, e.times);
    }
    case 'stretch':
    case 'groupTo':
    case 'unknown':
      return null;
  }
}

export function fixedOf(elements: SizeElement[]): Fixed | null {
  let sum: Fixed = { take: 0, leave: 0 };
  for (const e of elements) {
    const f = fixedOfElement(e);
    if (!f) return null;
    sum = { take: sum.take + f.take, leave: sum.leave + f.leave };
  }
  return sum;
}

function firstUnknown(elements: SizeElement[]): string | null {
  for (const e of elements) {
    if (e.kind === 'unknown') return e.text;
    if (e.kind === 'group' || e.kind === 'groupTo') {
      const inner = firstUnknown(e.body);
      if (inner !== null) return inner;
    }
  }
  return null;
}

type Stretch = Extract<SizeElement, { kind: 'stretch' | 'groupTo' }>;

const isStretch = (e: SizeElement): e is Stretch => e.kind === 'stretch' || e.kind === 'groupTo';

function workFixed(elements: SizeElement[], have: number): Work {
  const fixed = fixedOf(elements);
  if (!fixed) return { kind: 'unreadable', reason: { code: 'stretch-in-group', values: {} } };
  if (fixed.take !== have) {
    return { kind: 'wrong', reason: { code: 'row-works', values: { works: fixed.take, have } } };
  }
  return { kind: 'worked', after: fixed.leave };
}

type Unread = 'before-stretch-not-fixed' | 'stops-at-marker' | 'after-stretch' | 'repeat-not-fixed';

const unreadable = (code: Unread): Work => ({ kind: 'unreadable', reason: { code, values: {} } });

function workAfter(after: SizeElement[], keep: number): Work {
  if (after.length === 0) return { kind: 'worked', after: keep };
  const fixed = fixedOf(after);
  if (fixed) {
    if (fixed.take !== keep) {
      return { kind: 'wrong', reason: { code: 'stops-then-works', values: { keep, works: fixed.take } } };
    }
    return { kind: 'worked', after: fixed.leave };
  }
  return keep > 0 ? rulesOneAndTwo(after, keep) : unreadable('after-stretch');
}

const keepOf = (stop: SizeStop): number => (stop.kind === 'last' ? stop.n : stop.kind === 'marker' ? stop.before : 0);

function leftByStretch(s: Stretch, room: number): Work {
  if (s.kind !== 'groupTo') return { kind: 'worked', after: room };
  const round = fixedOf(s.body);
  if (!round || round.take < 1) return unreadable('repeat-not-fixed');
  if (room % round.take !== 0) {
    return { kind: 'wrong', reason: { code: 'repeat-does-not-divide', values: { each: round.take, left: room } } };
  }
  return { kind: 'worked', after: (room / round.take) * round.leave };
}

function workStretch(elements: SizeElement[], s: Stretch, have: number): Work {
  const at = elements.indexOf(s);
  const before = fixedOf(elements.slice(0, at));
  if (!before) return unreadable('before-stretch-not-fixed');
  const keep = keepOf(s.stop);
  const rest = elements.slice(at + 1);
  if (s.stop.kind === 'marker' && fixedOf(rest)?.take !== keep) return unreadable('stops-at-marker');
  const after = workAfter(rest, keep);
  if (after.kind !== 'worked') return after;
  const room = have - before.take - keep;
  if (room < 0) {
    return { kind: 'wrong', reason: { code: 'needs-at-least', values: { needs: before.take + keep, have } } };
  }
  const stretch = leftByStretch(s, room);
  if (stretch.kind !== 'worked') return stretch;
  return { kind: 'worked', after: before.leave + stretch.after + after.after };
}

function rulesOneAndTwo(elements: SizeElement[], have: number): Work {
  const stretch = elements.find(isStretch);
  return stretch ? workStretch(elements, stretch, have) : workFixed(elements, have);
}

// A group worked 0 times and a hold0 do nothing, so what they hold does not bring a row to rule 3.
function standsAnywhere(elements: SizeElement[], found: (e: SizeElement) => boolean): boolean {
  return elements.some(
    (e) =>
      found(e) ||
      (((e.kind === 'group' && e.times > 0) || e.kind === 'groupTo') && standsAnywhere(e.body, found)),
  );
}

const toMarker = (e: SizeElement): boolean => isStretch(e) && e.stop.kind === 'marker';
const isHold = (e: SizeElement): boolean => e.kind === 'bound' && e.name === 'hold' && e.n > 0;

function netOf(e: SizeElement): number | Reason {
  switch (e.kind) {
    case 'stitch':
    case 'cable':
    case 'op':
    case 'bound': {
      const f = fixedOfPlain(e);
      return f.leave - f.take;
    }
    case 'stretch':
      return 0;
    case 'group': {
      if (e.times === 0) return 0;
      const inner = netChange(e.body);
      return typeof inner === 'number' ? inner * e.times : inner;
    }
    case 'groupTo': {
      const round = netChange(e.body);
      if (typeof round !== 'number' || round === 0) return round;
      return { code: 'rounds-not-known', values: {} };
    }
    case 'unknown':
      return { code: 'unknown-element', values: { text: e.text } };
  }
}

export function netChange(elements: SizeElement[]): number | Reason {
  let sum = 0;
  for (const e of elements) {
    const net = netOf(e);
    if (typeof net !== 'number') return net;
    sum += net;
  }
  return sum;
}

function ruleThree(elements: SizeElement[], have: number): Work {
  const net = netChange(elements);
  if (typeof net !== 'number') return { kind: 'unreadable', reason: net };
  if (have + net < 0) return { kind: 'wrong', reason: { code: 'takes-away', values: { takes: -net, have } } };
  return { kind: 'worked', after: have + net };
}

// Mirrors the unreadable cases of rules 1 and 2, none of which depend on have.
function unreadByRulesOneAndTwo(elements: SizeElement[]): Reason | null {
  const s = elements.find(isStretch);
  if (!s) return fixedOf(elements) ? null : { code: 'stretch-in-group', values: {} };
  const at = elements.indexOf(s);
  if (!fixedOf(elements.slice(0, at))) return { code: 'before-stretch-not-fixed', values: {} };
  const keep = keepOf(s.stop);
  const rest = elements.slice(at + 1);
  if (s.stop.kind === 'marker' && fixedOf(rest)?.take !== keep) return { code: 'stops-at-marker', values: {} };
  if (rest.length > 0 && !fixedOf(rest)) {
    if (keep === 0) return { code: 'after-stretch', values: {} };
    const after = rulesOneAndTwo(rest, keep);
    if (after.kind === 'unreadable') return after.reason;
    if (after.kind === 'wrong') return null;
  }
  if (s.kind === 'groupTo') {
    const round = fixedOf(s.body);
    if (!round || round.take < 1) return { code: 'repeat-not-fixed', values: {} };
  }
  return null;
}

export function readBody(elements: SizeElement[]): Reason | null {
  const unknown = firstUnknown(elements);
  if (unknown !== null) return { code: 'unknown-element', values: { text: unknown } };
  const unread = unreadByRulesOneAndTwo(elements);
  if (!unread || !standsAnywhere(elements, toMarker)) return unread;
  const net = netChange(elements);
  return typeof net === 'number' ? null : net;
}

const dividesAt = (e: SizeElement): boolean => e.kind === 'bound' && e.name !== 'co' && e.n > 0;

export function dividesWork(elements: SizeElement[]): boolean {
  return elements.some((e, i) => i > 0 && i < elements.length - 1 && dividesAt(e));
}

export function workBody(elements: SizeElement[], have: number): Work {
  const unknown = firstUnknown(elements);
  if (unknown !== null) return { kind: 'unreadable', reason: { code: 'unknown-element', values: { text: unknown } } };
  const work = rulesOneAndTwo(elements, have);
  const byRuleThree =
    (work.kind === 'unreadable' && standsAnywhere(elements, toMarker)) ||
    (work.kind === 'wrong' && standsAnywhere(elements, isHold));
  return byRuleThree ? ruleThree(elements, have) : work;
}
