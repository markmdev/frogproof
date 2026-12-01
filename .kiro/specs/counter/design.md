# Design Document: counter

## Overview

The counter reads a reading in the notation of `docs/notation.md`, counts the stitches of every size line by line,
and returns data: for each line and each size a colour, the count after the line, and for red and grey lines a reason
code with its numbers. Plain-words messages are built from that data in `src/messages.ts` only. Two commands sit on
top: `npm run check -- <reading.txt>` prints one reading's result, and `npm run score` runs the counter on the frozen
sets and prints hits and false alarms by the rules of `sets/README.md`. A Kiro hook re-runs the score when a file
under `src/notation/` or `src/counter/` is saved.

The repository holds no code yet: no `package.json`, `tsconfig.json`, `src/` or `test/`. Only `docs/`, `sets/`,
`.kiro/` and `.gitignore` (which already ignores `node_modules/` and `dist/`) exist. This design creates the
project from nothing.

What the readings in `sets/` look like shaped several choices below:

- Real readings mix every kind of line: `Unclear:` and `Work even:` lines are frequent (`sets/clean/hermiones-socks`
  has more `Unclear` lines than rows), `Size 2 only:` prefixes carry whole alternative rows
  (`sets/garments/accordion`), and per-size lists appear inside elements (`k3 (1, 3, 1)`, `x7 (8, 9, 10)`).
- Readings contain lines whose list length does not match `Sizes:` (`sets/garments/1930/original.txt` line 11:
  `Cast on 18 (21) stitches` in a 5-size reading). These must come out grey, not crash and not red.
- Rows stretch to a marker that the rest of the row closes: `sets/small/double-basketweave-cowl` has
  `Rounds 6-9: p3, (k2, p4) to 1 sts before marker, p1` on 192 stitches, whose error is only found if the marker is
  read as the end of the round.
- The frozen sets use `Sizes 1 only:` (plural with one size) and `Size 2 only:`. The parser accepts both words
  with any list.
- `expected.json` has `title`, `by`, `source`, `sizes`, and for `small/` and `garments/` a `correction` and `hits`.
  Each hit has `part: [first, last]`, `lines: number[]`, `sizes: "all" | number[]` and `corrected: number[]`.

### Decisions in brief

| Decision | Choice | Why |
|---|---|---|
| Where messages are built | The counter returns codes and numbers; `src/messages.ts` turns them into words. Section 8 of `docs/notation.md` lists "the message" in the result; it is produced by calling `message()` on the result's reason, not stored by the counter. | `src/counter` may import nothing outside itself and `src/notation` (Req 17.4), and messages live in one module (steering, Req 18.1). |
| How sizes are counted | The counter first projects the reading to one size at a time (every list replaced by its i-th value, lines outside an `only` list removed), then counts that plain one-size form. | This is section 2's own definition of "each size counts on its own", so the independence property holds by construction and is still tested from outside (Property 3). |
| State | One plain immutable record per size, folded over the lines by pure step functions. No classes. | Steering: small pure functions and plain data. |
| Unknown counts | `number \| null` for a count; `null` is *not known*. | One representation, checked by the compiler under `strict`. |
| Doubt | Two fields side by side: `doubtChecked` (a chart or a divided row, the later names it) and `doubtUnread` (a line that could not be read). | Section 5 gives each its own clearing rule; one field could not keep both. |
| Numbered rows | A map from row number to a list of bodies. | A row that is itself a row worked again can stand for several rows (section 4, "Rows by number"). |
| Platform isolation | `src/notation` and `src/counter` are also type-checked under a second `tsconfig.core.json` with `"types": []` and `"lib": ["ES2023"]`, so any use of `fs`, `process`, `fetch` or a `node:` import fails `npm test`. | Turns Req 2.10, 3.5 and 17.4 into a check that runs on every test, using only `typescript`. |

## Architecture

```mermaid
flowchart LR
  T[reading text] --> P[notation/parse.ts<br/>parseReading]
  P --> R[Reading<br/>typed lines]
  R --> C[counter/check.ts<br/>check]
  C --> L[counter/project.ts<br/>list lengths, size i]
  L --> S[counter/count-size.ts<br/>fold over lines]
  S --> W[counter/work.ts<br/>rules 1-3 on a body]
  S --> Res[Result<br/>codes and numbers]
  Res --> M[messages.ts<br/>message]
  Res --> CK[cli/check.ts]
  M --> CK
  Res --> SC[score/score.ts<br/>hits, false alarms]
  SC --> CS[cli/score.ts]
  R --> PR[notation/print.ts<br/>printLine, printReading]
```

Dependencies point one way. `src/notation` imports nothing. `src/counter` imports only `src/notation`.
`src/messages.ts` imports types from `src/counter`. `src/score` imports `src/counter`. `src/cli` imports everything
and is the only place that touches `fs`, `process` or the console.

### Files

```
package.json              "type": "module"; scripts test, score, check; dev dependencies only
tsconfig.json             strict, module nodenext, noEmit, allowImportingTsExtensions; src and test
tsconfig.core.json        extends tsconfig.json; "types": [], "lib": ["ES2023"]; src/notation and src/counter only
src/notation/types.ts     every type of the notation
src/notation/parse.ts     parseReading(text), parseLine(text)
src/notation/print.ts     printReading(reading), printLine(line)
src/counter/reasons.ts    ReasonCode, the numbers each code carries, Doubt
src/counter/result.ts     Result, LineResult, SizeResult, Colour, Settlement
src/counter/project.ts    sizesOf, listLengthIssue, projectLine (one size, plain numbers)
src/counter/work.ts       workBody, readBody (rules 1, 2, 3 of section 4), fixedOf, netChange, dividesWork
src/counter/count-size.ts SizeState, step functions for each kind of line, countSize
src/counter/check.ts      check(text): Result
src/messages.ts           message(code, values): string; plural(n, one, many)
src/score/score.ts        parseExpected, isHit, hasRed, formatScore
src/cli/check.ts          npm run check: reads the file, prints formatCheck(result)
src/cli/format-check.ts   formatCheck(result): string
src/cli/score.ts          npm run score: reads sets/, prints formatScore(report)
test/notation.test.ts           parser and printer examples
test/notation.property.test.ts  Properties 1, 4, 5
test/counter.test.ts            one test per rule of sections 4 to 7
test/counter.property.test.ts   Properties 2, 3, 6 to 13, 15, 16
test/worked-example.test.ts     section 9, every line and size
test/messages.test.ts           every code's wording; Property 14
test/score.test.ts              hit and false-alarm rules on hand-made results
test/cli.test.ts                formatCheck layout; exit codes of check
.kiro/hooks/score-on-save.json  the hook
```

### `package.json` scripts

```json
{
  "type": "module",
  "scripts": {
    "test": "tsc --noEmit && tsc -p tsconfig.core.json --noEmit && node --import tsx --test \"test/**/*.test.ts\"",
    "score": "node --import tsx src/cli/score.ts",
    "check": "node --import tsx src/cli/check.ts"
  },
  "devDependencies": { "typescript": "…", "tsx": "…", "fast-check": "…", "@types/node": "…" }
}
```

Node 24's test runner expands the quoted glob itself. Versions are the current ones at install time; nothing else
is added. Imports between source files use the `.ts` extension (`import { parseReading } from './parse.ts'`), which
`allowImportingTsExtensions` with `noEmit` permits and `tsx` runs as is.

### The hook

