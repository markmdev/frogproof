# Implementation Plan: site

## Overview

Six steps, in the user's order, each ending with `npm test` passing: setup and the Worker serving the built files;
the reader's usage, the gate, the ledger and the stream; the saved checks and the number check; the page for a saved
check; the paste box; the results page, the head and the missing page. TypeScript throughout, as the design writes
it. No task changes anything under `sets/`, `src/notation/` or `src/counter/`, no task deploys, no task sets a
secret, and no task runs anything against the live database.

The user has decided the eight questions of design.md's former "Open questions" (now its "Decided" list); each task
states the decision it follows.

## Tasks

- [x] 1. Setup, and the Worker serving the built files
  - [x] 1.1 Set up `package.json`, `.gitignore` and the type-check configs
    - Rename the package to `frogproof`; add only `wrangler`, `esbuild` and `@cloudflare/workers-types` to the dev
      dependencies
    - Add the scripts `build` (`node --import tsx site/build.ts`), `dev`
      (`TURNSTILE_SITE_KEY=1x00000000000000000000AA npm run build && wrangler d1 migrations apply frogproof --local && wrangler dev --ip 127.0.0.1`)
      and `deploy` (`npm run build && wrangler d1 migrations apply frogproof --remote && wrangler deploy`); keep
      `score`, `check` and `read`
    - Write `tsconfig.site.json` (`lib` with `DOM`, for `site/src/`) and `tsconfig.worker.json`
      (`@cloudflare/workers-types`, for `worker/`); make `test` run `tsc` on every config before `node --test`
    - Add `.dev.vars` to `.gitignore`. Write no `.dev.vars` and no value of `ANTHROPIC_API_KEY` or of the live
      `TURNSTILE_SECRET` in any file. Run neither `deploy`, `dev` nor `wrangler secret`
    - _Requirements: 10.4, 10.5, 10.6, 10.8, 10.9_
  - [x] 1.2 Write `wrangler.jsonc` and a minimal `worker/index.ts`
    - `wrangler.jsonc` as the design's Routing section writes it: Worker `frogproof`, custom domain `frogproof.dev`,
      `workers_dev: true`, assets from `./dist/` with binding `ASSETS`, `not_found_handling: "404-page"`,
      `html_handling: "auto-trailing-slash"`, `run_worker_first: ["/api/*"]`, D1 database `frogproof` (id
      `ce25c82b-a6c3-4dd4-a2e7-de0d86dd6344`, binding `LEDGER`, `migrations_dir: "migrations"`), no secret value
    - `worker/index.ts`: the design's `Env`; every address under `/api/` answered with `env.ASSETS.fetch` of
      `/404.html` and status 404 (the two routes come in task 2.14)
    - _Requirements: 5.1, 5.2, 10.7_
  - [x] 1.3 Write a minimal `site/build.ts` and `site/page.ts`
    - Write into `dist/` a placeholder page for `/`, for `/patterns/<name>/` of `bpt`, `love-letter` and `elf-hat`,
      for `/results/`, and `dist/404.html`; copy the woff2 files and the three OFL files of `site/fonts/`, and
      `icon.svg`, `touch-icon.png`, `frog.svg`, `frog-asleep.svg` and `share.png` from `docs/look/`
    - The Site_Key is `process.env.TURNSTILE_SITE_KEY` when set and non-empty, else the live key
      `0x4AAAAAAGUd6R2Jr9UgPm2-`, written into each page's `<body data-site-key="…">`
    - _Requirements: 5.1, 10.1, 10.2, 10.3_
  - [x] 1.4 Checkpoint: `npm test` passes
    - Ensure all tests pass, ask the user if questions arise.

