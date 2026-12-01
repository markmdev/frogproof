# Requirements Document

## Introduction

The counter is the core of the adds-up tool. A language model transcribes a knitting pattern into the plain notation
described in `docs/notation.md`; the counter reads that notation, counts stitches row by row for every size, and
returns a colour-coded result for each line. This spec covers the notation's types and parser, the counter itself,
the plain-words messages, the scoring harness over `sets/`, the two CLI commands, the tests, and a Kiro hook that
keeps the score live. The reader (the model call) and any web page are out of scope.

The contract is `docs/notation.md`. Every criterion below says what it states, and nothing more.

## Glossary

- **Reading**: a text in the notation of `docs/notation.md`, one instruction per line, produced by the reader.
- **Parser**: the code in `src/notation` that turns a reading's text into typed data.
- **Printer**: the code in `src/notation` that turns typed data back into the notation's text.
- **Counter**: the code in `src/counter` that runs `check(reading)` and returns a result for every line and every size.
- **Line**: one instruction in a reading, identified by its 1-based position counting only non-blank lines.
- **Size**: one of the N sizes declared by the first line of a reading (`Sizes: N`). Sizes are numbered from 1.
- **Colour**: the per-size outcome of a line — `green`, `red`, `grey`, or none (not applicable / not worked).
- **Result**: the structured data returned by the counter for a reading — the number of sizes and, for each line, its
  number, source, text, kind, and per-size outcome.
- **Code**: a short identifier for the reason a line is red or grey; messages are built from codes and numbers.
- **Count**: the number of stitches on the needle after a line, as tracked by the Counter for each size.
- **Other count**: a second count carried alongside the main count after a printed count disagreed, as described in
  section 7 of `docs/notation.md`.
- **Doubt**: what the Counter keeps, for each size, about something before it could not check, as described in
  section 5 of `docs/notation.md`. The Counter keeps two doubts side by side: one from a chart or a divided row (the
  later of the two names it), which lasts until a count is stated, and one from a line that could not be read, which
  lasts until a count is stated or a row is worked. While either is set, nothing is called wrong: disagreements are
  grey rather than red.
- **Hit**: a pattern in `sets/small/` or `sets/garments/` that the scorer finds correctly, by the rules in
  `sets/README.md`.
- **False alarm**: a red line in any size on any pattern in `sets/clean/`.
- **Score command**: `npm run score`, which runs the Counter on all frozen sets and prints the results.
- **Check command**: `npm run check -- <reading.txt>`, which prints one reading's result line by line for every size.
- **Hook**: a Kiro automation in `.kiro/hooks` that fires when a file is saved.

---

## Requirements

### Requirement 1: Notation types

**User Story:** As a developer, I want typed representations of every element defined in `docs/notation.md`, so that the parser, counter, and printer all work from the same data structures without converting strings at runtime.

#### Acceptance Criteria

1. THE Notation_Types SHALL define a type for each of the following line kinds: `Sizes`, `Note`, `CastOn`, `PickUp`, `StartWith`, `StitchPattern`, `Row`, `Rows`, `NextRow`, `NextRowX`, `RepeatLastLines`, `WorkEven`, `Count`, `CountEachSide`, `SetAside`, `BindOffRemaining`, `Chart`, `Unclear`.
2. THE Notation_Types SHALL represent the `source` prefix as an optional field on every line type, holding either a single pattern line number or a start-and-end line number pair, as defined in section 1 of `docs/notation.md` (`12|` and `12-14|`).
3. THE Notation_Types SHALL represent the `only` prefix as an optional field on every line type, holding a list of size-range entries — each entry is either a single size number or a contiguous range of size numbers — covering all forms defined in section 1 (`Size 2 only:`, `Sizes 1 and 3 only:`, `Sizes 1-4, 9 only:`).
4. THE Notation_Types SHALL represent a per-size number list as a discriminated union with exactly three variants: a single value (one number, the same in every size), a multi-size list (one number per size, in order), and a dash placeholder (no value for that position), as defined in section 2 of `docs/notation.md`. This union SHALL be a named type distinct from a plain TypeScript `number`.
5. THE Notation_Types SHALL represent a row body as a typed list of elements, where each element is one of: a fixed stitch (`k`, `p`, `sl`, decrease, increase) with a count that is a per-size number list; a cable (`cNf`, `cNb`) whose width N is a plain number; a `bo`, `co`, or `hold` element with a count that is a per-size number list; a group whose body is a row body and whose repeat count is a per-size number list; a stretch (`k to end`, `k to last N sts`, `k to marker`, group-to-end, group-to-last, group-to-marker); a row reference (`repeat row N`, `repeat rows N-M`); or an unrecognised element carrying the original text.
6. THE Notation_Types SHALL represent the optional stated count at the end of a row line as a per-size number list.

---

### Requirement 2: Notation parser

**User Story:** As a developer, I want a parser that turns any valid reading text into the typed notation, so that the counter and tests work from structured data rather than strings.

#### Acceptance Criteria

