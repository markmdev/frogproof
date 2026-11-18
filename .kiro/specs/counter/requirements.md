# Requirements Document

## Introduction

The counter is the core of the adds-up tool. A language model transcribes a knitting pattern into the plain notation
described in `docs/notation.md`; the counter reads that notation, counts stitches row by row for every size, and
returns a colour-coded result for each line. This spec covers the notation's types and parser, the counter itself,
the plain-words messages, the scoring harness over `sets/`, the two CLI commands, the tests, and a Kiro hook that
keeps the score live. The reader (the model call) and any web page are out of scope.

The contract is `docs/notation.md`. Where it is silent, the open questions at the end of this document record the
gap rather than deciding it.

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
- **Doubt**: a flag the Counter sets when it encounters something it could not check; while set, disagreements are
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
5. THE Notation_Types SHALL represent a row body as a typed list of elements, where each element is one of: a fixed stitch (`k`, `p`, `sl`, cable, decrease, increase) with a count that is a per-size number list; a `bo`, `co`, or `hold` element with a count that is a per-size number list; a group whose body is a row body and whose repeat count is a per-size number list; a stretch (`k to end`, `k to last N sts`, `k to marker`, group-to-end, group-to-last, group-to-marker); a row reference (`repeat row N`, `repeat rows N-M`); or an unrecognised element carrying the original text.
6. THE Notation_Types SHALL represent the optional stated count at the end of a row line as a per-size number list.

---

### Requirement 2: Notation parser

**User Story:** As a developer, I want a parser that turns any valid reading text into the typed notation, so that the counter and tests work from structured data rather than strings.

#### Acceptance Criteria

1. WHEN a reading text is provided, THE Parser SHALL return one typed line object per non-blank input line, in the pattern's own order, including a parse-error object in place of any line it cannot parse, so that the caller always receives the full array regardless of whether individual lines are valid.
2. THE Parser SHALL recognise the `source` prefix (`12|` or `12-14|`, with spaces around `|` treated as insignificant per criterion 9) on any line and attach it to the parsed line object.
3. THE Parser SHALL recognise the `only` prefix (`Size 2 only:`, `Sizes 1 and 3 only:`, `Sizes 1-4, 9 only:`, etc.) on any line and attach the parsed size list to the line object.
4. IF a line's keyword is not one of the recognised line kinds, THEN THE Parser SHALL return a parse-error line object for that line carrying the original line text, rather than silently skipping it.
5. THE Parser SHALL parse per-size number lists in the forms `N`, `N (M, P)`, `N (M, P, ...)` and `-` as defined in section 2 of `docs/notation.md`.
6. THE Parser SHALL parse every row body element defined in section 4 of `docs/notation.md`, including nested groups, all stretch forms, and row references.
7. IF a row body contains an unrecognised element, THEN THE Parser SHALL preserve the unrecognised text in a field on the row's body, so that the counter can treat the row as unreadable, as defined in section 4 of `docs/notation.md`.
8. THE Parser SHALL be case-insensitive for all keywords, as stated in section 1 of `docs/notation.md`.
9. THE Parser SHALL treat spaces around punctuation as insignificant, as stated in section 1 of `docs/notation.md`.
10. THE Parser SHALL import nothing outside `src/notation` and use no platform API (`fs`, `process`, `fetch`), so that it runs in a browser, a Cloudflare Worker, and Node without change.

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
3. WHEN a per-size list has a `-` for a size, THE Counter SHALL treat that size's value as 0 for stitch and repeat counts, as "nothing stated" for stated counts, and as "row not worked in this size" for a row's number-of-times, as defined in section 2 of `docs/notation.md`.

---

### Requirement 6: Counter — piece lifecycle

**User Story:** As a knitter, I want each named piece to start cleanly, so that stitch counts from one section of a pattern do not carry into the next.

#### Acceptance Criteria

1. WHEN the Counter encounters `Cast on`, `Pick up`, `Start with`, or `Stitch pattern over`, THE Counter SHALL set the count to the starting number of stitches for that form (N for `Cast on N`, `Pick up N`, `Start with N`, or `Stitch pattern over N`; N for `Stitch pattern over a multiple of N`; N+M for `Stitch pattern over a multiple of N + M`), clear the other count, clear doubt, and forget all numbered rows and the reach of `Repeat the last`, as defined in section 5 of `docs/notation.md`.
2. THE Counter SHALL accept `Start with A + B + C stitches` and `Pick up A + B + C stitches` and use the sum of the addends as the starting count.
3. THE Counter SHALL accept `Start with unknown stitches` and `Pick up unknown stitches` and set the count to *not known*.

