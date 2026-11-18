import type { SizeElement, SizeLine } from './project.ts';
import type { Doubt, Reason } from './reasons.ts';
import type { Settlement, SizeResult } from './result.ts';
import { dividesWork, fixedOf, readBody, workBody, type Work } from './work.ts';

export type Other = { count: number; printed: number; made: number; line: number };

export type ReachEntry =
  | { kind: 'bodies'; bodies: SizeElement[][] }
  | { kind: 'nothing' }
  | { kind: 'block' };

export type SizeState = {
  count: number | null;
  other: Other | null;
  doubtChecked: 'chart' | 'divided' | null;
  doubtUnread: boolean;
  rows: ReadonlyMap<number, readonly SizeElement[][]>;
  reach: readonly ReachEntry[];
};

export const namedDoubt = (s: SizeState): Doubt | null => s.doubtChecked ?? (s.doubtUnread ? 'unreadable' : null);

type Step = { state: SizeState; result: SizeResult };
type RowLine = Extract<SizeLine, { kind: 'row' }>;

const newPiece = (count: number | null): SizeState => ({
  count,
  other: null,
  doubtChecked: null,
  doubtUnread: false,
  rows: new Map(),
  reach: [],
});

const noColour = (state: SizeState): Step => ({ state, result: { worked: true, colour: null, count: state.count } });

const grey = (state: SizeState, reason: Reason, count: number | null): Step => ({
  state: { ...state, count, other: null },
  result: { worked: true, colour: 'grey', count, reason },
});

const unreadable = (state: SizeState, reason: Reason, count: number | null): Step =>
  grey({ ...state, doubtUnread: true }, reason, count);

const notNotation = (state: SizeState): Step => unreadable(state, { code: 'not-notation', values: {} }, null);

const green = (state: SizeState, count: number | null): Step => ({
  state: { ...state, count },
  result: { worked: true, colour: 'green', count },
});

function wrong(state: SizeState, reason: Reason, count: number | null): Step {
  const doubt = namedDoubt(state);
  if (doubt) return grey(state, { ...reason, doubt }, count);
  return {
    state: { ...state, count, other: null },
    result: { worked: true, colour: 'red', count, reason },
  };
}

const cleared = (state: SizeState): SizeState => ({ ...state, doubtChecked: null, doubtUnread: false });

const countNotKnown: Reason = { code: 'count-not-known', values: {} };

const differs = (says: number, half: number | null, made: number): Reason =>
  half === null
    ? { code: 'count-differs', values: { made, says } }
    : { code: 'each-side-differs', values: { half, whole: says, made } };

const settlement = (other: Other, kept: Settlement['kept']): Settlement => ({
  kept,
  made: other.made,
  printed: other.printed,
  line: other.line,
});

const settles = (step: Step, settled: Settlement): Step =>
  step.result.worked ? { ...step, result: { ...step.result, settles: settled } } : step;

function compare(state: SizeState, says: number, half: number | null, made: number, line: number): Step {
  const other = state.other;
  if (other && (says === made || says === other.count)) {
    const settled = settlement(other, says === made ? 'own' : 'printed');
    return settles(green({ ...cleared(state), other: null }, says), settled);
  }
  if (says === made) return green(cleared(state), made);
  const reason = differs(says, half, made);
  const doubt = namedDoubt(state);
  if (doubt) return grey(cleared(state), { ...reason, doubt }, says);
  return {
    state: { ...state, count: made, other: { count: says, printed: says, made, line } },
    result: { worked: true, colour: 'red', count: made, reason },
  };
}

function statedOnRow(state: SizeState, says: number, made: number | null, line: number): Step {
  if (made === null) return grey(cleared(state), countNotKnown, says);
  return compare(state, says, null, made, line);
}

function statedCount(state: SizeState, says: number | null, half: number | null, line: number): Step {
  if (says === null) return noColour(state);
  if (state.count === null) return noColour({ ...cleared(state), count: says, other: null });
  return compare(state, says, half, state.count, line);
}

function afterWork(state: SizeState, work: Work, stated: number | null, line: number): Step {
  switch (work.kind) {
    case 'worked': {
      const unreadCleared = { ...state, doubtUnread: false };
      if (stated === null) return green(unreadCleared, work.after);
      return statedOnRow(unreadCleared, stated, work.after, line);
    }
    case 'wrong':
      return wrong(state, work.reason, stated);
    case 'unreadable':
      return unreadable(state, work.reason, stated);
  }
}

type Rows = SizeState['rows'];
type Resolved = { bodies: SizeElement[][]; remembered: [number, SizeElement[][]][] } | { reason: Reason };