`.kiro/hooks/score-on-save.json`, in the v1 schema ([Kiro: Hooks](https://kiro.dev/docs/hooks/), [Hook actions](https://kiro.dev/docs/hooks/actions/)):

```json
{
  "version": "v1",
  "hooks": [
    {
      "name": "score-on-save",
      "description": "Score the frozen sets when the notation or the counter changes, and compare with the agreed score in docs/score.txt.",
      "trigger": "PostFileSave",
      "matcher": "(^|/)src/(notation|counter)/",
      "action": {
        "type": "agent",
        "prompt": "A file of the notation or the counter was just saved. Run `npm run score --silent` (npm run score without npm's own header lines) and compare its output with docs/score.txt, the agreed score, line by line. Say the three totals and name every case whose result changed, with its old and new result, or say that none changed. If any case got worse (a hit became a miss, or a clean pattern got a red line), fix or undo the change that caused it before doing anything else, then run the score again. If a case got better and none got worse, write the new output to docs/score.txt (`npm run score --silent > docs/score.txt`) in the same change. Never write under sets/."
      }
    }
  ]
}
```

The matcher is a regex tested against the saved file's path. Anchoring on `(^|/)` matches both a relative and an
absolute path and does not match a folder that merely ends in `src`. `PostFileSave` fires only for files the agent
saves, which is how files under these folders are changed in this project.

The action is an agent prompt, not a shell command. Checked in Kiro's CLI with a probe hook, on 3.5.0 (19 November
2026) and again on 3.8.0 (1 December 2026): a `PostFileSave` hook with a command action runs, but its output reaches
neither the agent nor the screen, whether the command exits 0 or fails, so `npm run score` ran and nobody saw the
result. A `PostFileSave` hook with an agent action reaches the agent in the same turn, right after the save. Only
Kiro's CLI was tried, not the IDE.

`docs/score.txt` holds the agreed score: the exact output of `npm run score`, every case line, the blank line and the
three totals, without npm's own `> score` header lines (which `--silent` leaves out). The agent compares each new run
with it. A case got worse when a hit became a miss or a clean pattern got a red line; that is fixed or undone before
anything else. When a case got better and none got worse, the new output replaces `docs/score.txt` in the same
change, so the file always holds the score of the code beside it. Nothing under `sets/` is written.

## Components and Interfaces

### Notation: parser (`src/notation/parse.ts`)

```ts
export function parseReading(text: string): Reading;   // never throws
export function parseLine(text: string): Line;          // one non-blank line; never throws
```

`parseReading` splits on `\n` (a trailing `\r` is stripped), drops lines that are empty or only whitespace, and
parses each remaining line. The array index + 1 is the line number of section 1. A line that matches no form is a
`NotNotation` line carrying its text (Req 2.1, 2.4).

**Prefixes**, matched in this order at the start of the line, keyword case ignored:

```
source  := INT [ "-" INT ] "|"                       12|   12-14|
only    := ( "size" | "sizes" ) entry { ( "," | "and" ) entry } "only" ":"
entry   := INT [ "-" INT ]                           Sizes 1-4, 9 only:   Sizes 1 and 3 only:
```

**Numbers.** `num := value [ "(" value { "," value } ")" ]`, `value := INT | "-"`. With no brackets it is a single
value (`80`) or a dash (`-`). With brackets it is a list whose first entry is the value outside: `80 (88, 96)` is
`[80, 88, 96]`, `- (88, 96)` is `['-', 88, 96]`.

**Instructions**, after the prefixes. Spaces around punctuation are removed before matching keywords and bodies;
the free words of `Note`, `Work even`, `Chart` and `Unclear` are kept as written, trimmed.

| Form | Line kind |
|---|---|
| `Sizes: INT` | `Sizes` |
| `Note: words` | `Note` |
| `Cast on num stitches` | `CastOn` |
| `Pick up start stitches [stated]` | `PickUp` |
| `Start with start stitches [stated]` | `StartWith` |
| `Stitch pattern over num stitches`, `… a multiple of num stitches`, `… a multiple of num + num stitches` | `StitchPattern` |
| `Row INT: body [stated]`, `Round INT: …` | `Row` |
| `Rows INT-INT: body [stated]`, `Rounds …` | `Rows` |
| `Next row: body [stated]`, `Next round: …` | `NextRow` |
| `Next row x num: body [stated]`, `Next round x num: …` | `NextRowX` |
| `Repeat the last num line(s) num more time(s) [stated]` | `RepeatLastLines` |
| `Work even: words` | `WorkEven` |
| `Count: num st(s)` | `Count` |
| `Count: num st(s) each side` | `CountEachSide` |
| `Set aside num stitches` | `SetAside` |
| `Bind off the remaining num stitches` | `BindOffRemaining` |
| `Chart: words` | `Chart` |
| `Unclear: words` | `Unclear` |
| anything else | `NotNotation` |

`start := num { "+" num } | "unknown"`. `stated := "(" num ( "st" | "sts" ) ")"` at the very end of the line,
found by scanning back from the last `)` to its matching `(` and checking that the group ends in `st)` or `sts)`.

**Bodies.** A body is split on commas at bracket depth 0. If the whole body is a row reference it is one:

```
rowRef  := "repeat" ( "row" | "round" ) INT | "repeat" ( "rows" | "rounds" ) INT "-" INT
```

Otherwise each part is one element, tried in this order (names are whole words, so `k2tog` is never `k2` + `tog`):

```
op        := k2tog | p2tog | ssk | ssp | dec | k3tog | p3tog | sk2p | sssk | yo | m1l | m1r | m1p | m1 | kfb | pfb
cable     := "c" INT ( "f" | "b" )
bound     := ( "bo" | "co" | "hold" ) num
stretch   := ( "k" | "p" ) stop
stitch    := ( "k" | "p" | "sl" ) [ num ]            k and sl alone are 1
group     := "(" body ")" "x" num
groupTo   := "(" body ")" stop
stop      := "to end" | "to last" num ( "st" | "sts" ) | "to last st" | "to" marker
           | "to" num ( "st" | "sts" ) "before" marker
marker    := "marker" | "center st" | "center stitch"
```

A part that matches none of these is an `Unknown` element holding its text (Req 2.7). A cable's width is a plain
`INT`, so `c4 (6)f` matches no form and is an `Unknown` element (Req 2.11). A group's inner body is parsed by the
same rules, so groups nest.

### Notation: printer (`src/notation/print.ts`)

```ts
export function printLine(line: Line): string;
export function printReading(reading: Reading): string;   // lines joined by "\n"
```

The printer writes one canonical form for each typed value, and the parser reads that form back to the same value:

- Source: `12| ` or `12-14| `.
- Only (Req 3.2): one entry that is one size is `Size 2 only: `. Otherwise `Sizes ` + entries + ` only: `, where an
  entry is `3` or `1-4`; exactly two entries are joined by ` and `, three or more by `, `. So
  `Sizes 1-4 only:`, `Sizes 1 and 3 only:`, `Sizes 1-4, 9, 11 only:`.
- Numbers: `80`, `-`, `80 (88, -, 96)`.
- Stitches: `k1`, `p3 (3, 4)`, `sl1`, `c6f`, `bo3`, `k2tog`, `yo`.
- Groups: `(k2, p2) x3`; stretches: `k to end`, `p to last st` (a single 1), `k to last 3 sts`, `k to marker`,
  `k to 1 st before marker`, `k to 3 sts before marker`, `(k2, p2) to end`.
- Row references: `repeat row 2`, `repeat rows 1-2`, `repeat round 4`, `repeat rounds 4-6`.
- Lines: the forms of the table above with the singular or plural fixed as `lines`, `times`, `stitches`, `sts`
  (`st` for a single 1 in a stated count).
- `NotNotation`: its text.

### Counter: entry (`src/counter/check.ts`)

```ts
export function check(text: string): Result;
```

1. `parseReading(text)`.
2. `sizesOf(reading)`: N from a first line `Sizes: N`, else 1.
3. For each line, `listLengthIssue(line, N)`: the first per-size list on the line whose length is neither 1 nor N
   (`{ found, sizes }`), or none.
4. For each size i from 1 to N, `projectLine(line, i, issue)` gives a `SizeLine` (below), and `countSize` folds the
   size's lines into one `SizeResult` per line.
5. The per-size results are zipped back into `LineResult`s with line number, source, text and kind.

### Counter: projection (`src/counter/project.ts`)

`projectLine` turns a typed line into the plain form one size needs. Every `PerSize` is replaced by that size's
value, and the `-` is given its meaning here, once, by the place it stands in (section 2):

| Where the number stands | `-` becomes |
|---|---|
| stitch count, `bo`/`co`/`hold`, group's times, stretch's `last`/`before`, cast-on, pick-up, start, stitch pattern, `Set aside`, `Bind off the remaining`, `Repeat the last`'s two numbers, `Next row x…` times | `0` |
| stated count on a line, `Count`, `Count … each side` | nothing stated (`null`); for `Count` and `Count … each side`, `0` is also nothing stated |

The steps, in order:

1. A line whose `only` list does not hold size i becomes `{ kind: 'skipped' }`. A number in the list above N names no
   size, so it never holds any i (section 1); a line whose list names only such numbers is skipped in every size.
2. A line with a list-length issue becomes `{ kind: 'mismatch', found, sizes, starts }` in each size it is for, where
   `starts` is true for `Cast on`, `Pick up`, `Start with` and `Stitch pattern over` (section 3). So a mismatch on a
   line with an `only` prefix is grey in its sizes and has no colour in the others.
3. Everything else becomes the plain `SizeLine` of its kind.

### Counter: working a body (`src/counter/work.ts`)

```ts
export type Fixed = { take: number; leave: number };
export function fixedOf(elements: SizeElement[]): Fixed | null;    // null if any stretch inside
export function workBody(elements: SizeElement[], have: number): Work;
export function readBody(elements: SizeElement[]): Reason | null;  // what cannot be read, whatever have is
export function netChange(elements: SizeElement[]): number | Reason;   // rule 3
export function dividesWork(elements: SizeElement[]): boolean;

export type Work =
  | { kind: 'worked'; after: number }
  | { kind: 'wrong'; reason: Reason }
  | { kind: 'unreadable'; reason: Reason };
```

What each element takes and leaves is one table in `work.ts`, copied from section 4. A group worked n times takes
and leaves n times its inner sums. `workBody` follows section 4 exactly:

0. **An `Unknown` element** anywhere in the row, at any depth: unreadable (`unknown-element`, its text). No rule can
   count it, rule 3 included.
1. **No stretch at the top level** (rule 1). If any group inside holds a stretch: unreadable (`stretch-in-group`).
   Otherwise the take must equal *have*, else wrong (`row-works`: works = take, have). After = leave.
2. **A stretch at the top level** (rule 2). Let s be the first one, *before* the elements before it and *after* the
   elements after it.
   - *before* must be fixed, else unreadable (`before-stretch-not-fixed`).
   - *keep*: 0 for `to end`, n for `to last n sts`; for a stretch to a marker, 0 for `to marker` and n for
     `to n sts before marker`.
   - **A stretch to a marker** is read as if the marker were the end of the row only when *after* is fixed and takes
     exactly *keep*. Then the row goes on through the steps below like any other row, and can be wrong: on 192
     stitches, `p3, (k2, p4) to 1 st before marker, p1` has *keep* 1, *after* `p1` takes 1, *room* = 192 − 3 − 1 =
     188, and 188 is not a multiple of 6, so the row is wrong (`repeat-does-not-divide`: each 6, left 188). In every
     other case (*after* not fixed, or fixed and taking other than *keep*) the row is unreadable (`stops-at-marker`),
     and rule 3 takes it up.
   - *after*, for a stretch not to a marker: if it is fixed and takes other than *keep*, wrong (`stops-then-works`:
     keep, works). If it holds another stretch and *keep* > 0, it is worked by `workBody(after, keep)` (so the same
     rules, a marker inside included, apply to the *keep* stitches), and its wrong or unreadable is the row's. If it
     holds another stretch and *keep* is 0, unreadable (`after-stretch`).
   - *room* = *have* − before.take − *keep*. If *room* < 0, wrong (`needs-at-least`: needs = before.take + *keep*,
     have). The check of *after* comes first, then *room*, in the order section 4 lists them.
   - A plain stretch leaves *room*. A group that stretches must have a fixed inside taking at least 1 stitch, else
     unreadable (`repeat-not-fixed`); if *room* is not a multiple of its take, wrong (`repeat-does-not-divide`:
     each = take, left = room); otherwise it leaves (*room* ÷ take) × leave.
   - After = before.leave + what s leaves + (what *after* leaves, or *keep* when nothing follows s: the stitches a
     row that stops short leaves unworked are still on the needle).
3. **Rule 3.** If the result of 1 or 2 is unreadable and a stretch to a marker stands anywhere in the row, or the
   result is wrong and a `hold` stands anywhere in the row, the row is counted by `netChange`: the sum over every
   element of leave − take, a plain stretch counting 0, a group n times its inner net change, and a group that
   stretches counting 0 if one round of it leaves what it takes, else unreadable (`rounds-not-known`). If *have* +
   net < 0, wrong (`takes-away`: takes = −net, have). Otherwise worked, after = *have* + net.

Section 9 line 9, `k1, k2tog, k to marker, bo10, k to last 3 sts, ssk, k1`, goes this way: the first stretch is
`k to marker` with *keep* 0, and *after* holds `k to last 3 sts`, so the marker is not the end of the row and rule 2
calls it unreadable. Rule 3 counts −1 − 10 − 1 = −12: in size 1, 34 becomes 22 and the carried 24 becomes 12.

`dividesWork` is true when a `bo` or `hold` element stands among the row's top-level elements at neither the first
nor the last position. A `bo` or `hold` inside a group does not divide the work (section 6).

`readBody(elements)` returns the outcome of steps 0 to 3 when it is unreadable whatever *have* is, else null. Every
unreadable case above looks only at the elements, with one exception: a row with a `hold` that rules 1 and 2 call
wrong, whose group that stretches changes the count each round, is unreadable by rule 3 only on a count where it is
wrong. `readBody` is what a row uses when its count before is not known (count-size below), and that exception only
arises on a known count.

### Counter: one size (`src/counter/count-size.ts`)

```ts
export function countSize(lines: SizeLine[]): SizeResult[];
```

`countSize` folds a `SizeState` over the lines with one step function per kind. Each step returns the next state
and the line's `SizeResult`. The state is described in Data Models; this table is what each step does, read from
sections 3, 5, 6 and 7. "Grey" always forgets the other count (section 7). "Unread doubt" is `doubtUnread`;
"checked doubt" is `doubtChecked`; "doubt is set" means either is.

| Line | Count known | Count not known |
|---|---|---|
| `skipped` | `{ worked: false }`; state unchanged; not in the reach or the numbered rows | same |
| `mismatch` with `starts` | a new piece (below) with a count that is not known; then grey `sizes-mismatch`, unread doubt set | same |
| `mismatch` without `starts`, `NotNotation`, `Sizes` after line 1 | grey (`sizes-mismatch` or `not-notation`), count not known, unread doubt set, reach gets a block | same |
| `Sizes` on line 1 | no colour | no colour |
| `Note` | no colour, count stays; not in the reach | same |
| `Cast on`, `Pick up`, `Start with`, `Stitch pattern over` | new piece: count = N, or the sum, or N + M, or not known for `unknown`; other count, both doubts, numbered rows and reach cleared. No colour. A stated count on `Pick up` / `Start with` is then compared by section 7. | |
| a row line | work each time on the count the time before left (below) | `readBody` of the first body unreadable: as an unreadable row; else a fixed first body: the count becomes its take and the row is worked; else a row with a stretch: grey `count-not-known`, count = stated or not known |
| `Repeat the last` | walk the reach; work the reached lines again, then compare its own stated count | reach walked first (unreadable as below); else grey `count-not-known`, count = stated or not known |
| `Work even` | no colour, count stays, reach gets an entry that does nothing | same |
| `Count`, `Count … each side` | section 7 (below); not in the reach | count = says, no colour, both doubts cleared |
| `Set aside N` | N ≤ count: green, count − N; else red `sets-aside-too-many`, count not known; reach gets a block | no colour; reach gets a block |
| `Bind off the remaining N` | N = count: green; else red `binds-off-wrong`; count not known after; reach gets a block | no colour; reach gets a block |
| `Chart` | grey `chart`, count stays, checked doubt = `chart`, reach gets a block | same |
| `Unclear` | grey `unclear`, count not known, unread doubt set, reach gets a block | same |

**A row line** is worked as a list of bodies, one per time:

- `Row n: body` once; `Rows a-b: body` once per number; `Next row: body` once; `Next row xK: body` K times.
- **A range that runs backwards** (`Rows 7-4:`, or a body `repeat rows 7-4`): unreadable, grey `range-backwards`
  with from and to as written; the line's own range is looked at first. Nothing is remembered under its numbers.
- **A row worked 0 times** (K = 0, written `x0` or `-`) works no body and does nothing: the count stays. If the
  line states a count in this size it is compared by section 7; if not, the line has no colour
  (`{ worked: true, colour: null }`). The reach gets an entry that does nothing. Its body is not looked at.
- **A row reference.** `repeat row n` names row n; `repeat rows a-b` names rows a to b. If any named row is not in
  the numbered rows of this piece: unreadable, grey `row-never-read` with the first such number. Otherwise the line
  works the named rows in order, starting again from the first, L = max(times, number of named rows) of them, and
  each named row works every body remembered under its number. `Next row x3: repeat rows 1-2` works rows 1, 2, 1;
  `Next row: repeat rows 1-2` works rows 1 and 2; after `Row 5: repeat rows 1-2`, `repeat row 5` works the bodies
  of rows 1 and 2.
- Each body is worked by `workBody` on the count the time before left. The first wrong or unreadable time decides
  the line; the remaining times are not worked.
- **Numbered rows.** After the line, each of its numbers is remembered (replacing what was there). For an element
  body, every number remembers `[body]`. For a row reference, the j-th number remembers the bodies of the j-th
  named row worked, and the last number also remembers those of every named row after it: `Rows 3-6: repeat rows
  1-2` remembers 3 → row 1, 4 → row 2, 5 → row 1, 6 → row 2; `Row 5: repeat rows 1-2` remembers 5 → rows 1 and 2.
  A row reference that was `row-never-read` remembers nothing.
- **Reach.** An unreadable row adds a block. Any other row line, red or grey included, adds the list of bodies it
  worked or would have worked on every time (a row reference adds its resolved bodies).

Then, by section 6:

- *Unreadable*: grey with the reason; count = stated or not known; unread doubt set. The stated count is not
  compared and clears no doubt.
- *Wrong*: red with the reason, or grey with the reason and the named doubt when doubt is set; count = stated or not
  known; other count forgotten. Doubts stay as they were.
- *Worked*: count = after. Unread doubt is cleared. A stated count is compared by section 7; with none, green.
- If any time divided the work, checked doubt = `divided`, set after everything else on the line.

**`Repeat the last n lines m more times`** walks back through the reach, newest first, taking n entries. An entry is
a row line's list of bodies, an entry that does nothing (`Work even`, a row worked 0 times), or a block (an
unreadable row, a `Repeat the last` line, and every other kind of line the table marks). `Note`, `Count` and
skipped lines were never added, so they are passed over without being counted among the n. Reaching a block, or
having fewer than n entries since the start of the piece, is unreadable: grey `repeat-reaches`, count = stated or not
known, unread doubt set. Otherwise the bodies of the n entries, oldest first, each entry as many times as it was
worked, are worked m times over on the count as one sequence, with the same outcomes as a row (unread doubt cleared
when worked, checked doubt `divided` if a body divided the work). Stated counts of the reached lines are not
compared; the line's own stated count is compared once, after the last time. The `Repeat` line then adds a block to
the reach.