---

### Requirement 7: Counter — fixed rows

**User Story:** As a knitter, I want fixed rows (no stretch) counted exactly, so that the counter tells me when a row uses the wrong number of stitches.

#### Acceptance Criteria

1. WHEN a fixed row takes exactly the current count, THE Counter SHALL advance the count to what the row leaves and colour the line green.
2. IF a fixed row takes a different number than the current count and the row contains no `hold` element, THEN THE Counter SHALL colour the line red and report both numbers ("the row works N stitches, and there are M"), and set the count after to its stated count if present, else not known, as defined in section 4, rule 1 of `docs/notation.md`.
3. IF a fixed row takes a different number than the current count and the row contains a `hold` element, THEN THE Counter SHALL apply rule 3 of section 4 of `docs/notation.md`: colour the line red if the row's net change would take away more stitches than the current count, otherwise colour the line red and advance the count by the sum over all elements of (what each leaves minus what it takes).
4. WHEN the count before a fixed row is not known, THE Counter SHALL treat the row's taken count as the count before it, work the row, and advance the count to what the row leaves; if the row also states a count, THE Counter SHALL apply section 7 of `docs/notation.md` to that stated count after working the row.
5. THE Counter SHALL change the count for a fixed row by exactly the sum over all elements of (what each element leaves minus what it takes), where a group worked N times counts N times, as defined at the end of section 4 of `docs/notation.md`.

---

### Requirement 8: Counter — rows with a stretch

**User Story:** As a knitter, I want rows that end with "knit to end" or similar counted correctly, so that patterns using stretches are verified as thoroughly as fixed patterns.

#### Acceptance Criteria

1. WHEN a row contains a stretch at its top level, THE Counter SHALL compute *room* = *have* − what the fixed prefix before the stretch takes − *keep*, work the stretch over *room* stitches, work any trailing part over *keep* stitches, and set the count after the row to: what the fixed prefix leaves + what the stretch leaves + what the trailing part leaves, as defined in rule 2 of section 4 of `docs/notation.md`.
2. IF *room* is less than zero, THEN THE Counter SHALL colour the line red ("the row needs at least N stitches, and there are M") and set the count after to its stated count if present, else not known, as defined in rule 2 of section 4.
3. IF a plain stretch's trailing fixed part does not take exactly *keep* stitches, THEN THE Counter SHALL colour the line red ("the row stops N stitches before the end and then works M") and set the count after to its stated count if present, else not known, as defined in rule 2 of section 4.
4. IF a group-that-stretches's *room* does not divide evenly by one round's take, THEN THE Counter SHALL colour the line red ("the repeat works N stitches at a time, and M are left for it") and set the count after to its stated count if present, else not known, as defined in rule 2 of section 4.
5. IF the count before a stretch row is not known, THEN THE Counter SHALL colour the line grey with the message "the count before this row is not known" and set the count after to its stated count if present, else not known, as defined in section 6 of `docs/notation.md`.
6. THE Counter SHALL change the count for a fixed prefix followed at the top level by a stretch by exactly the sum over the fixed prefix elements of (what each leaves minus what it takes), as defined at the end of section 4 of `docs/notation.md`.

---

### Requirement 9: Counter — markers and held stitches

**User Story:** As a knitter, I want rows that involve markers or held stitches to be treated with appropriate caution, so that a grey line rather than a spurious red line appears when the counter cannot place a marker.

#### Acceptance Criteria

1. WHEN rule 1 or rule 2 of section 4 would call a row unreadable and the row contains a stretch-to-marker anywhere inside, THE Counter SHALL apply rule 3 of section 4: set the count after the row to *have* plus the net change, where net change is the sum over every element of (what it leaves minus what it takes), with a plain stretch contributing 0 and a group worked N times counted N times.
2. WHEN rule 1 or rule 2 of section 4 would call a row wrong and the row contains a `hold` anywhere inside, THE Counter SHALL apply rule 3 of section 4 by the same net-change calculation.
3. WHEN a group that stretches changes the count per round (the sum of leaves ≠ the sum of takes for one pass through the group) and the row would otherwise fall under rule 3, THE Counter SHALL colour the line grey (the number of rounds is not known), as defined in rule 3.
4. IF the net change computed under rule 3 is negative and its absolute value exceeds *have* (count after rule 3 would be less than 0), THEN THE Counter SHALL colour the line red and report both numbers ("the row takes away N stitches, and there are M"), where N is the absolute value of the net change and M is *have*, as defined in rule 3.
5. IF a row falls under rule 3 and criterion 3 and criterion 4 do not apply, THEN THE Counter SHALL colour the line green when net change is zero, and grey when net change is non-zero, using the count after as *have* + net change.

