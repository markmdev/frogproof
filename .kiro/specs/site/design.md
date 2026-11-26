# Design Document

## Overview

Frogproof's live page at https://frogproof.dev. Three kinds of page: the Home_Page `/` (the saved check `mossbank`),
a Pattern_Page `/patterns/<name>/` for `bpt`, `love-letter` and `elf-hat`, and the Results_Page `/results/`; and one
Missing_Page for every other address. One Cloudflare Worker serves the Built_Files and two routes, `GET /api/state`
and `POST /api/read`. The browser counts every reading with the same `check()` from `src/counter` that the tests run.

The new code, in order of risk:

1. **The Number_Check** (`src/number-check/`): a pure step before the Counter. It checks each Reading_Line's
   Stitch_Numbers against the digit runs of the Pattern_Words in two tiers (Stated_Numbers against the line's own
   Source lines, Worked_Numbers against every line from line 1 to the end of its Source), and hands the Counter an
   `Unclear:` line in place of a line it does not accept.
2. **The Worker and the Ledger** (`worker/`, `migrations/`): the Gate (length, Turnstile, set-aside), the Read_Stream,
   and a D1 table that sets aside each call's worst cost and books its real cost within the Day_Limit and the
   Total_Limit, with a `no_credit` mark that pauses counting for 10 minutes.
3. **The site** (`site/`): the build that writes the Pages, the Missing_Page, the bundle, the fonts and pictures,
   the saved checks and the results as JSON; and the browser code that draws a Check_View and runs the Paste_Box.

Shared code that changes:

- `src/reader/read.ts`: `readLines` returns `usage` (Requirement 7); the line numbering moves into
  `src/pattern-lines.ts` so the Number_Check, the Paste_Box, the Set_Aside and the reader number lines the same way.
- `src/messages.ts`: one new code, `number-not-printed` (Requirement 3.9).
- `src/score/`: the reading of `sets/` moves out of `src/cli/score.ts` into `src/score/sets.ts`, so the build and
  `npm run score` run the same code; `Expected` gains `source` (Requirement 8.1, 8.8).

Nothing changes under `sets/`, `src/notation/` or `src/counter/`.

### What look.md governs

Every visual rule and every word of the page's own is in `.kiro/steering/look.md`. This document names the section
and does not copy its words. Where they differ, look.md holds.

| Concern | look.md section |
|---|---|
| Colours, type | "Colours", "Type" |
| The page's bands top to bottom, the top button, the foot | "The page, top to bottom" |
| A band, a quiet band, the seam | "A band" |
| Cells per size, the bar for every size the same | "Cells" |
| Sentences, including the grey sentence of a Replaced_Line | "Sentences under the cells" |
| Marks in the pattern's words | "Marks in the pattern's words" |
| Headline, counts line, found list, the no-red line | "The headline and the found list" |
| Slips, boxes, chips | "Corrections, on saved checks" |
| Streaming a pasted pattern | "While a pasted pattern is read" |
| The paste box, its count line and every Box_State's button and words | "The paste box" |
| The Frog, awake and asleep, where it sits | "The frog" |
| The Missing_Page | "The page that isn't there" |
| Phone layout | "The phone" |
| Results page layout | "The results page" |
| Motion | "Motion" |
| Knitters' words, the `Sizes:` line, "PATTERNS WE CHECKED", page titles, the description, size names | "Words" |
| Share picture, icon | "The share picture and the icon" |
| Access | "For everyone" |
| Rights | "Rights" |

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    page[Built page HTML + CSS]
    bc[Browser_Code site/src]
    nc[Number_Check]
    counter[check from src/counter]
    msg[src/messages.ts]
    page --> bc
    bc --> nc --> counter
    bc --> msg
  end
  subgraph Cloudflare
    assets[Static assets dist/ with 404-page]
    worker[Worker worker/index.ts]
    d1[(D1 frogproof: ledger)]
  end
  subgraph External
    ts[Turnstile siteverify]
    an[Anthropic Messages API]
  end
  bc -- pages, JSON, fonts --> assets
  bc -- GET /api/state, POST /api/read --> worker
  worker --> d1
  worker --> ts
  worker -- readLines --> an