**A stated count (section 7)**, *says* against *made*:

- *made* not known: count = says; a `Count`, `Start with` or `Pick up` line has no colour; a row or `Repeat` line is
  grey `count-not-known`; both doubts cleared. (An unreadable row does not reach this step: see above.)
- says = made: green; both doubts cleared.
- says ≠ made, doubt set: grey `count-differs` (or `each-side-differs`) with the named doubt; count = says; both
  doubts cleared.
- says ≠ made, no doubt: red; the count stays *made*; the other count becomes `{ count: says, printed: says, made,
  line }`.

**Two counts carried.** A row, `Repeat`, `Set aside` or `Bind off the remaining` is worked on the count and on the
other count:

| Own count | Other count | Outcome |
|---|---|---|
| fits | fits | both move on; then the stated count, if any, is compared against both |
| fits | wrong | the other is forgotten; settled, kept `own`; then the stated count is compared against the one count left |
| wrong | fits | the count becomes the other's result; settled, kept `printed`; then the stated count is compared against the one count left |
| wrong | wrong | red (grey under doubt) by the own count's reason, as for one count |

"Fits" is *worked* for a row and a `Repeat`, N ≤ count for `Set aside`, N = count for `Bind off the remaining`. A
line that settles is green when its stated count, if any, equals the count left, and red with `count-differs` when it
does not; either way it records the settlement (section 7). A row that is unreadable on either count (only the rule-3
exception of `readBody`) is unreadable: grey, and the other count is forgotten.