---

### Requirement 10: Counter — `Repeat the last N lines M more times`

**User Story:** As a knitter, I want repeated blocks handled correctly, so that garments with multiple repeats of a shaping sequence show errors in the right place.

#### Acceptance Criteria

1. WHEN the Counter encounters `Repeat the last N lines M more times`, THE Counter SHALL work the N lines immediately above it again, in order, M additional times (for a total of M executions beyond their original working), as defined in section 4 of `docs/notation.md`.
2. WHEN a `Next row xK: body` line is one of the N lines being worked by a `Repeat the last`, THE Counter SHALL work its body K times on each pass through the repeat, as defined in the "Rows by number" subsection of section 4.
3. THE lines the repeat may reach back over are: row lines, `Work even` lines, and lines not worked in this size. WHEN the repeat reaches a line of any other kind, an unreadable row (a row that produced grey when it was first worked), or the start of the piece, THE Counter SHALL colour the `Repeat` line grey.
4. WHEN the count before a `Repeat the last` line is *not known*, THE Counter SHALL colour it grey.
5. AFTER a `Repeat the last` line is worked, THE Counter SHALL treat it as outside the lookback window, so that a later `Repeat the last` cannot include it among the N lines it reaches back over, as defined in section 4.

---

### Requirement 11: Counter — numbered rows and row references

**User Story:** As a knitter, I want named rows remembered and re-used correctly, so that patterns that say "repeat rows 1-2" are verified without duplicating the row body.

#### Acceptance Criteria

1. THE Counter SHALL remember the body of every numbered row (`Row N:`, `Rows N-M:`) from the moment it is worked: for a `Rows N-M: body` line, each row number in the range is stored with that body. This memory persists until the current piece ends (a new `Cast on`, `Pick up`, `Start with`, or `Stitch pattern over` line).
2. WHEN a row's body is `repeat row N`, THE Counter SHALL work the body stored for row N in place of that row's own body. WHEN a row's body is `repeat rows N-M`, THE Counter SHALL work the stored bodies for rows N through M in order, one body per execution of the containing row line, cycling from N again after M.
3. IF a row body references a row number that has not yet been stored in the current piece, THEN THE Counter SHALL colour the line grey (unreadable), as defined in the "Rows by number" subsection of section 4.

---

### Requirement 12: Counter — stated counts (section 7)

**User Story:** As a knitter, I want the counter to handle the case where the printed count disagrees with what the rows made, tracking both numbers until a later row settles which was the error, so that one mistake produces exactly one red line and not a cascade.

#### Acceptance Criteria

1. WHEN a row line states a count equal to the count the row body left, OR a `Count` line states a count equal to the current count, THE Counter SHALL colour the line green and clear doubt, as defined in section 7 of `docs/notation.md`.
2. WHEN a row or `Count` line states a count and the current count is *not known*, THE Counter SHALL set the count to the stated value, produce no colour on a `Count` line (or grey on a row line if the row body was already grey), and clear doubt, as defined in section 7 of `docs/notation.md`.
3. WHEN a row or `Count` line states a count that disagrees with the current count and doubt is set, THE Counter SHALL colour the line grey (reporting both numbers), set the count to the stated value, and clear doubt.
4. WHEN a row or `Count` line states a count that disagrees with the current count and doubt is not set, THE Counter SHALL colour the line red (reporting both numbers), keep the current count as its own, and store the stated value as the other count — entering the two-count carrying mode defined in section 7.
5. WHILE two counts are being carried, THE Counter SHALL apply the settlement rules of section 7: a row or `Set aside` line that fits one count and not the other settles it (green, other count forgotten); a row that fits both moves both on; a row that fits neither is red by the own count; a stated count equal to one settles it (green); a stated count equal to neither is red by the own count and replaces the other count; and any line that turns grey forgets the other count.
6. WHEN a line settles two carried counts, THE Counter SHALL include in the result which count was kept and the line number of the red line it settles, as defined in section 7.
7. WHEN a `Count: N sts each side` line is encountered and the current count is known, THE Counter SHALL apply the stated-count rules to the value 2 × N, and report both the half and the whole in the message ("it says N each side, 2N in all, and the rows make M").

