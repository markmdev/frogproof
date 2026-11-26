# Implementation Plan: site

## Overview

Six steps, in the user's order, each ending with `npm test` passing: setup and the Worker serving the built files;
the reader's usage, the ledger, the gate and the stream; the saved checks and the number check; the page for a saved
check; the paste box; the results page and the head. TypeScript throughout, as the design writes it. No task changes
anything under `sets/`, `src/notation/` or `src/counter/`, no task deploys, and no task sets a secret.

Where a task depends on one of design.md's Open questions, it says so by the question's number. The question stays
open until the user answers it, and the task waits on that answer for the part that depends on it.

## Tasks

- [ ] 1. Setup, and the Worker serving the built files
  - [ ] 1.1 Set up `package.json`, `.gitignore` and `.dev.vars`
    - Rename the package to `frogproof`; add only `wrangler`, `esbuild` and `@cloudflare/workers-types` to the dev
      dependencies
    - Add the scripts `build` (`site/build.ts`), `dev` (`wrangler dev` on 127.0.0.1 with a local database) and
      `deploy` (build, apply the migrations to the live database, deploy); keep `test`, `score`, `check`, `read`
    - Add `.dev.vars` to `.gitignore`; write `.dev.vars` holding only Turnstile's published test secret
      `1x0000000000000000000000000000000AA`. Write no value of `ANTHROPIC_API_KEY` or of the live `TURNSTILE_SECRET`
      in any file
    - Run neither `deploy` nor `wrangler secret`
    - _Requirements: 10.2, 10.3, 10.4, 10.7, 10.8_
  - [ ] 1.2 Write `wrangler.jsonc` and a minimal `worker/index.ts`
    - Worker `frogproof`, custom domain `frogproof.dev`, workers.dev kept on, assets from `dist/` with
      `run_worker_first` for `/api/*`, D1 database `frogproof` (id `ce25c82b-a6c3-4dd4-a2e7-de0d86dd6344`, binding
      `LEDGER`), no secret value
    - `worker/index.ts`: the `Env` type of the design; every path goes to `env.ASSETS.fetch`, which answers 404 for
      a path that is none of the Built_Files
    - _Requirements: 1.9, 5.1, 10.5, 10.8_
  - [ ] 1.3 Write a minimal `site/build.ts`
    - Write into `dist/` one placeholder page for `/`, for `/patterns/<name>/` of `bpt`, `love-letter`, `elf-hat`,
      and for `/results/`, plus the fonts of `site/fonts/` and `docs/look/icon.svg`
    - The built pages carry the live Turnstile site key `0x4AAAAAAGUd6R2Jr9UgPm2-`; how `npm run dev` gives them the
      test site key `1x00000000000000000000AA` waits on Open question 13
    - _Requirements: 10.1, 10.6_
  - [ ] 1.4 Checkpoint: `npm test` passes
    - Ensure all tests pass, ask the user if questions arise.