1. WHEN a reading text is provided, THE Parser SHALL drop every blank line before any other processing, so that blank lines reset nothing and are left out of line numbering, and SHALL return one typed line object per remaining input line, in the pattern's own order, including a parse-error object in place of any line it cannot parse, so that the caller always receives the full array regardless of whether individual lines are valid.
2. THE Parser SHALL recognise the `source` prefix (`12|` or `12-14|`, with spaces around `|` treated as insignificant per criterion 9) on any line and attach it to the parsed line object.
3. THE Parser SHALL recognise the `only` prefix (`Size 2 only:`, `Sizes 1 and 3 only:`, `Sizes 1-4, 9 only:`, etc.) on any line and attach the parsed size list to the line object.
4. IF a line's keyword is not one of the recognised line kinds, THEN THE Parser SHALL return a parse-error line object for that line carrying the original line text, rather than silently skipping it.
5. THE Parser SHALL parse per-size number lists in the forms `N`, `N (M, P)`, `N (M, P, ...)` and `-` as defined in section 2 of `docs/notation.md`.
6. THE Parser SHALL parse every row body element defined in section 4 of `docs/notation.md`, including nested groups, all stretch forms, and row references.
7. IF a row body contains an unrecognised element, THEN THE Parser SHALL preserve the unrecognised text in a field on the row's body, so that the counter can treat the row as unreadable, as defined in section 4 of `docs/notation.md`.
8. THE Parser SHALL be case-insensitive for all keywords, as stated in section 1 of `docs/notation.md`.
9. THE Parser SHALL treat spaces around punctuation as insignificant, as stated in section 1 of `docs/notation.md`.
10. THE Parser SHALL import nothing outside `src/notation` and use no platform API (`fs`, `process`, `fetch`), so that it runs in a browser, a Cloudflare Worker, and Node without change.
11. IF a cable's width is written as a per-size list (for example `c4 (6)f`), THEN THE Parser SHALL treat the cable as an unrecognised element carrying its original text, because a cable's width is a plain number.

---

### Requirement 3: Notation printer

**User Story:** As a developer, I want a printer that turns typed notation back into text, so that readings can be serialised and the round-trip property can be tested.

#### Acceptance Criteria

1. WHEN a typed line is provided, THE Printer SHALL produce a text string beginning with the `source` prefix (`N| ` or `N-M| `) when the line has one, followed by the `only` prefix in the canonical form described in criterion 2 when the line has one, followed by the line body.
2. WHEN a line's `only` field lists a single size, THE Printer SHALL render it as `Size N only: `; when it lists more than one size, THE Printer SHALL render it as `Sizes A-B only: ` for a contiguous range, or `Sizes A, B only: ` (comma-separated) for a non-contiguous list, or `Sizes A and B only: ` for exactly two non-contiguous sizes.
3. WHEN a per-size number list holds a single value, THE Printer SHALL render it as that number alone; when it holds multiple values, THE Printer SHALL render it as `N (M, P, ...)` with the first value outside the parentheses and the remaining values comma-separated inside.
4. WHEN a row body element is a group, THE Printer SHALL render it as `(body) xN` where N is the repeat count in per-size form; when it is a stretch, THE Printer SHALL render it using the canonical keyword form defined in section 4 of `docs/notation.md` (`k to end`, `k to last N sts`, `k to marker`, `k to N sts before marker`).
5. THE Printer SHALL import nothing outside `src/notation` and use no platform API (`fs`, `process`, `fetch`), so that it runs in a browser, a Cloudflare Worker, and Node without change.

---

### Requirement 4: Parser/printer round-trip

**User Story:** As a developer, I want parsing then printing to give back the same reading, so that the parser and printer are mutually consistent and serialisation is lossless.

#### Acceptance Criteria

1. WHEN a typed reading is printed by the Printer and the resulting text is parsed by the Parser, THE Parser SHALL return an array of line objects that is structurally equal to the original typed reading, where structural equality means every field of every line object has the same type, value, and nesting as in the original.
2. THE round-trip property SHALL hold for lines with a `source` prefix, lines with an `only` prefix, per-size number lists in every form (`N`, `N (M, P)`, `-`), nested groups, every stretch form defined in section 4 of `docs/notation.md`, and row references.
3. IF the Parser returns a parse error for any line produced by the Printer, THEN the round-trip property is considered broken for that line, and THE Printer SHALL NOT produce text that the Parser cannot parse.

---

### Requirement 5: Counter — per-size independence

**User Story:** As a knitter, I want each size to be counted completely independently, so that an error in one size never affects the result shown for another.

#### Acceptance Criteria