---

### Requirement 13: Counter — doubt and grey lines

**User Story:** As a knitter, I want uncertain sections of the pattern to be grey rather than red, so that a chart or an unclear line doesn't trigger a cascade of false red lines.

#### Acceptance Criteria

1. WHEN the Counter encounters a `Chart` line, THE Counter SHALL colour it grey ("a chart: the count is carried over it, unchecked"), keep the count unchanged, and set doubt.
2. WHEN the Counter encounters an `Unclear` line, THE Counter SHALL colour it grey ("the reader could not put this in the notation"), set the count to *not known*, and set doubt.
3. WHEN a row that would be red appears while doubt is set, THE Counter SHALL colour it grey instead, append the reason doubt was set to the message, and set the count to the row's stated count if it has one, else *not known*, as defined in sections 6 and 7 of `docs/notation.md`.
4. WHEN a `Set aside` or `Bind off the remaining` that would be red appears while doubt is set, THE Counter SHALL colour it grey instead and append the reason doubt was set to the message.
5. WHEN a stated count that disagrees appears while doubt is set, THE Counter SHALL colour it grey instead and append the reason doubt was set, as defined in section 7.
6. WHEN a row is coloured green after doubt has been set, THE Counter SHALL clear doubt, as defined in section 6.
7. WHEN a `Count` line agrees with the current count, THE Counter SHALL clear doubt, as defined in section 7.
8. WHEN a row divides the work (a `bo` or `hold` appears between other elements, not as the first or last element of the row), THE Counter SHALL set doubt after working that row, whether or not it states a count, as defined in section 6.

---

### Requirement 14: Counter — `Set aside` and `Bind off the remaining`

**User Story:** As a knitter, I want bind-off and set-aside lines verified against the live count, so that the counter catches a stated number that doesn't match what the rows built up.

#### Acceptance Criteria

1. WHEN the Counter encounters `Set aside N stitches` and N ≤ the current count, THE Counter SHALL reduce the count by N and colour the line green.
2. WHEN N > the current count on a `Set aside` line, THE Counter SHALL colour it red ("it sets aside N stitches, and there are M"), set the count to *not known*, and forget the other count, as defined in section 6 of `docs/notation.md`.
3. WHEN the Counter encounters `Bind off the remaining N stitches` and N equals the current count, THE Counter SHALL colour the line green and set the count to *not known*.
4. WHEN N does not equal the current count on a `Bind off the remaining` line, THE Counter SHALL colour it red ("it binds off N stitches, and the rows before leave M") and set the count to *not known*, as defined in section 6 of `docs/notation.md`.
5. WHEN the count is *not known* on a `Set aside` or `Bind off the remaining` line, THE Counter SHALL assign no colour and leave the count as *not known*.
6. WHILE two counts are being carried and a `Set aside N stitches` line is encountered, THE Counter SHALL apply the two-count settlement rules of section 7 of `docs/notation.md`: if N fits (reduces to a non-negative count) on one of the two counts and not the other, the fitting count is kept, the other is forgotten, and the line is green; if N fits both, both counts are reduced and both are carried forward; if N fits neither, the line is red by the counter's own count and the other count is forgotten.

---

### Requirement 15: Counter — `Work even`, `Note`, `Sizes`, `Count: N sts`

**User Story:** As a knitter, I want non-counting lines handled correctly, so that they neither colour nor disturb the count unless they carry a stated number.

#### Acceptance Criteria

1. WHEN the Counter encounters a `Work even` line, THE Counter SHALL keep the count unchanged and assign no colour.
2. WHEN the Counter encounters a `Note` line, THE Counter SHALL keep the count unchanged and assign no colour.
3. WHEN the Counter encounters the `Sizes: N` line as the first non-blank line of a reading, THE Counter SHALL record N as the number of sizes and assign no colour.
4. WHEN the Counter encounters a `Count: N sts` line, THE Counter SHALL apply the stated-count rules of Requirement 12 to the value N.
5. WHEN a `Count` line's value for a size is `-` or `0`, THE Counter SHALL treat it as "nothing stated" for that size, as defined in section 2 of `docs/notation.md`.
6. IF a `Sizes:` line appears at any position other than the first non-blank line of the reading, THEN THE Counter SHALL treat it as an unrecognised line: colour it grey and set the count to *not known*.

