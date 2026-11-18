import type { OpName } from '../notation/types.ts';
import type { SizeElement } from './project.ts';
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

function fixedOfElement(e: SizeElement): Fixed | null {
  switch (e.kind) {
    case 'stitch':
    case 'cable':
      return times(TAKES_LEAVES[e.kind], e.n);
    case 'op':
      return TAKES_LEAVES[e.name];
    case 'bound':
      return times(TAKES_LEAVES[e.name], e.n);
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
  return keep > 0 ? workBody(after, keep) : unreadable('after-stretch');
}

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
  if (s.stop.kind === 'marker') return unreadable('stops-at-marker');
  const keep = s.stop.kind === 'last' ? s.stop.n : 0;
  const after = workAfter(elements.slice(at + 1), keep);
  if (after.kind !== 'worked') return after;
  const room = have - before.take - keep;
  if (room < 0) {
    return { kind: 'wrong', reason: { code: 'needs-at-least', values: { needs: before.take + keep, have } } };
  }
  const stretch = leftByStretch(s, room);
  if (stretch.kind !== 'worked') return stretch;
  return { kind: 'worked', after: before.leave + stretch.after + after.after };
}

export function workBody(elements: SizeElement[], have: number): Work {
  const unknown = firstUnknown(elements);
  if (unknown !== null) return { kind: 'unreadable', reason: { code: 'unknown-element', values: { text: unknown } } };
  const stretch = elements.find(isStretch);
  return stretch ? workStretch(elements, stretch, have) : workFixed(elements, have);
}