- [ ] 2. The reader's usage, the ledger, the gate and the stream
  - [ ] 2.1 Make `readLines` in `src/reader/read.ts` return `{ complete, usage }`
    - Input tokens from `message_start.message.usage`, output tokens from the last `message_delta.usage`; no `usage`
      when either was not seen
    - Lines, endings and scrubbed errors unchanged; the non-streaming `read` and `npm run read` unchanged
    - _Requirements: 7.1, 7.2, 7.3, 7.4_
  - [ ] 2.2 Test usage in `test/read.test.ts`
    - A recorded SSE stream that reports `message_start` and `message_delta` usage gives `{ input, output }`; one
      that omits them gives no `usage`; the existing fake-`fetch` pattern, no network
    - _Requirements: 11.4, 11.8_
  - [ ] 2.3 Write `migrations/0001_ledger.sql` and `worker/ledger.ts`
    - The `ledger` table and its `day` index as the design writes them: ids, UTC days, times, costs in whole
      micro-dollars, nothing else
    - Exported constants `DAY_LIMIT` (5,000,000) and `TOTAL_LIMIT` (60,000,000), `SET_ASIDE_SQL` (the one conditional
      INSERT) and `BOOK_SQL`; pure functions `setAside(pattern)` and `realCost(usage)`; the day as the UTC date at
      set-aside time
    - What `setAside` counts as the numbered pattern's characters waits on Open question 14 (the design assumes the
      reader's own numbering and UTF-16 code units)
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7_
  - [ ] 2.4 Test the ledger in `test/ledger.test.ts` against `node:sqlite`
    - Run the migration's own SQL and the exported statements in memory: the Day_Limit boundary, the Total_Limit
      boundary, two set-asides where only one fits (exactly one row), booking the Real_Cost, the Set_Aside left when
      Usage is unknown
    - _Requirements: 11.1, 6.2, 6.3, 6.4, 6.5, 6.6_
  - [ ]* 2.5 Write the property test for the ledger's limits in `test/ledger.property.test.ts`
    - **Property 5: The ledger never exceeds its limits**
    - **Validates: Requirements 6.2, 6.3, 6.4**
  - [ ]* 2.6 Write the property test for booked cost in `test/ledger.property.test.ts`
    - **Property 6: A booked row never exceeds what was set aside**
    - **Validates: Requirements 6.5, 6.6**
  - [ ] 2.7 Write `worker/turnstile.ts` and `worker/gate.ts`
    - `verify(token, ip, secret, fetch)` against siteverify, accepting only `success: true`, with `remoteip` from
      `CF-Connecting-IP`
    - `gate(req, env, deps)`: length of 1 to 30,000 characters, then Turnstile, then the set-aside; a malformed body
      is a length refusal; answers `{ refused: 'length' }`, `{ refused: 'turnstile' }` or the Box_State of a refused
      set-aside; the key, the token and the pattern in no answer, log or error
    - _Requirements: 5.3, 5.4, 5.5, 5.6, 5.9, 4.12_
  - [ ] 2.8 Test the gate's order in `test/gate.test.ts` with a fake `fetch`
    - A too-long pattern, a refused token and a refused set-aside each mean no call to the model; a too-long pattern
      asks neither Turnstile nor the ledger; a refused token asks no ledger
    - _Requirements: 11.2, 11.8, 5.4, 5.5, 5.6_
  - [ ]* 2.9 Write the property test for the gate's order in `test/gate.property.test.ts`
    - **Property 7: The gate stops at the first failing check**
    - **Validates: Requirements 5.3, 5.4, 5.5, 5.6, 11.2**
  - [ ] 2.10 Write `worker/stream.ts`
    - Encode `readLines`'s lines as newline-delimited `{ line }`, then one `{ end: 'complete' | 'cut' | 'stopped' }`;
      book the Real_Cost when Usage is known, leave the Set_Aside when it is not; No_Credit before any line answers
      `{ state: 'paused' }` and books 0. `readLines` and the booking are injected, so it runs without network
    - _Requirements: 5.7, 5.8, 6.5, 6.6, 6.7, 4.12_
  - [ ] 2.11 Test the stream in `test/stream.test.ts` over a fake `readLines`
    - The lines, and each of the endings `complete`, `cut` and `stopped`
    - _Requirements: 11.3, 11.8, 5.7_
  - [ ] 2.12 Wire `GET /api/state` and `POST /api/read` into `worker/index.ts`
    - `/api/state` answers `open`, `day` with the ISO time of the next 00:00 UTC while today leaves no room for the
      largest Set_Aside, or `paused` while the Total_Limit is spent; `/api/read` runs the gate, then the stream, with
      the booking in `ctx.waitUntil`
    - How `/api/state` knows of an earlier No_Credit waits on Open question 8
    - _Requirements: 5.1, 5.2, 5.3, 5.7, 5.8, 5.9, 4.12_
  - [ ] 2.13 Write `src/cli/ledger.ts` and the script `npm run ledger`
    - Print today's spend and the total spend from the live D1 over Wrangler, in micro-dollars; read only sums. No
      task runs it against the live database
    - _Requirements: 6.8_
  - [ ] 2.14 Checkpoint: `npm test` passes
    - Ensure all tests pass, ask the user if questions arise.