---

### Requirement 16: Counter — `Stitch pattern over N stitches`

**User Story:** As a knitter, I want stitch-pattern lines counted like other piece-start lines, so that patterns that begin with a stitch guide entry are covered.

#### Acceptance Criteria

1. WHEN the Counter encounters `Stitch pattern over N stitches`, THE Counter SHALL start a new piece with count N, clear all piece state as defined in section 5 of `docs/notation.md`, and assign no colour to the line.
2. WHEN the Counter encounters `Stitch pattern over a multiple of N stitches` or `Stitch pattern over a multiple of N + M stitches`, THE Counter SHALL start a new piece, set the count to N (or N + M), clear all piece state as defined in section 5, and assign no colour to the line.

---

### Requirement 17: Result data

**User Story:** As a developer, I want the counter to return complete structured data for every line, so that the CLI and future UI can display results without re-running any logic.

#### Acceptance Criteria

1. THE Counter SHALL return the number of sizes and, for each line, its 1-based line number (blank lines excluded), its source range if present, its text, its kind, and for every size: colour, count after (when known), and for red or grey lines the reason code and the numbers that go into it, as defined in section 8 of `docs/notation.md`.
2. FOR lines that settle two carried counts, THE Result SHALL include which count was kept and the line number of the red it settles, as defined in section 7 of `docs/notation.md`.
3. FOR lines not worked in a size, THE Result SHALL include `not worked in this size` for that size, as defined in section 8 of `docs/notation.md`.
4. THE Counter SHALL import nothing outside `src/counter` and `src/notation`, and use no platform API.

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
   - "the reader could not put this in the notation" (Unclear)
   - "the rows make N, the pattern says M" (stated-count disagreement)
   - "it says N each side, 2N in all, and the rows make M" (each-side disagreement)
   - "it sets aside N stitches, and there are M" (SetAside wrong)
   - "it binds off N stitches, and the rows before leave M" (BindOff wrong)
   - "X numbers for Y sizes" (mismatched list length — X and Y are the actual counts from the line)
   - "the count before this row is not known" (stretch row, count not known)
   - "the rows go on from N, so the M printed on line L looks like the misprint" (settlement — own count kept)
   - "the rows go on from the M printed on line L, so a row before it works differently from what is written" (settlement — other count kept)
3. WHEN a message describes a grey line caused by doubt, THE Messages_Module SHALL append the reason doubt was set ("…, but a chart came before", "…, but a divided row came before", "…, but a line that could not be read came before"), as defined in section 6 of `docs/notation.md`.
4. THE Messages_Module SHALL use knitter-facing words only: "stitches", "row", "round", "the pattern says", "the rows make". THE Messages_Module SHALL NOT use "token", "parse", "node", "state", or "notation".
5. IF a reason code not defined in `docs/notation.md` is passed to the message function, THEN THE Messages_Module SHALL throw an error rather than returning an empty or undefined string.

---

### Requirement 19: Scoring harness (`npm run score`)

**User Story:** As a developer, I want `npm run score` to run the counter on every frozen test set and print the results as defined in `sets/README.md`, so that I can see the effect of any change to the counter or notation.

#### Acceptance Criteria

1. WHEN `npm run score` is run, THE Score_Command SHALL read every `original.txt` and `corrected.txt` from `sets/small/` and `sets/garments/`, and every `reading.txt` from `sets/clean/`.
2. THE Score_Command SHALL determine a hit for each `small/` and `garments/` pattern when, for at least one entry of that pattern's `hits` array and at least one size listed in that entry's `sizes` field (or any size when `sizes` is `"all"`): (a) in `original.txt`, the first red line inside `part`, in that size, is one of `lines`; and (b) in `corrected.txt`, none of the `corrected` lines is red in that size. A pattern that satisfies no such entry-and-size pair is a miss.
3. THE Score_Command SHALL count a false alarm for a `clean/` pattern when any line is red in any size.
4. THE Score_Command SHALL print, for each set, every pattern with its hit/miss (or red/no-red) result and the three summary totals in the form `N/15` for `small/`, `N/9` for `garments/`, and `N/5 false alarms` for `clean/`.
5. THE Score_Command SHALL read `expected.json` to find `hits`, `sizes`, and `corrected` data; it SHALL NOT hardcode pattern-specific logic.
6. THE Score_Command SHALL exit with a non-zero status when any file cannot be read or parsed, so that CI can detect broken input.

