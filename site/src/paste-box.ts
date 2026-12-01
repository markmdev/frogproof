import { patternLines } from '../../src/pattern-lines.ts';
import type { State } from '../../worker/ledger.ts';

export type BoxState =
  | { kind: 'empty' }
  | { kind: 'ready' }
  | { kind: 'over' }
  | { kind: 'day'; opens: string }
  | { kind: 'paused' }
  | { kind: 'robot' }
  | { kind: 'unreachable' }
  | { kind: 'nothing' }
  | { kind: 'dropped'; at: number; of: number };

type ServerState = State | { refused: 'length' | 'turnstile' };

export const boxState = (text: string, server: ServerState | null, last: BoxState): BoxState => {
  if (server !== null) {
    if ('refused' in server) {
      if (server.refused === 'turnstile') return { kind: 'robot' };
      if (server.refused === 'length') return { kind: 'over' };
      return { kind: 'unreachable' };
    }
    if ('state' in server) {
      if (server.state === 'day') return { kind: 'day', opens: server.opens };
      if (server.state === 'paused') return { kind: 'paused' };
      if (server.state === 'open') {
        if (text.length > 30_000) return { kind: 'over' };
        if (text.length === 0) return { kind: 'empty' };
        return { kind: 'ready' };
      }
      return { kind: 'unreachable' };
    }
    return { kind: 'unreachable' };
  }

  if (last.kind === 'day' || last.kind === 'paused' || last.kind === 'unreachable') {
    return last;
  }

  if (text.length > 30_000) return { kind: 'over' };
  if (text.length === 0) return { kind: 'empty' };
  return { kind: 'ready' };
};

export const endState = (end: 'complete' | 'cut' | 'stopped', coloured: boolean, lastBand: number | null, lineCount: number): BoxState | 'counted' => {
  if (end === 'complete') return coloured ? 'counted' : { kind: 'nothing' };
  if (lastBand !== null && lastBand > 0) return { kind: 'dropped', at: lastBand, of: lineCount };
  return { kind: 'unreachable' };
};