const range = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, k) => from + k);

const backwards = (from: number, to: number): Reason => ({ code: 'range-backwards', values: { from, to } });

function resolveRow(rows: Rows, line: RowLine): Resolved {
  const body = line.body;
  if (body.kind === 'elements') {
    return {
      bodies: Array.from({ length: line.times }, () => body.elements),
      remembered: line.numbers.map((n) => [n, [body.elements]]),
    };
  }
  if (body.from > body.to) return { reason: backwards(body.from, body.to) };
  const named = range(body.from, body.to);
  const missing = named.find((n) => !rows.has(n));
  if (missing !== undefined) return { reason: { code: 'row-never-read', values: { row: missing } } };
  const worked = Array.from({ length: Math.max(line.times, named.length) }, (_, j) => named[j % named.length]);
  const bodiesOf = (rs: number[]): SizeElement[][] => rs.flatMap((r) => rows.get(r) ?? []);
  const last = line.numbers.length - 1;
  return {
    bodies: bodiesOf(worked),
    remembered: line.numbers.map((n, j) => [n, bodiesOf(j === last ? worked.slice(j) : [worked[j]])]),
  };
}

function workTime(have: number | null, body: SizeElement[]): Work | null {
  if (have !== null) return workBody(body, have);
  const unread = readBody(body);
  if (unread) return { kind: 'unreadable', reason: unread };
  const fixed = fixedOf(body);
  return fixed && workBody(body, fixed.take);
}

// null: the count before the first time is not known and the first body cannot say it.
function workTimes(have: number | null, bodies: SizeElement[][]): { work: Work | null; tried: SizeElement[][] } {
  let count = have;
  for (const [i, body] of bodies.entries()) {
    const work = workTime(count, body);
    if (!work || work.kind !== 'worked') return { work, tried: bodies.slice(0, i + 1) };
    count = work.after;
  }
  return { work: count === null ? null : { kind: 'worked', after: count }, tried: bodies };
}

const withReach = (step: Step, entry: ReachEntry): Step => ({
  ...step,
  state: { ...step.state, reach: [...step.state.reach, entry] },
});

type RowOutcome = { step: Step; tried: SizeElement[][]; read: boolean };

function workRow(state: SizeState, bodies: SizeElement[][], stated: number | null, line: number): RowOutcome {
  const own = workTimes(state.count, bodies);
  const mine = own.work;
  if (!mine) {
    const step = stated === null ? grey(state, countNotKnown, null) : statedOnRow(state, stated, null, line);
    return { step, tried: own.tried, read: true };
  }
  const read = mine.kind !== 'unreadable';
  const other = state.other;
  const theirs = other && read ? workTimes(other.count, bodies) : null;
  const yours = theirs?.work;
  if (!other || !theirs || !yours) return { step: afterWork(state, mine, stated, line), tried: own.tried, read };
  if (yours.kind === 'unreadable') return { step: unreadable(state, yours.reason, stated), tried: own.tried, read: false };
  if (mine.kind === 'worked' && yours.kind === 'worked') {
    const carried = { ...state, other: { ...other, count: yours.after } };
    return { step: afterWork(carried, mine, stated, line), tried: own.tried, read };
  }
  const alone = { ...state, other: null };
  if (mine.kind === 'worked') {
    return { step: settles(afterWork(alone, mine, stated, line), settlement(other, 'own')), tried: own.tried, read };
  }
  if (yours.kind === 'worked') {
    const step = settles(afterWork(alone, yours, stated, line), settlement(other, 'printed'));
    return { step, tried: theirs.tried, read };
  }
  return { step: afterWork(state, mine, stated, line), tried: own.tried, read };
}

function stepRow(state: SizeState, line: RowLine, lineNumber: number): Step {
  if (line.backwards !== undefined) {
    const reason = backwards(line.backwards.from, line.backwards.to);
    return withReach(unreadable(state, reason, line.stated), { kind: 'block' });
  }
  if (line.times === 0) {
    const step = line.stated === null ? noColour(state) : statedOnRow(state, line.stated, state.count, lineNumber);
    return withReach(step, { kind: 'nothing' });
  }
  const resolved = resolveRow(state.rows, line);
  if ('reason' in resolved) {
    return withReach(unreadable(state, resolved.reason, line.stated), { kind: 'block' });
  }
  const { step, tried, read } = workRow(state, resolved.bodies, line.stated, lineNumber);
  const rows = new Map([...state.rows, ...resolved.remembered]);
  const doubtChecked = tried.some(dividesWork) ? 'divided' : step.state.doubtChecked;
  const entry: ReachEntry = read ? { kind: 'bodies', bodies: resolved.bodies } : { kind: 'block' };
  return withReach({ ...step, state: { ...step.state, rows, doubtChecked } }, entry);
}