- [ ] 3. The saved checks and the number check
  - [ ] 3.1 Write `src/number-check/` with `numberCheck(reading, words): Checked[]`
    - `printedNumbers`, `stitchNumbers` (a walk of the notation's types, imported read-only from `src/notation`),
      `accepts`, and the `Unclear:` replacement carrying the same source prefix; no platform API; add the folder to
      the core type-check in `tsconfig.core.json`
    - Which numbers are Stitch_Numbers waits on Open question 2, the exemption of `to last N sts` on Open question 3,
      what a Printed_Number is on Open question 4, and which words make the Printed_Numbers on Open question 1
    - _Requirements: 3.2, 3.3, 3.4, 3.5, 3.8_
  - [ ] 3.2 Test the number check on invented lines in `test/number-check.test.ts`
    - Lines it accepts, lines it replaces with `Unclear:` and the same source, and one line for each kind of
      Exempt_Number left unchecked
    - _Requirements: 11.5, 3.2, 3.3, 3.4, 3.5_
  - [ ]* 3.3 Write the property test for accepted lines in `test/number-check.property.test.ts`
    - **Property 1: An accepted line is unchanged**
    - **Validates: Requirements 3.2, 3.5**
  - [ ]* 3.4 Write the property test for replaced lines in `test/number-check.property.test.ts`
    - **Property 2: A replaced line is always Unclear with the same source**
    - **Validates: Requirements 3.3, 3.6**
  - [ ]* 3.5 Write the property test for one entry per line in `test/number-check.property.test.ts`
    - **Property 3: The number check only ever replaces, never counts**
    - **Validates: Requirements 3.1, 3.5**
  - [ ]* 3.6 Write the property test for exempt numbers in `test/number-check.property.test.ts`
    - **Property 4: Exempt numbers are never a reason to replace**
    - **Validates: Requirements 3.4**
  - [ ] 3.7 Write `site/src/saved-check.ts` and `site/src/bands.ts`
    - Load a Saved_Check (`words.txt`, `reading.txt`, `check.json`) as `SavedCheck`; run `numberCheck` then `check()`
    - `bands(checked)`: one Band per Pattern_Line, a line with no source joining the next sourced line's Band (the
      last sourced Band when none follows)
    - The found rows: each Reading_Line red in at least one size, with the chip of the Note_Entry its source covers,
      words taken from the Check_File only
    - _Requirements: 2.1, 2.2, 2.3, 2.7, 2.8, 3.1_
  - [ ] 3.8 Test the four Saved_Readings in `test/saved-checks.test.ts`
    - The number check changes no Reading_Line of `mossbank`, `bpt`, `love-letter` and `elf-hat`
    - Waits on Open question 1: under the literal rule it fails on Mossbank lines 5, 10 and 21. Write it so the
      failure shows; do not edit `site/checks/mossbank/reading.txt` or widen the rule until the user answers
    - _Requirements: 11.6, 3.7_
  - [ ] 3.9 Test each saved check's reds against its Check_File in `test/saved-checks.test.ts`
    - **Property 8: A saved check's reds are exactly its correction's found rows**
    - **Validates: Requirements 2.7, 3.7, 11.6, 11.7**
    - For each of the four, after the number check and the counter, the Reading_Lines red in at least one size are
      exactly those whose source covers a Note_Entry's line. Mossbank's result waits on Open question 1
  - [ ] 3.10 Checkpoint: `npm test` passes
    - Ensure all tests pass, ask the user if questions arise. A failure of 3.8 or 3.9 on Mossbank that comes from
      Open question 1 is reported to the user, not worked around.

- [ ] 4. The page for a saved check
  - [ ] 4.1 Write `site/src/words.ts`
    - The page's own words: the headline, the counts line, the sentence leads ("Size 4X:", "Sizes S and M:",
      "Every size:"), size names from `sizes` or 1, 2, 3; every counter sentence through `message()` of
      `src/messages.ts`
    - _Requirements: 1.8, 2.10_
  - [ ] 4.2 Write `site/src/check-view.ts`
    - Draw the title, headline, counts line, found list, sticky column heads and Bands with their cells, sentences,
      marks, slips and boxes as look.md lays them out; each Band's accessible name with its sentence; the reading
      shown as the reader wrote it
    - How a replaced line's grey sentence reads waits on Open question 5; whether the `Sizes:` line is drawn waits on
      Open question 6
    - _Requirements: 1.1, 1.2, 1.7, 1.8, 2.2, 2.4, 2.5, 2.6, 2.7, 2.8, 2.10, 3.6_
  - [ ] 4.3 Write the page templates in `site/pages/` and the styles in `site/src/styles.css`
    - Top, paste box's place, "PATTERNS WE CHECKED", foot; the laptop and phone layouts, motion and
      `prefers-reduced-motion`, the 2px thread focus outline, fonts from `site/fonts/` only
    - Whether "PATTERNS WE CHECKED" lists the page's own check waits on Open question 12
    - _Requirements: 1.1, 1.2, 1.4, 1.5, 1.6, 1.7, 2.9, 9.4_
  - [ ] 4.4 Write `site/src/entry.ts` and extend `site/build.ts`
    - Bundle the browser code with esbuild; write each Saved_Check as one JSON `{ words, reading, info }`; write `/`
      from `mossbank` and `/patterns/<name>/` from the other three; the browser counts with no model call
    - _Requirements: 1.1, 1.2, 2.1, 10.1_
  - [ ] 4.5 Checkpoint: `npm test` passes
    - Ensure all tests pass, ask the user if questions arise.

