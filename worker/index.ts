import { readLines } from '../src/reader/read.ts';
import { d1Db } from './db.ts';
import { gate } from './gate.ts';
import { book, setAsideRow, stateNow } from './ledger.ts';
import { readResponse } from './stream.ts';
import { verify } from './turnstile.ts';

export interface Env {
  ANTHROPIC_API_KEY: string;
  TURNSTILE_SECRET: string;
  TOTAL_LIMIT: string;
  EARLY_LIMIT: string;
  EARLY_UNTIL: string;
  LEDGER: D1Database;
  ASSETS: Fetcher;
}

const json = (value: object): Response =>
  new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

async function missingPage(request: Request, env: Env): Promise<Response> {
  const page = await env.ASSETS.fetch(new URL('/404', request.url));
  return new Response(page.body, { status: 404, headers: page.headers });
}

async function state(env: Env): Promise<Response> {
  const totalLimit = Number(new Date(env.EARLY_UNTIL) > new Date() ? env.EARLY_LIMIT : env.TOTAL_LIMIT);
  return json(await stateNow(d1Db(env.LEDGER), Date.now(), totalLimit));
}

async function read(request: Request, env: Env): Promise<Response> {
  const db = d1Db(env.LEDGER);
  const ip = request.headers.get('CF-Connecting-IP');
  const passed = await gate(await request.text(), ip, {
    verify: (token, from) => verify(token, from, env.TURNSTILE_SECRET, (input, init) => fetch(input, init)),
    setAsideRow: (cost, now, totalLimit) => setAsideRow(db, cost, now, totalLimit),
    stateNow: (now, totalLimit) => stateNow(db, now, totalLimit),
    now: Date.now(),
    totalLimit: env.TOTAL_LIMIT,
    earlyLimit: env.EARLY_LIMIT,
    earlyUntil: env.EARLY_UNTIL,
  });
  if (!('id' in passed)) return json(passed);
  return readResponse(passed.pattern, passed.id, {
    readLines: (pattern, signal) => readLines(pattern, { apiKey: env.ANTHROPIC_API_KEY, signal }),
    book: (id, cost, noCredit) => book(db, id, cost, noCredit, Date.now()),
  });
}

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/state' && request.method === 'GET') return state(env);
    if (pathname === '/api/read' && request.method === 'POST') return read(request, env);
    return missingPage(request, env);
  },
};
