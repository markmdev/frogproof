# Technology

- **Language:** TypeScript, strict mode, ES modules. Node 24 for tools and tests.
- **The counter and the notation's parser have no dependencies and touch no platform API** (no `fs`, no `process`,
  no `fetch`): the same build runs in a browser, in a Cloudflare Worker and in Node.
- **Tests:** Node's own test runner (`node --test`) on TypeScript through `tsx`. Property tests use `fast-check`.
- **Dev dependencies only:** `typescript`, `tsx`, `fast-check`, `@types/node`. Ask before adding any other package.
- **Commands** (all in `package.json`):
  - `npm test`: type-check, then every test.
  - `npm run score`: runs the counter on the frozen sets in `sets/` and prints the score (see `sets/README.md`).
  - `npm run check -- <reading.txt>`: prints one reading's result, line by line, for every size.
- **The reader** calls Claude Opus 5.5 (`claude-opus-5-5`) through Anthropic's Messages API with `fetch`. The key
  comes from the caller. It is never written to a file, a log or an error message.

## Code style

- Small pure functions and plain data. No classes where a function and a type will do.
- Results are data (codes and numbers). The plain-words message for each code is built in one module.
- Comments are rare: only a reason the code cannot show.
- Add nothing that was not asked for: no flags, no fallbacks, no configuration, no extra features.
- Never change a file under `sets/`: the sets are frozen. Never tune the counter to one pattern: a change has to hold
  for the rule in `docs/notation.md`, and `npm run score` shows what it did to every other pattern.