- [ ] 5. The paste box
  - [ ] 5.1 Write `site/src/paste-box.ts`
    - The `BoxState` of the design; on load ask `GET /api/state` and show `open`, `day` with HH:MM in the visitor's
      own time, or the Paused_State; the line and character count under the box; look.md's states with their
      buttons and words
    - Words for a refused token, a failed `/api/state`, a network failure and a Turnstile widget that does not run,
      and when "nothing in it reads as rows" shows, wait on Open question 7
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.10_
  - [ ] 5.2 Write `site/src/read-stream.ts`
    - On "Count the stitches": run the invisible Turnstile widget for a fresh token, `POST /api/read` with
      `{ pattern, token }`, read the newline-delimited JSON
    - Show "Your pattern" in place of the saved check with every line at once and scroll to its title; on each line
      rerun `numberCheck` and `check()` over every line so far and fill the Bands; on `complete` show the headline;
      on `cut`, `stopped` or a broken stream show "the reading stopped partway"
    - Keep the pattern and reading in page memory only
    - What "line 10 of 17" counts waits on Open question 7
    - _Requirements: 4.5, 4.6, 4.7, 4.8, 4.9, 4.10, 4.11, 3.1_
  - [ ] 5.3 Wire the paste box into `site/src/entry.ts` and the page templates
    - Load Turnstile's script, the only outside address; the site key from task 1.3
    - _Requirements: 4.5, 9.5, 10.6_
  - [ ] 5.4 Checkpoint: `npm test` passes
    - Ensure all tests pass, ask the user if questions arise.

- [ ] 6. The results page and the head
  - [ ] 6.1 Make the results numbers in `site/build.ts` with the Score_Code
    - Import the pure functions of `src/score/score.ts` over `sets/` at build time and write their numbers as JSON:
      each set's hits and its number of patterns, the clean set's patterns with a red, each pattern's title, source
      and miss; nothing typed in, no fresh set
    - _Requirements: 8.1, 8.8, 8.9, 10.1_
  - [ ] 6.2 Write `site/src/results-view.ts` and `site/pages/results.html`
    - The three sets in order with their names and the user's words; "of T found" and "N of T with a false red" in
      good or bad; every pattern by title, linked, a miss in bad with " · missed"; no fresh set's part
    - Whether "corrected piece" in the "Small patterns" words means the piece as first published waits on Open
      question 9; the line on how the sets were read and frozen, and how a clean pattern with a red is marked, wait
      on Open question 10
    - _Requirements: 1.3, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 8.9_
  - [ ] 6.3 Add the head to every page template and copy the share picture in `site/build.ts`
    - `<title>`, `<meta name="description">`, Open Graph and X card tags with `https://frogproof.dev/share.png`,
      `icon.svg` as favicon and touch icon; nothing loaded from outside except Turnstile's script
    - The title and description words wait on Open question 11
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 10.1_
  - [ ] 6.4 Checkpoint: `npm test` passes
    - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tests sit only where Requirement 11 asks: the ledger, the gate's order, the stream, usage, the number check and the
  saved checks. These are required. The property tests for Properties 1 to 7 go beyond Requirement 11's cases and
  are marked `*`; Property 8 is exactly Requirement 11.7 and is required.
- Each property test is tagged `Feature: site, Property {n}: {text}` and runs at least 100 iterations.
- `npm test` makes no network call and needs no secret (Requirement 11.8).
- Open questions 1 to 14 of design.md are undecided. The tasks that depend on them say which; Open question 1 blocks
  the Mossbank half of tasks 3.8 and 3.9.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "1.3"] },
    { "id": 2, "tasks": ["1.4"] },
    { "id": 3, "tasks": ["2.1", "2.3"] },
    { "id": 4, "tasks": ["2.2", "2.4", "2.7", "2.10"] },
    { "id": 5, "tasks": ["2.5", "2.8", "2.11", "2.12", "2.13"] },
    { "id": 6, "tasks": ["2.6", "2.9"] },
    { "id": 7, "tasks": ["2.14"] },
    { "id": 8, "tasks": ["3.1"] },
    { "id": 9, "tasks": ["3.2", "3.3", "3.7"] },
    { "id": 10, "tasks": ["3.4", "3.8"] },
    { "id": 11, "tasks": ["3.5", "3.9"] },
    { "id": 12, "tasks": ["3.6"] },
    { "id": 13, "tasks": ["3.10"] },
    { "id": 14, "tasks": ["4.1"] },
    { "id": 15, "tasks": ["4.2", "4.3"] },
    { "id": 16, "tasks": ["4.4"] },
    { "id": 17, "tasks": ["4.5"] },
    { "id": 18, "tasks": ["5.1"] },
    { "id": 19, "tasks": ["5.2"] },
    { "id": 20, "tasks": ["5.3"] },
    { "id": 21, "tasks": ["5.4"] },
    { "id": 22, "tasks": ["6.1"] },
    { "id": 23, "tasks": ["6.2"] },
    { "id": 24, "tasks": ["6.3"] },
    { "id": 25, "tasks": ["6.4"] }
  ]
}
```
