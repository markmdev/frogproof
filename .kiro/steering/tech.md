# Technology

- **Language:** TypeScript, strict mode, ES modules. Node 24 for tools and tests.
- **The counter and the notation's parser have no dependencies and touch no platform API** (no `fs`, no `process`,
  no `fetch`): the same build runs in a browser, in a Cloudflare Worker and in Node.
- **Tests:** Node's own test runner (`node --test`) on TypeScript through `tsx`. Property tests use `fast-check`.
- **Dev dependencies only:** `typescript`, `tsx`, `fast-check`, `@types/node`, and for the site `wrangler`, `esbuild` and
  `@cloudflare/workers-types`. Ask before adding any other package.
- **The site:** static files and one Cloudflare Worker on Cloudflare's free plan, at https://frogproof.dev. The
  browser code is TypeScript bundled by esbuild, with no UI framework: it imports the counter and the notation from
  `src/` and counts in the visitor's browser. The Worker serves the files, the paste box's gate and the reader's
  stream; its database is D1. Its secrets (`ANTHROPIC_API_KEY`, `TURNSTILE_SECRET`) are set with `wrangler secret`
  by a person, never written in a file of this repository.
- **Commands** (all in `package.json`):
  - `npm test`: type-check, then every test.
  - `npm run score`: runs the counter on the frozen sets in `sets/` and prints the score (see `sets/README.md`).
  - `npm run check -- <reading.txt>`: prints one reading's result, line by line, for every size.
  - `npm run build`: writes the site into `dist/`. `npm run dev`: the site and the Worker on 127.0.0.1 with
    Turnstile's test keys and a local database. `npm run deploy`: builds, applies the database's migrations and
    deploys.
- **The reader** calls Claude Opus 5.5 (`claude-opus-5-5`) through Anthropic's Messages API with `fetch`. The key
  comes from the caller. It is never written to a file, a log or an error message.

## Code style

- Small pure functions and plain data. No classes where a function and a type will do.
- Results are data (codes and numbers). The plain-words message for each code is built in one module.
- No comments in code. Where code needs one to be understood, make it simpler or name it better.
- Add nothing that was not asked for: no flags, no fallbacks, no configuration, no extra features.
- Never change a file under `sets/`: the sets are frozen. Never tune the counter to one pattern: a change has to hold
  for the rule in `docs/notation.md`, and `npm run score` shows what it did to every other pattern.