- [x] 2. The reader's usage, the gate, the ledger and the stream
  - [x] 2.1 Write `src/pattern-lines.ts` and number the reader's lines with it
    - `patternLines(text)` and `numberedPattern(text)` as the design writes them; `src/reader/read.ts` calls
      `numberedPattern` in place of its private numbering, with the same text sent to the model
    - Add `src/pattern-lines.ts` to the `include` of `tsconfig.core.json`
    - It sits here rather than in task 3 because the Set_Aside of task 2.6 measures `numberedPattern`; tasks 3 to 5
      use it too
    - _Requirements: 7.3, 7.4, 4.3_
  - [ ]* 2.2 Write the property test for line numbering in `test/pattern-lines.property.test.ts`
    - **Property 6: Pattern lines number the same everywhere**
    - **Validates: Requirements 4.3, 4.12**
  - [x] 2.3 Make `readLines` in `src/reader/read.ts` return `{ complete, usage }`
    - `input` from `message_start.message.usage.input_tokens`, `output` from the `usage.output_tokens` of the last
      `message_delta`; no `usage` unless both were seen and are whole numbers
    - Lines, endings and scrubbed errors unchanged; `read()` and `npm run read` unchanged
    - _Requirements: 7.1, 7.2, 7.3, 7.4_
  - [x] 2.4 Test usage in `test/read.test.ts`
    - A recorded SSE stream that reports `message_start` and `message_delta` usage gives `{ input, output }`; one
      that does not report them gives no `usage`; the existing fake-`fetch` pattern, no network; existing tests
      unchanged
    - _Requirements: 11.7, 11.11_
  - [ ]* 2.5 Write the property test for usage in `test/read.property.test.ts`
    - **Property 11: Usage is the stream's own report**
    - **Validates: Requirements 7.1, 7.2, 7.3**
  - [x] 2.6 Write `migrations/0001_ledger.sql`, `worker/db.ts` and `worker/ledger.ts`
    - The `ledger` table with `id`, `day`, `started`, `booked`, `cost` and `no_credit` (0 or 1), and the index
      `ledger_day`, as the design's Data Models write them
    - `worker/db.ts`: the `Db` interface (`first`, `run`) and its D1 adapter
    - `worker/ledger.ts`: `DAY_LIMIT` (5,000,000), `TOTAL_LIMIT` (60,000,000), `NO_CREDIT_MS` (600,000); `setAside`
      in UTF-8 bytes of `instructions` and `numberedPattern(pattern)`; `realCost` rounded up; `ROOM`;
      `SET_ASIDE_SQL` (one conditional INSERT: both limits and no No_Credit_Pause), `BOOK_SQL`, `STATE_SQL` (with
      the 10-minute no-credit pause), `LEDGER_SQL`; pure `stateOf`; `stateNow(db, now)` with `opens` the ISO time
      of the next 00:00 UTC; the day as the UTC date at the Set_Aside
    - `ROOM = setAside('')`: the Set_Aside of an empty pattern (the instructions and the numbered empty pattern),
      the smallest a call can have, so the day doesn't close early
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 5.3, 5.4, 5.5_
  - [x] 2.7 Test the ledger in `test/ledger.test.ts` against `node:sqlite`
    - Run the migration's own SQL and the exported statements in memory: the Day_Limit and the Total_Limit at their
      boundaries, two Set_Asides where only one fits (exactly one row), booking the Real_Cost, the Set_Aside left
      when Usage is unknown, a No_Credit row booked at 0 with `no_credit` = 1
    - The states: `paused` during the Total_Pause, `paused` during the No_Credit_Pause, `open` once 10 minutes have
      passed, `day` while the Day_Limit leaves no room
    - The Set_Aside of a pattern whose UTF-8 bytes outnumber its JavaScript characters
    - _Requirements: 11.1, 11.2, 11.3, 11.11_
  - [ ]* 2.8 Write the property test for the ledger in `test/ledger.property.test.ts`
    - **Property 10: The Ledger agrees with a plain model and never passes a limit**
    - **Validates: Requirements 5.3, 5.4, 5.5, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8**
  - [x] 2.9 Write `worker/turnstile.ts` and `worker/gate.ts`
    - `verify(token, ip, secret, fetchFn)`: a form POST to siteverify with `secret`, `response` and `remoteip`
      (from `CF-Connecting-IP`), true only when `success` is `true`
    - `gate(body, ip, deps)`: a pattern string of 1 to 30,000 JavaScript characters, then Turnstile, then the
      Set_Aside; a body that is not JSON or has no string pattern is a length refusal; answers
      `{ refused: 'length' }`, `{ refused: 'turnstile' }` or `stateNow` of a refused Set_Aside; the key, the Token
      and the pattern in no answer, no log and no error
    - _Requirements: 5.6, 5.7, 5.8, 5.9, 5.12_
  - [x] 2.10 Test the gate's order in `test/gate.test.ts` with a fake `fetch`
    - A too-long pattern, a refused Token and a refused Set_Aside each mean no call to the model; a too-long pattern
      asks neither Turnstile nor the ledger; a refused Token asks no ledger
    - The 30,000 cap counts JavaScript characters: a pattern of 30,000 characters with multi-byte and astral
      characters passes the length check
    - _Requirements: 11.4, 11.3, 11.11_
  - [ ]* 2.11 Write the property test for the gate in `test/gate.property.test.ts`
    - **Property 9: The Gate stops at the first check that fails, and leaks nothing**
    - **Validates: Requirements 5.6, 5.7, 5.8, 5.9, 5.12**
  - [x] 2.12 Write `worker/stream.ts`
    - `readResponse` as the design writes it: await the first line before answering; No_Credit before any line books
      0 with `no_credit` = 1 and answers `{ state: 'paused' }`; another error before any line answers a Read_Stream of
      `{ end: 'stopped' }` only and keeps the Set_Aside; then `{ line }` per line, the booking (Real_Cost, or the
      Set_Aside when Usage is unknown), then `{ end: 'complete' | 'cut' }`; a later error writes `{ end: 'stopped' }`;
      a cancelled body cancels Anthropic's stream and keeps the Set_Aside
    - `content-type: application/x-ndjson`, `cache-control: no-store`; `readLines` and the booking injected, so it
      runs without network
    - `isNoCredit`: a `ReaderError` before the first event with status 400 or 402 whose message contains "credit
      balance is too low", ignoring case
    - _Requirements: 5.10, 5.11, 5.12, 6.5, 6.6, 6.7, 4.15_
  - [x] 2.13 Test the stream in `test/stream.test.ts` over a fake `readLines`
    - The lines, and each of the endings `complete`, `cut` and `stopped`; No_Credit before any line booked at 0 and
      answered `{ state: 'paused' }`, using a recorded answer of exactly the shape measured on the team's empty key:
      status 400, error type `invalid_request_error`, message "Your credit balance is too low to access the Anthropic
      API. Please go to Plans & Billing to upgrade or purchase credits."
    - _Requirements: 11.5, 11.11_
  - [x] 2.14 Wire `GET /api/state` and `POST /api/read` into `worker/index.ts`
    - `/api/state` answers `stateNow`; `/api/read` runs the gate, then `readResponse`; either route asked with
      another method, and any other `/api/` address, stays the missing page with status 404; no `console` call
    - _Requirements: 5.2, 5.3, 5.4, 5.5, 5.6, 5.9, 5.10, 5.11, 5.12, 4.15_
  - [x] 2.15 Add the script `npm run ledger` to `package.json`
    - One `wrangler d1 execute frogproof --remote --command` with `LEDGER_SQL`, printing today's spend and the
      total in micro-dollars. No task runs it
    - _Requirements: 6.9_
  - [x] 2.16 Checkpoint: `npm test` passes
    - Ensure all tests pass, ask the user if questions arise.