A stated count compared against two counts: equal to the own count settles `own`, equal to the other settles
`printed`, both green; equal to neither is red by the own count, which stays, and the new printed number replaces the
other count (`{ count: says, printed: says, made: own, line: this line }`). Under doubt, settling works the same way;
a stated count equal to neither is grey, the count becomes says and the other is forgotten (section 7's doubt case,
Req 12.3). A settlement records `{ kept, made, printed, line }` from the other count, which is what the two
settlement messages need.

### Readings of `docs/notation.md` this design relies on

These follow from the text without a new rule. They are listed so they can be checked.

- **A row that stops short keeps its stitches.** For `k to last 3 sts` with nothing after it, the 3 unworked
  stitches stay on the needle and are in the count after the row ("those stitches stay as they are").
- **A row worked several times stops at its first wrong time.** The line is wrong, and section 6 then gives the count
  after the line (the stated count, or not known). The remaining times are not worked.
- **A stated count that is compared clears both doubts.** That is all four cases of section 7. An unreadable row's
  stated count is taken as the count but not compared, so it clears nothing and the row sets unread doubt. A wrong
  row's stated count is taken the same way and leaves both doubts as they were. A divided row sets checked doubt
  again after its own stated count.
- **Doubt overrides red, carrying or not.** While two counts are carried and doubt is set, a line that would be red
  is grey, and grey forgets the other count. A stated count that equals one of the two still settles under doubt
  (section 9, line 10).
- **A row worked 0 times on a count that is not known**, with a stated count in this size, is grey
  `count-not-known` and the count becomes the stated one, as section 7 says of a row line whose *made* is not known.
- **`Cast on`, `Pick up`, `Start with` and `Stitch pattern over` have no colour** unless a stated count is compared
  on a known count. Section 9 calls lines 3 to 6 green and says nothing of line 2; `Start with unknown stitches
  (24 sts)` has no colour, like a `Count` line.
- **When a row is unreadable and its count before is not known**, the row is grey for being unreadable (and sets
  doubt), not for the unknown count: what can be read is decided before the count is used. The same holds for a
  `Repeat the last` whose reach is unreadable.
- **A `Repeat the last` that is worked is a worked row** for doubt: it clears unread doubt, and sets checked doubt
  `divided` if one of its bodies divided the work.

### Output of `npm run check -- <reading.txt>`

One block per line: the line number and its text, then one row per size with the colour (`-` for none), the count
after (`?` when not known) and, for red and grey, the message from `message()`. A line that settles two carried
counts, green or not, also prints the settlement in the words of section 7 (Req 20.2): on a green line in the message
column, on a red or grey line on the next line under its message.

```
  8  Next row x2 (4, 9, 11, 15, 16, 22): k1, k2tog, k to last 3 sts, ssk, k1 (24 (24, 36, 36, 36, 38, 38) sts)
       size 1  red    34  the rows make 34, the pattern says 24
       size 2  red    34  the rows make 34, the pattern says 24
       size 3  green  36
       size 4  green  36
       size 5  green  36
       size 6  green  38
       size 7  green  38  the rows go on from 82, so the 72 printed on line 7 looks like the misprint
```

