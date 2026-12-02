import { nextMidnight, setAside, type Limits, type State } from './ledger.ts';

export const MOST_CHARACTERS = 30_000;

export type Refused = { refused: 'length' } | { refused: 'turnstile' } | { state: 'day'; opens: string } | { state: 'paused' };
export type Passed = { id: number; pattern: string };

export type GateDeps = {
  verify: (token: string, ip: string | null) => Promise<boolean>;
  setAsideRow: (cost: number, now: number, limits: Limits) => Promise<number | null>;
  stateNow: (now: number, limits: Limits) => Promise<State>;
  now: number;
  limits: Limits;
};

type Fields = { pattern?: unknown; token?: unknown };

const fieldsOf = (body: string): Fields => {
  try {
    const parsed: unknown = JSON.parse(body);
    return typeof parsed === 'object' && parsed !== null ? (parsed as Fields) : {};
  } catch {
    return {};
  }
};

const fitsLength = (pattern: unknown): pattern is string =>
  typeof pattern === 'string' && pattern.length >= 1 && pattern.length <= MOST_CHARACTERS;

const refusedState = (state: State, now: number): Refused =>
  state.state === 'open' ? { state: 'day', opens: nextMidnight(now) } : state;

const passesTurnstile = async (token: unknown, ip: string | null, deps: GateDeps): Promise<boolean> =>
  typeof token === 'string' && token !== '' && (await deps.verify(token, ip));

export const gate = async (body: string, ip: string | null, deps: GateDeps): Promise<Refused | Passed> => {
  const { pattern, token } = fieldsOf(body);
  if (!fitsLength(pattern)) return { refused: 'length' };
  if (deps.limits.bucket === 'public' && !(await passesTurnstile(token, ip, deps))) return { refused: 'turnstile' };
  const id = await deps.setAsideRow(setAside(pattern), deps.now, deps.limits);
  if (id === null) return refusedState(await deps.stateNow(deps.now, deps.limits), deps.now);
  return { id, pattern };
};