```

Three code worlds share the core:

- **The core**: `src/notation`, `src/counter` (both unchanged), `src/number-check`, `src/pattern-lines.ts`,
  `src/messages.ts`. No platform API. `tsconfig.core.json` gains `src/number-check` and `src/pattern-lines.ts` in its
  `include`, so `npm test` type-checks them with `"types": []` and `lib: ES2023`, the same guard the Counter has
  (Requirement 3.11).
- **The browser** (`site/src/`): the core plus the DOM. Type-checked by a new `tsconfig.site.json` (`lib` with
  `DOM`). It imports nothing from `src/reader`, so the reader's instructions are not in the bundle.
- **The Worker** (`worker/`): `readLines` from `src/reader/read.ts`, `instructions` from
  `src/reader/instructions.ts`, `src/pattern-lines.ts`, and the Workers runtime (D1, the assets binding, `fetch`).
  Type-checked by a new `tsconfig.worker.json` with `@cloudflare/workers-types`. The Worker never counts.

The `test` script in `package.json` runs `tsc` on each of these configs before `node --test`.

### Routing

`wrangler.jsonc` (Requirement 10.7):

```jsonc
{
  "name": "frogproof",
  "main": "worker/index.ts",
  "compatibility_date": "<the date of the first deploy>",
  "routes": [{ "pattern": "frogproof.dev", "custom_domain": true }],
  "workers_dev": true,
  "assets": {
    "directory": "./dist/",
    "binding": "ASSETS",
    "not_found_handling": "404-page",
    "html_handling": "auto-trailing-slash",
    "run_worker_first": ["/api/*"]
  },
  "d1_databases": [
    { "binding": "LEDGER", "database_name": "frogproof", "database_id": "ce25c82b-a6c3-4dd4-a2e7-de0d86dd6344",
      "migrations_dir": "migrations" }
  ]
}
```

- Every address outside `/api/*` is answered by the assets layer without running the Worker: `/` is
  `dist/index.html`, `/patterns/bpt/` is `dist/patterns/bpt/index.html`, `/results/` is `dist/results/index.html`.
- **The Missing_Page (Requirement 5.2).** With `not_found_handling: "404-page"`, a request that matches no file is
  answered with the nearest `404.html` and status 404. The build writes the Missing_Page once, at `dist/404.html`,
  so it is the nearest for every path. `run_worker_first: ["/api/*"]` keeps that behaviour for every other path
  while the Worker owns `/api/*`
  ([Static Site Generation and custom 404 pages](https://developers.cloudflare.com/workers/static-assets/routing/static-site-generation/)).
  The alternative, `run_worker_first: true` with the Worker building the 404 itself, costs a Worker call for every
  font and page on the free plan's daily allowance and adds code; the 404-page setting needs none.
- Inside the Worker, `GET /api/state` and `POST /api/read` are the two routes. Any other address under `/api/`,
  and either route asked with another method, is answered with `env.ASSETS.fetch` of `/404.html` and status 404, so
  it too is the Missing_Page.

Content was rephrased for compliance with licensing restrictions.

## Components and Interfaces

### Pattern lines: `src/pattern-lines.ts`

```ts
export function patternLines(text: string): string[];
export function numberedPattern(text: string): string;
```

- `patternLines` is the numbering `read.ts` uses today: split on `\r?\n`, drop the one empty line a final newline
  leaves, `[]` for `''`. Pattern_Line N is `patternLines(text)[N - 1]`.
- `numberedPattern` is `patternLines(text).map((line, i) => `${i + 1}| ${line}`).join('\n')`, the user message
  `read.ts` sends. `read.ts` calls it in place of its private `numberLines`, so the Set_Aside measures exactly the text
  the model is sent (Requirement 7.3: behaviour unchanged).

### The Number_Check: `src/number-check/`

```ts
export type Checked = { text: string; written: string; source?: Source; replaced: boolean };
export function numberCheck(reading: string, words: string): Checked[];
```

- `reading` is a Saved_Reading or the pasted reading so far; `words` is the Pattern_Words.
- It returns one `Checked` per Reading_Line, splitting `reading` exactly as `check()` does (split on `\n`, trim, drop
  blank lines), so entry *i* lines up with `check(...).lines[i]`.
- `written` is the line as the reader wrote it. `text` is what the Counter gets: `written` when accepted, the
  replacement when not. `replaced` says which.
- The caller runs `check(checked.map((c) => c.text).join('\n'))`.

Internals, each a small pure function:

- `digitRuns(text): Set<number>`: every match of `/[0-9]+/g` as a whole number (Glossary, Digit_Run). "12½" gives
  12, "Row 1" gives 1, "twice" gives none.
- `ownPrinted(lines, source)`: the digit runs of Pattern_Lines `from` to `to ?? from`.
- `earlierPrinted(lines, source)`: the digit runs of Pattern_Lines 1 to `to ?? from`.
  A Reading_Line with no Source has both sets empty, so any Stitch_Number it writes is not accepted.
- `stitchNumbers(line: Line): { stated: number[]; worked: number[] }`: walks the AST that `parseLine` from
  `src/notation` gives (imported, not changed). From each `PerSize` it takes every number and skips `-`.

| Tier | What it collects |
|---|---|
| `stated` | the `stated` count of `Row`, `Rows`, `NextRow`, `NextRowX`, `RepeatLastLines`, `PickUp`, `StartWith`; the `n` of `Count` and `CountEachSide` |
| `worked` | the `n` of `stitch` (`k`, `p`, `sl`) and `bound` (`bo`, `co`, `hold`) elements, inside groups too; the `n` of a `last` stop on a `stretch`; the `n` of a `last` stop on a `groupTo` that is the last element of its body; the `before` of a `marker` stop; the `n` of `CastOn`, `SetAside`, `BindOffRemaining`; each part of a `sum` Start of `PickUp` and `StartWith` |

  Not collected, so never checked (Requirement 3.6, the Glossary's Exempt_Number): `times` of a `group` and of
  `NextRowX`; `lines` and `more` of `RepeatLastLines`; the row and round numbers of `Row`, `Rows` and a `rowRef`
  body; `Sizes.n`; `only` entries; `StitchPattern.n` and `.plus`; `cable.n` (the 6 of `c6b`); op names (`k2tog`,
  `sk2p`, `m1`), which carry no number in the AST; the `n` of a `last` stop on a `groupTo` followed by more elements
  in the same body (the sixth number of `src/reader/instructions.ts`); and the words of `Note`, `WorkEven`, `Chart`,
  `Unclear` and `NotNotation`, which the AST keeps as text.
- `accepts(line, lines)`: every `stated` number is in `ownPrinted`, and every `worked` number is in `earlierPrinted`
  (Requirement 3.2 to 3.4).
- `replacement(line, lines, written)`: the Source prefix as written, the `Size … only:` prefix if the line has one,
  then `Unclear: ` and the Pattern_Lines of the Source joined by one space (Requirement 3.5). A line with no Source
  becomes `Unclear:` with no words. The Counter reads `Unclear:` as grey and carries its doubt to later lines, as for
  any line it cannot read (`docs/notation.md`).

The hand check of the four Saved_Readings found every line accepted under these two tiers, so no Saved_Reading
changes (Requirement 3.10). `test/number-check.test.ts` holds that as a test (Requirement 11.9).

### Messages: `src/messages.ts`

One new case in `words`: `number-not-printed`, with no values, whose words are look.md's grey sentence for a line
with a number the pattern doesn't print, written like the module's other messages (lower-case start, no full stop).
The site's sentence builder capitalises and ends every message the same way, and adds the size lead.

**How the code reaches the page without touching the Counter.** The Counter sees a Replaced_Line as an ordinary
`Unclear:` line and gives each worked size `colour: 'grey'` with reason `unclear`. The site joins entry *i* of
`numberCheck` to line *i* of the Result: when `replaced` is true it shows `written` as the reading (Requirement 3.8)
and, for each worked size, takes the message from `message('number-not-printed', {})` in place of the reason the
Counter gave. Colour, cells and doubt stay the Counter's. The code lives in `src/messages.ts` with every other
plain-words message, not in `src/counter/reasons.ts`, because the Counter never produces it.

The page's other words (headlines, the counts line, Box_State words, the results page's set words, titles) are look.md's
and the requirements' fixed strings. They are not result codes and live in `site/src/words.ts`, so `src/messages.ts`
stays the Counter's and the Number_Check's.

### Bands: `site/src/bands.ts`

```ts
export type Band = { line: number; entries: number[] };
export function bands(checked: Checked[], lineCount: number): Band[];
```

- One Band per Pattern_Line, 1 to `lineCount`, in order (Requirement 2.2).
- Entry *i* goes to the Band of its Band_Line: `source.from` when it has a Source; otherwise the Band_Line of the next
  entry that has one (Requirement 2.3). An entry with no sourced entry after it goes to the Band of the last sourced
  entry before it, or to Band 1 when there is none.
- Entries in one Band keep reading order (look.md, "A band").
- A Band whose entries have no colour and no starting count in any size is a quiet band. The `Sizes:` line is shown
  in its Band as a quiet reading line, dim, with no cells and no sentence (Requirement 2.4; look.md, "Words").

### The Check_View: `site/src/check-view.ts`

```ts
export type View = {
  title: string; under: Under; sizeNames: string[];
  words: string[]; checked: Checked[]; result: Result; notes: Notes;
  reading?: { at: number };
};
export function drawView(root: HTMLElement, view: View): void;
```

`drawView` draws look.md's items 2 to 4 of "The page, top to bottom" from plain data. Its pure parts are separate
functions so they can be tested without a DOM:

- `sizeNames(info, n)`: the Check_File's `sizes`, or `1…n` when empty (Requirement 1.8).
- `lineCounts(result)`: how many Reading_Lines add up, can't be followed and don't add up, by look.md's rule in "The
  headline and the found list". A line with any red size doesn't add up; any grey and no red, can't be followed; the
  rest of the lines with a colour add up.
- `foundRows(checked, result)`: one row per Reading_Line red in at least one size, with its Band_Line.
- `chipFor(row, notes)`: the Note_Entry whose line lies within the row's Source, `from` to `to ?? from`
  (Requirement 2.8). The chip, slip and box words come only from the Check_File (Requirement 2.9).
- `sentences(line, checked, names)`: groups sizes with the same message and builds look.md's sentences, using
  `message()` from `src/messages.ts` for each Counter reason, and `number-not-printed` for a Replaced_Line.
- `marks(words, line, result)`: where look.md's "Marks in the pattern's words" puts a mark.

No red in a counted view: the no-red headline and, where the found list would be, the no-red line (Requirement 2.13).

### Saved checks: `site/saved-checks.ts` and the page

- `site/saved-checks.ts` (Node, used by the build and the tests) reads `site/checks/<name>/` for the four names in
  their listing order `mossbank`, `bpt`, `love-letter`, `elf-hat` and returns `{ name, words, reading, info }`.
- The build writes each as `dist/checks/<name>.json`. A Page's script fetches its own JSON, runs
  `numberCheck(reading, words)`, then `check()`, then `drawView`. No model call (Requirement 2.1). Nothing moves when
  the page opens (look.md, "Motion").
- **"PATTERNS WE CHECKED"** (Requirement 2.10, 2.11) is written into each page's HTML by the build: all four, in
  listing order, each as its `title` and under it `by` and `found`, linked to its Page; the Page's own entry is not a
  link and its name is in chalk-soft.
- The title line of a saved check: `by`, `edition`, and a link "the pattern's own page" to `page` (Requirement 2.5).

### The Paste_Box: `site/src/paste-box.ts`

```ts
export type BoxState =
  | { kind: 'empty' } | { kind: 'ready' } | { kind: 'over' }
  | { kind: 'day'; opens: string } | { kind: 'paused' }
  | { kind: 'robot' } | { kind: 'unreachable' }
  | { kind: 'nothing' } | { kind: 'dropped'; at: number; of: number };
export function boxState(text: string, server: ServerState | null, last: BoxState): BoxState;
export function endState(end: End, result: Result, lastBand: number | null, lineCount: number): BoxState | 'counted';
```

Each `kind` is one row of look.md's paste-box table, with its button and words as the table writes them
(Requirement 4.2). `site/src/words.ts` holds those words.

- **On load** (Requirement 4.1): `GET /api/state`. `open` shows `empty` or `ready` from the text; `day` shows the
  paused-for-the-day state, its HH:MM being `opens` formatted with the visitor's own clock
  (`toLocaleTimeString` with `hour: '2-digit', minute: '2-digit'`); `paused` shows the no-time-to-start-again state.
  A failed call, or an answer that is none of these, shows `unreachable` (Requirement 4.7).
- **The count line** (Requirement 4.3): `patternLines(text).length` lines, `text.length` characters out of 30,000,
  over 30,000 marked as look.md says. Over 30,000 is `over`.
- **The Frog** (Requirement 4.4): `frog-asleep.svg` while the state is `day` or `paused`, `frog.svg` otherwise,
  `alt=""`, placed as look.md's "The frog" says.
- **The button** (Requirement 4.5): renders the Turnstile widget once with `execution: "execute"`, then for each
  press calls `turnstile.reset` and `turnstile.execute` and waits for the callback's token, so each reading gets a
  fresh Token (a token is valid for 300 seconds and can be validated once;
  [Turnstile client-side rendering](https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/)).
  The widget is set to invisible in Cloudflare and shows no box. The `error-callback`, a script that never loads,
  or no token is `robot` (Requirement 4.6). Then `POST /api/read` with `{ pattern, token }`.
  Content was rephrased for compliance with licensing restrictions.

### The streaming and counting loop: `site/src/read-stream.ts`

```ts
export type StreamItem =
  | { line: string } | { end: 'complete' | 'cut' | 'stopped' }
  | { refused: 'length' | 'turnstile' } | { state: 'day'; opens: string } | { state: 'paused' };
export function splitItems(buffer: string, chunk: string): { items: StreamItem[]; rest: string };
```

`splitItems` takes newline-delimited JSON across chunk borders. The browser:

1. Answers with no `line` first: `refused: 'turnstile'` is `robot`; a state is that Box_State (Requirement 4.13);
   `refused: 'length'` is Open question 3; anything else, or a broken connection, is `unreachable`.
2. On the first `line`: draws the Check_View titled "Your pattern" in place of the saved check, every Pattern_Line at
   once, and scrolls to its title (Requirement 4.8). The top button changes to look.md's second wording.
3. On each `line`: adds it to the lines so far, runs `numberCheck` and `check()` on all of them, and redraws as
   look.md's "While a pasted pattern is read" says (Requirement 4.9). The Band being read is the Band of the last
   line's Band_Line; the headline is "Reading line X of Y" with the same X and Y as below. A pasted piece is at most
   30,000 characters, so counting it again on each line is cheap and keeps both steps stateless.
4. On `end: 'complete'`: `endState` gives the counted view when some Reading_Line has a colour in some size
   (Requirement 4.10), otherwise `nothing` (Requirement 4.11).
5. On `end: 'cut'` or `'stopped'`, or a stream that breaks after its first line and before an end: `dropped`, with
   `at` = the Pattern_Line of the last Band that received a Reading_Line and `of` = `patternLines(pattern).length`
   (Requirement 4.12).
6. The pattern and the reading live in variables of the page's script only: no `localStorage`, `sessionStorage`,
   IndexedDB, cookie or address change (Requirement 4.14).

### The Worker: `worker/`

```ts
export interface Env { ANTHROPIC_API_KEY: string; TURNSTILE_SECRET: string; LEDGER: D1Database; ASSETS: Fetcher }
export default { fetch(request: Request, env: Env): Promise<Response> };
```

Small modules, each testable in Node with no running Worker:

- `worker/index.ts`: the routes and the Missing_Page for other `/api/` addresses (see Routing).
- `worker/gate.ts`: `gate(body, ip, deps)`, the three checks in order. `deps` carries `verify`, the ledger functions
  and `now`, so tests drive it with a fake `fetch` and an in-memory database (Requirement 11.4).
- `worker/turnstile.ts`: `verify(token, ip, secret, fetchFn)`: a form POST to
  `https://challenges.cloudflare.com/turnstile/v0/siteverify` with `secret`, `response` and `remoteip`; true only
  when the answer's `success` is `true` ([Validate the token](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/)).
- `worker/ledger.ts`: the limits, `setAside`, `realCost`, the SQL and the state query (Data Models).
- `worker/stream.ts`: turns `readLines` into the Read_Stream and books the call.
- `worker/db.ts`: the small `Db` interface the ledger uses (`first`, `run`) and its D1 adapter. The tests give the
  same interface over `node:sqlite`.

#### `POST /api/read` (Requirement 5.6 to 5.11)

```
read(request, env):
  body = JSON of the request, or {}                               a body that is not JSON has no pattern
  if typeof pattern is not a string or pattern.length < 1 or > 30000:
                                                 answer { refused: 'length' }      no Turnstile, ledger or model
  if not verify(token, CF-Connecting-IP, TURNSTILE_SECRET):
                                                 answer { refused: 'turnstile' }   no ledger or model
  id = setAsideRow(db, setAside(pattern), now)
  if id is none:                                 answer stateNow(db, now)          'day' or 'paused', no model
  return readResponse(env, pattern, id)
```

`readResponse` (in `worker/stream.ts`):

```
  lines = readLines(pattern, { apiKey: ANTHROPIC_API_KEY })
  first = await lines.next()                                  before any byte is answered
    throws No_Credit  -> book(id, 0, no_credit = 1); answer { state: 'paused' }     (5.11, 6.7)
    throws otherwise  -> answer a Read_Stream of { end: 'stopped' } only; the row keeps its Set_Aside
  otherwise answer a streamed body:
    write { line } for first and every later line as it arrives
    when the generator returns { complete, usage }:
      book(id, usage ? realCost(usage) : setAside, no_credit = 0)
      write { end: complete ? 'complete' : 'cut' }
    when it throws:     write { end: 'stopped' }; the row keeps its Set_Aside   (6.6)
    when the visitor leaves: the body is cancelled, the generator's finally cancels the Anthropic stream,
                        and the row keeps its Set_Aside   (6.6)
```

Booking before the `end` line means the booking is done while the request is still open, so no `waitUntil` is
needed. The answer is `content-type: application/x-ndjson`, `cache-control: no-store`.

**Recognising No_Credit** is `isNoCredit(error)`: a `ReaderError` thrown before the stream's first event whose
message, as `read.ts` builds it from Anthropic's `error.message`, says the credit balance is too low. What Anthropic
documents about this answer is in Open question 2.

**Nothing kept** (Requirement 4.15, 5.12): the Worker has no `console` call; no answer carries the key, the Token or the
pattern; `read.ts` already scrubs the key from its errors and the Worker writes no error text into any answer.

#### `GET /api/state` (Requirement 5.3 to 5.5)

`stateNow(db, now)` runs the state query once and answers, in this order: `{ state: 'paused' }` during the Total_Pause
or the No_Credit_Pause; `{ state: 'day', opens }` when today's sum leaves no room for one Set_Aside, `opens` being the
ISO time of the next 00:00 UTC; otherwise `{ state: 'open' }`. Which Set_Aside "one Set_Aside" means here, with no
pattern yet, is Open question 1; the design uses `ROOM`, a constant in `worker/ledger.ts`.

### The reader reports usage: `src/reader/read.ts` (Requirement 7)

```ts
export type Usage = { input: number; output: number };
export async function* readLines(text: string, options: ReadOptions):
  AsyncGenerator<string, { complete: boolean; usage?: Usage }, undefined>;
```

- `input` is `message_start.message.usage.input_tokens`; `output` is the `usage.output_tokens` of the last
  `message_delta` (Anthropic reports output tokens cumulatively in `message_delta`;
  [Streaming messages](https://platform.claude.com/docs/en/build-with-claude/streaming)). Content was rephrased for
  compliance with licensing restrictions.
- `usage` is returned only when both were seen and are whole numbers (Requirement 7.2).
- The lines, the endings and the errors are unchanged (Requirement 7.3). `read()` and `npm run read` are untouched
  except that both now number lines through `numberedPattern` (Requirement 7.4).

### The results page: `src/score/sets.ts` and the build (Requirement 8)

- `src/score/sets.ts` holds what `src/cli/score.ts` does today: read `sets/small`, `sets/garments`, `sets/clean`,
  check each reading, and return `PatternScore[]`, each now with `title` and `source`. `src/cli/score.ts` becomes
  `formatScore(scoreSets('sets'))`, and its output does not change.
- `parseExpected` also reads `source` (a non-empty string; every `expected.json` in `sets/` has one).
- The build writes `dist/results.json`: for each set in the order small, garments, clean, its patterns in
  `formatScore`'s order with `title`, `source` and `hit` or `red`. The Results_Page script draws look.md's "The
  results page" from it, with the set names and words of Requirement 8.2 to 8.6, " · missed" for a miss and
  " · false red" for a red line in the clean set (Requirement 8.9, 8.10). T is the set's own number of patterns. No
  number is typed in (Requirement 8.12). The fresh set's part of the title is left out (Requirement 8.11).

### The build: `site/build.ts`

`npm run build` runs `node --import tsx site/build.ts`. It writes into `dist/` (Requirement 10.1):

| File | From |
|---|---|
| `index.html`, `patterns/<name>/index.html`, `results/index.html`, `404.html` | `site/page.ts`: one function per kind of page, returning HTML text from plain data |
| `app.js` | esbuild bundle of `site/src/main.ts`, `format: 'esm'`, minified |
| `style.css` | `site/style.css` |
| `fonts/*.woff2` and the three OFL files | `site/fonts/` |
| `icon.svg`, `frog.svg`, `frog-asleep.svg`, `share.png` | `docs/look/` |
| `checks/<name>.json` | `site/saved-checks.ts` |
| `results.json` | `src/score/sets.ts` |

- **Site_Key** (Requirement 10.2, 10.3): `process.env.TURNSTILE_SITE_KEY` when set and non-empty, else the live key
  `0x4AAAAAAGUd6R2Jr9UgPm2-`, written into each page's `<body data-site-key="…">`.
- **Head** (Requirement 9): `<title>` and `<meta name="description">` from look.md's "Words", a Pattern_Page's title
  taking its Check_File's `title`; `og:title`, `og:description`, `og:image`, `og:url`, `twitter:card`
  (`summary_large_image`) and `twitter:image`, the pictures at `https://frogproof.dev/share.png`;
  `<link rel="icon" href="/icon.svg" type="image/svg+xml">` and `<link rel="apple-touch-icon" href="/icon.svg">`.
- **Fonts and outside addresses** (Requirement 9.5, 9.6): `@font-face` rules in `style.css` point at `/fonts/*.woff2`.
  The only outside address on any page is Turnstile's script,
  `https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit`.
- **The Missing_Page**: look.md's "The page that isn't there", its quiet button linking to `/`. look.md names the
  Mossbank pictures `gallery-*` and says the frog is "not on the gallery", so the gallery is the Home_Page.

### Commands and settings (Requirement 10)

- `npm run dev`: `TURNSTILE_SITE_KEY=1x00000000000000000000AA npm run build && wrangler d1 migrations apply frogproof --local && wrangler dev --ip 127.0.0.1`.
  `wrangler dev` reads `.dev.vars`, which the person creates with `TURNSTILE_SECRET=1x0000000000000000000000000000000AA`
  and their own `ANTHROPIC_API_KEY`; `.dev.vars` is added to `.gitignore` (Requirement 10.4, 10.5).
- `npm run deploy`: `npm run build && wrangler d1 migrations apply frogproof --remote && wrangler deploy`
  (Requirement 10.6). No task runs it.
- `npm run ledger`: one `wrangler d1 execute frogproof --remote --command` with the spend query of Data Models
  (Requirement 6.9).
- `package.json`: name `frogproof`; dev dependencies gain only `wrangler`, `esbuild`, `@cloudflare/workers-types`
  (Requirement 10.8). No file holds a value of `ANTHROPIC_API_KEY` or the live `TURNSTILE_SECRET` (Requirement 10.9).

### File layout

```
src/pattern-lines.ts          patternLines, numberedPattern (core)
src/number-check/             numberCheck and its parts (core)
src/messages.ts               + number-not-printed
src/reader/read.ts            + usage; numbering from src/pattern-lines.ts
src/score/sets.ts             reads sets/ and scores it, for npm run score and the build
worker/index.ts               routes
worker/gate.ts                length, Turnstile, set-aside
worker/turnstile.ts           siteverify
worker/ledger.ts              limits, setAside, realCost, SQL
worker/stream.ts              the Read_Stream and the booking
worker/db.ts                  the Db interface and its D1 adapter
migrations/0001_ledger.sql    the ledger table
site/build.ts                 npm run build
site/page.ts                  the HTML of each kind of page
site/saved-checks.ts          reads site/checks/
site/style.css                the page's styles
site/src/main.ts              the bundle's entry: which page, which data
site/src/bands.ts             bands()
site/src/check-view.ts        drawView and its pure parts
site/src/paste-box.ts         Box_States, the Turnstile button
site/src/read-stream.ts       splitItems and the counting loop
site/src/results.ts           the results page from results.json
site/src/words.ts             the page's own words
tsconfig.site.json            DOM types for site/
tsconfig.worker.json          Workers types for worker/
wrangler.jsonc                the Worker's settings
```

## Data Models

### The Ledger (Requirement 6)

`migrations/0001_ledger.sql`:

```sql
CREATE TABLE ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  day TEXT NOT NULL,
  started INTEGER NOT NULL,
  booked INTEGER,
  cost INTEGER NOT NULL,
  no_credit INTEGER NOT NULL DEFAULT 0 CHECK (no_credit IN (0, 1))
);
CREATE INDEX ledger_day ON ledger (day);
```

- `day` is the UTC date `YYYY-MM-DD` at the Set_Aside (Requirement 6.4); `started` and `booked` are epoch
  milliseconds; `cost` is whole micro-dollars. The table holds nothing else (Requirement 6.1).
- `cost` is the Set_Aside on insert and the Real_Cost, or 0 for No_Credit, once booked. A row whose call ends with no
  Usage is never booked and keeps its Set_Aside (Requirement 6.6).

Constants and arithmetic in `worker/ledger.ts`, exported so the tests use the same values:

```ts
export const DAY_LIMIT = 5_000_000;
export const TOTAL_LIMIT = 60_000_000;
export const NO_CREDIT_MS = 600_000;
const bytes = (text: string): number => new TextEncoder().encode(text).length;
export const setAside = (pattern: string): number =>
  (bytes(instructions) + bytes(numberedPattern(pattern))) * 4 + 32_000 * 20;
export const realCost = ({ input, output }: Usage): number => Math.ceil(input * 4 + output * 20);
export const ROOM = setAside('x');
```

- `setAside` counts UTF-8 bytes, so "ñ" counts 2 and "🧶" 4, while the 30,000 cap counts `pattern.length`, where "🧶"
  is 2 (Requirement 5.6, 11.3).
- The Set_Aside takes each input byte as one token at most. Real_Cost then stays within the Set_Aside, which keeps the
  limits after booking; the tests generate Usage within that bound.
- `ROOM` is the proposal of Open question 1.

`SET_ASIDE_SQL`, one statement (Requirement 6.2):

```sql
INSERT INTO ledger (day, started, cost, no_credit)
SELECT ?1, ?2, ?3, 0
WHERE COALESCE((SELECT SUM(cost) FROM ledger WHERE day = ?1), 0) + ?3 <= ?4
  AND COALESCE((SELECT SUM(cost) FROM ledger), 0) + ?3 <= ?5
  AND NOT EXISTS (
    SELECT 1 FROM (SELECT no_credit, booked FROM ledger ORDER BY id DESC LIMIT 1)
    WHERE no_credit = 1 AND booked > ?2 - ?6)
RETURNING id;
-- ?1 day, ?2 now, ?3 set-aside, ?4 DAY_LIMIT, ?5 TOTAL_LIMIT, ?6 NO_CREDIT_MS
```

- A returned id is a Set_Aside accepted; no row is refused.
- The third condition keeps the model uncalled during the No_Credit_Pause, in the same statement, and lets the next
  call through once it has ended (Requirement 6.8). Requirement 6.2 says the row is inserted only if both limits
  allow it; a third "only if" keeps that true.
- **Two at once** (Requirement 6.3): D1 runs a database's queries one at a time, so the sums a second INSERT reads
  include the row the first inserted, and when only one fits exactly one is inserted
  ([D1: query a database](https://developers.cloudflare.com/d1/best-practices/query-d1/); content rephrased for
  compliance with licensing restrictions). `node:sqlite` in the tests is serial in the same way.

`BOOK_SQL`: `UPDATE ledger SET cost = ?2, booked = ?3, no_credit = ?4 WHERE id = ?1;` (Requirement 6.5, 6.7).

`STATE_SQL`, one query for `GET /api/state` and for a refused Set_Aside:

```sql
SELECT
  COALESCE((SELECT SUM(cost) FROM ledger WHERE day = ?1), 0) AS today,
  COALESCE((SELECT SUM(cost) FROM ledger), 0) AS total,
  (SELECT no_credit = 1 AND booked > ?2 - ?3 FROM ledger ORDER BY id DESC LIMIT 1) AS no_credit_pause;
-- ?1 day, ?2 now, ?3 NO_CREDIT_MS
```

`stateOf({ today, total, noCreditPause }, now)` is pure: `paused` when `total + ROOM > TOTAL_LIMIT` or
`noCreditPause`; `day` when `today + ROOM > DAY_LIMIT`; else `open`.

`LEDGER_SQL` for `npm run ledger`: `SELECT COALESCE(SUM(CASE WHEN day = date('now') THEN cost END), 0) AS today,
COALESCE(SUM(cost), 0) AS total FROM ledger;`. SQLite's `date('now')` is the UTC date, matching `day`.

### Check_File (`site/checks/<name>/check.json`)

`title`, `by`, `edition`, `page`, `sizes` (names; empty for one size), `found`, and `notes`, keyed by a Words_File line
number, each holding a `slip` or a `box` (`label`, `words`) and a `chip` (`words`, `red`). The four files are as the
repository holds them; the build parses them into this type and fails on a missing field.

### Built JSON

- `dist/checks/<name>.json`: `{ name, words, reading, info }`, `info` being the Check_File.
- `dist/results.json`: `{ sets: [{ set: 'small' | 'garments' | 'clean', patterns: [{ title, source, hit } |
  { title, source, red }] }] }`.

### The Read_Stream

One JSON object per line, `\n` after each: `{ "line": string }`, then one of `{ "end": "complete" }`,
`{ "end": "cut" }`, `{ "end": "stopped" }`. A Gate refusal or a state is a single JSON object answered instead
(`{ "refused": "length" }`, `{ "refused": "turnstile" }`, `{ "state": "day", "opens": string }`,
`{ "state": "paused" }`).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

These cover the pure logic: the Number_Check, the bands, the counts, the stream's encoding, the endings, the Gate,
the Ledger's SQL and the reader's Usage. The DOM, the layout, the fixed words and the live services are covered by
example and smoke tests (Testing Strategy). After the prework, overlapping criteria were merged: the line shape of
3.1, 3.5 and 3.7 is one property; the two tiers of 3.2 to 3.4 are one model; the limits, the state and the
No_Credit_Pause of 5.3 to 5.5 and 6.2 to 6.8 are one model over sequences; the stream items of 4.9 and 5.10 are one
round trip.

### Property 1: The Number_Check gives one line per Reading_Line, unchanged or replaced

For any reading text and any Pattern_Words, `numberCheck` returns one entry per non-blank trimmed line of the reading,
in order, so entry *i* lines up with line *i* of `check()` on the entries' texts; an accepted entry's `text` equals its
`written` exactly; and a replaced entry's `text` parses as `Unclear`, carries the same Source and `only` prefix as
`written`, and its words are the Pattern_Lines of that Source joined by one space.

**Validates: Requirements 3.1, 3.5, 3.7**

### Property 2: Two tiers decide acceptance

For any Reading_Line generated from the notation's AST and printed with `printLine`, and any Pattern_Words, the
Number_Check accepts the line exactly when every Stated_Number it writes is a Digit_Run of its own Source lines and
every Worked_Number it writes is a Digit_Run of Pattern_Lines 1 to the last line of its Source, as a reference built
directly from `/[0-9]+/g` decides. In particular a Stated_Number printed only on an earlier line is replaced and a
Worked_Number printed only on an earlier line is accepted.

**Validates: Requirements 3.2, 3.3, 3.4**

### Property 3: Exempt numbers never change the verdict

For any Reading_Line and any Pattern_Words, replacing any one Exempt_Number in the line (a number of times, a row or
round number, `Sizes: N`, an `only` position, the N or M of `Repeat the last N lines M more times`, the sixth number,
the N or M of `Stitch pattern over`, the size of a cable, a number inside `Note:`, `Work even:`, `Chart:` or
`Unclear:` words) by any other whole number leaves the Number_Check's verdict on that line unchanged.

**Validates: Requirements 3.6**

### Property 4: Every Reading_Line sits in exactly one Band

For any list of checked entries with or without Sources and any line count at least as large as every Source,
`bands` returns Bands 1 to the line count in order; each entry is in exactly one Band; entries in a Band keep reading
order; a sourced entry is in the Band of its Source's first line; and an unsourced entry is in the Band of the next
sourced entry after it.

**Validates: Requirements 2.2, 2.3**

### Property 5: The counts line partitions the coloured lines

For any Result, `lineCounts` gives "add up", "can't follow" and "don't add up" counts that sum to the number of lines
with a colour in some size; "don't add up" counts the lines with a red size; and the view's headline is the no-red one
exactly when that count is 0.

**Validates: Requirements 2.13, 4.10**

### Property 6: Pattern lines number the same everywhere

For any text, `numberedPattern(text)` has `patternLines(text).length` lines, line N being `N| ` followed by Pattern_Line
N, and removing the prefixes and joining with `\n` gives back the text without its one final newline.

**Validates: Requirements 4.3, 4.12**

### Property 7: The Read_Stream survives any chunking

For any list of Reading_Lines (any text, including quotes, backslashes, `\r` and non-Latin characters) and any
ending, the bytes `worker/stream.ts` writes for a fake `readLines` that yields those lines and ends that way, cut into
chunks at any byte positions, give back through `splitItems` the same lines in order followed by the matching `end`.

**Validates: Requirements 4.9, 5.10**

### Property 8: The ending decides the box

For any Result, any ending and any last Band, `endState` gives the counted view when the ending is `complete` and some
line has a colour in some size; `nothing` when it is `complete` and no line has one; and `dropped` with `at` the last
Band that received a Reading_Line and `of` the pasted pattern's number of Pattern_Lines when it is `cut` or `stopped`.

**Validates: Requirements 4.10, 4.11, 4.12**

### Property 9: The Gate stops at the first check that fails, and leaks nothing

For any request body (patterns of 0, 1, 30,000 and 30,001 JavaScript characters and lengths between, with astral and
multi-byte characters, a missing or non-string pattern), any Token, any Turnstile verdict and any ledger verdict:
siteverify is asked only when the length passes; the ledger only when Turnstile accepts; the model only when the
Set_Aside is accepted; the answer is the refusal or the state of the first failing check; and no answer body contains
the key, the Token or the pattern.

**Validates: Requirements 5.6, 5.7, 5.8, 5.9, 5.12**

### Property 10: The Ledger agrees with a plain model and never passes a limit

For any sequence of operations at any times across UTC days (a Set_Aside of any size, booking a Real_Cost no larger
than its Set_Aside, leaving a row unbooked, booking a No_Credit row, asking the state), run with the migration's SQL
and `SET_ASIDE_SQL`, `BOOK_SQL` and `STATE_SQL` on `node:sqlite`: each Set_Aside is accepted exactly when an
in-memory model accepts it (today's sum and the total sum leave room, and the newest row is not a No_Credit row booked
less than 10 minutes ago); each state answer equals the model's; and after every operation today's sum is at most the
Day_Limit and the total at most the Total_Limit.

**Validates: Requirements 5.3, 5.4, 5.5, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8**

### Property 11: Usage is the stream's own report

For any Anthropic event stream with text deltas, with or without `usage.input_tokens` in `message_start`, and with
zero or more `message_delta` events carrying `usage.output_tokens`, `readLines` yields the same lines as before and
returns `usage` equal to `{ input, output of the last message_delta }` when both were reported, and no `usage`
otherwise.

**Validates: Requirements 7.1, 7.2, 7.3**

## Error Handling

| What happens | Where | What the visitor sees |
|---|---|---|
| Pattern of 0 or over 30,000 characters, or no string | Gate (a) | `{ refused: 'length' }`; the browser's handling is Open question 3 |
| Turnstile refuses, the widget fails, or no Token | Gate (b), Paste_Box | look.md's state for the person check |
| The Ledger refuses | Gate (c) | `{ state: 'day', opens }` or `{ state: 'paused' }`, its Box_State, the Frog asleep |
| No_Credit before any line | `readResponse` | row booked at 0 with `no_credit` = 1; `{ state: 'paused' }` |
| Any other Anthropic error before any line | `readResponse` | a Read_Stream of `{ end: 'stopped' }` only; the row keeps its Set_Aside; see Open question 5 |
| The stream breaks after lines | `readResponse` | `{ end: 'stopped' }`; the row keeps its Set_Aside unless Usage is known |
| The reading reaches the token limit | `readResponse` | `{ end: 'cut' }`; booked at Real_Cost |
| The visitor leaves | `readResponse` | the body is cancelled, Anthropic's stream is cancelled, the row keeps its Set_Aside |
| `GET /api/state` fails, or the POST fails before any line | Browser | look.md's can't-be-reached state, button disabled until the page is opened again |
| The stream breaks in the browser after a line | Browser | look.md's stopped-partway state with X of Y |
| A saved check's JSON fails to load | Browser | the bands of that check stay unread; no state of the box changes. A build that cannot read a saved check fails, so this happens only if the file is missing on the server |
| Unknown address | assets layer, Worker for `/api/*` | the Missing_Page with status 404 |

No error text from the Worker reaches an answer, and the Worker writes no log, so the key, the Token and the pattern
cannot leak through either.

## Testing Strategy

`node --test` on TypeScript through `tsx`, `fast-check` for properties (`tech.md`). `npm test` type-checks the four
configs, then runs every test with no network and no secret (Requirement 11.11): every outside edge is an injected
`fetch` or an in-memory `node:sqlite` database. One test file per module, named after it (`structure.md`).

Property-based tests:

- Each property above is one `fast-check` test with at least 100 runs (`{ numRuns: 100 }` or more), tagged with a
  comment `Feature: site, Property {n}: {title}`.
- Generators: Reading_Lines from arbitrary notation ASTs printed with `printLine` (the notation's printer, so every
  generated line parses), Pattern_Words built from the line's numbers placed on chosen lines, arbitrary Results built
  from the Counter's own types, event streams for the reader, operation sequences with times for the Ledger.

| File | Covers |
|---|---|
| `test/pattern-lines.property.test.ts` | Property 6 |
| `test/number-check.property.test.ts` | Properties 1, 2, 3 |
| `test/number-check.test.ts` | an accepted line, a replaced line, a Stated_Number printed only earlier (replaced), a Worked_Number printed only earlier (accepted), one example of each Exempt_Number, a line with no Source, and the four Saved_Readings unchanged (Requirement 11.8, 11.9) |
| `test/messages.test.ts` | `number-not-printed` (Requirement 3.9) |
| `test/bands.property.test.ts` | Property 4 |
| `test/check-view.test.ts`, `test/check-view.property.test.ts` | Property 5; chips, slips, boxes from the Check_File; size names; the `Sizes:` line quiet; a Replaced_Line's reading and sentence |
| `test/saved-checks.test.ts` | for each Saved_Check after the Number_Check and the Counter: every red Reading_Line's Source covers a Note_Entry's line, and every Note_Entry's line is covered by a red Reading_Line's Source (Requirement 11.10) |
| `test/read-stream.property.test.ts` | Property 7 |
| `test/paste-box.test.ts`, `test/paste-box.property.test.ts` | Property 8; each Box_State's button and words from look.md's table; the Frog asleep only when paused; `day`'s HH:MM in a given time zone |
| `test/gate.property.test.ts`, `test/gate.test.ts` | Property 9; a too-long pattern, a refused Token and a refused Set_Aside each with no call to the model (Requirement 11.4) |
| `test/stream.test.ts` | the Read_Stream's lines and each ending, No_Credit booked at 0 and answered `paused` (Requirement 11.5) |
| `test/ledger.property.test.ts`, `test/ledger.test.ts` | Property 10; the Day_Limit and Total_Limit at their boundaries, two Set_Asides where only one fits, booking the Real_Cost, the Set_Aside left when Usage is unknown, a No_Credit row; the states `paused` (total), `paused` (No_Credit), `open` 10 minutes after, `day`; the Set_Aside of a pattern with multi-byte characters and the 30,000 cap in JavaScript characters (Requirement 11.1 to 11.3) |
| `test/worker.test.ts` | `/api/nope` and a wrong method answered 404 with the Missing_Page through a fake `ASSETS`; `wrangler.jsonc` has `not_found_handling: "404-page"` and `run_worker_first: ["/api/*"]` (Requirement 11.6) |
| `test/page.test.ts` | the built HTML of each kind of page: titles, description, Open Graph and X tags, icon links, no outside address but Turnstile's, the Frog only in the own-pattern band and the Missing_Page, "PATTERNS WE CHECKED" in order with the own entry unlinked, `404.html` is the Missing_Page, the Site_Key from the environment or the live key |
| `test/read.test.ts` | Property 11 in `test/read.property.test.ts`; a recorded stream's Usage and one without it (Requirement 11.7); the existing tests unchanged |
| `test/score.test.ts`, `test/cli.test.ts` | `parseExpected` reads `source`; `npm run score` prints what it printed before |

Not tested in `npm test`: the layout and motion in a real browser, Turnstile and Anthropic themselves, D1 in
Cloudflare, `npm run ledger`, `npm run dev` and `npm run deploy`. A person tries them with `npm run dev`.

## Open questions

Settled since the last draft and removed: the two tiers of the Number_Check and the Mossbank conflict (the hand check
found every line of the four Saved_Readings accepted, so no reading changes); which numbers are checked; the sixth
exempt number; what a Printed_Number is; a Replaced_Line on the page; the `Sizes:` line; the Box_States' words and
triggers; where the No_Credit pause is kept; the results page's words and " · false red"; titles and description;
"PATTERNS WE CHECKED"; the site key in `npm run dev`; the Set_Aside's bytes and numbering. Also settled from the
repository: the Missing_Page's "See a checked pattern" goes to `/`, because look.md names the Mossbank pictures
`gallery-*` and says the Frog is not "on the gallery", so the gallery is the Home_Page.

Still open:

1. **Which Set_Aside `GET /api/state` measures when there is no pattern yet** (Requirement 5.4, 5.5, and the
   Total_Pause). *Proposal:* `ROOM = setAside('x')`, the smallest Set_Aside a call can have. `open` then means some
   pattern can still be counted, and a larger paste that no longer fits is refused by the Gate with the state
   (Requirement 4.13). The other choice, the largest Set_Aside of a 30,000-character pattern, would close the day
   early by up to about a fifth of the Day_Limit while small patterns still fit.

2. **How No_Credit is recognised.** Anthropic documents a 402 `billing_error` for billing or payment problems, and a
   400 `invalid_request_error` when an organisation or workspace spend limit is reached; it documents error codes in
   `error.details.error_code` and lists none for a low credit balance
   ([Claude API errors](https://platform.claude.com/docs/en/api/errors)). The words "Your credit balance is too low to
   access the Anthropic API" are not on that page; they are reported by users as the `message` of a 400
   ([anthropic-sdk-typescript #618](https://github.com/anthropics/anthropic-sdk-typescript/issues/618)), and Anthropic's
   page advises against matching messages in code. *Proposal:* No_Credit is an error before the first event whose
   status is 400 or 402 and whose message contains "credit balance is too low", ignoring case, as the requirements'
   definition says, with a recorded answer of that shape in the tests. A 402 with other words, or a spend-limit 400,
   would then end as `stopped`. Content was rephrased for compliance with licensing restrictions.

3. **How the browser shows `{ "refused": "length" }`.** look.md's table has no row for it, and the browser never
   sends an empty pattern or one over 30,000 characters, so it arrives only if the two disagree. *Proposal:* show the
   over-30,000 state when the text is over 30,000 characters and the empty state otherwise.

4. **The "Your own pattern" band on the Results_Page and the Missing_Page.** Requirement 1.9 puts the Frog on the seam
   of the "Your own pattern" band "of every Page", and Requirement 2.10 and look.md's "Words" list "PATTERNS WE CHECKED"
   (which sits in that band) on every page; look.md's "The frog" says the Frog is not on the results page, and "The
   results page" and "The page that isn't there" each list only "same top and foot" and their own bands. The top
   button "scrolls to the paste box", which those two pages may not have. *Proposal:* the Results_Page and the
   Missing_Page have no "Your own pattern" band, so no paste box, no Frog there (the Missing_Page keeps its Frog on its
   title band) and no list; their top button links to `/#count-it`. That reads "every Page" in 1.9 and 2.10 as the
   Home_Page and the Pattern_Pages.

5. **An Anthropic error before any line, other than No_Credit.** The Worker answers a Read_Stream that is only
   `{ "end": "stopped" }`. Requirement 4.12 makes that "I dropped a stitch at line X of Y" with no Band that received a
   line, so X has no value; Requirement 4.7 covers failures "before its first Reading_Line" but lists only answers that
   are not Requirement 5's. *Proposal:* the browser shows the can't-be-reached state when the stream ends `cut` or
   `stopped` before any line.

6. **When the pasted view replaces the saved check, and what stays after "Not a stitch in that" or a stopped
   reading.** Requirement 4.8 says when the pattern is sent; a refusal or a state then comes back with nothing to
   show, and look.md's "Nothing was kept" suggests the half-read view goes. *Proposal:* the pasted view replaces the
   saved check on the first Reading_Line, not on sending; on `nothing` and `dropped` the saved check comes back and only
   the box shows the state.

7. **A Replaced_Line inside an `only` part.** Requirement 3.5 says the replacement keeps "the same Source" and does not
   mention a `Size … only:` prefix. Dropping it would make every size grey, including sizes that do not work that row,
   and carry the doubt into them. *Proposal, used in this design:* keep the `only` prefix too.

8. **The touch icon.** Requirement 9.4 and look.md make `icon.svg` the touch icon; iOS's home-screen icon does not use
   an SVG `apple-touch-icon`, so the link will be ignored there. A PNG would need a picture made by a person (the
   allowed packages cannot draw one) and is not asked for. Left as written.