A red line that settles (line 12 was red with 34 made and 32 printed; this row fits 34 and not 32, and then its own
stated count disagrees):

```
 13  Next row: k1, k2tog, k31 (30 sts)
       size 1  red    33  the rows make 33, the pattern says 30
                          the rows go on from 34, so the 32 printed on line 12 looks like the misprint
```

A size where the line is not worked shows `-` and `not worked in this size`. Other green lines show no message.
`formatCheck(result)` builds this text, calling `message()` for the reason and for the settlement
(`settled-own` or `settled-printed`); `src/cli/check.ts` only reads the file, calls `check` and `formatCheck`, and
prints.

### Output of `npm run score`

One line per pattern, sets in the order `small`, `garments`, `clean` and patterns in folder-name order, then a blank
line and one line per set:

```
small     andreas-cable-spa-dishcloth   hit
small     autumn-leaf-shawl             miss
…
garments  1930                          hit
…
clean     clapotis                      no red
clean     fetching                      red
…

small     12 of 15 hits
garments  5 of 9 hits
clean     1 of 5 with a red line
```

The totals (15, 9, 5) are the numbers of pattern folders found, not constants. The exit status is 0 whatever the
score; it is 1 when a file cannot be read or an `expected.json` does not have the shape above (Req 19.6), with the
file's path on stderr.

## Data Models

### Notation (`src/notation/types.ts`)

```ts
export type Value = number | '-';

export type PerSize =
  | { kind: 'single'; value: number }        // 80: the same in every size
  | { kind: 'sizes'; values: Value[] }       // 80 (88, -, 96): length >= 2
  | { kind: 'dash' };                        // -

export type Source = { from: number; to?: number };               // 12|  12-14|  (to > from)
export type OnlyEntry = number | { from: number; to: number };    // 3  or  1-4  (to > from)
export type Prefixes = { source?: Source; only?: OnlyEntry[] };

export type Unit = 'row' | 'round';

export type Stop =
  | { kind: 'end' }
  | { kind: 'last'; n: PerSize }
  | { kind: 'marker'; before?: PerSize };

export type OpName =
  | 'k2tog' | 'p2tog' | 'ssk' | 'ssp' | 'dec' | 'k3tog' | 'p3tog' | 'sk2p' | 'sssk'
  | 'yo' | 'm1' | 'm1l' | 'm1r' | 'm1p' | 'kfb' | 'pfb';

export type Element =
  | { kind: 'stitch'; name: 'k' | 'p' | 'sl'; n: PerSize }
  | { kind: 'cable'; n: number; cross: 'f' | 'b' }
  | { kind: 'op'; name: OpName }
  | { kind: 'bound'; name: 'bo' | 'co' | 'hold'; n: PerSize }
  | { kind: 'group'; body: Element[]; times: PerSize }
  | { kind: 'stretch'; name: 'k' | 'p'; stop: Stop }
  | { kind: 'groupTo'; body: Element[]; stop: Stop }
  | { kind: 'unknown'; text: string };

export type Body =
  | { kind: 'elements'; elements: Element[] }              // at least one element
  | { kind: 'rowRef'; unit: Unit; from: number; to?: number };

export type Start = { kind: 'sum'; parts: PerSize[] } | { kind: 'unknown' };   // parts.length >= 1

export type Line = Prefixes & (
  | { kind: 'Sizes'; n: number }
  | { kind: 'Note'; words: string }
  | { kind: 'CastOn'; n: PerSize }
  | { kind: 'PickUp'; start: Start; stated?: PerSize }
  | { kind: 'StartWith'; start: Start; stated?: PerSize }
  | { kind: 'StitchPattern'; multiple: boolean; n: PerSize; plus?: PerSize }
  | { kind: 'Row'; unit: Unit; number: number; body: Body; stated?: PerSize }
  | { kind: 'Rows'; unit: Unit; from: number; to: number; body: Body; stated?: PerSize }
  | { kind: 'NextRow'; unit: Unit; body: Body; stated?: PerSize }
  | { kind: 'NextRowX'; unit: Unit; times: PerSize; body: Body; stated?: PerSize }
  | { kind: 'RepeatLastLines'; lines: PerSize; more: PerSize; stated?: PerSize }
  | { kind: 'WorkEven'; words: string }
  | { kind: 'Count'; n: PerSize }
  | { kind: 'CountEachSide'; n: PerSize }
  | { kind: 'SetAside'; n: PerSize }
  | { kind: 'BindOffRemaining'; n: PerSize }
  | { kind: 'Chart'; words: string }
  | { kind: 'Unclear'; words: string }
  | { kind: 'NotNotation'; text: string }
);

export type LineKind = Line['kind'];
export type Reading = Line[];
```

Notes on the model:

- `k`, `k1` and `sl` all parse to `n: { kind: 'single', value: 1 }`; the printer writes `k1`, `sl1`. The typed value
  is canonical, so print-then-parse returns it exactly (Property 1).
- A `Stitch pattern over N stitches` is `multiple: false`; `a multiple of N` is `multiple: true` with no `plus`.
  Both start the piece with N; `plus` adds M.
- `PerSize` is a named type distinct from `number` (Req 1.4). The only plain `number` fields are the ones that
  cannot be per size: `Sizes: N`, row numbers, row-reference numbers, sources, `only` entries and a cable's width
  (Req 1.5, 2.11).
- An `unknown` element and a `NotNotation` line keep their text, so nothing the reader wrote is lost.

### Counter: one size (`src/counter/project.ts`, `count-size.ts`)

```ts
export type SizeElement =                     // Element with every PerSize replaced by a number
  | { kind: 'stitch'; n: number } | { kind: 'cable'; n: number } | { kind: 'op'; name: OpName }
  | { kind: 'bound'; name: 'bo' | 'co' | 'hold'; n: number }
  | { kind: 'group'; body: SizeElement[]; times: number }
  | { kind: 'stretch'; stop: SizeStop } | { kind: 'groupTo'; body: SizeElement[]; stop: SizeStop }
  | { kind: 'unknown'; text: string };
export type SizeStop =
  | { kind: 'end' } | { kind: 'last'; n: number }
  | { kind: 'marker'; before: number };       // 0 for "to marker"

export type SizeBody = { kind: 'elements'; elements: SizeElement[] } | { kind: 'rowRef'; from: number; to: number };

export type SizeLine =
  | { kind: 'skipped' }
  | { kind: 'mismatch'; found: number; sizes: number; starts: boolean }
  | { kind: 'start'; count: number | null; stated: number | null }   // CastOn, PickUp, StartWith, StitchPattern
  | { kind: 'row'; numbers: number[]; times: number; body: SizeBody; stated: number | null }
  | { kind: 'repeat'; lines: number; more: number; stated: number | null }
  | { kind: 'count'; says: number | null; half: number | null }        // half set for "each side"
  | { kind: 'setAside'; n: number } | { kind: 'bindOff'; n: number }
  | { kind: 'workEven' } | { kind: 'note' } | { kind: 'sizes' }
  | { kind: 'chart' } | { kind: 'unclear' } | { kind: 'notNotation' };
```

For a row line, `numbers` is `[n]` for `Row n`, `[a … b]` for `Rows a-b`, `[]` for `Next row`; `times` is
`numbers.length` for `Rows a-b`, 1 for `Row n` and `Next row`, and K for `Next row xK` (0 when written `0` or `-`).

```ts
export type Doubt = 'chart' | 'divided' | 'unreadable';

export type Other = { count: number; printed: number; made: number; line: number };

export type ReachEntry =
  | { kind: 'bodies'; bodies: SizeElement[][] }   // a row line that could be read, each time it works
  | { kind: 'nothing' }                           // Work even, or a row worked 0 times
  | { kind: 'block' };                            // an unreadable row, a Repeat the last, any other kind of line

export type SizeState = {
  count: number | null;                           // null: not known
  other: Other | null;
  doubtChecked: 'chart' | 'divided' | null;       // cleared only by a stated count
  doubtUnread: boolean;                           // cleared by a stated count or a worked row
  rows: ReadonlyMap<number, readonly SizeElement[][]>;  // numbered rows of this piece
  reach: readonly ReachEntry[];                   // since the start of the piece, newest last
};

export const namedDoubt = (s: SizeState): Doubt | null =>
  s.doubtChecked ?? (s.doubtUnread ? 'unreadable' : null);
```