const block: ReachEntry = { kind: 'block' };

type RepeatLine = Extract<SizeLine, { kind: 'repeat' }>;

// null: the walk back reaches a block or the start of the piece.
function reachedBodies(reach: readonly ReachEntry[], n: number): SizeElement[][] | null {
  if (reach.length < n) return null;
  const bodies: SizeElement[][] = [];
  for (const entry of reach.slice(reach.length - n)) {
    if (entry.kind === 'block') return null;
    if (entry.kind === 'bodies') bodies.push(...entry.bodies);
  }
  return bodies;
}

function stepRepeat(state: SizeState, line: RepeatLine, lineNumber: number): Step {
  const bodies = reachedBodies(state.reach, line.lines);
  if (!bodies) return withReach(unreadable(state, { code: 'repeat-reaches', values: {} }, line.stated), block);
  if (state.count === null) {
    const step = line.stated === null ? grey(state, countNotKnown, null) : statedOnRow(state, line.stated, null, lineNumber);
    return withReach(step, block);
  }
  const times = Array.from({ length: line.more }, () => bodies).flat();
  const { step, tried } = workRow(state, times, line.stated, lineNumber);
  const doubtChecked = tried.some(dividesWork) ? 'divided' : step.state.doubtChecked;
  return withReach({ ...step, state: { ...step.state, doubtChecked } }, block);
}

type Fit = { fits: true; after: number | null } | { fits: false; reason: Reason };

function onCounts(state: SizeState, fit: (have: number) => Fit): Step {
  if (state.count === null) return noColour(state);
  const own = fit(state.count);
  const other = state.other;
  const theirs = other && fit(other.count);
  if (!other || !theirs) return own.fits ? green(state, own.after) : wrong(state, own.reason, null);
  if (own.fits && theirs.fits) {
    const carried = theirs.after === null ? null : { ...other, count: theirs.after };
    return green({ ...state, other: carried }, own.after);
  }
  if (own.fits) return settles(green({ ...state, other: null }, own.after), settlement(other, 'own'));
  if (theirs.fits) return settles(green({ ...state, other: null }, theirs.after), settlement(other, 'printed'));
  return wrong(state, own.reason, null);
}

const stepSetAside = (state: SizeState, n: number): Step =>
  onCounts(state, (have) =>
    n > have ? { fits: false, reason: { code: 'sets-aside-too-many', values: { sets: n, have } } } : { fits: true, after: have - n },
  );

const stepBindOff = (state: SizeState, n: number): Step =>
  onCounts(state, (leave) =>
    n !== leave ? { fits: false, reason: { code: 'binds-off-wrong', values: { binds: n, leave } } } : { fits: true, after: null },
  );

function step(state: SizeState, line: SizeLine, index: number): Step {
  const lineNumber = index + 1;
  switch (line.kind) {
    case 'skipped':
      return { state, result: { worked: false } };
    case 'sizes':
      return index === 0 ? noColour(state) : withReach(notNotation(state), block);
    case 'note':
      return noColour(state);
    case 'start':
      return statedCount(newPiece(line.count), line.stated, null, lineNumber);
    case 'mismatch': {
      const reason: Reason = { code: 'sizes-mismatch', values: { found: line.found, sizes: line.sizes } };
      return withReach(unreadable(line.starts ? newPiece(null) : state, reason, null), block);
    }
    case 'notNotation':
      return withReach(notNotation(state), block);
    case 'row':
      return stepRow(state, line, lineNumber);
    case 'setAside':
      return withReach(stepSetAside(state, line.n), block);
    case 'bindOff':
      return withReach(stepBindOff(state, line.n), block);
    case 'workEven':
      return withReach(noColour(state), { kind: 'nothing' });
    case 'chart':
      return withReach(grey({ ...state, doubtChecked: 'chart' }, { code: 'chart', values: {} }, state.count), block);
    case 'unclear':
      return withReach(unreadable(state, { code: 'unclear', values: {} }, null), block);
    case 'count':
      return statedCount(state, line.says, line.half, lineNumber);
    case 'repeat':
      return stepRepeat(state, line, lineNumber);
  }
}

export function countSize(lines: SizeLine[]): SizeResult[] {
  let state = newPiece(null);
  return lines.map((line, index) => {
    const next = step(state, line, index);
    state = next.state;
    return next.result;
  });
}
