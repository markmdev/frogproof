# Design Document

## Overview

Frogproof's live page at https://frogproof.dev. It has three kinds of page: the Home_Page `/` (the saved check of the
Mossbank back), a Pattern_Page `/patterns/<name>/` for each of `bpt`, `love-letter` and `elf-hat`, and the
Results_Page `/results/`. One Cloudflare Worker serves the built files and two routes (`GET /api/state`,
`POST /api/read`). The browser counts every reading with the same `check()` from `src/counter` that the tests run.

Three things are new code, and the rest is wiring:

1. **The Number_Check** (`src/number-check/`): a pure step, before the Counter, that compares each Reading_Line's
   stitch numbers with the numbers printed in the pattern's own words of its source lines, and replaces a line whose
   numbers do not all appear with `Unclear:` and the pattern's words. It touches no platform API, like the Counter,
   and is used by the saved checks, the paste box and the tests.
2. **The Worker** (`worker/`): serves `dist/`, gates a paste (length → Turnstile → the budget ledger), streams the
   reader's reading back as newline-delimited JSON, and books each call's cost in a D1 ledger within a daily and a
   total limit.
3. **The site** (`site/src/`, `site/pages/`): the browser code that draws a Check_View, runs the Paste_Box, and the
   build script that writes the three kinds of page, the bundled browser code, the fonts, the icon, the share
   picture, each saved check as JSON, and the results page's numbers from the Score_Code.

One change touches shared code: `readLines` in `src/reader/read.ts` gains a `usage` field in its return value
(Requirement 7), and the `read` CLI keeps working unchanged.

This design does not change anything under `sets/`, `src/notation/` or `src/counter/`, and decides nothing that
look.md or the user's request leaves open: those are listed under "Open questions" at the end.

### What look.md governs

Every visual rule is in `.kiro/steering/look.md`. This document points to its sections by name and does not copy
them. Where this document and look.md differ on a visual rule, look.md holds, except the Paused_State of Requirement
4.4, which the requirements add on purpose.

| Concern | look.md section |
|---|---|
| Colours, type | "Colours", "Type" |
| Page bands top to bottom | "The page, top to bottom" |
| A band, a quiet band, the seam | "A band" |
| Cells per size | "Cells" |
| Sentences under cells | "Sentences under the cells" |
| Marks in the words | "Marks in the pattern's words" |
| Headline and found list | "The headline and the found list" |
| Corrections (slip, box, chip) | "Corrections, on saved checks" |
| Streaming a pasted pattern | "While a pasted pattern is read" |
| The paste box and its states | "The paste box" |
| Phone layout | "The phone" |
| Results page | "The results page" |
| Motion | "Motion" |
| Words | "Words" |
| Share picture, icon | "The share picture and the icon" |
| Access | "For everyone" |
| Rights | "Rights" |

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    page[Page HTML + CSS]
    bc[Browser_Code site/src]
    nc1[Number_Check]
    counter1[check from src/counter]
    page --> bc
    bc --> nc1 --> counter1
  end
  subgraph Worker [Worker worker/]
    assets[static assets dist/]
    state[GET /api/state]
    read[POST /api/read]
    gate[Gate: length, Turnstile, ledger]
    enc[stream encoder]
    read --> gate --> enc
  end
  subgraph External
    turnstile[Turnstile siteverify]
    anthropic[Anthropic Messages API]
    d1[(D1 ledger)]
  end
  bc -- GET /api/state --> state
  bc -- POST /api/read --> read
  gate --> turnstile
  gate --> d1
  enc -- readLines --> anthropic
  state --> d1