`namedDoubt` is the doubt a grey-instead-of-red reason carries: the checked doubt when it is set, else the unread
one (section 5).

### Reasons (`src/counter/reasons.ts`)

Every red or grey outcome carries a code and the numbers that go into its message. One code for each message of
`docs/notation.md` and Req 18.2:

| Code | Values | Message |
|---|---|---|
| `row-works` | works, have | the row works {works} stitches, and there are {have} |
| `stops-then-works` | keep, works | the row stops {keep} stitches before the end and then works {works} |
| `repeat-does-not-divide` | each, left | the repeat works {each} stitches at a time, and {left} are left for it |
| `needs-at-least` | needs, have | the row needs at least {needs} stitches, and there are {have} |
| `takes-away` | takes, have | the row takes away {takes} stitches, and there are {have} |
| `count-differs` | made, says | the rows make {made}, the pattern says {says} |
| `each-side-differs` | half, whole, made | it says {half} each side, {whole} in all, and the rows make {made} |
| `sets-aside-too-many` | sets, have | it sets aside {sets} stitches, and there are {have} |
| `binds-off-wrong` | binds, leave | it binds off {binds} stitches, and the rows before leave {leave} |
| `sizes-mismatch` | found, sizes | {found} numbers for {sizes} sizes |
| `count-not-known` | | the count before this row is not known |
| `chart` | | a chart: the count is carried over it, unchecked |
| `unclear` | | this part could not be read as rows to count |
| `settled-own` | made, printed, line | the rows go on from {made}, so the {printed} printed on line {line} looks like the misprint |
| `settled-printed` | printed, line | the rows go on from the {printed} printed on line {line}, so a row before line {line} works differently from what is written |
| `not-worked` | | not worked in this size |
| `unknown-element` | text | it cannot follow "{text}" |
| `before-stretch-not-fixed` | | the stitches before the part that runs to the end cannot be counted |
| `stops-at-marker` | | the row works to a marker, and where the marker sits is not known |
| `after-stretch` | | the row goes on after it has worked to the end |
| `repeat-not-fixed` | | the stitches inside the repeat cannot be counted |
| `stretch-in-group` | | a repeat holds a part that runs to the end |
| `rounds-not-known` | | the repeat changes the count each time, and how many times it is worked is not known |
| `row-never-read` | row | row {row} is not written out before this line |
| `range-backwards` | from, to | rows {from} to {to} run backwards, so this line was not counted |
| `repeat-reaches` | | it repeats a line that could not be followed |
| `not-notation` | | this line could not be read |

A doubt-grey outcome carries the same code plus `doubt` (the `namedDoubt`), and the message ends with ", but a chart
came before", ", but a divided row came before" or ", but a line that could not be read came before".

A row given `stops-at-marker` always has a marker, so rule 3 always takes it up and the knitter sees rule 3's
outcome instead. `stretch-in-group` is seen when no marker stands in the row; with one, rule 3 takes the row up.

```ts
export type ReasonValues = {
  'row-works': { works: number; have: number };
  'count-differs': { made: number; says: number };
  'unknown-element': { text: string };
  // … one entry per code of the table
};
export type ReasonCode = keyof ReasonValues;
export type Reason = { [C in ReasonCode]: { code: C; values: ReasonValues[C]; doubt?: Doubt } }[ReasonCode];
```

### Result (`src/counter/result.ts`)

```ts
export type Colour = 'green' | 'red' | 'grey';

export type Settlement = { kept: 'own' | 'printed'; made: number; printed: number; line: number };

export type SizeResult =
  | { worked: false }                                   // not worked in this size; no colour
  | { worked: true; colour: Colour | null; count: number | null; reason?: Reason; settles?: Settlement };

export type LineResult = { line: number; source?: Source; text: string; kind: LineKind; sizes: SizeResult[] };

export type Result = { sizes: number; lines: LineResult[] };
```

`reason` is present exactly when the colour is red or grey. `settles` may stand on a green, red or grey line.
`count` is the count after the line, `null` when not known; while two counts are carried it is the counter's own.
`text` is the line as written, trimmed.

### Messages (`src/messages.ts`)

```ts
export function message(code: string, values: Readonly<Record<string, number | string>>): string;
export function plural(n: number, one: string, many: string): string;   // one when n is 1, else many
```

One `switch` over the codes of the table. An unknown code throws `Error('unknown message code: …')` (Req 18.5).
When `values.doubt` is set, the doubt ending is appended. This is the only place in `src/` that holds words shown to
a knitter.

`plural` serves every noun and verb next to a number (Req 18.6): `${n} ${plural(n, 'stitch', 'stitches')}`,
`there ${plural(n, 'is', 'are')} ${n}`, `${left} ${plural(left, 'is', 'are')} left for it`,
`${sizes} ${plural(sizes, 'size', 'sizes')}`. So "the row works 1 stitch, and there is 1" and "the repeat works 6
stitches at a time, and 1 is left for it".

### Score (`src/score/score.ts`)

```ts
export type Hit = { part: [number, number]; lines: number[]; sizes: 'all' | number[]; corrected: number[] };
export type Expected = { title: string; sizes: number; hits?: Hit[] };
export type PatternScore =
  | { set: 'small' | 'garments'; name: string; hit: boolean }
  | { set: 'clean'; name: string; red: boolean };

export function parseExpected(json: unknown, file: string): Expected;   // throws on a wrong shape
export function isHit(expected: Expected, original: Result, corrected: Result): boolean;
export function hasRed(result: Result): boolean;
export function formatScore(scores: PatternScore[]): string;
```

`isHit` applies the two rules of `sets/README.md` literally: some entry and some size (all of 1 … `expected.sizes`
for `"all"`) where the first line inside `part` that is red in that size is one of `lines`, and none of the
`corrected` lines of `corrected.txt` is red in that size. `hits` is required for `small/` and `garments/`.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

The notation's parser and the counter are pure functions over text and plain data, which is where property tests
pay off. The commands, the files in `sets/` and the hook are I/O and are covered by example and integration tests
instead (see Testing Strategy).

"A consistent reading" below is one built by the test's own generator, which keeps a simple count as it goes: it
emits a row only if the row fits that count, and changes the count by the row's leaves minus takes; every stated
count it writes is that count. This model does no section-4 reasoning beyond that arithmetic, so it is independent
of `work.ts`.

### Property 1: Print then parse is the identity

*For any* typed reading (every line kind, with and without `source` and `only` prefixes, per-size numbers in every
form including `-` inside a list, nested groups, every stretch form, row references, unknown elements and
`NotNotation` lines), `parseReading(printReading(r))` is deeply equal to `r`, and no line comes back as
`NotNotation` unless it was one.

**Validates: Requirements 1.2, 1.3, 1.5, 1.6, 2.2, 2.3, 2.5, 2.6, 2.7, 3.1, 3.3, 3.4, 4.1, 4.2, 4.3, 22.1**

### Property 2: A fixed row changes the count by its leaves minus takes

*For any* fixed row body b (stitches, cables, decreases, increases, `bo`, `co`, `hold`, nested groups) and any
extra ≥ 0, a one-size reading `Cast on T stitches` + `Next row: b` with T = take(b) gives a green row whose count
after is T + Σ(leave − take); `Cast on T + extra stitches` + `Next row: b, k to end` gives a green row whose count
after is T + extra + Σ(leave − take); and `Start with unknown stitches` + `Next row: b` gives a green row whose
count after is T + Σ(leave − take).

**Validates: Requirements 7.1, 7.4, 7.5, 8.6, 22.2**

### Property 3: Each size counts on its own

