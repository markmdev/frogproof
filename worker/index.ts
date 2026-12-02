import { d1Db } from './db.ts';
import { readAnswer, stateAnswer, type RouteDeps, type Vars } from './routes.ts';

export interface Env extends Vars {
  LEDGER: D1Database;
  ASSETS: Fetcher;
}

async function missingPage(request: Request, env: Env): Promise<Response> {
  const page = await env.ASSETS.fetch(new URL('/404', request.url));
  return new Response(page.body, { status: 404, headers: page.headers });
}

const depsOf = (env: Env): RouteDeps => ({
  db: d1Db(env.LEDGER),
  vars: env,
  fetch: (input, init) => fetch(input, init),
  now: Date.now,
});

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/state' && request.method === 'GET') return stateAnswer(request, depsOf(env));
    if (pathname === '/api/read' && request.method === 'POST') return readAnswer(request, depsOf(env));
    return missingPage(request, env);
  },
};