---

### Requirement 20: Check command (`npm run check`)

**User Story:** As a knitter or developer, I want to run `npm run check -- <reading.txt>` and see each line's result for every size, so that I can inspect a single reading without writing a test.

#### Acceptance Criteria

1. WHEN `npm run check -- <path>` is run, THE Check_Command SHALL read the file at the given path, run the Counter on it, and print the result line by line.
2. THE Check_Command SHALL print, for each line: the line text, and for each size, the colour; for red and grey lines it SHALL also print the message from the Messages_Module; for green lines it SHALL print no message.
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

**User Story:** As a developer, I want the score to re-run automatically whenever I save a file under `src/notation` or `src/counter`, so that I can see the effect on the frozen test sets without leaving my editor.

#### Acceptance Criteria

1. THE Hook SHALL be defined as a file in `.kiro/hooks/`.
2. WHEN a file under `src/notation` or `src/counter` is saved, THE Hook SHALL run `npm run score`.
3. THE Hook SHALL match saves to both `src/notation/**` and `src/counter/**`.

---

## Open Questions

These are gaps or ambiguities in `docs/notation.md` or `sets/README.md` that this spec does not decide. Each must be
resolved before or during implementation.

**Q1 — Stitch pattern start count.** `docs/notation.md` section 3 says `Stitch pattern over N stitches` starts a
new piece with N stitches, and `Stitch pattern over a multiple of N stitches` starts a new piece of N (or N + M)
stitches. It is not clear whether "a multiple of N" means the counter starts with exactly N stitches (one repeat),
uses N as the count directly, or does something else. What is the initial count for the two multiple-of forms?

**Q2 — Settlement message wording.** Section 7 gives two settlement messages in quotes. The first says "the rows go
on from 82, so the 72 printed on line 7 looks like the misprint". The second says "the rows go on from the 72
printed on line 7, so a row before it works differently from what is written". The second message is about a row
before the stated count, but the settlement is triggered by a later row. Should the message say "a row before line
7" or "a row before the count on line 7", or something else? The spec uses the notation.md wording verbatim for now.

**Q3 — `Rows 4-7` and stated count.** Section 3 defines `Rows 4-7: body` as "the same row worked once for each
number", and section 4 says "a count stated on the line is the count after the last time". But section 7's
stated-count rules apply after each row execution. If the stated count disagrees after the second of four
repetitions, does the counter carry two counts for the remaining repetitions, or only check the stated count after
the last repetition? The notation.md text is ambiguous here.

**Q4 — `Next row xN` inside `Repeat the last`.** Section 4 says a `Next row xN` line is "worked N times" when
reached by a `Repeat the last`. Section 10 of requirements records this. It is not stated whether a stated count at
the end of a `Next row xN` line is checked after every repetition or only after the final one when the line is
inside a `Repeat the last`. Same ambiguity as Q3 above, compounded.

**Q5 — Blank lines in source.** Section 1 says "blank lines mean nothing" and "line numbers in results are the
reading's own lines, counted from 1 with blank lines left out". It is not stated whether blank lines in the middle of
a reading reset any per-piece state or whether the `source` prefix counts blank lines or only content lines in the
original pattern text. The spec assumes blank lines are entirely ignored.

**Q6 — List length mismatch.** Section 2 says "a list whose length is not the number of sizes cannot be read: the
line is grey in every size". The message template given is "3 numbers for 5 sizes". It is not stated whether a
mismatched list in a row body (e.g. a repeat count `x3 (4)` in a 3-size reading) makes the whole row unreadable or
only the element. The spec assumes the whole row is grey.

**Q7 — Score command output format.** `sets/README.md` says `npm run score` "prints every pattern with hit or miss
(or red or no red) and the three numbers" but does not define the exact output format (column widths, separators,
whether the pattern name and result are on one line, etc.). The design document should decide a concrete format.

**Q8 — `Stitch pattern` as the first line vs later.** The notation says `Stitch pattern over N stitches` starts a
new piece. It is not stated whether it can appear as the very first line of a reading (before any `Sizes:` line) or
only after `Sizes:`. The spec assumes it can appear anywhere a `Cast on` can.
