import type { SizeElement, SizeLine } from './project.ts';
import type { Doubt, Reason } from './reasons.ts';
import type { SizeResult } from './result.ts';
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

function afterWork(state: SizeState, work: Work, stated: number | null): Step {
  switch (work.kind) {
    case 'worked': {
      const next = { ...state, count: work.after, doubtUnread: false };
      return { state: next, result: { worked: true, colour: 'green', count: work.after } };
    }
    case 'wrong':
      return {
        state: { ...state, count: stated, other: null },
        result: { worked: true, colour: 'red', count: stated, reason: work.reason },
      };
    case 'unreadable':
      return unreadable(state, work.reason, stated);
  }
}

function stepRow(state: SizeState, line: RowLine): Step {
  if (line.body.kind === 'rowRef') {
    return unreadable(state, { code: 'row-never-read', values: { row: line.body.from } }, line.stated);
  }
  const elements = line.body.elements;
  const worked = workRow(state, elements, line.stated);
  if (!dividesWork(elements)) return worked;
  return { ...worked, state: { ...worked.state, doubtChecked: 'divided' } };
}

function workRow(state: SizeState, elements: SizeElement[], stated: number | null): Step {
  const unread = state.count === null ? readBody(elements) : null;
  if (unread) return unreadable(state, unread, stated);
  const have = state.count ?? fixedOf(elements)?.take;
  if (have === undefined) return grey(state, { code: 'count-not-known', values: {} }, stated);
  return afterWork(state, workBody(elements, have), stated);
}

const notYet = (state: SizeState): Step => noColour({ ...state, count: null, other: null });

function step(state: SizeState, line: SizeLine, index: number): Step {
  switch (line.kind) {
    case 'skipped':
      return { state, result: { worked: false } };
    case 'sizes':
      return index === 0 ? noColour(state) : notNotation(state);
    case 'note':
      return noColour(state);
    case 'start':
      return noColour(newPiece(line.count));
    case 'mismatch': {
      const reason: Reason = { code: 'sizes-mismatch', values: { found: line.found, sizes: line.sizes } };
      return unreadable(line.starts ? newPiece(null) : state, reason, null);
    }
    case 'notNotation':
      return notNotation(state);
    case 'row':
      return stepRow(state, line);
    case 'repeat':
    case 'count':
    case 'setAside':
    case 'bindOff':
    case 'workEven':
    case 'chart':
    case 'unclear':
      return notYet(state);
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