- [x] 3. The saved checks and the number check
  - [x] 3.1 Write `src/number-check/` with `numberCheck(reading, words): Checked[]`
    - `digitRuns`, `ownPrinted`, `earlierPrinted`, `stitchNumbers` (a walk of the AST of `parseLine`, imported
      read-only from `src/notation`, into `stated` and `worked` as the design's table writes them), `accepts`
      (Stated_Numbers against the line's own Source lines, Worked_Numbers against lines 1 to the end of its
      Source), and `replacement`
    - Exempt_Numbers are never collected, so never checked; one `Checked` per non-blank trimmed line, split as
      `check()` splits; a line with no Source and any Stitch_Number is replaced
    - Lines numbered with `patternLines` from `src/pattern-lines.ts`; no platform API; add `src/number-check` to the
      `include` of `tsconfig.core.json`
    - The replacement keeps a `Sizes … only:` prefix when the line has one
    - _Requirements: 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.11_
  - [x] 3.2 Add the code `number-not-printed` to `src/messages.ts`
    - No values; its words are look.md's grey sentence for a line with a number the pattern doesn't print, written
      like the module's other messages
    - _Requirements: 3.8, 3.9_
  - [x] 3.3 Test the number check in `test/number-check.test.ts`
    - Invented lines: lines it accepts, lines it replaces with `Unclear:` and the same Source, a Stated_Number printed
      only on an earlier Pattern_Line (replaced), a Worked_Number printed only on an earlier Pattern_Line (accepted),
      and one line for each kind of Exempt_Number left unchecked
    - The four Saved_Readings of `site/checks/` (`mossbank`, `bpt`, `love-letter`, `elf-hat`): no Reading_Line
      replaced
    - _Requirements: 11.8, 11.9, 11.11, 3.10_
  - [ ]* 3.4 Write the property test for the line shape in `test/number-check.property.test.ts`
    - **Property 1: The Number_Check gives one line per Reading_Line, unchanged or replaced**
    - **Validates: Requirements 3.1, 3.5, 3.7**
  - [ ]* 3.5 Write the property test for the two tiers in `test/number-check.property.test.ts`
    - **Property 2: Two tiers decide acceptance**
    - **Validates: Requirements 3.2, 3.3, 3.4**
  - [ ]* 3.6 Write the property test for exempt numbers in `test/number-check.property.test.ts`
    - **Property 3: Exempt numbers never change the verdict**
    - **Validates: Requirements 3.6**
  - [x] 3.7 Write `site/saved-checks.ts`
    - Read `site/checks/<name>/` for `mossbank`, `bpt`, `love-letter`, `elf-hat` in that order as
      `{ name, words, reading, info }`; parse `check.json` into the design's Check_File type and fail on a missing
      field
    - _Requirements: 2.1, 2.6, 2.7, 2.9_
  - [x] 3.8 Test each saved check's reds against its notes in `test/saved-checks.test.ts`
    - For each of the four, after `numberCheck` and `check()`: every Reading_Line red in at least one size has a
      Source covering a Note_Entry's line, and every Note_Entry's line is covered by the Source of such a line
    - _Requirements: 11.10, 11.11, 2.8_
  - [x] 3.9 Checkpoint: `npm test` passes
    - Ensure all tests pass, ask the user if questions arise.

- [x] 4. The page for a saved check
  - [x] 4.1 Write `site/src/words.ts`
    - The page's own words from look.md: the headline in its three forms, the counts line, the no-red line
      "Nothing to frog: no row to rip back.", the sentence leads ("Size 4X:", "Sizes S and M:", "Every size:"), the
      title lines, the column heads (with "…SIZE BY SIZE" when the sizes are numbered); not result codes, so not in
      `src/messages.ts`
    - _Requirements: 1.8, 2.13_
  - [x] 4.2 Write `site/src/bands.ts`
    - `bands(checked, lineCount)`: Bands 1 to `lineCount` in order; an entry goes to its Source's first line, an
      unsourced entry to the Band of the next sourced entry (the last sourced entry's Band when none follows, Band 1
      when there is none); reading order kept inside a Band
    - _Requirements: 2.2, 2.3_
  - [ ]* 4.3 Write the property test for bands in `test/bands.property.test.ts`
    - **Property 4: Every Reading_Line sits in exactly one Band**
    - **Validates: Requirements 2.2, 2.3**
  - [x] 4.4 Write `site/src/check-view.ts`
    - `drawView(root, view)` for look.md's "The page, top to bottom" items 2 to 4, and its pure parts: `sizeNames`
      (the Check_File's `sizes`, or 1, 2, 3), `lineCounts`, `foundRows`, `chipFor`, `sentences` (each Counter reason
      through `message()`, and `number-not-printed` for a Replaced_Line), `marks`
    - The title line with `by`, `edition` and the link to `page`; slips, boxes and chips with the Check_File's words
      only; the `Sizes:` line as a quiet reading line in dim with no cells and no sentence; a Replaced_Line's reading
      shown as written, grey; the no-red headline and the no-red line in place of the found list; each Band's
      accessible name with its sentence; numbers exactly as printed or counted
    - `view.reading` carries the Band being read, for task 5
    - _Requirements: 1.7, 1.8, 2.2, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 2.12, 2.13, 3.8_
  - [ ]* 4.5 Write the property test for the counts line in `test/check-view.property.test.ts`
    - **Property 5: The counts line partitions the coloured lines**
    - **Validates: Requirements 2.13, 4.10**
  - [x] 4.6 Write the Home_Page and Pattern_Page HTML in `site/page.ts`, and `site/style.css`
    - Top, title, sticky column heads, the Bands' place, the "Your own pattern" band with the Frog awake on its seam
      (`alt=""`) and the paste box's place, "PATTERNS WE CHECKED" with all four in listing order, each `title`, `by`
      and `found`, linked, the one on screen unlinked in chalk-soft, and the foot
    - `style.css`: look.md's colours, type, seam, cells, laptop and phone layouts, motion,
      `prefers-reduced-motion`, the 2px thread focus outline, `@font-face` rules pointing at `/fonts/*.woff2` only
    - _Requirements: 1.1, 1.2, 1.4, 1.5, 1.6, 1.7, 1.9, 2.10, 2.11, 9.5_
  - [x] 4.7 Write `site/src/main.ts` and extend `site/build.ts`
    - Bundle `site/src/main.ts` with esbuild into `dist/app.js` (`format: 'esm'`, minified); copy `site/style.css`;
      write `dist/checks/<name>.json` from `site/saved-checks.ts`; write `/` from `mossbank` and
      `/patterns/<name>/` from the other three through `site/page.ts`
    - `main.ts` fetches its page's JSON, runs `numberCheck`, then `check()`, then `drawView`, with no model call and
      nothing moving on load
    - _Requirements: 1.1, 1.2, 2.1, 3.1, 10.1_
  - [x] 4.8 Checkpoint: `npm test` passes
    - Ensure all tests pass, ask the user if questions arise.

- [ ] 5. The paste box
  - [ ] 5.1 Write `site/src/paste-box.ts` and its words in `site/src/words.ts`
    - The design's `BoxState`, `boxState` and `endState`; each state's button and words exactly as look.md's
      paste-box table writes them
    - On load `GET /api/state`: `open` as empty or ready, `day` with HH:MM from `opens` in the visitor's own time,
      `paused` as the no-time-to-start-again state; a failed call or another answer is the can't-be-reached state,
      its button disabled until the page is opened again
    - The count line of Pattern_Lines (`patternLines`) and of characters (`length`) out of 30,000, the over state and
      its mark; the Frog asleep (`frog-asleep.svg`) in both paused states and awake otherwise
    - Turnstile rendered once with `execution: "execute"`, then `reset` and `execute` for a fresh Token on each press;
      the `error-callback`, a script that never loads or no Token is the robot state
    - `{ refused: 'length' }` shows the over-30,000 state
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.13_
  - [ ]* 5.2 Write the property test for the ending in `test/paste-box.property.test.ts`
    - **Property 8: The ending decides the box**
    - **Validates: Requirements 4.7, 4.10, 4.11, 4.12**
  - [ ] 5.3 Write `site/src/read-stream.ts`
    - `splitItems` for newline-delimited JSON across chunk borders; `POST /api/read` with `{ pattern, token }`
    - Answers that are not a stream: `refused: 'turnstile'` is the robot state, `refused: 'length'` the over-30,000
      state, a state is its Box_State, anything else or a broken connection is can't-be-reached; the saved check stays
      and only the box state changes
    - As soon as the answer starts its stream, "Your pattern" in place of the saved check with every Pattern_Line at
      once, the page scrolled to its title, the top button's second wording; on each line, `numberCheck` and `check()`
      over every line so far and the Bands filled as look.md's "While a pasted pattern is read" says
    - On `complete`, `endState`: the counted view with its headline, or "Not a stitch in that"; on `cut`, `stopped` or
      a stream broken after a line, the stopped-partway state with the last Band that received a line and the number
      of Pattern_Lines; on `cut` or `stopped` before any line, the can't-be-reached state
    - After "Not a stitch in that", a stopped reading or an ending before any line, the pasted view stays as it is
      and the box state says what happened; it goes when the visitor counts again or opens a saved check
    - The pattern and the reading in page variables only: no storage, cookie or address change
    - _Requirements: 3.1, 4.6, 4.7, 4.8, 4.9, 4.10, 4.11, 4.12, 4.13, 4.14_
  - [ ]* 5.4 Write the property test for the stream's round trip in `test/read-stream.property.test.ts`
    - **Property 7: The Read_Stream survives any chunking**
    - **Validates: Requirements 4.9, 5.10**
  - [ ] 5.5 Wire the paste box into `site/src/main.ts` and `site/page.ts`
    - The paste box in the "Your own pattern" band; Turnstile's script
      `https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit`, the only outside address; the
      Site_Key from `data-site-key`; the top button scrolls to the paste box
    - _Requirements: 4.5, 9.6, 10.2, 10.3_
  - [ ] 5.6 Checkpoint: `npm test` passes
    - Ensure all tests pass, ask the user if questions arise.

- [ ] 6. The results page, the head and the missing page
  - [x] 6.1 Write `src/score/sets.ts` and share it with `npm run score`
    - Move the reading and scoring of `sets/small`, `sets/garments` and `sets/clean` out of `src/cli/score.ts` into
      `scoreSets`, each `PatternScore` with `title` and `source`; `parseExpected` reads `source`; `src/cli/score.ts`
      becomes `formatScore(scoreSets('sets'))` and prints what it printed before; the existing tests keep passing
    - _Requirements: 8.1, 8.8, 8.12_
  - [x] 6.2 Write the results page: `dist/results.json`, `site/src/results.ts` and its HTML in `site/page.ts`
    - The build writes `dist/results.json` from `scoreSets`, sets in the order small, garments, clean
    - The title words of 8.2, the three sets' names and words of 8.3 to 8.6 in `site/src/words.ts`; "of T found" and
      "N of T with a false red" in good while 0 and bad above; every pattern by its title, linked to its source, a
      miss in bad with " · missed", a clean pattern with a red in bad with " · false red"; no fresh set's part; no
      number typed in
    - No "Your own pattern" band: no paste box, no list, no Frog; the top button links to `/#count-it`
    - _Requirements: 1.3, 1.9, 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 8.9, 8.10, 8.11, 8.12, 10.1_
  - [x] 6.3 Write the missing page in `site/page.ts` and `dist/404.html`
    - look.md's "The page that isn't there": same top and foot, "PAGE NOT FOUND", "This page got frogged.", the line
      under it, "THE COUNT SAYS", "Nothing to count here", the quiet button "See a checked pattern" linking to `/`,
      the Frog awake on its title band's seam; written once at `dist/404.html`
    - No "Your own pattern" band: no paste box and no list; the Frog only on its title band's seam; the top button
      links to `/#count-it`
    - _Requirements: 1.4, 1.5, 1.9, 5.2, 10.1_
  - [x] 6.4 Add the head to every page in `site/page.ts`
    - `<title>` and `<meta name="description">` from look.md's "Words" (a Pattern_Page's title from its Check_File's
      `title`); `og:title`, `og:description`, `og:image`, `og:url`, `twitter:card` (`summary_large_image`) and
      `twitter:image` with `https://frogproof.dev/share.png`; `<link rel="icon" href="/icon.svg" type="image/svg+xml">`
      and `<link rel="apple-touch-icon" href="/touch-icon.png">`; nothing loaded from outside but Turnstile's script
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.6_
  - [ ] 6.5 Checkpoint: `npm test` passes
    - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tests are required only where Requirement 11 asks: usage, the ledger and its states, the Set_Aside's bytes and the
  30,000 cap, the gate's order, the stream, the number check and the saved checks. The missing page is checked by a
  person on `npm run dev` (Requirement 11.6). The property tests for Properties 1 to 11 go beyond Requirement 11 and
  are marked `*`, each next to its code.