```

Two code worlds share the `src/` core:

- **The core** (`src/notation`, `src/counter`, `src/number-check`, `src/messages.ts`, `src/reader`): no platform API,
  the same build in a browser, a Worker and Node, per `tech.md`. `src/notation` and `src/counter` import nothing
  outside themselves and are not changed.
- **The browser** (`site/src/`) imports the core and the DOM. **The Worker** (`worker/`) imports `readLines` from
  `src/reader` and the Workers runtime (D1, `fetch`).

The browser counts; the Worker never counts and never sees a reading's meaning, only its text on the way through.

## Components and Interfaces

### The Number_Check — `src/number-check/`

A pure module, `tech.md` core style: small pure functions, plain data, no classes, no platform API. One entry point:

```ts
export type Checked = { text: string; source?: Source };
export function numberCheck(reading: string, words: string): Checked[];
```

- `reading` is the reading text (a Saved_Reading or a pasted reading). `words` is the Pattern_Words, one Pattern_Line
  per line, numbered from 1 as the reader numbers them.
- It returns one `Checked` per non-blank Reading_Line, in order: the line's text (unchanged when accepted, replaced by
  `Unclear: <words of the source lines>` when not) and its Source. The caller joins the `text` values with newlines
  and hands that to `check()`.

Internals, each a small pure function:

- `printedNumbers(words, source): Set<number>` — every run of decimal digits in the Pattern_Words of the source
  lines, as integers. A line with no source contributes none (its numbers are then checked against the empty set; see
  Open question 1 and note 1 of requirements).
- `stitchNumbers(line: Line): number[]` — the Stitch_Numbers a parsed Reading_Line writes, walking the notation AST
  from `src/notation` (imported read-only). It collects: element counts (`k`, `p`, `sl`, `bo`, `co`, `hold` with
  `PerSize`), the `n` of a `to last N sts` / `to N sts before marker` stop, every stated `(N sts)`, and the numbers of
  `CastOn`, `PickUp`, `StartWith` (each `A + B + C` part), `Count`, `CountEachSide`, `SetAside`. From every `PerSize`
  it takes each numeric value and ignores `-`.
- Exempt by construction (never collected, so never checked): numbers of times (`xN`, `RepeatLastLines.lines` and
  `.more`), row/round numbers, `Sizes: N`, `only` positions, cable `cNf/cNb` size, `BindOffRemaining.n`,
  `StitchPattern.n/plus`, and the digits inside an op name (`k2tog`, `p3tog`, `sk2p`, `m1`). These are properties of
  the AST shape, so the walker simply does not visit them (note 2 of requirements; confirm in Open questions).
- `accepts(line, printed): boolean` — true when every number in `stitchNumbers(line)` is a member of `printed`.
- When `accepts` is false, the replacement is `Unclear: ` + the Pattern_Words of the source lines joined by a space,
  carrying the same `N| ` / `N-M| ` source prefix so the Counter keeps the doubt and the page keeps the source. The
  Counter already treats `Unclear:` as grey with doubt (notation §6).

Parsing reuses `parseReading`/`parseLine` from `src/notation`; the Number_Check adds no parser. A line the parser
reads as `NotNotation` writes no Stitch_Numbers, so it is accepted unchanged and the Counter handles it.

### The messages — where plain words live

`tech.md`: results are codes and numbers, and the plain-words message for each code is built in one module. The
Counter's codes already resolve through `src/messages.ts` (`message(code, values)`), and the browser uses that same
module for every sentence the Counter produces (red, grey, settled, not-worked), so no counter message is duplicated.

The page also shows words the Counter never produces: headlines ("3 lines don't add up", "It adds up", "Reading line
10 of 17"), the counts line, paste-box states, the results-page set descriptions, head/meta. These come from the
Check_File, from the requirements' fixed strings (Requirement 8.3–8.5, 4.4), or from look.md's tables. They are not
counter results, so they live in a small site-side module `site/src/words.ts` rather than in `src/messages.ts`:
`src/messages.ts` is core code with no platform concern and no page vocabulary, and mixing page copy into it would
pull site strings into the counter spec's module. `site/src/words.ts` holds only page copy and formats look.md's
counts line and headline from a Result.

### The saved-check pipeline — `site/src/check-view.ts`

```ts
export type SavedCheck = {
  words: string;        // words.txt
  reading: string;      // reading.txt
  info: CheckFile;      // check.json
};
export function bands(reading: Checked[]): Band[];
export function render(saved: SavedCheck, result: Result, bands: Band[]): void; // draws into the DOM
```

- `bands(checked)` groups Reading_Lines into Bands (below).
- The browser runs `numberCheck(reading, words)` → `check(joined)` → `bands(checked)` → `render`. No model call.

### From reading to bands

A Band is one Pattern_Line and every Reading_Line whose Band_Line it is (look.md, "A band"). The rule, from
requirements' Glossary and Requirement 2.2–2.3:

1. Walk the Checked lines in order, carrying the index into the array. Each line's Band_Line is the `from` of its
   Source if it has one.
2. A Reading_Line with **no** Source joins the Band of the next Reading_Line that **has** a Source (requirement 2.3).
   Resolve by scanning forward to the first sourced line and using its Band_Line; if none follows, it joins the last
   sourced Band.
3. A Pattern_Line with no Reading_Line is still a Band on paper: its words show with an empty slate (a quiet band's
   look when nothing counts there).
4. Reading_Lines that share a Band_Line stack in one Band in reading order (look.md, "A band").

The `Sizes:` line has a Source (Mossbank line 2, BPT line 24) and so lands in a Band; whether it is drawn is Open
question 6.

### The Paste_Box — `site/src/paste-box.ts`

```ts
export type BoxState =
  | { state: 'open' }
  | { state: 'day'; opens: string }
  | { state: 'paused' }
  | { state: 'length' } | { state: 'empty' } | { state: 'ready' }
  | { state: 'nothing' } | { state: 'stopped'; at: number; of: number };
