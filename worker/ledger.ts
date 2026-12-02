import { instructions } from '../src/reader/instructions.ts';
import { numberedPattern } from '../src/pattern-lines.ts';
import type { Db } from './db.ts';

export const DAY_LIMIT = 3_000_000;
export const JUDGE_LIMIT = 5_000_000;
export const ALL_LIMIT = 15_000_000;
export const NO_CREDIT_MS = 600_000;

const bytes = (text: string): number => new TextEncoder().encode(text).length;

export const setAside = (pattern: string): number =>
  (bytes(instructions) + bytes(numberedPattern(pattern))) * 4 + 32_000 * 20;

export const realCost = ({ input, output }: { input: number; output: number }): number =>
  Math.ceil(input * 4 + output * 20);

export const ROOM = setAside('');

export type Bucket = 'public' | 'judge';
export type Limits = { bucket: Bucket; day: number; total: number };
export type CapVars = { PUBLIC_TOTAL_LIMIT: string; EARLY_LIMIT: string; EARLY_UNTIL: string };

export const limitsOf = (bucket: Bucket, vars: CapVars, now: number): Limits => {
  if (bucket === 'judge') return { bucket, day: JUDGE_LIMIT, total: JUDGE_LIMIT };
  const early = new Date(vars.EARLY_UNTIL) > new Date(now);
  return { bucket, day: DAY_LIMIT, total: Number(early ? vars.EARLY_LIMIT : vars.PUBLIC_TOTAL_LIMIT) };
};

export const SET_ASIDE_SQL = `INSERT INTO ledger (day, started, cost, no_credit, bucket)
SELECT ?1, ?2, ?3, 0, ?7
WHERE COALESCE((SELECT SUM(cost) FROM ledger WHERE day = ?1 AND bucket = ?7), 0) + ?3 <= ?4
  AND COALESCE((SELECT SUM(cost) FROM ledger WHERE bucket = ?7), 0) + ?3 <= ?6
  AND COALESCE((SELECT SUM(cost) FROM ledger), 0) + ?3 <= ?8
  AND NOT EXISTS (
    SELECT 1 FROM (SELECT no_credit, booked FROM ledger ORDER BY id DESC LIMIT 1)
    WHERE no_credit = 1 AND booked > ?2 - ?5)
RETURNING id;`;

export const BOOK_SQL = 'UPDATE ledger SET cost = ?2, booked = ?3, no_credit = ?4 WHERE id = ?1;';

export const STATE_SQL = `SELECT
  COALESCE((SELECT SUM(cost) FROM ledger WHERE day = ?1 AND bucket = ?3), 0) AS today,
  COALESCE((SELECT SUM(cost) FROM ledger WHERE bucket = ?3), 0) AS total,
  COALESCE((SELECT SUM(cost) FROM ledger), 0) AS everything,
  (SELECT no_credit = 1 AND booked > ?2 - ?4 FROM ledger ORDER BY id DESC LIMIT 1) AS no_credit_pause;`;

export const LEDGER_SQL = `SELECT bucket, COUNT(*) AS readings,
COALESCE(SUM(CASE WHEN day = date('now') THEN cost END), 0) AS today,
COALESCE(SUM(cost), 0) AS total FROM ledger GROUP BY bucket;`;

export type State = { state: 'open' } | { state: 'day'; opens: string } | { state: 'paused' };
export type Sums = { today: number; total: number; everything: number; noCreditPause: boolean };

export const dayOf = (now: number): string => new Date(now).toISOString().slice(0, 10);

export const nextMidnight = (now: number): string => {
  const date = new Date(now);
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1)).toISOString();
};

export const stateOf = ({ today, total, everything, noCreditPause }: Sums, now: number, limits: Limits): State => {
  if (total + ROOM > limits.total || everything + ROOM > ALL_LIMIT || noCreditPause) return { state: 'paused' };
  if (today + ROOM > limits.day) return { state: 'day', opens: nextMidnight(now) };
  return { state: 'open' };
};

type StateRow = { today: number; total: number; everything: number; no_credit_pause: number | null };

export const stateNow = async (db: Db, now: number, limits: Limits): Promise<State> => {
  const row = await db.first<StateRow>(STATE_SQL, dayOf(now), now, limits.bucket, NO_CREDIT_MS);
  return stateOf(
    {
      today: Number(row?.today ?? 0),
      total: Number(row?.total ?? 0),
      everything: Number(row?.everything ?? 0),
      noCreditPause: Number(row?.no_credit_pause) === 1,
    },
    now,
    limits,
  );
};

export const setAsideRow = async (db: Db, cost: number, now: number, limits: Limits): Promise<number | null> => {
  const row = await db.first<{ id: number }>(
    SET_ASIDE_SQL,
    dayOf(now),
    now,
    cost,
    limits.day,
    NO_CREDIT_MS,
    limits.total,
    limits.bucket,
    ALL_LIMIT,
  );
  return row ? Number(row.id) : null;
};

export const book = (db: Db, id: number, cost: number, noCredit: boolean, now: number): Promise<void> =>
  db.run(BOOK_SQL, id, cost, now, noCredit ? 1 : 0);