- The optional `*` property tests are skipped in this build.
- Each property test is tagged `Feature: site, Property {n}: {title}` and runs at least 100 iterations.
- `npm test` makes no network call and needs no secret (Requirement 11.11).
- `src/pattern-lines.ts` is written in task 2.1, not task 3, because the Set_Aside of task 2.6 measures
  `numberedPattern`.
- The eight questions once open in design.md are decided and listed in its "Decided" section; each task states the
  decision it follows.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "1.3"] },
    { "id": 2, "tasks": ["1.4"] },
    { "id": 3, "tasks": ["2.1"] },
    { "id": 4, "tasks": ["2.2", "2.3", "2.6"] },
    { "id": 5, "tasks": ["2.4", "2.5", "2.7", "2.8", "2.9", "2.12"] },
    { "id": 6, "tasks": ["2.10", "2.11", "2.13", "2.14", "2.15"] },
    { "id": 7, "tasks": ["2.16"] },
    { "id": 8, "tasks": ["3.1", "3.2", "3.7"] },
    { "id": 9, "tasks": ["3.3", "3.4", "3.8"] },
    { "id": 10, "tasks": ["3.5"] },
    { "id": 11, "tasks": ["3.6"] },
    { "id": 12, "tasks": ["3.9"] },
    { "id": 13, "tasks": ["4.1", "4.2"] },
    { "id": 14, "tasks": ["4.3", "4.4"] },
    { "id": 15, "tasks": ["4.5", "4.6"] },
    { "id": 16, "tasks": ["4.7"] },
    { "id": 17, "tasks": ["4.8"] },
    { "id": 18, "tasks": ["5.1"] },
    { "id": 19, "tasks": ["5.2", "5.3"] },
    { "id": 20, "tasks": ["5.4", "5.5"] },
    { "id": 21, "tasks": ["5.6"] },
    { "id": 22, "tasks": ["6.1"] },
    { "id": 23, "tasks": ["6.2"] },
    { "id": 24, "tasks": ["6.3"] },
    { "id": 25, "tasks": ["6.4"] },
    { "id": 26, "tasks": ["6.5"] }
  ]
}
```
