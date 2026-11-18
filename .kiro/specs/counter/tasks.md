# Implementation Plan: counter

## Overview

The plan builds the project from nothing in the order of the design's dependencies: the notation's types, parser and
printer (`src/notation`), then the counter (`src/counter`) as a thin end-to-end pipeline that is widened rule by rule,
then `src/messages.ts`, and last the `score` and `check` commands and the Kiro hook. `npm test` runs from the first
task on. Each property test and the section 9 worked example sit directly after the code they check. Unit tests for
each rule are written in the task that implements the rule. Nothing under `sets/` is ever written, and no package
beyond `typescript`, `tsx`, `fast-check` and `@types/node` is added.

All code is TypeScript (strict, ES modules), with imports between source files using the `.ts` extension as the
design says.

## Tasks

- [x] 1. Set up the project so that `npm test` runs
  - Create `package.json` with `"type": "module"` and the three scripts exactly as in the design's "`package.json`
    scripts" section: `test` = `tsc --noEmit && tsc -p tsconfig.core.json --noEmit && node --import tsx --test
    "test/**/*.test.ts"`, `score` = `node --import tsx src/cli/score.ts`, `check` = `node --import tsx
    src/cli/check.ts`
  - Install the dev dependencies with `npm install --save-dev typescript tsx fast-check @types/node` (current
    versions; this writes `package-lock.json`). No other package
  - Create `tsconfig.json`: `strict`, `module` and `moduleResolution` `nodenext`, `noEmit`,
    `allowImportingTsExtensions`, including `src` and `test`
  - Create `tsconfig.core.json`: extends `tsconfig.json`, `"types": []`, `"lib": ["ES2023"]`, including only
    `src/notation` and `src/counter`, so any use of `fs`, `process`, `fetch` or a `node:` import fails `npm test`
  - Create `src/notation/types.ts` holding only `Value` and `PerSize` from the design's Data Models, so that
    `tsconfig.core.json` has an input (`tsc` fails on an empty include); task 2.1 completes the file
  - Create `test/notation.test.ts` with one trivial test that builds a `PerSize` value and asserts its `kind`
  - `npm test` passes
  - _Requirements: 1.4, 2.10, 3.5, 17.4, 21.3, 21.4, 22.4_

- [x] 2. Notation: types, parser and printer
  - [x] 2.1 Complete the notation's types
    - In `src/notation/types.ts`, add every type of the design's "Notation (`src/notation/types.ts`)" section:
      `Source`, `OnlyEntry`, `Prefixes`, `Unit`, `Stop`, `OpName`, `Element`, `Body`, `Start`, `Line` (all 19 kinds,
      `NotNotation` included), `LineKind`, `Reading`
    - The only plain `number` fields are `Sizes: N`, row numbers, row-reference numbers, sources, `only` entries and a
      cable's width
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6_

  - [x] 2.2 Implement the parser with its unit tests
    - Create `src/notation/parse.ts` exporting `parseReading(text)` and `parseLine(text)`, neither of which throws
    - `parseReading` splits on `\n`, strips a trailing `\r`, drops blank lines, and parses each remaining line in order
    - Prefixes in order (`source`, then `only` with `size` or `sizes`, entries joined by `,` or `and`), per-size
      numbers (`N`, `N (M, P, …)`, `-`, `-` inside a list), the stated count found by scanning back from the last `)`,
      every line form of the design's table, `start := num { "+" num } | "unknown"`
    - Bodies: split on commas at bracket depth 0; row references; elements in the design's order (`op`, `cable`,
      `bound`, `stretch`, `stitch`, `group`, `groupTo`, with `stop` and `marker` including `center st` and
      `center stitch`); anything else an `unknown` element carrying its text; `c4 (6)f` is `unknown`; groups nest
    - Keywords case-insensitive; spaces around punctuation removed before matching; free words of `Note`, `Work even`,
      `Chart`, `Unclear` kept as written, trimmed
    - Replace the trivial test in `test/notation.test.ts` with parser tests: every line kind and element; the forms
      of the frozen sets (`Sizes 1 only:`, `k3 (1, 3, 1)`, `x7 (8, 9, 10)`, `(k2, p4) to 1 sts before marker`,
      `to 1 st before center stitch`, `repeat rows 1-2`, `p to last st`); `(k2, p2) x3 (24 sts)`; `c4 (6)f` as an
      unknown element; an unknown keyword as `NotNotation` with its text
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 2.10, 2.11_

  - [x]* 2.3 Write property test: the parser is total
    - Create `test/notation.property.test.ts` with the tag comment `Feature: counter, Property 4: The parser is total`
    - Any text: no throw, one line per non-blank line in order, blank lines inserted anywhere give an equal reading,
      a line not starting with a keyword is `NotNotation` with its text
    - **Property 4: The parser is total**
    - **Validates: Requirements 2.1, 2.4**

  - [x] 2.4 Implement the printer with its unit tests
    - Create `src/notation/print.ts` exporting `printLine(line)` and `printReading(reading)` (lines joined by `\n`)
    - Canonical forms of the design's "Notation: printer" section: source `12| ` / `12-14| `; `only` as
      `Size 2 only: `, `Sizes 1-4 only: `, `Sizes 1 and 3 only: `, `Sizes 1-4, 9, 11 only: `; numbers `80`, `-`,
      `80 (88, -, 96)`; `k1`, `sl1`, `c6f`, `bo3`; `(k2, p2) x3`; every stretch form (`p to last st` for a single 1,
      `k to 1 st before marker`); row references; `lines`, `times`, `stitches`, `sts` (`st` for a single 1);
      `NotNotation` as its text
    - Add printer tests to `test/notation.test.ts` for each canonical form of Req 3.1 to 3.4
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_

  - [x] 2.5 Write property test: print then parse is the identity
    - In `test/notation.property.test.ts`, write the typed-reading arbitrary of the design's "Property tests" section
      (canonical values only: a single 1 rather than bare `k`, `to > from` in ranges, lists of length ≥ 2, free words
      of lower-case letters and digits with single spaces, unknown texts that match no element and hold no comma or
      bracket) covering every line kind, `source` and `only` prefixes, `-` inside lists, nested groups, every stretch
      form, row references, unknown elements and `NotNotation` lines
    - Assert `parseReading(printReading(r))` deep-equals `r` and no line comes back `NotNotation` unless it was one;
      `numRuns: 300`; tag comment `Feature: counter, Property 1: Print then parse is the identity`
    - **Property 1: Print then parse is the identity**
    - **Validates: Requirements 1.2, 1.3, 1.5, 1.6, 2.2, 2.3, 2.5, 2.6, 2.7, 3.1, 3.3, 3.4, 4.1, 4.2, 4.3, 22.1**

  - [x]* 2.6 Write property test: case and spacing around punctuation do not matter
    - In `test/notation.property.test.ts`, reuse the arbitrary without free words or unknown elements; change letter
      case, add or remove spaces next to `,`, `(`, `)`, `:`, `|`, `-`, `+`; parsing gives the same reading
    - **Property 5: Case and spacing around punctuation do not matter**
    - **Validates: Requirements 2.8, 2.9**

- [x] 3. Checkpoint: the notation is complete
  - Ensure all tests pass (`npm test`), ask the user if questions arise.

- [x] 4. Counter: a working pipeline from text to result
  - [x] 4.1 Define the reasons and the result
    - Create `src/counter/reasons.ts`: `Doubt`, `ReasonValues` with one entry per code of the design's Reasons table
      (and its values), `ReasonCode`, `Reason` (with optional `doubt`)
    - Create `src/counter/result.ts`: `Colour`, `Settlement`, `SizeResult` (`{ worked: false }` or the worked form),
      `LineResult`, `Result`
    - No words for knitters in either file
    - _Requirements: 17.1, 17.2, 17.3_

  - [x] 4.2 Implement the projection to one size
    - Create `src/counter/project.ts` with `SizeElement`, `SizeStop`, `SizeBody`, `SizeLine` from the design, and
      `sizesOf(reading)` (N from a first line `Sizes: N`, else 1), `listLengthIssue(line, n)` (first list whose
      length is neither 1 nor N, as `{ found, sizes }`), `projectLine(line, i, issue)`
    - `-` given its meaning by where it stands (the design's projection table: 0 for stitch, bound, group times,
      stretch numbers, start numbers, `Set aside`, `Bind off the remaining`, both numbers of `Repeat the last`,
      `Next row x…` times; `null` for stated counts, and `0` also `null` for `Count` lines)
    - A line whose `only` list does not hold size i is `skipped` (numbers above N name no size); a list-length issue
      gives `mismatch` with `starts` for the four piece-start kinds
    - For row lines, `numbers` and `times` as the design gives them
    - Imports only `src/notation` and files in `src/counter`
    - _Requirements: 5.2, 5.3, 5.4, 5.5, 15.5, 15.7, 17.4_

  - [x] 4.3 Implement working a body, rule 0 and rule 1, with unit tests
    - Create `src/counter/work.ts` with the take/leave table of section 4 (one table), `Fixed`, `fixedOf`, `Work`,
      and `workBody(elements, have)` covering: an `unknown` element at any depth is unreadable (`unknown-element`,
      its text); no stretch at the top level with a stretch inside a group is unreadable (`stretch-in-group`);
      otherwise take must equal *have*, else wrong (`row-works`), after = leave; a group worked n times counts n
      times; `k0`, `bo0`, a group worked 0 times do nothing
    - Create `test/counter.test.ts` with unit tests calling `workBody`: rule 1 right and wrong, nested groups, an
      unknown element at the top level and inside a group, a stretch inside a group
    - _Requirements: 7.1, 7.2, 7.5, 2.7, 21.1_

  - [x] 4.4 Implement rule 2 for stretches that are not to a marker, with unit tests
    - In `src/counter/work.ts`: first top-level stretch; *before* must be fixed (`before-stretch-not-fixed`); *keep*
      0 for `to end`, n for `to last n sts` (`to last 0 sts` is `to end`); *after* fixed and taking other than
      *keep* is wrong (`stops-then-works`); *after* with another stretch is `workBody(after, keep)` when *keep* > 0
      and unreadable (`after-stretch`) when *keep* is 0; then *room* < 0 is wrong (`needs-at-least`); a plain stretch
      leaves *room*; a group that stretches needs a fixed inside taking ≥ 1 (`repeat-not-fixed`) and must divide
      *room* (`repeat-does-not-divide`); a stretch that is last with *keep* > 0 keeps those stitches
    - Add unit tests to `test/counter.test.ts` for each of these outcomes, the order of the *after* check before the
      *room* check, and the row that stops short
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.6, 8.10, 8.11_

  - [x] 4.5 Implement counting one size for piece starts and single rows
    - Create `src/counter/count-size.ts` with `SizeState` (all fields of the design: `count`, `other`,
      `doubtChecked`, `doubtUnread`, `rows`, `reach`), `namedDoubt`, and `countSize(lines)` folding one step per
      kind
    - Steps in this task: `skipped` (`{ worked: false }`, state unchanged); `sizes` on line 1 (no colour); `note`
      (no colour); `start` for `Cast on`, `Pick up`, `Start with` (sum and `unknown`), `Stitch pattern over` (N,
      multiple of N, N + M): new piece with every field reset, no colour; `mismatch` (grey `sizes-mismatch`, count
      not known, unread doubt set, a new piece first when `starts`); `notNotation` and a `Sizes` line after line 1
      (grey `not-notation`, count not known, unread doubt set)
    - A row line worked once with `workBody`: worked is green with the count after; wrong is red with the count after
      set to the stated count or not known; unreadable is grey with the count after set to the stated count or not
      known and unread doubt set. On a count not known, a fixed body takes its take as the count before and is
      worked; a body with a stretch is grey `count-not-known`. Comparing stated counts (section 7) comes in task 7.3
    - _Requirements: 6.1, 6.2, 6.3, 6.5, 7.4, 8.5, 15.2, 15.3, 15.6, 16.1, 16.2_

  - [x] 4.6 Implement `check`, combining the sizes, with unit tests
    - Create `src/counter/check.ts` exporting `check(text): Result`: `parseReading`, `sizesOf`, `listLengthIssue`
      per line, `projectLine` and `countSize` per size, results zipped into `LineResult`s with line number, source,
      trimmed text and kind
    - Add unit tests to `test/counter.test.ts` through `check`: a reading with no `Sizes:` line is one size;
      `Size 6 only:` in 5 sizes is worked nowhere; `Sizes 2, 9 only:` is worked in size 2 only; a wrong-length list
      is grey `sizes-mismatch` with count not known, and on a `Size 2 only:` line grey in size 2 and not worked
      elsewhere; `Cast on 18 (21) stitches` in 5 sizes is grey and starts a piece; `NotNotation` and `Sizes:` on
      line 3 are grey `not-notation`; sources are carried and change no count; each meaning of `-` that this task
      covers; `Start with A + B + C stitches`; `Stitch pattern over` with the rows of
      `sets/garments/petrol/original.txt` lines 2 to 7 written into the test as notation (the file is read, never
      changed, and no pattern text is copied)
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 6.2, 6.5, 15.3, 15.6, 15.7, 16.3, 17.1, 17.3, 17.4, 17.5_

  - [x] 4.7 Write property test: a fixed row changes the count by its leaves minus takes
    - Create `test/counter.property.test.ts` with a fixed-body arbitrary (stitches, cables, decreases, increases,
      `bo`, `co`, `hold`, nested groups) and its own take/leave sums written in the test
    - One-size readings through `check`: `Cast on T` + `Next row: b` with T = take(b) is green with count
      T + Σ(leave − take); `Cast on T + extra` + `Next row: b, k to end` is green with T + extra + Σ(leave − take);
      `Start with unknown stitches` + `Next row: b` is green with T + Σ(leave − take); tag comment
      `Feature: counter, Property 2: A fixed row changes the count by its leaves minus takes`
    - **Property 2: A fixed row changes the count by its leaves minus takes**
    - **Validates: Requirements 7.1, 7.4, 7.5, 8.6, 22.2**

  - [x] 4.8 Write property test: each size counts on its own
    - In `test/counter.property.test.ts`, an arbitrary for typed readings with N sizes covering every line kind, lists
      of length 1 or N, `-` values and `only` lists that may name sizes above N; print them with `printReading`
    - Build the one-size reading in the test from the typed reading (every list replaced by its i-th value, lines
      outside their `only` list removed, `Sizes: 1` first), not with `src/counter/project.ts`
    - Assert for every kept line the same colour, count, reason and settlement (settlement lines mapped), and
      `{ worked: false }` for every removed line; `numRuns: 300`; tag comment
      `Feature: counter, Property 3: Each size counts on its own`
    - **Property 3: Each size counts on its own**
    - **Validates: Requirements 5.1, 5.2, 5.5, 17.3, 22.3**

  - [x]* 4.9 Write property test: a list of the wrong length greys its line in the sizes it is for
    - In `test/counter.property.test.ts`: any line with a list of length L ≥ 2, L ≠ N, with or without `only`, is grey
      `sizes-mismatch` (found L, sizes N) with count not known in its sizes and `{ worked: false }` elsewhere
    - **Property 11: A list of the wrong length greys its line in the sizes it is for**
    - **Validates: Requirements 5.4**

  - [x]* 4.10 Write property test: one entry per line and size, and sources change nothing
    - In `test/counter.property.test.ts`: one `LineResult` per non-blank line numbered 1, 2, …, each with
      `result.sizes` entries; a reason exactly on red and grey; adding, removing or changing sources changes only the
      `source` fields, which equal the prefixes
    - **Property 13: The result has one entry per line and size, and sources change nothing**
    - **Validates: Requirements 17.1, 17.5**

- [x] 5. Counter: markers, held stitches and rule 3
  - [x] 5.1 Implement stretches to a marker and rule 3, with unit tests
    - In `src/counter/work.ts`: a first top-level stretch to a marker has *keep* 0 (`to marker`) or n
      (`to n sts before marker`) and is read as the end of the row only when *after* is fixed and takes exactly
      *keep*, then goes on through rule 2 and can be wrong; otherwise unreadable (`stops-at-marker`)
    - `netChange` and rule 3: when rules 1 and 2 give unreadable and a marker stretch stands anywhere, or wrong and a
      `hold` stands anywhere, after = *have* + Σ(leave − take) (a plain stretch 0, a group n times, a group that
      stretches 0 if one round leaves what it takes, else unreadable `rounds-not-known`); *have* + net < 0 is wrong
      (`takes-away`)
    - Add unit tests to `test/counter.test.ts`: `k2, k to marker` and `k to 3 sts before marker, k3` green; on 192
      stitches `p3, (k2, p4) to 1 st before marker, p1` red `repeat-does-not-divide` (each 6, left 188);
      `k to marker, k2` goes to rule 3; `k1, k2tog, k to marker, bo10, k to last 3 sts, ssk, k1` on 24 gives 12; a
      `hold` row on the wrong count, its `takes-away` red, and the group that changes each round
    - _Requirements: 7.3, 8.7, 8.8, 8.9, 9.1, 9.2, 9.3, 9.4, 9.5_

  - [x] 5.2 Implement `readBody` and `dividesWork`, and use them in `countSize`
    - In `src/counter/work.ts`: `readBody(elements)` returns what cannot be read whatever *have* is, else null;
      `dividesWork(elements)` is true for a `bo` or `hold` among the top-level elements at neither the first nor the
      last position
    - In `src/counter/count-size.ts`: a row on a count not known first uses `readBody` (unreadable: grey with that
      reason and unread doubt set, not `count-not-known`); a row that divides the work sets checked doubt `divided`
      after everything else on the line
    - Add unit tests to `test/counter.test.ts`: `k2, bo2, k2` divides; `bo2, k to end`, `k to last 2 sts, bo2` and
      `(k2, bo2, k2) x3` do not; an unreadable row on a count not known is grey for being unreadable
    - _Requirements: 13.8, 13.11_

  - [x]* 5.3 Write property test: a fixed row on the wrong count
    - In `test/counter.property.test.ts`: without `hold`, red `row-works` (works take(b), have c); with `hold`, red
      `takes-away` when c + Σ(leave − take) < 0, else green with that count
    - **Property 7: A fixed row on the wrong count**
    - **Validates: Requirements 7.2, 7.3, 9.2**

  - [x]* 5.4 Write property test: a marker the rest of the row closes is the end of the row
    - In `test/counter.property.test.ts`: `P, S, Q` with S to a marker with *keep* k (plain, or a group with a fixed
      inside taking ≥ 1) and Q fixed taking exactly k gives the same colour, count and reason as S's stop replaced by
      `to end` or `to last k sts`; include the 192-stitch `p3, (k2, p4) to 1 st before marker, p1` case as a fixed
      example in the same test
    - **Property 15: A marker that the rest of the row closes is the end of the row**
    - **Validates: Requirements 8.7, 8.8**

  - [x]* 5.5 Write property test: a marker that is not the end of the row is counted by the row's changes
    - In `test/counter.property.test.ts`: `P, M, R` with R holding another stretch or fixed and taking other than k;
      red `takes-away` when c + net < 0, else green with c + net
    - **Property 8: A marker that is not the end of the row is counted by the row's changes**
    - **Validates: Requirements 8.9, 9.1, 9.4, 9.5**

- [x] 6. Checkpoint: rules 1 to 3 hold end to end
  - Ensure all tests pass (`npm test`), ask the user if questions arise.

- [x] 7. Counter: the lines of sections 6 and 7
  - [x] 7.1 Implement rows by number and rows worked again, with unit tests
    - In `src/counter/count-size.ts`: a row line as a list of bodies (`Row n` once, `Rows a-b` once per number,
      `Next row` once, `Next row xK` K times), each time on what the time before left, the first wrong or unreadable
      time deciding the line; a row worked 0 times does nothing and has no colour without a stated count; numbered
      rows remembered as the design says (including a row reference remembered under each number and the rest under
      the last); `repeat row n` / `repeat rows a-b` worked max(times, named rows) times starting again from the first;
      a row never read is grey `row-never-read`; the reach gets each row line's bodies, or a block for an unreadable
      row
    - Add unit tests to `test/counter.test.ts`: `Next row x3: repeat rows 1-2` works 1, 2, 1; `Rows 3-6: repeat rows
      1-2` works 1, 2, 1, 2 and remembers 3 → 1, 4 → 2, 5 → 1, 6 → 2; after `Row 5: repeat rows 1-2`,
      `Next row: repeat row 5` works rows 1 and 2; `repeat row` to a row never read; `x0` and `x-` without a stated
      count; a `Cast on 18 (21) stitches` in 5 sizes after numbered rows makes a later `repeat row 1` `row-never-read`;
      `Rounds 6-9: p3, (k2, p4) to 1 st before marker, p1` on 192 red on its first time
    - _Requirements: 5.7, 10.2, 11.1, 11.2, 11.3, 11.4, 11.5, 11.6_

  - [x] 7.2 Implement the remaining lines of section 6 and the two doubts, with unit tests
    - In `src/counter/count-size.ts`: `Work even` (no colour, reach gets an entry that does nothing); `Chart` (grey
      `chart`, count stays, checked doubt `chart`, block); `Unclear` (grey `unclear`, count not known, unread doubt,
      block); `Set aside N` (green and count − N, red `sets-aside-too-many` and count not known, no colour on a count
      not known, block); `Bind off the remaining N` (green, red `binds-off-wrong`, count not known after, no colour on
      a count not known, block); `mismatch` and `notNotation` add a block
    - While doubt is set, a row, `Set aside` or `Bind off the remaining` that would be red is grey with the same code
      and `doubt: namedDoubt(state)`, with the same count as for red; a worked row clears only unread doubt; grey
      forgets the other count
    - Add unit tests to `test/counter.test.ts`: each line kind above; each doubt kind; a worked row clearing unread
      doubt and keeping checked doubt; which doubt a reason names (`Chart` then `Unclear`, and `Unclear` then
      `Chart`)
    - _Requirements: 5.4, 13.1, 13.2, 13.3, 13.4, 13.6, 13.9, 13.10, 14.1, 14.2, 14.3, 14.4, 14.5, 15.1, 15.6_

  - [x] 7.3 Implement stated counts with one count, with unit tests
    - In `src/counter/count-size.ts`, the four cases of section 7 for a stated count on a row line, `Count`,
      `Count … each side` (2 × N, `each-side-differs` with half, whole, made), `Start with` and `Pick up`: *made* not
      known (count = says; no colour on `Count`, `Start with`, `Pick up`; a row grey `count-not-known`; both doubts
      cleared); equal (green, both doubts cleared); differs under doubt (grey `count-differs` with the doubt, count =
      says, doubts cleared); differs with no doubt (red, count stays *made*, other count `{ count: says, printed:
      says, made, line }`)
    - An unreadable row's stated count is taken without comparing and leaves unread doubt set; a wrong row's stated
      count leaves both doubts; a row worked 0 times with a stated count is compared (grey `count-not-known` on a
      count not known); `Count` with `-` or `0` states nothing
    - Add unit tests to `test/counter.test.ts` for each case, `Start with unknown stitches (24 sts)` and
      `Pick up unknown stitches (24 sts)` (no colour, count 24), `x0` and `x-` with a stated count right and wrong,
      and an unreadable row with a stated count keeping doubt
    - _Requirements: 5.6, 6.4, 11.6, 12.1, 12.2, 12.3, 12.4, 12.7, 13.5, 13.7, 13.11, 15.4, 15.5_

  - [x]* 7.4 Write property test: no red line while a chart's doubt lasts
    - In `test/counter.property.test.ts`: cast on, `Chart`, then rows on any count, `Set aside`, `Bind off the
      remaining`, `Count`, `Work even`, `Note` lines (no `Unclear`, unknown elements, markers, row references or
      dividing rows); up to and including the first line that states a count, nothing is red, and each line that
      would be red without the `Chart` is grey with `doubt: 'chart'`
    - **Property 10: No red line while a chart's doubt lasts**
    - **Validates: Requirements 12.3, 13.3, 13.4, 13.5**

  - [x] 7.5 Implement carrying two counts and settling them, with unit tests
    - In `src/counter/count-size.ts`, while `other` is set, a row, `Set aside` or `Bind off the remaining` is worked
      on both counts by the design's two-count table (fits/fits, fits/wrong settles `own`, wrong/fits settles
      `printed`, wrong/wrong red by the own count); a stated count against two counts (equal to one settles it, equal
      to neither is red and replaces the other count); a settling line records `settles: { kept, made, printed, line }`
      and is red `count-differs` when its stated count then disagrees; under doubt a stated count still settles, and
      one equal to neither is grey and forgets the other count
    - Add unit tests to `test/counter.test.ts` for every row of the two-count table with rows, `Set aside` and
      `Bind off the remaining`, and a row that settles whose stated count then disagrees (red with the settlement)
    - _Requirements: 12.5, 12.6, 12.8, 14.6, 17.2_

  - [x] 7.6 Implement `Repeat the last N lines M more times`, with unit tests
    - In `src/counter/count-size.ts`: walk the reach newest first taking n entries; `Note`, `Count` and skipped lines
      were never added; a block or fewer than n entries since the piece started is grey `repeat-reaches` (count =
      stated or not known, unread doubt set), decided before the count is used; otherwise the n entries' bodies,
      oldest first, each as many times as it was worked, are worked m times over with the outcomes of a row, on both
      counts when two are carried; reached lines' stated counts are not compared; its own is compared once, after the
      last time; on a count not known it is grey `count-not-known`; the line then adds a block
    - Add unit tests to `test/counter.test.ts`: passing over `Note`, `Count` and lines outside their `only` list;
      counting `Work even` and a row worked 0 times; reaching each other kind of line, an unreadable row, an earlier
      `Repeat the last` and the start of the piece; working a red row again; stated counts of reached lines not
      compared and its own compared once
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8_

  - [x] 7.7 Write the worked example of section 9
    - Create `test/worked-example.test.ts` with the reading of section 9 of `docs/notation.md` as a string and the
      expected table of the design's "The worked example" section: for every line and each of the 7 sizes, the colour
      (or none), the count after (or not known), and for every red line its code and two numbers (line 7 size 7
      `count-differs` made 82 says 72; line 8 sizes 1, 2 made 34 says 24; line 16 `needs-at-least` needs 6 have 5)
    - Assert the settlements: line 8 size 7 settles `own` (made 82, printed 72, line 7); line 10 sizes 1 and 2 settle
      `own` (made 34, printed 24, line 8)
    - _Requirements: 21.2_

  - [x]* 7.8 Write property test: a consistent reading has no red line, and its counts are the model's
    - In `test/counter.property.test.ts`, the consistent-reading generator of the design (its own simple count, no
      section 4 reasoning) over cast on, fixed rows, `to end` and `to last n sts`, dividing groups that stretch,
      `Rows a-b`, `Next row xK`, `repeat row` and `repeat rows`, `Repeat the last`, `Work even`, `Count`, `Set aside`
      within the count, and correct stated counts; nothing red or grey, every stated count green, counts equal the
      model's
    - **Property 6: A consistent reading has no red line, and its counts are the model's**
    - **Validates: Requirements 8.1, 10.1, 10.2, 11.2, 11.4, 12.1, 14.1, 15.4**

  - [x]* 7.9 Write property test: one misprint makes one red line
    - In `test/counter.property.test.ts`, with the consistent-reading generator: replacing one stated count by v ≠ the
      model's count (v ≥ 1) makes that line red `count-differs` and no other line red; the first later line that
      settles settles `own` with made, printed v and that line's number
    - **Property 9: One misprint makes one red line**
    - **Validates: Requirements 12.4, 12.5, 12.6, 17.2**

  - [x]* 7.10 Write property test: a new piece starts clean
    - In `test/counter.property.test.ts`: B's results in `check(A + B)` equal `check(B)` with the same `Sizes:` line,
      settlement line numbers shifted by A's length
    - **Property 12: A new piece starts clean**
    - **Validates: Requirements 6.1, 11.1**

  - [x]* 7.11 Write property test: lines passed over do not change what `Repeat the last` works
    - In `test/counter.property.test.ts`: inserting `Note` lines, `Count` lines with the model's count and
      `Size 2 only:` lines among the reached lines of a consistent one-size reading leaves the `Repeat the last` line's
      colour, count and reason unchanged
    - **Property 16: Lines passed over do not change what `Repeat the last` works**
    - **Validates: Requirements 10.3, 5.5**

- [x] 8. Checkpoint: the counter is complete
  - Ensure all tests pass (`npm test`), including the section 9 worked example; ask the user if questions arise.

- [x] 9. Messages
  - [x] 9.1 Implement the messages with unit tests
    - Create `src/messages.ts` exporting `message(code, values)` (one `switch` over the codes of the design's
      Reasons table, wordings exactly as given; the doubt ending ", but a chart came before", ", but a divided row
      came before", ", but a line that could not be read came before" when `values.doubt` is set; an unknown code
      throws `Error('unknown message code: …')`) and `plural(n, one, many)` for every noun and verb next to a number
    - Create `test/messages.test.ts`: each code's exact wording with sample numbers; the singular for 1 in every code
      with a number ("1 stitch", "there is 1", "1 is left for it", "2 numbers for 1 size"); each doubt ending; the
      thrown error for an unknown code
    - _Requirements: 18.1, 18.2, 18.3, 18.4, 18.5, 18.6_

  - [x]* 9.2 Write property test: messages use knitters' words, only the reason's numbers, and the singular for 1
    - In `test/messages.test.ts`: any code with any non-negative numbers and any doubt gives a non-empty string
      without "token", "parse", "node", "state", "notation", with only the passed numbers, and without "1 stitches",
      "1 sizes", "are 1" or "1 are"; any non-code string throws
    - **Property 14: Messages use knitters' words, only the reason's numbers, and the singular for 1**
    - **Validates: Requirements 18.4, 18.5, 18.6**

- [x] 10. Checkpoint: before the commands
  - Ensure all tests pass (`npm test`), ask the user if questions arise.

- [x] 11. `npm run score`
  - [x] 11.1 Implement the scoring rules
    - Create `src/score/score.ts` with `Hit`, `Expected`, `PatternScore`, `parseExpected(json, file)` (throws with
      the file and what is wrong when `title` or `sizes` is missing, or, for `small/` and `garments/`, `hits` or its
      `part`, `lines`, `sizes`, `corrected`), `isHit` (the two rules of `sets/README.md` literally: some entry and
      some size, `"all"` meaning 1 … `expected.sizes`), `hasRed`, and `formatScore` (one line per pattern, sets in the
      order `small`, `garments`, `clean`, then a blank line and one line per set: `12 of 15 hits`,
      `1 of 5 with a red line`, totals from the folders found)
    - No pattern-specific logic
    - _Requirements: 19.2, 19.3, 19.4, 19.5_

  - [x] 11.2 Implement the score command
    - Create `src/cli/score.ts`: read every pattern folder of `sets/small`, `sets/garments` (`original.txt`,
      `corrected.txt`, `expected.json`) and `sets/clean` (`reading.txt`, `expected.json`) in folder-name order,
      for reading only; run `check`; print `formatScore`; exit 0 whatever the score; on a file that cannot be read,
      a JSON syntax error or a wrong shape, print the path and the problem on stderr and exit 1 before anything is
      printed to stdout
    - _Requirements: 19.1, 19.4, 19.6_

  - [x]* 11.3 Write unit tests for the scoring rules
    - Create `test/score.test.ts`: `isHit` on hand-made `Result`s (a hit; an earlier false red inside `part` making a
      later right red a miss; a red outside `part` ignored; a corrected line still red; `sizes` as `"all"` and as a
      list; two entries where only the second hits); `hasRed`; `parseExpected` on the real shapes and broken ones;
      the `formatScore` layout
    - _Requirements: 19.2, 19.3, 19.4, 19.5, 19.6_

- [x] 12. `npm run check`
  - [x] 12.1 Implement the check output
    - Create `src/cli/format-check.ts` exporting `formatCheck(result)`: one block per line with its number and text,
      then one row per size with the colour (`-` for none), the count after (`?` when not known) and, for red and
      grey, `message()` of the reason; a size not worked shows `-` and `message('not-worked', …)`; a line that
      settles prints the settlement (`settled-own` or `settled-printed`) in the message column on a green line and on
      the next line under its message on a red or grey line, as in the design's two examples; other green lines show
      no message
    - _Requirements: 20.2, 20.5_

  - [x] 12.2 Implement the check command
    - Create `src/cli/check.ts`: no path prints `usage: npm run check -- <reading.txt>` on stderr and exits 1; a file
      that cannot be read prints the path and the system's reason on stderr and exits 1; otherwise read the file,
      call `check` and `formatCheck`, print, exit 0
    - _Requirements: 20.1, 20.3, 20.4, 20.5_

  - [x]* 12.3 Write unit tests for the check command
    - Create `test/cli.test.ts`: `formatCheck` on a small result (colours, `-`, `?`, messages, not worked, a green line
      that settles and a red line that settles); spawning `node --import tsx src/cli/check.ts` with no argument and
      with a missing path gives a non-zero exit and a message on stderr
    - _Requirements: 20.2, 20.3, 20.4_

- [x] 13. Add the Kiro hook that runs the score on save
  - Create `.kiro/hooks/score-on-save.json` with exactly the content of the design's "The hook" section: `version`
    `v1`, one hook `score-on-save`, trigger `PostFileSave`, matcher `(^|/)src/(notation|counter)/`, action command
    `npm run score`
  - Ensure `npm test` still passes
  - _Requirements: 23.1, 23.2, 23.3_

- [x] 14. Make the score-on-save hook report a change in the score
  - Create `docs/score.txt` with the output of `npm run score --silent` as it is now: every case line, the blank line
    and the three totals
  - Replace the content of `.kiro/hooks/score-on-save.json` with exactly the content of the design's "The hook"
    section: same name `score-on-save`, trigger `PostFileSave` and matcher `(^|/)src/(notation|counter)/`, and an
    agent action with the prompt given there
  - Change nothing under `sets/`, `src/` or `test/`
  - Ensure `npm test` passes and the output of `npm run score --silent` equals `docs/score.txt`
  - _Requirements: 23.1, 23.2, 23.3, 23.4, 23.5, 23.6, 23.7, 23.8, 23.9_

## Notes

- Sub-tasks marked `*` are optional and can be skipped for a faster first version. The required property tests
  (Property 1 round trip, Property 2 fixed-row change, Property 3 per-size independence) and the section 9 worked
  example are not marked.
- Unit tests for each rule of sections 4 to 7 are part of the task that implements the rule, because Requirement 21.1
  requires them; the same holds for the parser, the printer and the messages.
- Several tasks add to the same file (`src/counter/work.ts`, `src/counter/count-size.ts`, `test/counter.test.ts`,
  `test/counter.property.test.ts`); the dependency graph puts them in separate waves.
- Nothing under `sets/` is written by any task. The score command opens those files for reading only.
- Each property test carries the tag comment `Feature: counter, Property {n}: {title}` and runs at least 100 times
  (300 for Properties 1 and 3).

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1"] },
    { "id": 2, "tasks": ["2.2"] },
    { "id": 3, "tasks": ["2.3", "2.4"] },
    { "id": 4, "tasks": ["2.5"] },
    { "id": 5, "tasks": ["2.6"] },
    { "id": 6, "tasks": ["3"] },
    { "id": 7, "tasks": ["4.1", "4.2"] },
    { "id": 8, "tasks": ["4.3"] },
    { "id": 9, "tasks": ["4.4"] },
    { "id": 10, "tasks": ["4.5"] },
    { "id": 11, "tasks": ["4.6"] },
    { "id": 12, "tasks": ["4.7"] },
    { "id": 13, "tasks": ["4.8"] },
    { "id": 14, "tasks": ["4.9"] },
    { "id": 15, "tasks": ["4.10"] },
    { "id": 16, "tasks": ["5.1"] },
    { "id": 17, "tasks": ["5.2"] },
    { "id": 18, "tasks": ["5.3"] },
    { "id": 19, "tasks": ["5.4"] },
    { "id": 20, "tasks": ["5.5"] },
    { "id": 21, "tasks": ["6"] },
    { "id": 22, "tasks": ["7.1"] },
    { "id": 23, "tasks": ["7.2"] },
    { "id": 24, "tasks": ["7.3"] },
    { "id": 25, "tasks": ["7.4", "7.5"] },
    { "id": 26, "tasks": ["7.6"] },
    { "id": 27, "tasks": ["7.7", "7.8"] },
    { "id": 28, "tasks": ["7.9"] },
    { "id": 29, "tasks": ["7.10"] },
    { "id": 30, "tasks": ["7.11"] },
    { "id": 31, "tasks": ["8"] },
    { "id": 32, "tasks": ["9.1"] },
    { "id": 33, "tasks": ["9.2"] },
    { "id": 34, "tasks": ["10"] },
    { "id": 35, "tasks": ["11.1"] },
    { "id": 36, "tasks": ["11.2", "11.3"] },
    { "id": 37, "tasks": ["12.1"] },
    { "id": 38, "tasks": ["12.2"] },
    { "id": 39, "tasks": ["12.3"] },
    { "id": 40, "tasks": ["13"] },
    { "id": 41, "tasks": ["14"] }
  ]
}
```