```

On load, `GET /api/state`; show `open` as empty/ready, `day` with its HH:MM from `opens` in the visitor's own time,
`paused` as the Paused_State (Requirement 4.1). States and their words come from look.md's paste-box table plus the
Paused_State of Requirement 4.4. The character/line count under the box is look.md's "The paste box".

On "Count the stitches": run the invisible Turnstile widget, take a fresh Token, `POST /api/read` with
`{ pattern, token }`, then consume the Read_Stream (below).

### The streaming and counting loop

`POST /api/read` answers newline-delimited JSON. Each line is one JSON object:

- `{ "line": "<a Reading_Line>" }` — one Reading_Line arrived.
- `{ "end": "complete" | "cut" | "stopped" }` — the reading finished, stopped at its token limit, or the stream broke.
- `{ "refused": "length" | "turnstile" }` or `{ "state": "day" | "paused", ... }` — the Gate refused before any line.

The browser (requirement 4.6–4.10):

1. On the first `line`, show the Check_View in place of the top Saved_Check, titled "Your pattern", all Pattern_Lines
   at once, scroll to the title (look.md, "While a pasted pattern is read").
2. On each `line`: append it to the lines-so-far buffer, run `numberCheck(buffer, pattern)` then `check()` on
   everything arrived so far, and redraw the Bands as look.md's "While a pasted pattern is read" says (the reading
   band shows "reading…"; bands below show words only). Re-running the whole buffer each line keeps the Number_Check
   and the Counter pure and stateless; a pasted piece is at most 30,000 characters, so this is cheap.
3. On `{ "end": "complete" }`: show the counted headline (look.md, "The headline and the found list").
4. On `{ "end": "cut" | "stopped" }`, or a broken stream: show "the reading stopped partway" (look.md), with
   `at`/`of` the count of Bands read; what "10 of 17" counts is Open question 7.
5. On a `refused`/`state` object: show that Box_State.
6. Keep the pattern and reading in page memory only — no `localStorage`, `sessionStorage`, IndexedDB, cookies or the
   address (requirement 4.11).

### The Worker — `worker/index.ts`

```ts
export interface Env {
  ANTHROPIC_API_KEY: string;
  TURNSTILE_SECRET: string;
  LEDGER: D1Database;
  ASSETS: Fetcher;
}
export default { fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> };
```

Routing (requirement 1.9, 5.1):

- `GET /api/state` → `state(env)`.
- `POST /api/read` → `read(req, env, ctx)`.
- Everything else → the static assets (`env.ASSETS.fetch`). The assets serve `/`, `/patterns/<name>/` and
  `/results/` as the built files, and answer 404 for an unknown path (requirement 1.9). `run_worker_first` is set so
  the Worker owns the two `/api/*` routes and the assets own the rest.

`worker/` is split into small pure-ish functions in their own files so they can be tested without a running Worker:

- `worker/gate.ts` — `gate(req, env, deps): Promise<GateResult>`, the three checks in order (below). `deps` carries an
  injected `fetch` and the ledger functions so a fake `fetch` drives the test (requirement 11.2).
- `worker/turnstile.ts` — `verify(token, ip, secret, fetch): Promise<boolean>` against siteverify.
- `worker/ledger.ts` — the cost arithmetic and the SQL (below).
- `worker/stream.ts` — the stream encoder: turns `readLines`'s async lines and ending into the newline-delimited JSON
  bytes (below), testable on a fake `readLines` without network.

#### The Gate, in order (requirement 5.3)

```
read(req, env, ctx):
  body = await req.json()                    // { pattern, token }
  if pattern.length < 1 or > 30000:  return json({ refused: 'length' })      // (a) no Turnstile, no ledger, no model
  if not verify(token, ip, secret):  return json({ refused: 'turnstile' })   // (b) no ledger, no model
  row = ledgerSetAside(env.LEDGER, setAside(pattern))                         // (c)
  if row is refused:                 return json(stateFor(refused))          // { state: 'day'|'paused' }
  return streamResponse(env, ctx, pattern, row.id)
```

- (a) length: UTF-16 code units (`String.length`), per note 14 / Open question 14.
- (b) Turnstile: siteverify with `secret = TURNSTILE_SECRET`, `response = token`, `remoteip = CF-Connecting-IP`;
  accept only when the JSON verdict's `success` is true (Cloudflare, [Validate the token](https://developers.cloudflare.com/turnstile/get-started/server-side-validation)).
  Content rephrased for compliance with licensing restrictions.
- (c) set-aside: one conditional INSERT (below); if it inserts no row, read today's state and answer the Box_State.

The key, the token and the pattern are written in no answer, no log, no error (requirement 5.9, 9 scrub rules already
in `read.ts`).

#### The stream response (requirement 5.7, 6.5–6.7, 8)

```
streamResponse(env, ctx, pattern, rowId):
  stream the body:
    try:
      gen = readLines(pattern, { apiKey: env.ANTHROPIC_API_KEY })
      for await line of gen:  write({ line })
      { complete, usage } = gen.return value
      write({ end: complete ? 'complete' : 'cut' })
      book(rowId, usage)                       // Real_Cost if usage known, else leave at Set_Aside
    catch No_Credit before any line:
      write nothing or the stream already closed; book(rowId, 0); answer { state: 'paused' }
    catch other:
      write({ end: 'stopped' }); book(rowId, usage-if-any)     // else row stays at Set_Aside
```

The booking runs in `ctx.waitUntil` so it completes even if the visitor leaves (requirement 6.6: Usage unknown leaves
the row at its Set_Aside). No_Credit before any line → `{ state: 'paused' }` and book at 0 (requirement 5.8, 6.7); how
`GET /api/state` later knows of a No_Credit pause is Open question 8.

### `GET /api/state` (requirement 5.2)

```
state(env):
  if paused:                                   return { state: 'paused' }     // Open question 8
  if today's spend + one Set_Aside > Day_Limit: return { state: 'day', opens: nextMidnightUtc() }
  return { state: 'open' }
```

"one Set_Aside" is the worst a call could be; since the pattern length is unknown at state time, use the maximum
Set_Aside (30,000-character pattern), so a shown `open` can always fund a real call. This is a reading of
requirement 5.2's "leaves no room for one Set_Aside"; confirm in Open questions if a different sentinel is meant.

### The reader reports usage — `src/reader/read.ts` (Requirement 7)

`readLines` already returns `{ complete: boolean }`. It gains `usage`:

```ts
export type Usage = { input: number; output: number };
export async function* readLines(
  patternText: string, options: ReadOptions,
): AsyncGenerator<string, { complete: boolean; usage?: Usage }, undefined>;
```

- From the stream, read `input_tokens` from `message_start.message.usage` and keep the latest `output_tokens` from
  each `message_delta.usage` (Anthropic reports output cumulatively in `message_delta`, input once in
  `message_start`; [Anthropic streaming](https://platform.claude.com/docs/en/build-with-claude/streaming)). Content
  rephrased for compliance with licensing restrictions.
- Return `usage` only when both input and output were seen; otherwise return no `usage` (requirement 7.2). A stream
  cut before `message_delta` therefore returns no usage, and the Worker leaves the row at its Set_Aside.
- Every other behaviour is unchanged: the lines, the three endings, the scrubbed errors (requirement 7.3). The
  non-streaming `read` is untouched, so `npm run read` keeps working (requirement 7.4). The `read` CLI reads only
  `result.reading`/`result.complete`, so the new `usage` field does not affect it.

## Data Models

### The Ledger (Requirement 6)

One D1 table, created by a migration in `migrations/0001_ledger.sql`. All money is **whole micro-dollars** (millionths
of a dollar), integers only — no rounding of a number shown to a person, no floats.

```sql
CREATE TABLE ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  day TEXT NOT NULL,            -- UTC date 'YYYY-MM-DD' at the time of the set-aside
  started INTEGER NOT NULL,     -- epoch ms
  booked INTEGER,               -- epoch ms, null until booked
  cost INTEGER NOT NULL         -- micro-dollars: Set_Aside at insert, Real_Cost (or 0) after booking
);
CREATE INDEX ledger_day ON ledger (day);
```

- `cost` holds the Set_Aside on insert and is overwritten with the Real_Cost (or 0, or left as the Set_Aside) when the
  call ends. A row therefore always represents its current best-known worst cost, so the limit sums are safe at all
  times.

Costs (requirement, Set_Aside / Real_Cost):

- `Set_Aside = (systemChars + numberedPatternChars) * 4 + 32000 * 20`, in micro-dollars, where `systemChars` is the
  length of the reader's system text (`instructions`), `numberedPatternChars` is the length of the reader's numbered
  pattern (the `N| `-prefixed text that `read.ts` builds), both as UTF-16 code units. The numbered pattern is the
  reader's own numbering (the only one today); Open question 14.
- `Real_Cost = ceil(input * 4 + output * 20)` micro-dollars (input and output are whole tokens, so the product is
  already whole; `ceil` guards any future fractional rate).
- `Day_Limit = 5_000_000`, `Total_Limit = 60_000_000`.

These are plain data constants in `worker/ledger.ts`, exported so the tests use the same numbers.

#### The single conditional INSERT (requirement 6.2–6.4)

Exported as a string constant so the test runs the very same SQL against `node:sqlite`:

```ts
export const SET_ASIDE_SQL = `
INSERT INTO ledger (day, started, cost)
SELECT ?1, ?2, ?3
WHERE (COALESCE((SELECT SUM(cost) FROM ledger WHERE day = ?1), 0) + ?3) <= ?4
  AND (COALESCE((SELECT SUM(cost) FROM ledger), 0) + ?3) <= ?5
RETURNING id;`;
// params: day, started, setAside, DAY_LIMIT, TOTAL_LIMIT
```

- Insert happens only if today's sum + set-aside ≤ Day_Limit **and** the all-rows sum + set-aside ≤ Total_Limit. A
  returned row id means accepted; no row means refused (requirement 6.2). D1 processes statements one at a time per
  database (single-threaded, backed by one Durable Object —
  [D1 concurrency](https://developers.cloudflare.com/d1/best-practices/query-d1/), content rephrased for compliance),
  so two set-asides asked at once are serialized and the SUM each reads includes any row the other already inserted;
  exactly one fits when only one fits (requirement 6.3). The same property is tested against `node:sqlite`, which is
  likewise serial (requirement 11.1).
- `day` is the UTC date computed at set-aside time (`new Date(started).toISOString().slice(0, 10)`), so the Day_Limit
  resets at 00:00 UTC (requirement 6.4).

```ts
export const BOOK_SQL = `UPDATE ledger SET cost = ?2, booked = ?3 WHERE id = ?1;`;
```

Booking overwrites `cost` with the Real_Cost or 0; a row whose call ends with Usage unknown is never booked, so its
`cost` stays the Set_Aside (requirement 6.6).

`npm run ledger` (requirement 6.8) is a small script `src/cli/ledger.ts` that queries the live D1 over Wrangler and
prints today's spend and the total spend in micro-dollars. It is the one command that reads the live database; it
reads only sums, never a pattern (the ledger holds none).

### Check_File (`site/checks/<name>/check.json`)

As in the existing four files and requirements' Glossary: `title`, `by`, `edition`, `page`, `sizes` (names, empty for
one size), `found`, and `notes` keyed by a Words_File line number, each a `slip` or `box` (`label`, `words`) plus a
`chip` (`words`, `red`). The browser takes every chip/slip/box word from the Check_File only and adds none
(requirement 2.8).

### Built JSON

`npm run build` writes each saved check as one JSON `{ words, reading, info }` and the results-page numbers as one
JSON from the Score_Code, so a Page loads its data without a model call and the Results_Page shows only computed
numbers.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — a formal
statement about what the system should do. Properties serve as the bridge between human-readable specifications and
machine-verifiable correctness guarantees.*

These tests fit the pure logic of this feature: the Number_Check (a pure string→data transform over a
large input space) and the Ledger arithmetic/SQL (an invariant that must hold over any sequence of operations). It
does **not** fit the DOM rendering, the Worker's routing and the external services (Turnstile, Anthropic, D1
wiring): those are covered by example and integration tests in the Testing Strategy. The properties below are drawn
from the prework analysis.

### Property 1: An accepted line is unchanged

For any Reading_Line all of whose Stitch_Numbers appear among the Printed_Numbers of its source lines, the
Number_Check returns that line's text byte-for-byte unchanged.

**Validates: Requirements 3.2, 3.5**

### Property 2: A replaced line is always Unclear with the same source

For any Reading_Line that writes a Stitch_Number appearing in none of its Printed_Numbers, the Number_Check returns a
line that parses as `Unclear:` and carries the same Source as the input line.

**Validates: Requirements 3.3, 3.6**

### Property 3: The number check only ever replaces, never counts

For any reading and any words, the Number_Check returns exactly one entry per non-blank Reading_Line, in order, and
each entry's text is either the input line's text or an `Unclear:` line; it changes no accepted line and invents no
line.

**Validates: Requirements 3.1, 3.5**

### Property 4: Exempt numbers are never a reason to replace

For any Reading_Line whose only numbers outside its Printed_Numbers are Exempt_Numbers (a number of times, a row or
round number, the `Sizes:` count, an `only` position, the N/M of `Repeat the last`, a cable size, a
`Bind off the remaining` count, a `Stitch pattern over` count, or digits inside an op name), the Number_Check accepts
the line unchanged.

**Validates: Requirements 3.4**

### Property 5: The ledger never exceeds its limits

For any sequence of set-aside and booking operations applied to the ledger SQL, after every operation the sum of all
rows' `cost` is at most the Total_Limit and the sum of any one UTC day's rows' `cost` is at most the Day_Limit.

**Validates: Requirements 6.2, 6.3, 6.4**

### Property 6: A booked row never exceeds what was set aside

For any call, the `cost` booked when Usage is known (Real_Cost) is at most the Set_Aside that was inserted for it, and
a call whose Usage is unknown leaves `cost` equal to its Set_Aside.

**Validates: Requirements 6.5, 6.6**

### Property 7: The gate stops at the first failing check

For any paste request, if the length check fails then neither Turnstile nor the ledger nor the model is asked; if the
length passes but Turnstile refuses then neither the ledger nor the model is asked; if both pass but the ledger
refuses then the model is not asked.

**Validates: Requirements 5.3, 5.4, 5.5, 5.6, 11.2**

### Property 8: A saved check's reds are exactly its correction's found rows

For each of the four Saved_Checks, after the Number_Check and the Counter, the set of Reading_Lines red in at least
one size equals the set of Reading_Lines whose Source covers the Pattern_Line of a Note_Entry.

**Validates: Requirements 2.7, 3.7, 11.6, 11.7**

> This property depends on the Saved_Readings surviving the Number_Check unchanged (requirement 3.7, 11.6). As written
> literally, the Mossbank reading does not survive it (Open question 1). The property as stated is the target; the
> design does not pick how to reach it.

## Error Handling

- **Gate refusals** are not errors: each returns a plain JSON verdict (`refused` or a Box_State), the model is never
  called, and nothing is logged with the pattern or token.
- **Anthropic No_Credit before any line**: book the row at 0, answer `{ state: 'paused' }` (requirement 5.8). Any
  other Anthropic/stream failure after lines have flowed: end the stream with `{ end: 'stopped' }` and leave the row
  at its Set_Aside unless Usage was already known.
- **A broken stream** to the browser is treated like `stopped`: the Paste_Box shows "the reading stopped partway"
  (requirement 4.9).
- **`GET /api/state` or the network failing before a read**: look.md has no words for this (Open question 7); the
  design flags it rather than inventing copy.
- **Scrubbing**: the key, the token and the pattern appear in no answer, no log, no error. `read.ts` already scrubs
  the key from error messages; the Worker adds none that include the token or pattern (requirement 5.9, 9).
- **Malformed `POST /api/read` body**: treated as a length failure (no pattern of 1–30,000 characters), answered
  `{ refused: 'length' }`, nothing else asked.

## Testing Strategy

`node --test` on TypeScript through `tsx`, `fast-check` for properties, per `tech.md`. `npm test` runs with no network
call and no secret (requirement 11.8): every external edge is behind an injected `fetch` or an in-memory database.

Testable seams:

- **Ledger** — the migration's own SQL and the exported `SET_ASIDE_SQL` / `BOOK_SQL` run against `node:sqlite` in
  memory. Property 5 and 6 (fast-check, ≥100 iterations) drive arbitrary sequences of set-asides and bookings and
  assert the limit invariants after each. Example tests: the Day_Limit boundary, the Total_Limit boundary, two
  set-asides where only one fits (serial, asserting exactly one row), booking the Real_Cost, and the Set_Aside left
  when Usage is unknown (requirement 11.1).
- **The Gate** — `gate()` with a fake `fetch` and an in-memory ledger. Property 7 (fast-check) over generated
  request shapes asserts the stop-at-first-failure order; example tests cover a too-long pattern, a refused token and
  a refused set-aside each meaning no model call (requirement 11.2).
- **The stream encoder** — `worker/stream.ts` over a fake `readLines` that yields fixed lines and each ending:
  asserts the newline-delimited JSON for the lines and for `complete`, `cut`, `stopped` (requirement 11.3).
- **Usage parsing** — `readLines` over a recorded SSE stream fixture that reports `message_start`/`message_delta`
  usage (asserts `{ input, output }`), and a fixture that omits them (asserts no `usage`) (requirement 11.4). Uses the
  existing `read.test.ts` fake-fetch pattern.
- **The Number_Check** — a pure function. Properties 1–4 (fast-check, ≥100 iterations) generate Reading_Lines and
  word sets. Example tests: lines it accepts, lines it replaces, and one of each kind of Exempt_Number left unchecked
  (requirement 11.5).
- **The Number_Check on the Saved_Readings** — for each of the four, assert it changes no Reading_Line (requirement
  11.6). This encodes Property 8's precondition and will fail on Mossbank as the reading literally stands (Open
  question 1); it is written so the conflict is visible, not hidden.
- **Saved reds vs found rows** — for each Saved_Check, after Number_Check + Counter, assert the red Reading_Lines are
  exactly those whose Source covers a Note_Entry's Pattern_Line (Property 8, requirement 11.7).

Each property test is tagged `Feature: site, Property {n}: {text}` and configured for ≥100 iterations. Property-based
testing is not used for the DOM, the page layout, the results-page rendering or the live-service wiring: those use
example tests (and, for the Worker end to end, a single smoke run outside `npm test`).

Not under test by design: deploying, setting secrets, the live `npm run ledger` read, and anything under `sets/`,
`src/notation/` or `src/counter/`.

## File layout, build and settings

```
src/number-check/          the Number_Check (core, no platform API)
src/cli/ledger.ts          npm run ledger: today's and total spend from the live D1
worker/index.ts            fetch handler: /api/state, /api/read, else assets
worker/gate.ts             the three-check gate (injected fetch + ledger)
worker/turnstile.ts        siteverify
worker/ledger.ts           cost constants, SET_ASIDE_SQL, BOOK_SQL, setAside(), realCost()
worker/stream.ts           newline-delimited JSON encoder over readLines
migrations/0001_ledger.sql the ledger table
site/pages/                page templates for / , /patterns/<name>/ , /results/
site/src/                  browser code: check-view, bands, paste-box, words, entry
site/build.ts              npm run build: writes dist/
site/checks/<name>/        unchanged: words.txt, reading.txt, check.json
wrangler.jsonc             the Worker's settings
```

Commands in `package.json` (requirement 10, `tech.md`):

- `npm run build` → `site/build.ts`: writes into `dist/` the three kinds of page, the esbuild-bundled browser code,
  the fonts, `icon.svg`, `share.png`, each saved check as JSON, and the results-page numbers as JSON from the
  Score_Code (requirement 8.1, 10.1). The results numbers are produced by importing `score`'s pure functions over
  `sets/` at build time, so nothing is typed in (requirement 8.9).
- `npm run dev` → `wrangler dev` on 127.0.0.1 with a local D1 and the Turnstile test keys: site key
  `1x00000000000000000000AA`, secret `1x0000000000000000000000000000000AA` in `.dev.vars` (requirement 10.2);
  `.dev.vars` is in `.gitignore` (requirement 10.3). The built Pages take the live site key
  `0x4AAAAAAGUd6R2Jr9UgPm2-` except under dev, which uses the test site key (requirement 10.6); how the dev build
  learns the test key is Open question 13.
- `npm run deploy` → build, apply migrations to the live D1, deploy the Worker (requirement 10.4). No task runs this;
  a person does.

`wrangler.jsonc` sets the Worker `frogproof`, the custom domain `frogproof.dev` with workers.dev kept on, the assets
from `dist/` with `run_worker_first` for `/api/*`, and the D1 database `frogproof` (id
`ce25c82b-a6c3-4dd4-a2e7-de0d86dd6344`, binding `LEDGER`) (requirement 10.5). It holds no secret value
(requirement 10.8); `ANTHROPIC_API_KEY` and the live `TURNSTILE_SECRET` are set by a person with `wrangler secret`.

`package.json` keeps the name `frogproof` and adds only `wrangler`, `esbuild` and `@cloudflare/workers-types` to dev
dependencies (requirement 10.7). (The current `package.json` names the package `adds-up`; requirement 10.7 asks for
`frogproof` — noted, applied in the tasks that touch `package.json`.)

Head and meta (Requirement 9): every Page gets a `<title>`, a `<meta name="description">`, Open Graph and X card tags
pointing at an absolute `https://frogproof.dev/.../share.png`, and `icon.svg` as favicon and touch icon. Fonts load
only from `site/fonts/*.woff2` served by the Site; nothing loads from an outside address except Turnstile's script
(requirement 9.4, 9.5). The `<title>`/description wording is Open question 11.

## Open questions

The design settles nothing that look.md or the user's request leaves open. Each item below carries options with
trade-offs; none is chosen here.

1. **The Number_Check against the Mossbank reading (note 1).** Taken literally (Printed_Numbers = the digits of a
   line's own source lines), the Number_Check would replace three lines of `site/checks/mossbank/reading.txt`,
   against requirements 3.7 and 11.6 ("change no line of the four Saved_Readings") and Property 8:
   - `5| Next row x4: k1, k2tog, …` — line 5 of `words.txt` prints "Rep Dec row every 10 rows, 4 more times" and no
     `1`; the body's `k1`s were carried from the row on line 4.
   - `10| Next row x2 (4, 9, 11, 15, 16, 22): k1, k2tog, …` — line 10 prints no `1` (its `11` is a different number).
     This is the Mossbank's main red line, so replacing it would turn the headline red grey — the worst outcome.
   - `21| Start with 11 stitches` — the `11` is printed on line 14, not on line 21.

   Options, with trade-offs:
   - **(a) Printed_Numbers from the source lines plus the line a "Rep"/"Start with" refers back to.** Rescues lines 5
     and 21 (both carry numbers from an earlier row) and line 10's `1` would need line 9 too. Fit to the real
     readings, but needs a rule for "which earlier line", which is a small new heuristic in a module that is meant to
     be mechanical, and risks accepting an invented number that happens to appear anywhere earlier.
   - **(b) Printed_Numbers from the whole piece up to and including the line.** Rescues all three (every `1`, `11`
     appears somewhere earlier). Simplest rule, but the widest: it accepts almost any small number, weakening the
     check's whole purpose (a model that invents a `1` in a `k1` is rarely caught).
   - **(c) Printed_Numbers from the whole Pattern_Words.** As (b) but wider still; essentially only catches numbers
     that appear nowhere in the pattern.
   - **(d) Change the saved reading.** The request calls the Saved_Reading "a real reading"; editing it to print the
     carried numbers, or to write `Unclear:` where the model carried a count, would make (a)'s literal rule pass but
     contradicts "a real reading" and risks hiding the exact failure the product exists to surface (line 10).
   - **(e) Treat `k1`/`p1` (count 1) and other counts of 1 as always-exempt.** Rescues lines 5 and 10 (their only
     missing number is `1`) but not line 21's `11`, and carves a hole for invented 1s.

   The trade-off is between a mechanical, narrow check that marks three good Mossbank lines grey, and a wider or
   heuristic check that lets the readings pass at the cost of catching fewer invented numbers. The user's text asserts
   both "change no line on the four saved checks" and "a real reading", which cannot both hold under the literal rule;
   this needs the user's decision.

2. **Which numbers are Stitch_Numbers (note 2).** This design checks element counts, stated counts, the numbers of
   `Cast on`/`Pick up`/`Start with`/`Count`/`Set aside`, and the `n` of `to last N sts` / `to N sts before marker`; it
   leaves `Bind off the remaining N`, `Stitch pattern over N`, the cable `cNf`/`cNb` size and `xN` unchecked. Confirm.
   (The BPT reading relies on `c6b`/`c6f` sizes and `Stitch pattern over 8/15` being unchecked, since words.txt prints
   `k3, k3` not `6`, and no `8`/`15`.)

3. **The sixth exempt number (note 3).** Code cannot tell whether the pattern printed the N of `to last N sts`. This
   design exempts it only on a group that stretches and is followed by an ending (`groupTo`), and checks it on a plain
   `k to last N sts`. Confirm this split.

4. **What a Printed_Number is (note 4).** Every run of digits, so "Row 1" yields `1` and "12½" yields `12`. Fractions,
   number words ("twice") and numbers broken across a line break are not considered. Confirm.

5. **A replaced line on the page (note 5).** look.md does not say whether a replaced line's grey sentence is the
   Counter's "this part could not be read as rows to count" or a sentence of its own, nor whether its reading shows as
   the reader wrote it or as `Unclear:`. Requirement 3.6 says the page shows the reader's text; the grey sentence
   source is undecided.

6. **The `Sizes:` line in a Band (note 6).** Its Source puts it in a Band (Mossbank line 2, BPT line 24). look.md does
   not say whether it is drawn on slate.

7. **States look.md does not have (note 7).** No words for `{ refused: 'turnstile' }`, a failed `GET /api/state`, a
   network failure before the stream, or a Turnstile widget that fails to run. The "nothing in it reads as rows" state
   has no defined trigger (one choice: a complete reading in which no Reading_Line has a colour in any size). "The
   reading stopped at line 10 of 17" does not say whether 10 is the last Band read.

8. **How `GET /api/state` knows of No_Credit (note 8).** The ledger holds only ids, days, times and costs, so a
   No_Credit answer (booked at 0) leaves nothing that says counting is paused. The design needs a place to keep the
   paused flag (a second tiny table, a KV value, a Durable Object), or `paused` after No_Credit lasts only for that
   one answer and `GET /api/state` never reports it.

9. **"A pattern counts as found" (note 9).** The "Small patterns" words say "the first red line in the corrected
   piece"; `sets/README.md` counts the first red line in `original.txt` (as first published) with no red on the
   corrected lines of `corrected.txt`. "Corrected piece" vs "the piece as first published" — the words stay as the
   user wrote them; which piece is meant needs confirming.

10. **The results page's other words (note 10).** look.md asks for "a line on how they were read and frozen" under
    "Every pattern we tried" and does not give it. For "Patterns with no known error", whether a pattern with a red
    line is marked " · missed" or by other words.

11. **Head words (note 11).** No `<title>` or `<meta name="description">` text is given for any Page.

12. **"PATTERNS WE CHECKED" (note 12).** Whether the list on a Page includes the Saved_Check that Page itself shows.

13. **The site key in `npm run dev` (note 13).** The request puts the test secret in `.dev.vars`; it does not say how
    the built Pages receive the test site key instead of the live one (a build flag, an env var read by `build.ts`, a
    dev-only template).

14. **Set_Aside and the numbered pattern (note 14).** Whether the "numbered pattern" counted for the Set_Aside is the
    reader's own numbering from `src/reader/read.ts` (today's only one — assumed here), and whether "characters" are
    UTF-16 code units as JavaScript's `length` counts them (assumed here).
