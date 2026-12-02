import { readLines } from '../src/reader/read.ts';
import type { Db } from './db.ts';
import { gate } from './gate.ts';
import { isJudge, JUDGE_HEADER } from './judge.ts';
import { book, limitsOf, setAsideRow, stateNow, type Bucket, type CapVars } from './ledger.ts';
import { readResponse } from './stream.ts';
import { verify } from './turnstile.ts';

export type Vars = CapVars & { ANTHROPIC_API_KEY: string; TURNSTILE_SECRET: string; JUDGE_TOKEN?: string };

export type RouteDeps = { db: Db; vars: Vars; fetch: typeof fetch; now: () => number };

const json = (value: object, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(value), {
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers },
  });

const bucketOf = async (request: Request, vars: Vars): Promise<Bucket> =>
  (await isJudge(request.headers.get(JUDGE_HEADER), vars.JUDGE_TOKEN)) ? 'judge' : 'public';

export const stateAnswer = async (request: Request, { db, vars, now }: RouteDeps): Promise<Response> => {
  const at = now();
  const bucket = await bucketOf(request, vars);
  const state = await stateNow(db, at, limitsOf(bucket, vars, at));
  return json(bucket === 'judge' ? { ...state, judge: true } : state, {
    'cache-control': 'private, no-store',
    vary: JUDGE_HEADER,
  });
};

export const readAnswer = async (request: Request, { db, vars, fetch: fetchFn, now }: RouteDeps): Promise<Response> => {
  const at = now();
  const limits = limitsOf(await bucketOf(request, vars), vars, at);
  const passed = await gate(await request.text(), request.headers.get('CF-Connecting-IP'), {
    verify: (token, from) => verify(token, from, vars.TURNSTILE_SECRET, fetchFn),
    setAsideRow: (cost, when, bucketLimits) => setAsideRow(db, cost, when, bucketLimits),
    stateNow: (when, bucketLimits) => stateNow(db, when, bucketLimits),
    now: at,
    limits,
  });
  if (!('id' in passed)) return json(passed);
  return readResponse(passed.pattern, passed.id, {
    readLines: (pattern, signal) => readLines(pattern, { apiKey: vars.ANTHROPIC_API_KEY, fetch: fetchFn, signal }),
    book: (id, cost, noCredit) => book(db, id, cost, noCredit, now()),
  });
};