*For any* reading with N sizes in which every per-size list has length 1 or N (and `only` lists that may name sizes
above N), and any size i, the result of `check` on the reading in size i equals the result of `check` on the
one-size reading built from it (every list replaced by its i-th value, every line outside its `only` list removed,
`Sizes: 1` as first line) for every kept line: same colour, count, reason and settlement, with settlement line
numbers mapped from the full reading to the one-size one. Every removed line is `{ worked: false }` in size i.

**Validates: Requirements 5.1, 5.2, 5.5, 17.3, 22.3**

### Property 4: The parser is total

*For any* text, `parseReading` does not throw and returns one line per line of the text that is not blank, in
order; inserting blank lines anywhere gives an equal reading; and a line that does not begin with a keyword of the
notation is `NotNotation` carrying its text.

**Validates: Requirements 2.1, 2.4**

### Property 5: Case and spacing around punctuation do not matter

*For any* typed reading whose lines carry no free words and no unknown elements, parsing the printed text after
changing the case of any letters, or after adding or removing spaces next to `,`, `(`, `)`, `:`, `|`, `-` and `+`,
gives back the same reading.

**Validates: Requirements 2.8, 2.9**

### Property 6: A consistent reading has no red line, and its counts are the model's

*For any* consistent one-size reading (cast on, fixed rows, rows with `to end` and `to last n sts`, groups that
stretch over a room they divide, `Rows a-b`, `Next row xK`, `repeat row` and `repeat rows`, `Repeat the last n lines
m more times` over rows that fit every time, `Work even`, `Count` lines, `Set aside` within the count, and correct
stated counts on any line), no line is red or grey, every line with a stated count is green, and the count after
each line equals the model's count.

**Validates: Requirements 8.1, 10.1, 10.2, 11.2, 11.4, 12.1, 14.1, 15.4**

### Property 7: A fixed row on the wrong count

*For any* fixed row body b and any count c ≠ take(b): if b holds no `hold`, the row on c is red `row-works` with
works = take(b) and have = c; if b holds a `hold`, the row is red `takes-away` when c + Σ(leave − take) < 0, and
otherwise green with count c + Σ(leave − take).

**Validates: Requirements 7.2, 7.3, 9.2**

### Property 8: A marker that is not the end of the row is counted by the row's changes

*For any* row `P, M, R` where P is fixed, M is a plain stretch to a marker with *keep* k (`to marker` or
`to k sts before marker`), and R either holds at least one more stretch (`to end`, `to last n sts`, or to a marker;
plain, or a group that stretches and leaves what it takes) or is fixed and takes other than k, and *for any* count c:
the row is red `takes-away` when c + net < 0 and otherwise green with count c + net, where net is Σ(leave − take)
over the fixed elements of P and R.

**Validates: Requirements 8.9, 9.1, 9.4, 9.5**

### Property 9: One misprint makes one red line

*For any* consistent one-size reading and any one of its lines that states a count, replacing that stated count by
a different number v ≥ 1 makes that line red (`count-differs`, made = the model's count, says = v) and no other line
red; and the first later line that settles, if there is one, settles `own` with made, printed = v and the misprinted
line's number.

**Validates: Requirements 12.4, 12.5, 12.6, 17.2**

### Property 10: No red line while a chart's doubt lasts

*For any* one-size reading made of a cast on, then a `Chart` line, then rows (on any count, so many are wrong),
`Set aside`, `Bind off the remaining`, `Count` lines, `Work even` and `Note` lines, without `Unclear`, unknown
elements, markers, row references or rows that divide the work: no line after the `Chart`, up to and including the
first line that states a count, is red; each such line that would be red without the `Chart` is grey and its reason
carries `doubt: 'chart'`.

**Validates: Requirements 12.3, 13.3, 13.4, 13.5**

### Property 11: A list of the wrong length greys its line in the sizes it is for

*For any* reading with N sizes and any line, with or without an `only` prefix, that holds a per-size list of length
L ≥ 2 with L ≠ N: in every size the line is for, it is grey `sizes-mismatch` (found = L, sizes = N) and its count is
not known; in every other size it is `{ worked: false }`.

**Validates: Requirements 5.4**

### Property 12: A new piece starts clean

*For any* reading A and any reading B whose first line starts a piece (`Cast on`, `Pick up`, `Start with` or
`Stitch pattern over`), the results of B's lines in `check(A + B)` equal the results of `check(B)` (with the same
`Sizes:` line in front of both), line numbers in settlements shifted by A's length.

**Validates: Requirements 6.1, 11.1**

### Property 13: The result has one entry per line and size, and sources change nothing

*For any* reading, the result has one `LineResult` per non-blank line, numbered 1, 2, … in order, each with
`result.sizes` size results; a reason is present exactly on red and grey size results. Adding, removing or changing
the `source` prefixes changes only the `source` fields of the result, which equal the prefixes as written.

**Validates: Requirements 17.1, 17.5**

### Property 14: Messages use knitters' words, only the reason's numbers, and the singular for 1

*For any* reason code with any non-negative numbers (and any doubt kind), `message` returns a non-empty string that
contains none of the words "token", "parse", "node", "state", "notation"; every number in it is one of the values
passed in; and it contains none of "1 stitches", "1 sizes", "are 1" or "1 are" as whole words. *For any* string that
is not a code, `message` throws.

**Validates: Requirements 18.4, 18.5, 18.6**

### Property 15: A marker that the rest of the row closes is the end of the row

*For any* fixed P, any stretch S to a marker with *keep* k (plain, or a group whose inside is fixed and takes at
least 1 stitch), any fixed Q that takes exactly k, and any count c ≥ 1: on `Cast on c stitches`, the row
`P, S, Q` gives the same colour, count and reason as the row with S's stop replaced by `to end` (k = 0) or
`to last k sts`.

**Validates: Requirements 8.7, 8.8**

### Property 16: Lines passed over do not change what `Repeat the last` works

*For any* consistent one-size reading that ends in `Repeat the last n lines m more times`, inserting among the lines
it reaches any number of `Note` lines, `Count` lines stating the model's count at that point, and lines with the
prefix `Size 2 only:` (which names no size in a one-size reading) leaves the colour, count and reason of the
`Repeat the last` line unchanged.

**Validates: Requirements 10.3, 5.5**

## Error Handling

- **The parser never throws.** Anything it cannot read becomes a `NotNotation` line or an `Unknown` element with
  its text. Bad input is a grey line, never an exception (Property 4).
- **The counter never throws on a parsed reading.** Every case section 4 calls unreadable or wrong is a value
  (`Work`), and every grey and red outcome has a reason code. The only `throw` in `src/counter` would be an
  exhaustiveness check on a `switch` over a union (`const never: never = x`), which the compiler proves unreachable.
- **Messages.** `message` throws on a code it does not know (Req 18.5). This is a programming error, not a knitter's.
- **`npm run check`.** No path: `usage: npm run check -- <reading.txt>` on stderr, exit 1. A file that cannot be
  read: the path and the system's reason on stderr, exit 1 (Req 20.3, 20.4). Otherwise exit 0, whatever the colours.
- **`npm run score`.** A missing `original.txt`, `corrected.txt`, `reading.txt` or `expected.json`, a JSON syntax
  error, or an `expected.json` without the fields of Data Models (for `small/` and `garments/`, `hits` with
  `part`, `lines`, `sizes`, `corrected`): the path and what is wrong on stderr, exit 1, before anything is printed to
  stdout (Req 19.6).
- **Nothing in `sets/` is written.** Both commands open files for reading only.

## Testing Strategy

Tests run with `npm test`: `tsc --noEmit` on the whole project, `tsc -p tsconfig.core.json --noEmit` on
`src/notation` and `src/counter` alone (no `@types/node`, no DOM: any platform API fails here), then
`node --import tsx --test "test/**/*.test.ts"`. One test file per module (structure steering).

### Unit tests

