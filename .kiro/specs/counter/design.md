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
src/counter/work.ts       workBody (rules 1, 2, 3 of section 4), fixedOf, netChange, dividesWork
src/counter/count-size.ts SizeState, step functions for each kind of line, countSize
src/counter/check.ts      check(text): Result
src/messages.ts           message(code, values): string
src/score/score.ts        parseExpected, isHit, hasRed, formatScore
src/cli/check.ts          npm run check: reads the file, prints formatCheck(result)
src/cli/format-check.ts   formatCheck(result): string
src/cli/score.ts          npm run score: reads sets/, prints formatScore(report)
test/notation.test.ts           parser and printer examples
test/notation.property.test.ts  Properties 1, 4, 5
test/counter.test.ts            one test per rule of sections 4 to 7
test/counter.property.test.ts   Properties 2, 3, 6 to 13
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

`.kiro/hooks/score-on-save.json`, in the v1 schema ([Kiro: Hooks in 1.0](https://kiro.dev/docs/ide/whats-new-v1/hooks/)):

```json
{
  "version": "v1",
  "hooks": [
    {
      "name": "score-on-save",
      "description": "Run the score on the frozen sets when the notation or the counter changes.",
      "trigger": "PostFileSave",
      "matcher": "(^|/)src/(notation|counter)/",
      "action": { "type": "command", "command": "npm run score" }
    }
  ]
}
```

The matcher is a regex tested against the saved file's path. Anchoring on `(^|/)` matches both a relative and an
absolute path and does not match a folder that merely ends in `src`. Kiro's page describes `PostFileSave` as firing
when a file is saved or modified by the agent; whether it also fires on a save made by hand in the editor is not
stated there (see Open questions).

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

A part that matches none of these is an `Unknown` element holding its text (Req 2.7). A group's inner body is parsed
by the same rules, so groups nest.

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
| stitch count, `bo`/`co`/`hold`, group's times, stretch's `last`/`before`, cast-on, pick-up, start, stitch pattern, `Set aside`, `Bind off the remaining`, `Repeat the last`'s two numbers | `0` |
| stated count on a line, `Count`, `Count … each side` | nothing stated (`null`); for `Count` and `Count … each side`, `0` is also nothing stated |
| `Next row x…` times | the row is not worked in this size |

A line outside its `only` list becomes `{ kind: 'skipped' }`. A line with a list-length issue becomes
`{ kind: 'mismatch', found, sizes }` in every size. Everything else becomes the plain `SizeLine` of its kind.

### Counter: working a body (`src/counter/work.ts`)

```ts
export type Fixed = { take: number; leave: number };
export function fixedOf(elements: SizeElement[]): Fixed | null;    // null if any stretch inside
export function workBody(elements: SizeElement[], have: number): Work;
export function netChange(elements: SizeElement[]): number | Unreadable;   // rule 3
export function dividesWork(elements: SizeElement[]): boolean;

export type Work =
  | { kind: 'worked'; after: number }
  | { kind: 'wrong'; reason: Reason }
  | { kind: 'unreadable'; reason: Reason };
```

What each element takes and leaves is one table in `work.ts`, copied from section 4. A group worked n times takes
and leaves n times its inner sums. `workBody` follows section 4 exactly:

1. **No stretch at the top level** (rule 1). If any group inside holds a stretch: unreadable. If any element is
   `Unknown`: unreadable (`unknown-element`). Otherwise the take must equal *have*, else wrong
   (`row-works`: works = take, have). After = leave.
2. **A stretch at the top level** (rule 2). Let s be the first stretch.
   - The elements before s must be fixed, else unreadable (`before-stretch-not-fixed`).
   - *keep*: 0 for `to end`, n for `to last n sts`. A stretch to a marker has no known *keep*: unreadable
     (`stops-at-marker`), which rule 3 then takes up because the row stretches to a marker.
   - The elements after s: if they are fixed and take other than *keep*, wrong (`stops-then-works`: keep, works).
     If they hold another stretch and *keep* > 0, they are worked by `workBody(after, keep)`, and its wrong or
     unreadable is the row's. If they hold another stretch and *keep* is 0, unreadable (`after-stretch`).
   - *room* = *have* − before.take − *keep*. If *room* < 0, wrong (`needs-at-least`: needs = before.take + *keep*,
     have). The check of the part after s comes first, then *room*, in the order section 4 lists them.
   - A plain stretch leaves *room*. A group that stretches must have a fixed inside taking at least 1 stitch, else
     unreadable (`repeat-not-fixed`); if *room* is not a multiple of its take, wrong (`repeat-does-not-divide`:
     each = take, left = room); otherwise it leaves (*room* ÷ take) × leave.
   - After = before.leave + what s leaves + (the part after s leaves, or *keep* when nothing follows s: the
     stitches a row that stops short leaves unworked are still on the needle).
3. **Rule 3.** If the result of 1 or 2 is unreadable and a stretch to a marker stands anywhere in the row, or the
   result is wrong and a `hold` stands anywhere in the row, the row is counted by `netChange`: the sum over every
   element of leave − take, a plain stretch counting 0, a group n times its inner net change, and a group that
   stretches counting 0 if one round of it leaves what it takes, else unreadable (`rounds-not-known`). An `Unknown`
   element anywhere is unreadable. If *have* + net < 0, wrong (`takes-away`: takes = −net, have). Otherwise worked,
   after = *have* + net.

`dividesWork` is true when a `bo` or `hold` element stands at the row's top level at neither the first nor the last
position (section 6).

Unreadable never depends on *have*: each unreadable case above looks only at the elements. So when two counts are
carried, a row is unreadable on both or on neither.

### Counter: one size (`src/counter/count-size.ts`)

```ts
export function countSize(lines: SizeLine[]): SizeResult[];
```

`countSize` folds a `SizeState` over the lines with one step function per kind. Each step returns the next state
and the line's `SizeResult`. The state is described in Data Models; this table is what each step does, read from
sections 3, 5, 6 and 7. "Grey" always forgets the other count (section 7).

| Line | Count known | Count not known |
|---|---|---|
| `skipped` | `{ worked: false }`, state unchanged, not added to the reach | same |
| `mismatch`, `NotNotation`, `Sizes` after line 1 | grey (`sizes-mismatch` or `not-notation`), count not known, doubt `unreadable`, reach blocked | same |
| `Sizes` on line 1 | no colour | no colour |
| `Note` | no colour, count stays, reach blocked | same |
| `Cast on`, `Pick up`, `Start with`, `Stitch pattern over` | new piece: count = N, or the sum, or N + M, or not known for `unknown`; other count, doubt, numbered rows and reach cleared. No colour. A stated count on `Pick up` / `Start with` is then compared by section 7. | |
| a row line | work each time on the count the time before left (below) | a fixed first body: the count becomes its take and the row is worked; a row with a stretch: grey `count-not-known`, count = stated or not known |
| `Repeat the last` | work the reached lines again, then compare its own stated count | grey `count-not-known`, count = stated or not known |
| `Work even` | no colour, count stays, reach gets an entry that does nothing | same |
| `Count`, `Count … each side` | section 7 (below); reach blocked | count = says, no colour, doubt cleared |
| `Set aside N` | N ≤ count: green, count − N; else red `sets-aside-too-many`, count not known | no colour |
| `Bind off the remaining N` | N = count: green; else red `binds-off-wrong`; count not known after | no colour |
| `Chart` | grey `chart`, count stays, doubt `chart`, reach blocked | same |
| `Unclear` | grey `unclear`, count not known, doubt `unreadable`, reach blocked | same |

**A row line** is worked as a list of bodies, one per time:

- `Row n: body` once; `Rows a-b: body` once per number; `Next row: body` once; `Next row xK: body` K times (K = 0
  works it no times; a `-` means the row is not worked in this size: `{ worked: false }`, and the reach gets an
  entry that does nothing).
- A body `repeat row n` is the bodies remembered for row n; `repeat rows a-b` cycles the remembered bodies of rows
  a to b, `max(numbers on the line, b − a + 1)` of them (section 4, "Rows by number"). A row number never read in
  this piece: grey `row-never-read`, doubt `unreadable`.
- Each body is worked by `workBody` on the count the time before left. The first wrong or unreadable time decides
  the line. Afterwards the numbered rows of the line are remembered, and the reach gets the line's list of bodies
  (or a blocking entry if a body held an `Unknown` element).

Then, by section 6:

- *Unreadable*: grey with the reason; count = stated or not known; doubt `unreadable`.
- *Wrong*: red with the reason, or grey with the reason and the doubt when doubt is set; count = stated or not
  known; other count forgotten.
- *Worked*: count = after. A stated count is compared by section 7; with none, green. Doubt `unreadable` is cleared.
- If any time divided the work, doubt `divided` is set after everything else on the line.

**`Repeat the last n lines m more times`** walks back n entries in the reach. An entry is a row line's list of bodies,
a `Work even` line or a row not worked in this size (both do nothing), or a block. Reaching a block or the start of
the piece is grey `repeat-reaches`. Otherwise the bodies of those entries, oldest first, are worked m times over on
the count, as one sequence, with the same outcomes as a row. Stated counts of the reached lines are not compared;
the line's own stated count is compared once at the end. The `Repeat` line then adds a block to the reach.

**A stated count (section 7)**, *says* against *made*:

- *made* not known: count = says; a row or `Repeat` line is grey `count-not-known`; doubt cleared.
- says = made: green; doubt cleared.
- says ≠ made, doubt set: grey `count-differs` (or `each-side-differs`) with the doubt; count = says; doubt cleared.
- says ≠ made, no doubt: red; the count stays *made*; the other count becomes `{ count: says, printed: says, made,
  line }`.

**Two counts carried.** A row, `Repeat`, `Set aside` or `Bind off the remaining` is worked on the count and on the
other count:

| Own count | Other count | Outcome |
|---|---|---|
| fits | fits | both move on; then the stated count, if any, is compared against both |
| fits | wrong | green; the other is forgotten; settled, kept `own` |
| wrong | fits | green; the count becomes the other's result; settled, kept `printed` |
| wrong | wrong | red (grey under doubt) by the own count's reason, as for one count |

"Fits" is *worked* for a row and a `Repeat`, N ≤ count for `Set aside`, N = count for `Bind off the remaining`.
A stated count compared against two counts: equal to the own count settles `own`, equal to the other settles
`printed`, both green; equal to neither is red by the own count, which stays, and the new printed number replaces the
other count (`{ count: says, printed: says, made: own, line: this line }`). Under doubt, a stated count equal to
neither is grey, the count becomes says and the other is forgotten (section 7's doubt case, Req 12.3). A settlement
records `{ kept, made, printed, line }` from the other count, which is what the two settlement messages need.

### Readings of `docs/notation.md` this design relies on

These follow from the text without a new rule. They are listed so they can be checked.

- **A row that stops short keeps its stitches.** For `k to last 3 sts` with nothing after it, the 3 unworked
  stitches stay on the needle and are in the count after the row ("those stitches stay as they are").
- **A row worked several times stops at its first wrong time.** The line is wrong, and section 6 then gives the count
  after the line (the stated count, or not known). The remaining times are not worked.
- **Any stated count that is taken clears doubt.** All four cases of section 7 that apply under doubt clear it, and
  chart and divided-row doubt last "until a count is stated". A divided row sets doubt again after its own stated
  count.
- **Doubt overrides red, carrying or not.** While two counts are carried and doubt is set (section 9, line 9 to
  line 10), a line that would be red is grey, and grey forgets the other count.
- **`Next row x-`** is not worked in this size, including its stated count. **`Next row x0`** is worked zero times
  and its stated count is compared against the count before it (`sets/garments/1930/original.txt` line 75).
- **Lines outside an `only` list** are taken out before a size is counted, as section 2 defines; they leave no
  trace in the reach of `Repeat the last` or in the numbered rows (see Open questions, Q1).
- **`Cast on`, `Pick up`, `Start with` and `Stitch pattern over` have no colour** unless a stated count is compared.
  Section 9 calls lines 3 to 6 green and says nothing of line 2.
- **When the count is not known and a row is unreadable**, the row is grey for being unreadable (and sets doubt),
  not for the unknown count: what can be read is decided before the count is used.

### Output of `npm run check -- <reading.txt>`

One block per line: the line number and its text, then one row per size with the colour (`-` for none), the count
after (`?` when not known) and, for red and grey, the message from `message()`.

```
  7  Repeat the last 1 lines 5 (5, 3, 3, 2, 2, 0) more times (38 (42, 54, 58, 66, 70, 72) sts)
       size 1  green  38
       size 2  green  42
       size 3  green  54
       size 4  green  58
       size 5  green  66
       size 6  green  70
       size 7  red    82  the rows make 82, the pattern says 72
```

A size where the line is not worked shows `-` and `not worked in this size`. A green line that settles two counts
shows no message, as Req 20.2 says (see Open questions, Q14). `formatCheck(result)` builds this text;
`src/cli/check.ts` only reads the file, calls `check` and `formatCheck`, and prints.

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
  (see Open questions on the cable).
- An `unknown` element and a `NotNotation` line keep their text, so nothing the reader wrote is lost.

### Counter: one size (`src/counter/project.ts`, `count-size.ts`)

```ts
export type SizeElement =                     // Element with every PerSize replaced by a number
  | { kind: 'stitch'; n: number } | { kind: 'cable'; n: number } | { kind: 'op'; name: OpName }
  | { kind: 'bound'; name: 'bo' | 'co' | 'hold'; n: number }
  | { kind: 'group'; body: SizeElement[]; times: number }
  | { kind: 'stretch'; stop: SizeStop } | { kind: 'groupTo'; body: SizeElement[]; stop: SizeStop }
  | { kind: 'unknown'; text: string };
export type SizeStop = { kind: 'end' } | { kind: 'last'; n: number } | { kind: 'marker' };

export type SizeBody = { kind: 'elements'; elements: SizeElement[] } | { kind: 'rowRef'; from: number; to: number };

export type SizeLine =
  | { kind: 'skipped' }
  | { kind: 'mismatch'; found: number; sizes: number }
  | { kind: 'start'; count: number | null; stated: number | null }   // CastOn, PickUp, StartWith, StitchPattern
  | { kind: 'row'; numbers: number[]; times: number | null; body: SizeBody; stated: number | null }
  | { kind: 'repeat'; lines: number; more: number; stated: number | null }
  | { kind: 'count'; says: number | null; half: number | null }        // half set for "each side"
  | { kind: 'setAside'; n: number } | { kind: 'bindOff'; n: number }
  | { kind: 'workEven' } | { kind: 'note' } | { kind: 'sizes' }
  | { kind: 'chart' } | { kind: 'unclear' } | { kind: 'notNotation' };
```

For a row line, `numbers` is `[n]` for `Row n`, `[a … b]` for `Rows a-b`, `[]` for `Next row`; `times` is the
number of times (`numbers.length` or 1 for those, K for `Next row xK`, `null` when `-` says the row is not worked).

```ts
export type Doubt = 'chart' | 'divided' | 'unreadable';

export type Other = { count: number; printed: number; made: number; line: number };

export type ReachEntry =
  | { kind: 'bodies'; bodies: SizeElement[][] }   // a row line, each time it was worked
  | { kind: 'nothing' }                           // Work even, or a row not worked in this size
  | { kind: 'block' };                            // any other line, a row whose body held an unknown element

export type SizeState = {
  count: number | null;                           // null: not known
  other: Other | null;
  doubt: Doubt | null;
  rows: Readonly<Record<number, SizeElement[][]>>; // numbered rows of this piece
  reach: readonly ReachEntry[];                   // since the start of the piece, newest last
};
```

### Reasons (`src/counter/reasons.ts`)

Every red or grey outcome carries a code and the numbers that go into its message. One code for each message of
`docs/notation.md`, plus codes for the unreadable cases section 4 names without a wording:

| Code | Values | Message (from `docs/notation.md` unless marked *proposed*) |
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
| `unclear` | | the reader could not put this in the notation |
| `settled-own` | made, printed, line | the rows go on from {made}, so the {printed} printed on line {line} looks like the misprint |
| `settled-printed` | printed, line | the rows go on from the {printed} printed on line {line}, so a row before line {line} works differently from what is written |
| `not-worked` | | not worked in this size |
| `unknown-element` | text | *proposed:* the counter does not know "{text}" |
| `before-stretch-not-fixed` | | *proposed:* the stitches before "to end" or "to last" cannot be counted |
| `stops-at-marker` | | *proposed:* the row works to a marker, and where the marker sits is not known |
| `after-stretch` | | *proposed:* the row goes on after working to the end |
| `repeat-not-fixed` | | *proposed:* the repeat's own stitches cannot be counted |
| `stretch-in-group` | | *proposed:* a repeat holds "to end" or "to last", so the row cannot be counted |
| `rounds-not-known` | | *proposed:* the repeat changes the count each time, and the number of times is not known |
| `row-never-read` | row | *proposed:* row {row} has not been given in this piece |
| `repeat-reaches` | | *proposed:* the lines it repeats cannot be worked again |
| `not-notation` | | *proposed:* the counter cannot read this line |

A doubt-grey outcome carries the same code plus `doubt`, and the message ends with ", but a chart came before",
", but a divided row came before" or ", but a line that could not be read came before".

`stops-at-marker` and `stretch-in-group` are only ever seen when rule 3 does not take the row up (for
`stretch-in-group`, a group holding `to end` with no marker in the row); a row with a marker is counted by rule 3.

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

`reason` is present exactly when the colour is red or grey. `count` is the count after the line, `null` when not
known; while two counts are carried it is the counter's own. `text` is the line as written, trimmed.

### Messages (`src/messages.ts`)

```ts
export function message(code: string, values: Readonly<Record<string, number | string>>): string;
```

One `switch` over the codes of the table. An unknown code throws `Error('unknown message code: …')` (Req 18.5).
When `values.doubt` is set, the doubt ending is appended. This is the only place in `src/` that holds words shown to
a knitter.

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

**Validates: Requirements 2.2, 2.3, 2.5, 2.6, 2.7, 3.1, 3.3, 3.4, 4.1, 4.2, 4.3, 22.1**

### Property 2: A fixed row changes the count by its leaves minus takes

*For any* fixed row body b (stitches, cables, decreases, increases, `bo`, `co`, `hold`, nested groups) and any
extra ≥ 0, a one-size reading `Cast on T stitches` + `Next row: b` with T = take(b) gives a green row whose count
after is T + Σ(leave − take); `Cast on T + extra stitches` + `Next row: b, k to end` gives a green row whose count
after is T + extra + Σ(leave − take); and `Start with unknown stitches` + `Next row: b` gives a green row whose
count after is T + Σ(leave − take).

**Validates: Requirements 7.1, 7.4, 7.5, 8.6, 22.2**

### Property 3: Each size counts on its own

*For any* reading with N sizes in which every per-size list has length 1 or N, and any size i, the result of
`check` on the reading in size i equals the result of `check` on the one-size reading built from it (every list
replaced by its i-th value, every line outside its `only` list removed, `Sizes: 1` as first line) for every kept
line: same colour, count, reason and settlement, with settlement line numbers mapped from the full reading to the
one-size one. Every removed line is `{ worked: false }` in size i.

**Validates: Requirements 5.1, 5.2, 17.3, 22.3**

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

**Validates: Requirements 8.1, 10.1, 10.2, 11.2, 11.4, 12.1, 15.4**

### Property 7: A fixed row on the wrong count

*For any* fixed row body b and any count c ≠ take(b): if b holds no `hold`, the row on c is red `row-works` with
works = take(b) and have = c; if b holds a `hold`, the row is red `takes-away` when c + Σ(leave − take) < 0, and
otherwise green with count c + Σ(leave − take).

**Validates: Requirements 7.2, 7.3, 9.2**

### Property 8: Rows that work to a marker are counted by their changes

*For any* row whose top-level elements are fixed parts and one or more stretches to a marker, where every group that
stretches leaves what it takes, and any count c: the row is red `takes-away` when c + net < 0 and otherwise green
with count c + net, where net is Σ(leave − take) over the fixed parts.

**Validates: Requirements 9.1, 9.4, 9.5**

### Property 9: One misprint makes one red line

*For any* consistent one-size reading and any one of its lines that states a count, replacing that stated count by
a different number v ≥ 1 makes that line red (`count-differs`, made = the model's count, says = v) and no other line
red; and the first later line that settles, if there is one, settles `own` with made, printed = v and the misprinted
line's number.

**Validates: Requirements 12.4, 12.5, 12.6, 17.2**

### Property 10: No red line while a chart's doubt lasts

*For any* one-size reading made of a cast on, then a `Chart` line, then rows (on any count, so many are wrong),
`Set aside`, `Bind off the remaining`, `Count` lines, `Work even` and `Note` lines, without `Unclear`, unknown
elements, markers, row references or rows that divide the work: no line after the `Chart`, up to and including the first line that states a
count, is red; each such line that would be red without the `Chart` is grey and its reason carries
`doubt: 'chart'`.

**Validates: Requirements 12.3, 13.3, 13.4, 13.5**

### Property 11: A list of the wrong length greys its line in every size

*For any* reading with N ≥ 2 sizes and any line without an `only` prefix that holds a per-size list of length L
with L ≥ 2 and L ≠ N, that line is grey in every size with `sizes-mismatch` (found = L, sizes = N) and its count is
not known.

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

### Property 14: Messages use knitters' words and only the reason's numbers

*For any* reason code with any non-negative numbers (and any doubt kind), `message` returns a non-empty string that
contains none of the words "token", "parse", "node", "state", "notation", and every number in it is one of the
values passed in; *for any* string that is not a code, `message` throws.

**Validates: Requirements 18.4, 18.5**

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
  sets use (`Sizes 1 only:`, `k3 (1, 3, 1)`, `x7 (8, 9, 10)`, `(k2, p4) to 1 st before marker`,
  `to 1 st before center stitch`, `repeat rows 1-2`, `p to last st`); a stated count after a group
  (`(k2, p2) x3 (24 sts)`); the printer's canonical forms of Req 3.2 to 3.4.
- **`test/counter.test.ts`.** At least one test per rule: rule 1 right and wrong; rule 2's room, the part after the
  stretch, the second stretch on *keep*, the group that does or does not divide, the row that stops short; rule 3
  for a marker and for a hold, with its "takes away" red and the group that changes each round; each line kind of
  section 6; the four cases of section 7; every row of the two-count table, including `Set aside` and `Bind off the
  remaining`; each doubt kind, what clears it, and its message ending; `Repeat the last` reaching each kind of line
  and the start of the piece; `repeat row` to a row never read; each meaning of `-`; `Count` with `-` and `0`;
  `Sizes:` not on line 1; a reading with no `Sizes:` line; `Stitch pattern over` with the rows of
  `sets/garments/petrol/original.txt` lines 2 to 7 written out as a test reading of the notation (no pattern text).
- **`test/worked-example.test.ts`.** The reading of section 9 as a string, and a table of the expected result for
  every line and size (below).
- **`test/messages.test.ts`.** For each code, the exact wording with sample numbers; each doubt ending; a thrown
  error for an unknown code.
- **`test/score.test.ts`.** `isHit` on hand-made `Result`s: a hit; an earlier false red inside `part` that makes a
  later right red a miss; a red outside `part` that is ignored; a corrected line still red; `sizes` as `"all"` and
  as a list; two entries where only the second hits. `hasRed`. `parseExpected` on the real shapes and on broken ones.
  `formatScore` layout.
- **`test/cli.test.ts`.** `formatCheck` on a small result (colours, `-`, `?`, messages, not worked). Spawning
  `node --import tsx src/cli/check.ts` with no argument and with a missing path: non-zero exit and a message on
  stderr.

**The worked example.** Expected result of section 9, by line (sizes 1 to 7):

| Line | Colour | Count after | Notes |
|---|---|---|---|
| 1 | none | ? | |
| 2 | none | 66, 72, 80, 86, 92, 98, 106 | |
| 3 | green | 64, 70, 78, 84, 90, 96, 104 | |
| 4 | green | 56, 62, 70, 76, 82, 88, 96 | |
| 5 | green | 50, 54, 62, 66, 72, 76, 84 | |
| 6 | green | 48, 52, 60, 64, 70, 74, 82 | |
| 7 | green × 6, red in size 7 | 38, 42, 54, 58, 66, 70, 82 | size 7: `count-differs` made 82, says 72 |
| 8 | red in sizes 1, 2; green in 3 to 7 | 34, 34, 36, 36, 36, 38, 38 | sizes 1, 2: made 34, says 24; size 7 settles `own` (made 82, printed 72, line 7) |
| 9 | green | 22 in every size | divided: doubt set |
| 10 | green | 22 in every size | sizes 1, 2 settle `own` (made 34, printed 24, line 8) |
| 11 | green | 11 | |
| 12 to 15 | green | 9, 8, 6, 5 | |
| 16 | red | 3 (its stated count) | `needs-at-least` needs 6, have 5 |

Section 9 names size 1 at line 10; size 2 carries the same 34 and 24 into line 9 and is settled the same way.

### Property tests

- Library: `fast-check`, run under `node --test` through `tsx`. Nothing written from scratch.
- Each property of the section above is one `test(…)` calling `fc.assert(fc.property(…), { numRuns: 100 })` or
  more (Property 1 and Property 3 use 300, since their generators cover the most forms).
- Each test carries a comment with the tag `Feature: counter, Property {n}: {title}`.
- `test/notation.property.test.ts`: Properties 1, 4, 5, with the typed-reading arbitrary. The arbitrary builds only
  canonical values (a single 1 rather than a bare `k`, `to > from` in ranges, lists of length ≥ 2, free words of
  lower-case letters and digits separated by single spaces, unknown element texts that match no element and hold no
  comma or bracket).
- `test/counter.property.test.ts`: Properties 2, 3 and 6 to 13. The consistent-reading generator of Properties 6
  and 9 lives in this file. The one-size projection used by Property 3 is written in the test from the typed reading
  (not by calling `src/counter/project.ts`), so the property checks the counter against section 2's definition.
- `test/messages.test.ts`: Property 14.

### Integration and smoke

- `npm run score` on the frozen sets, by hand after the build: it must read all 29 patterns and print three totals.
  Its numbers are the result being measured, not a test that passes or fails.
- The hook: save a file under `src/counter/` and see the score run. Kiro runs it; there is nothing to unit-test.

## Open questions

Cases `docs/notation.md` does not decide. The design does not pick an answer for these; the code that each one
touches is named so it can wait on the answer.

1. **`Repeat the last` and lines outside an `only` list.** Section 4 lets a repeat reach over "rows not worked in this
   size (which do nothing)"; section 2 says size i must count as if those lines were taken out. If an excluded row
   counts as one of the n lines, the two disagree. The design follows section 2 (excluded lines are not in the
   reach; `Next row x-` rows are, and do nothing). Is that right? (`count-size.ts`, Property 3.)
2. **Two causes of doubt.** A chart, then an `Unclear` line: is the doubt still "a chart" (it lasts until a count is
   stated), or now "a line that could not be read" (cleared by the next worked row)? Options: the first kind stays;
   the latest kind replaces it; each kind is kept and cleared by its own rule. (`SizeState.doubt`.)
3. **An unreadable row with a stated count.** Section 6 says doubt is set; section 7 says a stated count with *made*
   not known clears doubt. Which wins?
4. **A line that is not the notation, or has a list of the wrong length.** Does it set doubt ("a line that could not
   be read")? The design sets it. And does a `Cast on` with a list of the wrong length (`sets/garments/1930/original.txt`
   line 11) still start a new piece, so the numbered rows and the reach are forgotten?
5. **A wrong-length list on a line with an `only` prefix.** Grey in every size (section 2), or no colour in the
   sizes outside its list (section 1)? The design follows section 2.
6. **An `only` list naming a size above N** (`Size 6 only:` in a 5-size reading). Is that line simply worked in no
   size, or grey?
7. **`Next row x0` with no stated count.** It is worked zero times. Green, or no colour?
8. **`Start with unknown stitches (24 sts)`.** The count becomes 24 by section 7. What colour is the line: none (like
   a `Count` line) or grey (like a row)?
9. **A line that settles by its rows and then states a count that disagrees.** The design settles first and then
   compares the stated count against the one count left, so the line is red and still records the settlement. Is
   that what you want?
10. **What divides the work.** Only a `bo` or `hold` among the row's top-level elements, or also one inside a group
    (`(k2, bo2, k2) x3`)?
11. **Row references with more rows than numbers.** `Next row x3: repeat rows 1-2`: three rows (1, 2, 1) or three
    passes (1, 2, 1, 2, 1, 2)? And after `Row 5: repeat rows 1-2`, what does `repeat row 5` work: rows 1 and 2, or
    one of them?
12. **A cable's width per size.** The design reads `c4f` with a plain number, because a per-size list cannot be
    written inside the name. Is `c4 (6)f` or similar ever wanted?
13. **Wordings section 4 does not give.** The codes marked *proposed* in the reason table need wordings you approve.
    Also: should a number 1 read "1 stitch" rather than "1 stitches" in every message?
14. **The settlement on a green line in `npm run check`.** Section 7 says a line that settles "says how"; Req 20.2
    says a green line prints no message. The design follows Req 20.2. Should the check command print the settlement?
15. **The hook on a save made by hand.** Kiro's page says `PostFileSave` fires when a file is saved or modified by
    the agent. If you need the score after your own saves in the editor too, the hook may not be enough; please
    confirm how you save.