1. THE Counter SHALL count each size independently, as defined in section 2 of `docs/notation.md`: checking size *i* must give exactly what checking a one-size reading gives, where every per-size list is replaced by its *i*-th number and lines not for size *i* are removed.
2. WHEN a line has an `only` prefix that excludes a size, THE Counter SHALL skip that line for that size, assign it no colour, and leave the count unchanged.
3. WHEN a per-size list has a `-` for a size, THE Counter SHALL treat that size's value as 0 for stitch and repeat counts, as "nothing stated" for stated counts, and as 0 for a row's number of times (the row does nothing in this size), as defined in section 2 of `docs/notation.md`.
4. IF a per-size list anywhere on a line (a stitch count, a repeat count, or a stated count) has a length different from the number of sizes, THEN THE Counter SHALL colour the whole line grey in every size the line is for, with the message "X numbers for Y sizes" (X the list's length, Y the number of sizes), assign no colour in sizes outside the line's `only` list, set the count after the line to *not known*, and set doubt of the kind "a line that could not be read", as defined in sections 2 and 3 of `docs/notation.md`.
5. WHEN a number in a line's `only` list is above the number of sizes, THE Counter SHALL treat that number as naming no size and work the line in the sizes of its list that exist, as defined in section 1 of `docs/notation.md`.
6. WHEN a row is worked 0 times in a size (`Next row x0`, or `-` as its number of times) and that size has a number in the row's stated count, THE Counter SHALL leave the count unchanged and compare the stated count by section 7 of `docs/notation.md`.
7. WHEN a row is worked 0 times in a size and that size has no number in the row's stated count, THE Counter SHALL leave the count unchanged and assign the line no colour in that size, as defined in section 2 of `docs/notation.md`.

---

### Requirement 6: Counter — piece lifecycle

**User Story:** As a knitter, I want each named piece to start cleanly, so that stitch counts from one section of a pattern do not carry into the next.

#### Acceptance Criteria

1. WHEN the Counter encounters `Cast on`, `Pick up`, `Start with`, or `Stitch pattern over`, THE Counter SHALL set the count to the starting number of stitches for that form (N for `Cast on N`, `Pick up N`, `Start with N`, or `Stitch pattern over N`; N for `Stitch pattern over a multiple of N`; N+M for `Stitch pattern over a multiple of N + M`), clear the other count, clear doubt, and forget all numbered rows and the reach of `Repeat the last`, as defined in section 5 of `docs/notation.md`.
2. THE Counter SHALL accept `Start with A + B + C stitches` and `Pick up A + B + C stitches` and use the sum of the addends as the starting count.
3. THE Counter SHALL accept `Start with unknown stitches` and `Pick up unknown stitches` and set the count to *not known*.
4. WHEN a `Start with` or `Pick up` line states a count (for example `Start with unknown stitches (24 sts)`), THE Counter SHALL apply section 7 of `docs/notation.md` to it: where the starting count is *not known*, the count becomes the stated count and the line has no colour, as a `Count` line does.
5. IF a `Cast on`, `Pick up`, `Start with` or `Stitch pattern over` line has a list of the wrong length, THEN THE Counter SHALL still start a new piece as in criterion 1, with a count that is *not known*, colour the line grey as in Requirement 5.4, and set doubt of the kind "a line that could not be read", as defined in section 3 of `docs/notation.md`.

---

### Requirement 7: Counter — fixed rows

**User Story:** As a knitter, I want fixed rows (no stretch) counted exactly, so that the counter tells me when a row uses the wrong number of stitches.

#### Acceptance Criteria

1. WHEN a fixed row takes exactly the current count, THE Counter SHALL advance the count to what the row leaves and colour the line green.
2. IF a fixed row takes a different number than the current count and the row contains no `hold` element, THEN THE Counter SHALL colour the line red and report both numbers ("the row works N stitches, and there are M"), and set the count after to its stated count if present, else not known, as defined in section 4, rule 1 of `docs/notation.md`.
3. IF a fixed row takes a different number than the current count and the row contains a `hold` element, THEN THE Counter SHALL count only the row's increases and decreases, by rule 3 of section 4 of `docs/notation.md`: colour the line red ("the row takes away N stitches, and there are M") when the net change takes away more stitches than the current count, and otherwise treat the row as a worked row, with the count after set to the current count plus the sum over all elements of (what each leaves minus what it takes), green unless a later rule (such as a stated count under section 7) says otherwise.
4. WHEN the count before a fixed row is not known, THE Counter SHALL treat the row's taken count as the count before it, work the row, and advance the count to what the row leaves; if the row also states a count, THE Counter SHALL apply section 7 of `docs/notation.md` to that stated count after working the row.
5. THE Counter SHALL change the count for a fixed row by exactly the sum over all elements of (what each element leaves minus what it takes), where a group worked N times counts N times, as defined at the end of section 4 of `docs/notation.md`.

---

### Requirement 8: Counter — rows with a stretch

**User Story:** As a knitter, I want rows that end with "knit to end" or similar counted correctly, so that patterns using stretches are verified as thoroughly as fixed patterns.

#### Acceptance Criteria

1. WHEN a row contains a stretch at its top level, THE Counter SHALL compute *room* = *have* − what the fixed prefix before the stretch takes − *keep*, work the stretch over *room* stitches, work any trailing part over *keep* stitches, and set the count after the row to: what the fixed prefix leaves + what the stretch leaves + what the trailing part leaves, as defined in rule 2 of section 4 of `docs/notation.md`.
2. IF *room* is less than zero, THEN THE Counter SHALL colour the line red ("the row needs at least N stitches, and there are M") and set the count after to its stated count if present, else not known, as defined in rule 2 of section 4.
3. IF what comes after the first top-level stretch (a plain stretch or a group that stretches) is fixed and does not take exactly *keep* stitches, THEN THE Counter SHALL colour the line red ("the row stops N stitches before the end and then works M") and set the count after to its stated count if present, else not known, as defined in rule 2 of section 4.
4. IF a group-that-stretches's *room* does not divide evenly by one round's take, THEN THE Counter SHALL colour the line red ("the repeat works N stitches at a time, and M are left for it") and set the count after to its stated count if present, else not known, as defined in rule 2 of section 4.
5. IF the count before a stretch row is not known, THEN THE Counter SHALL colour the line grey with the message "the count before this row is not known" and set the count after to its stated count if present, else not known, as defined in section 6 of `docs/notation.md`.
6. THE Counter SHALL change the count for a fixed row followed by `k to end` by exactly the sum over the fixed row's elements of (what each leaves minus what it takes), as defined at the end of section 4 of `docs/notation.md`.
7. WHEN the first top-level stretch of a row runs to a marker, THE Counter SHALL first read the marker as the end of the row, with *keep* 0 for "to marker" and N for "to N sts before marker", as defined in rule 2 of section 4 of `docs/notation.md`.
8. WHEN the first top-level stretch of a row runs to a marker and what comes after the stretch is fixed and takes exactly *keep* stitches, THE Counter SHALL work the row by rule 2 like any other row, so that the row can be wrong (for example, `p3, (k2, p4) to 1 st before marker, p1` on 192 stitches is red: "the repeat works 6 stitches at a time, and 188 are left for it").
9. IF the first top-level stretch of a row runs to a marker and what comes after the stretch is not fixed or does not take exactly *keep* stitches, THEN THE Counter SHALL treat the row as unreadable by rule 2 (in place of criterion 3), so that rule 3 takes it up as in Requirement 9.1.
10. WHEN what comes after the first top-level stretch holds another stretch and *keep* is more than 0, THE Counter SHALL work the rest of the row on the *keep* stitches by the same rules of rule 2, as defined in section 4 of `docs/notation.md`.
11. IF what comes after the first top-level stretch holds another stretch and *keep* is 0, THEN THE Counter SHALL treat the row as unreadable, as defined in rule 2 of section 4 of `docs/notation.md`.

---

### Requirement 9: Counter — markers and held stitches

**User Story:** As a knitter, I want rows that stretch to a marker or put stitches on hold counted by their increases and decreases, so that such rows are still checked although the counter cannot know where a marker sits.

#### Acceptance Criteria

1. WHEN rule 1 or rule 2 of section 4 calls a row unreadable and the row contains a stretch to a marker anywhere inside (including a marker stretch that rule 2 cannot read as the end of the row, Requirement 8.9), THE Counter SHALL apply rule 3 of section 4 (a row with a stretch to a marker that rule 1 or rule 2 works, or calls wrong, is not taken up by rule 3 unless the row has a `hold` inside, Requirement 9.2): set the count after the row to *have* plus the net change, where net change is the sum over every element of (what it leaves minus what it takes), with a plain stretch contributing 0 and a group worked N times counted N times.
2. WHEN rule 1 or rule 2 of section 4 would call a row wrong and the row contains a `hold` anywhere inside, THE Counter SHALL apply rule 3 of section 4 by the same net-change calculation.
3. WHEN a group that stretches changes the count per round (the sum of leaves ≠ the sum of takes for one pass through the group) and the row would otherwise fall under rule 3, THE Counter SHALL colour the line grey (the number of rounds is not known), as defined in rule 3.
4. IF the net change computed under rule 3 is negative and its absolute value exceeds *have* (count after rule 3 would be less than 0), THEN THE Counter SHALL colour the line red and report both numbers ("the row takes away N stitches, and there are M"), where N is the absolute value of the net change and M is *have*, as defined in rule 3.
5. IF a row falls under rule 3 and criterion 3 and criterion 4 do not apply, THEN THE Counter SHALL treat the row as a worked row like any other: set the count after to *have* + net change and colour the line green, unless a later rule (such as a stated count under section 7 of `docs/notation.md`) says otherwise.

---

### Requirement 10: Counter — `Repeat the last N lines M more times`

**User Story:** As a knitter, I want repeated blocks handled correctly, so that garments with multiple repeats of a shaping sequence show errors in the right place.

#### Acceptance Criteria

1. WHEN the Counter encounters `Repeat the last N lines M more times`, THE Counter SHALL work the N lines immediately above it again, in order, M additional times (for a total of M executions beyond their original working), as defined in section 4 of `docs/notation.md`.
2. WHEN a `Next row xK: body` line is one of the N lines being worked by a `Repeat the last`, THE Counter SHALL work its body K times on each pass through the repeat, as defined in the "Rows by number" subsection of section 4.
3. THE Counter SHALL count among the N lines that a `Repeat the last` reaches back over only row lines, `Work even` lines (which do nothing) and rows worked 0 times in this size (which do nothing), and SHALL pass over `Note` lines, `Count` lines and lines outside their `only` list without counting them among the N lines and without stopping the reach, as defined in section 4 of `docs/notation.md`.
4. WHEN the count before a `Repeat the last` line is *not known*, THE Counter SHALL colour it grey.
5. AFTER a `Repeat the last` line is worked, THE Counter SHALL treat it as outside the lookback window, so that a later `Repeat the last` cannot include it among the N lines it reaches back over, as defined in section 4.
6. WHEN the Counter works lines again for a `Repeat the last` line, THE Counter SHALL leave uncompared the counts stated on those lines, and SHALL compare the `Repeat the last` line's own stated count once, after the last time, as defined in section 4 of `docs/notation.md`.
7. IF a `Repeat the last` reaches a line of any kind other than those of criterion 3, a row whose body could not be read, or the start of the piece, THEN THE Counter SHALL treat the `Repeat the last` line as unreadable and colour it grey, as defined in section 4 of `docs/notation.md`.
8. WHEN one of the N lines is a row that was red, or grey for a reason other than an unreadable body, THE Counter SHALL work that row again, as defined in section 4 of `docs/notation.md`.

---

### Requirement 11: Counter — numbered rows and row references

**User Story:** As a knitter, I want named rows remembered and re-used correctly, so that patterns that say "repeat rows 1-2" are verified without duplicating the row body.

#### Acceptance Criteria

1. THE Counter SHALL remember the body of every numbered row (`Row N:`, `Rows N-M:`) from the moment it is worked: for a `Rows N-M: body` line, each row number in the range is stored with that body. This memory persists until the current piece ends (a new `Cast on`, `Pick up`, `Start with`, or `Stitch pattern over` line).
2. WHEN a row's body is `repeat row N`, THE Counter SHALL work the body stored for row N in place of that row's own body. WHEN a row's body is `repeat rows N-M`, THE Counter SHALL work the stored bodies for rows N through M in order, starting again from row N after row M, as many times as the line has numbers and at least once each: `Rows 3-6: repeat rows 1-2` works rows 1, 2, 1, 2, `Next row: repeat rows 1-2` works rows 1 and 2, and `Next row x3: repeat rows 1-2` works rows 1, 2, 1.
3. IF a row body references a row number that has not yet been stored in the current piece, THEN THE Counter SHALL colour the line grey (unreadable), as defined in the "Rows by number" subsection of section 4.
4. WHEN the Counter works a `Rows N-M` or `Next row xK` line, THE Counter SHALL work each time on the count the time before left, by the rules of sections 6 and 7 of `docs/notation.md`, colour the line red if any time is wrong, and compare a count stated on the line once, after the last time.
5. WHEN a numbered row's body is itself a row worked again, THE Counter SHALL remember each of the line's numbers as the row worked for that number, and, where the line has fewer numbers than named rows, SHALL remember the remaining named rows under its last number: after `Row 5: repeat rows 1-2`, `repeat row 5` works rows 1 and 2, as defined in section 4 of `docs/notation.md`.
6. WHEN a `Next row` line is worked 0 times in a size (`Next row x0`, or `-` as its number of times), THE Counter SHALL work no row in that size and treat its stated count as in Requirement 5.6 and 5.7.

---

### Requirement 12: Counter — stated counts (section 7)

**User Story:** As a knitter, I want the counter to handle the case where the printed count disagrees with what the rows made, tracking both numbers until a later row settles which was the error, so that one mistake produces exactly one red line and not a cascade.

#### Acceptance Criteria

1. WHEN a row line states a count equal to the count the row body left, OR a `Count` line states a count equal to the current count, THE Counter SHALL colour the line green and clear doubt, as defined in section 7 of `docs/notation.md`.
2. WHEN a row, `Count`, `Start with` or `Pick up` line states a count and the count the rows made is *not known*, THE Counter SHALL set the count to the stated value, assign no colour to a `Count`, `Start with` or `Pick up` line, colour a row line grey as in section 6 (a row with a stretch whose count before is not known, or an unreadable row), and clear doubt except after an unreadable row, where doubt stays set because the stated count was not checked, as defined in sections 6 and 7 of `docs/notation.md`.
3. WHEN a row or `Count` line states a count that disagrees with the current count and doubt is set, THE Counter SHALL colour the line grey (reporting both numbers), set the count to the stated value, and clear doubt.
4. WHEN a row or `Count` line states a count that disagrees with the current count and doubt is not set, THE Counter SHALL colour the line red (reporting both numbers), keep the current count as its own, and store the stated value as the other count — entering the two-count carrying mode defined in section 7.
5. WHILE two counts are being carried, THE Counter SHALL apply the settlement rules of section 7: a row, `Set aside` or `Bind off the remaining` line that fits one count and is wrong on the other settles it (green, other count forgotten); a row that fits both moves both on; a row that fits neither is red by the own count; a stated count equal to one settles it (green); a stated count equal to neither is red by the own count and replaces the other count; and any line that turns grey forgets the other count.
6. WHEN a line settles two carried counts, THE Counter SHALL include in the result which count was kept and the line number of the red line it settles, as defined in section 7.
7. WHEN a `Count: N sts each side` line is encountered and the current count is known, THE Counter SHALL apply the stated-count rules to the value 2 × N, and report both the half and the whole in the message ("it says N each side, 2N in all, and the rows make M").
8. IF a line's row settles two carried counts and the line's stated count then disagrees with the count that is left, THEN THE Counter SHALL colour the line red and still record in the result which count was kept and the line of the red it settles, as defined in section 7 of `docs/notation.md`.

---

### Requirement 13: Counter — doubt and grey lines

**User Story:** As a knitter, I want uncertain sections of the pattern to be grey rather than red, so that a chart or an unclear line doesn't trigger a cascade of false red lines.

#### Acceptance Criteria

1. WHEN the Counter encounters a `Chart` line, THE Counter SHALL colour it grey ("a chart: the count is carried over it, unchecked"), keep the count unchanged, and set doubt of the kind "a chart".
2. WHEN the Counter encounters an `Unclear` line, THE Counter SHALL colour it grey ("this part could not be read as rows to count"), set the count to *not known*, and set doubt.
3. WHEN a row that would be red appears while doubt is set, THE Counter SHALL colour it grey instead, append the reason doubt was set to the message, and set the count to the row's stated count if it has one, else *not known*, as defined in sections 6 and 7 of `docs/notation.md`.
4. WHEN a `Set aside` or `Bind off the remaining` that would be red appears while doubt is set, THE Counter SHALL colour it grey instead and append the reason doubt was set to the message.
5. WHEN a stated count that disagrees appears while doubt is set, THE Counter SHALL colour it grey instead and append the reason doubt was set, as defined in section 7.
6. WHEN a row is worked, THE Counter SHALL clear the doubt from a line that could not be read, and SHALL keep the doubt from a chart or a divided row until a count is stated, as defined in section 6.
7. WHEN a count is stated, THE Counter SHALL clear both doubts, except after an unreadable row (criterion 11), as defined in section 7.
8. WHEN a row has a `bo` or a `hold` among its top-level elements, between other elements (not as its first or last element, and not inside a group), THE Counter SHALL treat the row as dividing the work and set doubt of the kind "a divided row" after working that row, whether or not it states a count, as defined in section 6.
9. THE Counter SHALL keep two doubts side by side for each size: one from a chart or a divided row, named by the later of the two, which lasts until a count is stated; and one from a line that could not be read, which lasts until a count is stated or a row is worked, as defined in section 5 of `docs/notation.md`.
10. WHEN the Counter colours a line grey instead of red because doubt is set, THE Counter SHALL name in the reason appended to the message the doubt from a chart or a divided row when that doubt is set, else the doubt from a line that could not be read ("…, but a chart came before", "…, but a divided row came before", "…, but a line that could not be read came before"), as defined in sections 5 and 6.
11. WHEN a row is unreadable, THE Counter SHALL colour it grey with what could not be read, set the count after it to its stated count if it has one, else *not known*, and set doubt of the kind "a line that could not be read", which stays set although a count was stated, as defined in section 6 of `docs/notation.md`.

---

### Requirement 14: Counter — `Set aside` and `Bind off the remaining`

**User Story:** As a knitter, I want bind-off and set-aside lines verified against the live count, so that the counter catches a stated number that doesn't match what the rows built up.

#### Acceptance Criteria

1. WHEN the Counter encounters `Set aside N stitches` and N ≤ the current count, THE Counter SHALL reduce the count by N and colour the line green.
2. WHEN N > the current count on a `Set aside` line, THE Counter SHALL colour it red ("it sets aside N stitches, and there are M"), set the count to *not known*, and forget the other count, as defined in section 6 of `docs/notation.md`.
3. WHEN the Counter encounters `Bind off the remaining N stitches` and N equals the current count, THE Counter SHALL colour the line green and set the count to *not known*.
4. WHEN N does not equal the current count on a `Bind off the remaining` line, THE Counter SHALL colour it red ("it binds off N stitches, and the rows before leave M") and set the count to *not known*, as defined in section 6 of `docs/notation.md`.
5. WHEN the count is *not known* on a `Set aside` or `Bind off the remaining` line, THE Counter SHALL assign no colour and leave the count as *not known*.
6. WHILE two counts are being carried, WHEN a `Set aside N stitches` or `Bind off the remaining N stitches` line is encountered, THE Counter SHALL apply the two-count settlement rules of section 7 of `docs/notation.md`, where N fits a count on a `Set aside` line when N is at most that count, and on a `Bind off the remaining` line when N equals that count: if N fits one of the two counts and not the other, the fitting count is kept, the other is forgotten, and the line is green; if N fits both, both counts are reduced and both are carried forward; if N fits neither, the line is red by the counter's own count and the other count is forgotten.

---

### Requirement 15: Counter — `Work even`, `Note`, `Sizes`, `Count: N sts`

**User Story:** As a knitter, I want non-counting lines handled correctly, so that they neither colour nor disturb the count unless they carry a stated number.

#### Acceptance Criteria

1. WHEN the Counter encounters a `Work even` line, THE Counter SHALL keep the count unchanged and assign no colour.
2. WHEN the Counter encounters a `Note` line, THE Counter SHALL keep the count unchanged and assign no colour.
3. WHEN the Counter encounters the `Sizes: N` line as the first non-blank line of a reading, THE Counter SHALL record N as the number of sizes and assign no colour; every other kind of line may follow it in any order.
4. WHEN the Counter encounters a `Count: N sts` line, THE Counter SHALL apply the stated-count rules of Requirement 12 to the value N.
5. WHEN a `Count` line's value for a size is `-` or `0`, THE Counter SHALL treat it as "nothing stated" for that size, as defined in section 2 of `docs/notation.md`.
6. IF a line is not a line of the notation, including a `Sizes:` line at any position other than the first non-blank line of the reading, THEN THE Counter SHALL colour it grey ("this line could not be read"), set the count after it to *not known*, and set doubt of the kind "a line that could not be read", as defined in section 3 of `docs/notation.md`.
7. IF a reading has no `Sizes:` line as its first non-blank line, THEN THE Counter SHALL count the reading as one size.

---

### Requirement 16: Counter — `Stitch pattern over N stitches`

**User Story:** As a knitter, I want stitch-pattern lines counted like other piece-start lines, so that patterns that begin with a stitch guide entry are covered.

#### Acceptance Criteria

1. WHEN the Counter encounters `Stitch pattern over N stitches`, THE Counter SHALL start a new piece with one repeat of N stitches, clear all piece state as defined in section 5 of `docs/notation.md`, and assign no colour to the line.
2. WHEN the Counter encounters `Stitch pattern over a multiple of N stitches` or `Stitch pattern over a multiple of N + M stitches`, THE Counter SHALL start a new piece with one repeat, setting the count to N (or N + M), clear all piece state as defined in section 5, and assign no colour to the line.
3. WHILE the Counter works the rows of a piece started by `Stitch pattern over`, THE Counter SHALL check those rows over that one repeat, as defined in section 3 of `docs/notation.md`.

---

### Requirement 17: Result data

**User Story:** As a developer, I want the counter to return complete structured data for every line, so that the CLI and future UI can display results without re-running any logic.

#### Acceptance Criteria

1. THE Counter SHALL return the number of sizes and, for each line, its 1-based line number (blank lines excluded), its source range if present, its text, its kind, and for every size: colour, count after (when known), and for red or grey lines the reason code and the numbers that go into it, as defined in section 8 of `docs/notation.md`.
2. FOR lines that settle two carried counts, THE Result SHALL include which count was kept and the line number of the red it settles, as defined in section 7 of `docs/notation.md`.
3. FOR lines not worked in a size, THE Result SHALL include `not worked in this size` for that size, as defined in section 8 of `docs/notation.md`.
4. THE Counter SHALL import nothing outside `src/counter` and `src/notation`, and use no platform API.
5. THE Counter SHALL carry each line's source numbers (the pattern text's own line numbers as the reader was given them) into the Result unchanged, and SHALL use them in no count or check, as defined in section 1 of `docs/notation.md`.