- **`test/notation.test.ts`.** Parsing of every line kind and element from the tables above; the forms the frozen
  sets use (`Sizes 1 only:`, `k3 (1, 3, 1)`, `x7 (8, 9, 10)`, `(k2, p4) to 1 sts before marker`,
  `to 1 st before center stitch`, `repeat rows 1-2`, `p to last st`); a stated count after a group
  (`(k2, p2) x3 (24 sts)`); `c4 (6)f` as an unknown element with its text; the printer's canonical forms of Req 3.2
  to 3.4.
- **`test/counter.test.ts`.** At least one test per rule:
  - rule 1 right and wrong; an unknown element anywhere;
  - rule 2's room, the part after the stretch, the second stretch on *keep* > 0, the second stretch on *keep* 0
    (`after-stretch`), the group that does or does not divide, the row that stops short;
  - markers read as the end of the row: `k2, k to marker` and `k to 3 sts before marker, k3` green; on 192
    stitches, `p3, (k2, p4) to 1 st before marker, p1` red `repeat-does-not-divide` (each 6, left 188), and the same
    row as `Rounds 6-9:` red on its first time; `k to marker, k2` with *keep* 0 taking 2 goes to rule 3;
  - rule 3 for a marker that is not the end (`k1, k2tog, k to marker, bo10, k to last 3 sts, ssk, k1` on 24 gives
    12) and for a hold, with its "takes away" red and the group that changes each round;
  - what divides the work: `k2, bo2, k2` does; `bo2, k to end`, `k to last 2 sts, bo2` and `(k2, bo2, k2) x3` do not;
  - each line kind of section 6; the four cases of section 7; every row of the two-count table, including `Set
    aside` and `Bind off the remaining`; a row that settles and whose stated count then disagrees (red, with the
    settlement);
  - the two doubts: each kind, what clears each (a worked row clears only unread doubt; a stated count clears both;
    an unreadable row with a stated count takes the count and keeps doubt), which one a message names (`Chart` then
    `Unclear`, and `Unclear` then `Chart`), and each message ending;
  - `NotNotation`, `Sizes:` not on line 1, and a wrong-length list: grey, count not known, unread doubt set; a
    `Cast on 18 (21) stitches` in 5 sizes after numbered rows still starts a piece (a later `repeat row 1` is
    `row-never-read`); a wrong-length list on a `Size 2 only:` line is grey in size 2 and not worked elsewhere;
  - `only` numbers above N: `Size 6 only:` in 5 sizes is worked nowhere, `Sizes 2, 9 only:` in size 2;
  - rows worked 0 times (`x0` and `x-`): with a stated count, right and wrong; without one, no colour; on a count
    that is not known with a stated count, grey `count-not-known`;
  - `Repeat the last`: passing over `Note`, `Count` and lines outside their `only` list; counting `Work even` and a
    row worked 0 times among the n; reaching each other kind of line, an unreadable row, an earlier `Repeat the last`
    and the start of the piece (grey `repeat-reaches`); working a red row again; the reached lines' stated counts
    not compared, its own compared once;
  - row references: `repeat row` to a row never read; `Next row x3: repeat rows 1-2` works 1, 2, 1; `Rows 3-6:
    repeat rows 1-2` works 1, 2, 1, 2 and remembers 3 → 1, 4 → 2, 5 → 1, 6 → 2; after `Row 5: repeat rows 1-2`,
    `Next row: repeat row 5` works rows 1 and 2;
  - `Start with unknown stitches (24 sts)` and `Pick up unknown stitches (24 sts)`: no colour, count 24;
  - each meaning of `-`; `Count` with `-` and `0`; a reading with no `Sizes:` line; `Stitch pattern over` with the
    rows of `sets/garments/petrol/original.txt` lines 2 to 7 written out as a test reading of the notation (no
    pattern text).
- **`test/worked-example.test.ts`.** The reading of section 9 as a string, and a table of the expected result for
  every line and size (below).
- **`test/messages.test.ts`.** For each code, the exact wording with sample numbers; the singular for 1 in every
  code with a number ("1 stitch", "there is 1", "1 is left for it", "2 numbers for 1 size"); each doubt ending; a
  thrown error for an unknown code.
- **`test/score.test.ts`.** `isHit` on hand-made `Result`s: a hit; an earlier false red inside `part` that makes a
  later right red a miss; a red outside `part` that is ignored; a corrected line still red; `sizes` as `"all"` and
  as a list; two entries where only the second hits. `hasRed`. `parseExpected` on the real shapes and on broken ones.
  `formatScore` layout.
- **`test/cli.test.ts`.** `formatCheck` on a small result (colours, `-`, `?`, messages, not worked, a green line that
  settles and a red line that settles). Spawning `node --import tsx src/cli/check.ts` with no argument and with a
  missing path: non-zero exit and a message on stderr.

**The worked example.** Expected result of section 9, by line (sizes 1 to 7), traced against the rules above:

| Line | Colour | Count after | Notes |
|---|---|---|---|
| 1 | none | ? | |
| 2 | none | 66, 72, 80, 86, 92, 98, 106 | |
| 3 | green | 64, 70, 78, 84, 90, 96, 104 | rule 2: room 60, 66, 74, 80, 86, 92, 100 |
| 4 | green | 56, 62, 70, 76, 82, 88, 96 | reaches line 3, works it 4 more times |
| 5 | green | 50, 54, 62, 66, 72, 76, 84 | `bo` first: does not divide |
| 6 | green | 48, 52, 60, 64, 70, 74, 82 | |
| 7 | green × 6, red in size 7 | 38, 42, 54, 58, 66, 70, 82 | reaches line 6; size 7 works it 0 times: `count-differs` made 82, says 72; carries 72 |
| 8 | red in sizes 1, 2; green in 3 to 7 | 34, 34, 36, 36, 36, 38, 38 | sizes 1, 2: made 34, says 24, carry 24; size 7: 22 rows fit 82 (→ 38) and 72 (→ 28), 38 equals the own count: settles `own` (made 82, printed 72, line 7) |
| 9 | green | 22 in every size | rule 2 unreadable (marker, *keep* 0, a stretch after), rule 3: −12 in sizes 1, 2, −14 in 3 to 5, −16 in 6, 7; sizes 1, 2 carry 12 beside 22; divides the work: checked doubt `divided` |
| 10 | green | 22 in every size | 11 each side, 22 in all; sizes 1, 2 settle `own` (made 34, printed 24, line 8); doubt cleared |
| 11 | green | 11 | |
| 12 to 15 | green | 9, 8, 6, 5 | |
| 16 | red | 3 (its stated count) | `needs-at-least` needs 6, have 5 |

Section 9 names size 1 at lines 9 and 10; size 2 carries the same 34 and 24 into line 9 and is settled the same way.

### Property tests

- Library: `fast-check`, run under `node --test` through `tsx`. Nothing written from scratch.
- Each property of the section above is one `test(…)` calling `fc.assert(fc.property(…), { numRuns: 100 })` or
  more (Property 1 and Property 3 use 300, since their generators cover the most forms).
- Each test carries a comment with the tag `Feature: counter, Property {n}: {title}`.
- `test/notation.property.test.ts`: Properties 1, 4, 5, with the typed-reading arbitrary. The arbitrary builds only
  canonical values (a single 1 rather than a bare `k`, `to > from` in ranges, lists of length ≥ 2, free words of
  lower-case letters and digits separated by single spaces, unknown element texts that match no element and hold no
  comma or bracket).
- `test/counter.property.test.ts`: Properties 2, 3, 6 to 13, 15 and 16. The consistent-reading generator of
  Properties 6, 9 and 16 lives in this file. The one-size projection used by Property 3 is written in the test from
  the typed reading (not by calling `src/counter/project.ts`), so the property checks the counter against section
  2's definition.
- `test/messages.test.ts`: Property 14.

### Integration and smoke

- `npm run score` on the frozen sets, by hand after the build: it must read all 29 patterns and print three totals.
  Its numbers are the result being measured, not a test that passes or fails.
- The hook: save a file under `src/counter/`, in the CLI and in the IDE, and see the agent run the score, compare it with `docs/score.txt`, say the three totals and name each case that changed. Kiro runs it; there is nothing to unit-test.