---

### Requirement 18: Messages

**User Story:** As a knitter, I want every red and grey line to show a plain-English message that uses only numbers the pattern printed or counts the code made, so that I can understand the problem without knowing how the tool works.

#### Acceptance Criteria

1. THE Messages_Module SHALL define one function that accepts a reason code and a plain object of associated numbers and returns the plain-words message string for that code.
2. THE Messages_Module SHALL produce the exact message wordings described in `docs/notation.md`, including:
   - "the row works N stitches, and there are M" (rule 1 wrong)
   - "the row stops N stitches before the end and then works M" (rule 2 trailing-fixed wrong)
   - "the repeat works N stitches at a time, and M are left for it" (rule 2 group-stretch wrong)
   - "the row needs at least N stitches, and there are M" (rule 2 room < 0)
   - "the row takes away N stitches, and there are M" (rule 3 net-change wrong)
   - "a chart: the count is carried over it, unchecked" (Chart)
   - "this part could not be read as rows to count" (code `unclear`)
   - "the rows make N, the pattern says M" (stated-count disagreement)
   - "it says N each side, 2N in all, and the rows make M" (each-side disagreement)
   - "it sets aside N stitches, and there are M" (SetAside wrong)
   - "it binds off N stitches, and the rows before leave M" (BindOff wrong)
   - "X numbers for Y sizes" (mismatched list length — X and Y are the actual counts from the line)
   - "the count before this row is not known" (stretch row, count not known)
   - "the rows go on from N, so the M printed on line L looks like the misprint" (settlement — own count kept)
   - "the rows go on from the M printed on line L, so a row before line L works differently from what is written" (settlement — other count kept)
   - "it cannot follow "{text}"" (code `unknown-element`, {text} the element's own text)
   - "the stitches before the part that runs to the end cannot be counted" (code `before-stretch-not-fixed`)
   - "the row works to a marker, and where the marker sits is not known" (code `stops-at-marker`)
   - "the row goes on after it has worked to the end" (code `after-stretch`)
   - "the stitches inside the repeat cannot be counted" (code `repeat-not-fixed`)
   - "a repeat holds a part that runs to the end" (code `stretch-in-group`)
   - "the repeat changes the count each time, and how many times it is worked is not known" (code `rounds-not-known`)
   - "row {row} is not written out before this line" (code `row-never-read`, {row} the row number named)
   - "it repeats a line that could not be followed" (code `repeat-reaches`)
   - "this line could not be read" (code `not-notation`)
3. WHEN a message describes a grey line caused by doubt, THE Messages_Module SHALL append the reason doubt was set ("…, but a chart came before", "…, but a divided row came before", "…, but a line that could not be read came before"), as defined in section 6 of `docs/notation.md`.
4. THE Messages_Module SHALL use knitter-facing words only: "stitches", "row", "round", "the pattern says", "the rows make". THE Messages_Module SHALL NOT use "token", "parse", "node", "state", or "notation".
5. IF a reason code not defined in `docs/notation.md` is passed to the message function, THEN THE Messages_Module SHALL throw an error rather than returning an empty or undefined string.
6. WHEN a number in a message is 1, THE Messages_Module SHALL write the singular noun ("1 stitch", not "1 stitches") and the singular verb where the sentence needs one ("there is 1", not "there are 1").

---

### Requirement 19: Scoring harness (`npm run score`)

**User Story:** As a developer, I want `npm run score` to run the counter on every frozen test set and print the results as defined in `sets/README.md`, so that I can see the effect of any change to the counter or notation.

#### Acceptance Criteria

1. WHEN `npm run score` is run, THE Score_Command SHALL read every `original.txt` and `corrected.txt` from `sets/small/` and `sets/garments/`, and every `reading.txt` from `sets/clean/`.
2. THE Score_Command SHALL determine a hit for each `small/` and `garments/` pattern when, for at least one entry of that pattern's `hits` array and at least one size listed in that entry's `sizes` field (or any size when `sizes` is `"all"`): (a) in `original.txt`, the first red line inside `part`, in that size, is one of `lines`; and (b) in `corrected.txt`, none of the `corrected` lines is red in that size. A pattern that satisfies no such entry-and-size pair is a miss.
3. THE Score_Command SHALL count a false alarm for a `clean/` pattern when any line is red in any size.
4. THE Score_Command SHALL print one line per pattern giving its set, its name, and hit or miss (for `clean/`, red or no red), then one line per set giving that set's number: hits of 15 for `small/`, hits of 9 for `garments/`, and patterns with a red line of 5 for `clean/`. The exact layout is left to the design.
5. THE Score_Command SHALL read `expected.json` to find `hits`, `sizes`, and `corrected` data; it SHALL NOT hardcode pattern-specific logic.
6. THE Score_Command SHALL exit with a non-zero status when any file cannot be read or parsed, so that CI can detect broken input.

---

### Requirement 20: Check command (`npm run check`)

**User Story:** As a knitter or developer, I want to run `npm run check -- <reading.txt>` and see each line's result for every size, so that I can inspect a single reading without writing a test.

#### Acceptance Criteria

1. WHEN `npm run check -- <path>` is run, THE Check_Command SHALL read the file at the given path, run the Counter on it, and print the result line by line.
2. THE Check_Command SHALL print, for each line: the line text, and for each size, the colour; for red and grey lines it SHALL also print the message from the Messages_Module; for a line that settles two carried counts, green or not, it SHALL also print the settlement (which count was kept and the line of the red it settles, in the words of section 7 of `docs/notation.md`); for other green lines it SHALL print no message.
3. IF no path argument is supplied, THEN THE Check_Command SHALL print an error message to stderr and exit with a non-zero status.
4. IF the file cannot be read, THEN THE Check_Command SHALL print an error message to stderr and exit with a non-zero status.
5. THE Check_Command SHALL use the Messages_Module for all messages; it SHALL NOT build message strings itself.

---

### Requirement 21: Unit tests

**User Story:** As a developer, I want a unit test for each rule in `docs/notation.md`, so that regressions are caught immediately and each rule is verified in isolation.

#### Acceptance Criteria

1. THE Test_Suite SHALL contain unit tests in `test/` that cover each numbered rule of sections 4, 5, 6, and 7 of `docs/notation.md`, using Node's built-in test runner (`node --test`) with TypeScript through `tsx`.
2. THE Test_Suite SHALL contain the full worked example of section 9 of `docs/notation.md` as a test, asserting for each line and each size: the colour (or no colour where section 9 states none), the stitch count after the line (or "not known" where section 9 states it is not known), and for every red line the two numbers carried as described in section 9.
3. THE Test_Suite SHALL use one test file per module under test, named after the module (e.g. `test/counter.test.ts`, `test/notation.test.ts`).
4. WHEN `npm test` is run, THE Test_Suite SHALL type-check first (via `tsc --noEmit`), then run every test file.

---

### Requirement 22: Property tests

**User Story:** As a developer, I want three property-based tests with fast-check that verify structural guarantees across random inputs, so that the parser, counter, and independence invariants hold for all readings, not just the ones written by hand.

#### Acceptance Criteria

1. THE Property_Tests SHALL include a round-trip property: for all readings generated by the arbitrary, printing then parsing gives back a reading structurally equal to the original, meaning the same number of lines, with each line having the same kind, the same body elements in the same order, the same stated count, and the same `source` and `only` prefixes. This covers readings with and without `source` prefixes, `only` prefixes, per-size lists, nested groups, every stretch form, and row references.
2. THE Property_Tests SHALL include a fixed-row change property: for a random fixed row alone, or preceded by a fixed row and followed by `k to end`, the count changes by exactly the sum over all elements of (what each leaves minus what it takes), as described at the end of section 4 of `docs/notation.md`.
3. THE Property_Tests SHALL include a per-size independence property: for a random reading with N sizes, running the counter on the full reading and extracting size *i*'s colour and count for each line gives the same result as running the counter on a one-size reading constructed by replacing every per-size list with its *i*-th value and removing lines excluded for size *i*; lines with no colour and lines marked "not worked in this size" must also match.
4. THE Property_Tests SHALL use `fast-check` as the property-testing library and SHALL run under `node --test` via `tsx`.

---

### Requirement 23: Kiro hook

**User Story:** As a developer, I want every save of a file under `src/notation` or `src/counter` to show by itself how the score changed against the agreed score, in Kiro's CLI as well as in the IDE, so that a change that makes a case worse is caught in the same change.

#### Acceptance Criteria

1. THE Hook SHALL be defined as a file in `.kiro/hooks/`, named `score-on-save`, with the trigger `PostFileSave` and the matcher `(^|/)src/(notation|counter)/`.
2. THE Hook SHALL match saves to both `src/notation/**` and `src/counter/**`.
3. THE Hook SHALL have an agent action (`"type": "agent"` with a prompt), so that the result reaches the agent in Kiro's CLI, where a command action's output reaches nobody.
4. THE file `docs/score.txt` SHALL hold the agreed score: the exact output of `npm run score`, every case line and the three totals.
5. WHEN a file under `src/notation` or `src/counter` is saved, THE Hook's prompt SHALL tell the agent to run `npm run score` and compare its output with `docs/score.txt` line by line.
6. WHEN the comparison is made, THE Hook's prompt SHALL tell the agent to say the three totals and name every case whose result changed.
7. IF any case got worse (a hit became a miss, or a clean pattern got a red line), THEN THE Hook's prompt SHALL tell the agent to fix or undo the change that caused it before doing anything else.
8. IF at least one case got better and no case got worse, THEN THE Hook's prompt SHALL tell the agent to write the new output to `docs/score.txt` in the same change.
9. THE Hook SHALL write nothing under `sets/`.
