# Requirements Document

## Introduction

The reader turns a knitting pattern's text into a reading in the notation of `docs/notation.md`, by one call to
Claude Opus 5.5 (`claude-opus-5-5`) through Anthropic's Messages API. The counter (spec `counter`) then counts the
reading. The steering file `knitting.md` says what the reader is: a transcriber that repairs nothing. It also lists
the craft's abbreviations and the ways designers write the same thing.

This spec covers the model's instructions (`src/reader/instructions.ts`), the numbering of the pattern's lines and
the source prefix on every line of the reading, the call itself and its streamed form (`src/reader/read.ts`), the
`npm run read` command, and the tests. `read` returns `{ reading, complete }`: the reading's text, and whether the
model finished it or stopped at the length limit of the call. Any web page, any limit or budget on calls, and scoring
the reader on patterns are out of scope.

The contracts are `docs/notation.md` and `.kiro/steering/knitting.md`.

**How the rule on numbers is read.** `knitting.md` says the reader "never does arithmetic" and that "every number in
a reading is a number the pattern prints". The same file shows "rep from * twice more" as `x3` and "Rep Rows 1 and 2
twice more" as `Rows 3-6: repeat rows 1-2`, and `docs/notation.md` puts `Sizes: N` on the first line although a
pattern prints size names. These do not contradict each other, because the rule is about stitches: the reader never
works out a stitch number. Every stitch count, every count the pattern states after a row, and every number of
stitches in an element is a number the pattern prints. Six numbers are transcription, and are the only numbers the
reader writes that the pattern does not print as digits:

1. a number of times read from counting words ("twice more" is `x3`; "rep from * once", after the group was written
   once, is `x2`);
2. the row numbers of rows the pattern tells the knitter to repeat (`Rows 3-6: repeat rows 1-2`);
3. the N of `Sizes: N`, from counting the sizes the pattern names;
4. a size's position in the pattern's list of sizes, in an `only` prefix ("Adult size only" is `Size 2 only:`);
5. the N of `Repeat the last N lines M more times`: the number of the Reading's own lines that hold the rows the
   pattern says to repeat, as section 4 of `docs/notation.md` defines it. It is the pattern's printed number whenever
   each of those rows is one line of the Reading. When the Reading holds those rows in fewer or more lines, N is the
   number of lines. M is the number of times more, as Requirement 1.17 states;
6. the N of `to last N sts` when the pattern gives the ending of a repeat without a number ("end p2tog, p1, k1"): the
   number of stitches the ending works over, counted from the ending as written (`to last 4 sts`, from 2 + 1 + 1). It
   is not the row's stitch count.

None of the six is a count of the stitches on the needle. The sixth is the only one that counts stitches, and it
counts those of the ending as the pattern writes it. For everything else, the rule that the reader never works out a
stitch number stays as it is. Requirement 1.9 puts this into the Instructions, and Requirement 1.17 teaches the fifth.

**Faults found on real patterns.** The reader read 53 real patterns. Five faults of reading explain most of the
mismatches, and `knitting.md` now has a rule for each:

1. "rep from * to ** once", after the group was written once, was read as `x1` (it is `x2`): Requirement 1.7
   (Repeats wordings) and 1.9 item 1.
2. A schedule of decreases at one edge, with a count after it, was written as `Unclear:`: Requirement 1.7 (Rows
   wordings) and 1.18.
3. A row "*p2tog, p1, k2*, end p2tog, p1, k1" was written as `Unclear:`: Requirement 1.7 (Repeats wordings), 1.9
   item 6 and 1.18.
4. Rounds printed after the finishing and worked in the body ("work the 10-round pattern (below) 4 times") were
   written as `Work even:`, and again after `Start with unknown stitches`: Requirement 1.7 (Pieces wordings), 1.17
   (M) and 1.18.
5. A second way to make the same part ("long sleeves" after "short sleeves") went on from where the first way ended:
   Requirement 1.7 (Pieces wordings).

Requirement 1.7 already required every wording of these paragraphs of `knitting.md`, so the new wordings fall under
it once `knitting.md` has them. Requirements 1.18 and 1.19 are new, because no requirement narrowed `Unclear:` or
asked for an example of these cases.

**False red lines after the first change.** After that change, four patterns with no mistake showed a red line, each
caused by the reading. `knitting.md` now has a rule for each:

1. A repeat the knitter may stop anywhere ("rep a band of rows a number of times or until the edging fits") was
   written as `Repeat the last N lines M more times`: Requirement 1.7 (Repeats wordings), 1.18, 1.20 and 1.21 (a).
2. After a row that binds off, works some stitches and turns, leaving the rest, the reader wrote
   `Start with A + B + C stitches` as a sum it made from that row's stitches; the pattern never stated that count:
   Requirement 1.7 (Pieces wordings), 1.9 (no stitch number worked out; a sum made from a row's stitches is one),
   1.20 and 1.21 (b).
3. A stitch pattern over a multiple, printed before the cast-on and named by the body in a `Work even:` line, was
   written right after that line in the middle of the leg, so the next line of the leg was counted against the
   stitch pattern's stitches: Requirement 1.7 (Pieces wordings) and 1.21 (c).
4. A row only sizes 1-4 work was written once for all eight sizes with `-` for sizes 5-8, and its `p4` was then
   worked in sizes that have no stitches there: Requirement 1.7 (Sizes wordings), 1.4 and 1.21 (d).

Requirement 1.7 already required every wording of these paragraphs of `knitting.md`, so the new wordings fall under
it. Requirement 1.9 already forbade the sum of fault 2, but the Instructions did not say so at `Start with`.
Requirements 1.20 and 1.21 are new, because no requirement set the order of the reader's duties or named these four
cases. The order of Requirement 1.20 puts a false red line on a correct pattern before a missed mistake, as the
product steering says ("A false red is worse than a grey"), and it does not undo the first change: the parts that
change taught as rows stay rows.

**Open decision.** Section 2 of `docs/notation.md` says that a list whose length is not the number of sizes cannot be
read, which makes the whole line grey, so a row under `Sizes 1-4 only:` in an 8-size pattern still needs 8 numbers in
each list. When the pattern prints numbers only for sizes 1-4 ("Sizes XS-L only: dec 3 (2, 1, 0) times"), the reader
can either copy the four numbers, so that the line is grey in sizes 1-4 and never red, or write `-` for sizes 5-8, so
that the line is counted; those `-` are never used, since the line is skipped in sizes 5-8, but `knitting.md` now says
that a `-` stands only where the pattern prints one. The user must decide. Until then the Instructions say nothing
beyond the words of `knitting.md`, so a model that copies the four numbers gets a grey line, which is safe.

## Glossary

- **Pattern_Text**: the knitting pattern's text as the caller gives it to the reader.
- **Numbered_Text**: the Pattern_Text with every line, blank lines included, prefixed by its line number and `| `
  (`12| …`). The first line is number 1, so a line's number is its position in the Pattern_Text.
- **Reading**: a text in the notation of `docs/notation.md`, one instruction per line.
- **Source_Prefix**: the optional first part of a reading line, `12| ` or `12-14| `, naming the line or lines of the
  Pattern_Text the instruction was read from (section 1 of `docs/notation.md`).
- **Instructions**: the single text exported by `src/reader/instructions.ts` that tells the model what to do.
- **Example_Reading**: a reading shown inside the Instructions as an example, beside an invented pattern excerpt.
- **Messages_API**: Anthropic's Messages API, called over HTTPS with `fetch`.
- **Stop_Reason**: the `stop_reason` the Messages_API reports at the end of the model's answer.
- **Finished_Answer**: an answer whose Stop_Reason is `end_turn`: the model ended the answer itself.
- **Cut_Short**: an answer whose Stop_Reason is `max_tokens`: the answer stopped at the `max_tokens` limit of the
  request (32000) before the model finished it.
- **Whole_Lines**: of a text, the part up to and including its last `\n`; the empty text when the text holds no `\n`.
  The part after the last `\n` is a last line without its line end, and is not among the Whole_Lines.
- **Read_Result**: `{ reading, complete }`, where `reading` is the Reading's text and `complete` is `true` for a
  Finished_Answer and `false` for a Cut_Short answer.
- **Read_Function**: `read(patternText, { apiKey, fetch?, signal? })` in `src/reader/read.ts`, which resolves with a
  Read_Result.
- **Stream_Function**: the second function in `src/reader/read.ts`, which takes the same arguments as the
  Read_Function, gives the Reading's lines one at a time as the model writes them, and ends by reporting `complete`.
- **Key**: the Anthropic API key, passed by the caller as `apiKey`.
- **Read_Command**: `npm run read -- <pattern.txt>`, which prints the Reading of one pattern file.
- **Parser**: `parseReading` and `parseLine` in `src/notation/parse.ts`.
- **Fake_Fetch**: a function with the signature of `fetch` that tests pass in place of the real one; it records the
  request and returns a prepared response.
- **Shared_Globals**: the globals that both a Cloudflare Worker and Node 22 or later provide and that the reader
  uses: `fetch` and the `Response` it returns, `TextDecoder`, `TextEncoder`, `ReadableStream`, `AbortSignal` and
  `URL`.
- **Test_Suite**: the tests in `test/` run by `npm test`.

---

## Requirements

### Requirement 1: The model's instructions

**User Story:** As a knitter, I want the model told exactly how to transcribe a pattern, and to repair nothing, so that a count error in the pattern reaches the counter instead of being hidden by the reader.

#### Acceptance Criteria

1. THE Instructions SHALL be one non-empty string, exported from `src/reader/instructions.ts`, whose value is the same on every import and every call. Nothing from the Pattern_Text or the Key SHALL be part of it.
2. THE Instructions SHALL name, in its notation form, each kind of line in the table of section 3 of `docs/notation.md`: `Sizes: N`, `Note:`, `Cast on N stitches`, `Pick up N stitches`, the three `Start with` forms, the three `Stitch pattern over` forms, `Row N:`, `Rows N-M:`, `Round N:`, `Rounds N-M:`, `Next row:`, `Next round:`, `Next row xN:`, `Next round xN:`, `Repeat the last N lines M more times`, `Work even:`, `Count: N sts`, `Count: N sts each side`, `Set aside N stitches`, `Bind off the remaining N stitches`, `Chart:` and `Unclear:`. It SHALL also name the stated count at the end of a line, `(N sts)`, in its one-number form and its per-size form.
3. THE Instructions SHALL state that `Sizes: N` is the first line of a Reading, as section 2 of `docs/notation.md` requires.
4. THE Instructions SHALL name the `source` prefix (`N| `, `N-M| `) and the `only` prefix (`Size N only:`, `Sizes N-M only:`, and lists joined by commas or "and") of section 1 of `docs/notation.md`. It SHALL also name the per-size number `A (B, C)` of section 2, with `-` standing for a size that has no number.
5. THE Instructions SHALL name, in its notation form, each body element in the table of section 4 of `docs/notation.md`: `kN`, `pN`, `slN`, `cNf`, `cNb`, `k2tog`, `p2tog`, `ssk`, `ssp`, `dec`, `k3tog`, `p3tog`, `sk2p`, `sssk`, `yo`, `m1`, `m1l`, `m1r`, `m1p`, `kfb`, `pfb`, `boN`, `holdN` and `coN`. It SHALL also name the group `(…) xN`, each stretch of section 4 (`k to end`, `k to last N sts`, `k to marker`, `k to N sts before marker`, and a group that stretches) and each row worked again (`repeat row N`, `repeat rows N-M`, `repeat round N`, `repeat rounds N-M`).
6. THE Instructions SHALL contain every entry of the "Notation" column of the abbreviations table in `knitting.md`, each beside the wordings of its "The pattern says" column, and SHALL state that pm, sm, place marker, slip marker, turn, and moving the yarn without a stitch are left out of the Reading.
7. THE Instructions SHALL contain each wording that `knitting.md` lists under "The same thing, written many ways" (the paragraphs Sizes, Repeats, Rows, Stated counts and Pieces), each beside the notation `knitting.md` gives for it.
8. THE Instructions SHALL tell the model to transcribe and never repair. It SHALL name each of these three cases and say that each is written exactly as the pattern has it: a row that works too many or too few stitches, a repeat count that looks wrong, and a stated count that looks wrong.
9. THE Instructions SHALL tell the model that it never works out a stitch number: every stitch count, every count stated after a row and every number of stitches in an element is a number the pattern prints, and the model adds no stated count that the pattern does not print. THE Instructions SHALL name exactly six numbers as the only numbers the model writes that the pattern does not print as digits: a number of times read from counting words ("twice more" is `x3`, and "rep from * once", after the group was written once, is `x2`); the row numbers of rows the pattern tells the knitter to repeat (`Rows 3-6: repeat rows 1-2`); the N of `Sizes: N`, from counting the sizes the pattern names; a size's position in the pattern's list of sizes, in an `only` prefix ("Adult size only" is `Size 2 only:`); the N of `Repeat the last N lines M more times`, the number of the Reading's own lines that hold the rows the pattern says to repeat (criterion 17); and the N of `to last N sts` when the pattern gives the ending of a repeat without a number ("end p2tog, p1, k1" is `to last 4 sts`), the number of stitches the ending works over, counted from the ending as written, which is not the row's stitch count. THE Instructions SHALL say that none of the six is a stitch number, and that the model does no arithmetic except where one of the six says so.
10. THE Instructions SHALL tell the model to write each case listed under "What the notation cannot say" in `knitting.md` as the `Chart:`, `Unclear:` or `Work even:` line that `knitting.md` assigns to it, followed by the pattern's own words. It SHALL tell the model never to guess such a case and never to leave it out of the Reading.
11. THE Instructions SHALL tell the model to leave out materials, gauge, measurements, schematics, assembly and finishing, as `knitting.md` states.
12. THE Instructions SHALL tell the model that its answer is the Reading and nothing else. The answer has no text before the first line of the Reading, no text after its last line, no explanation or comment between its lines, and no Markdown formatting such as a code fence.
13. THE Instructions SHALL contain at least one Example_Reading. Each one SHALL sit beside a pattern excerpt invented for the Instructions, and SHALL be set apart from its excerpt and from the text around it, so that a test can take its lines out of the Instructions whole. Each Example_Reading SHALL sit between a fixed opening marker and a fixed closing marker, the same two markers for every Example_Reading, and neither marker SHALL appear anywhere else in the Instructions; this is how the Test_Suite finds them (Requirement 9.11), and `src/reader/instructions.ts` SHALL export nothing besides the Instructions for this purpose.
14. THE Instructions SHALL contain no pattern excerpt and no Example_Reading copied from a real pattern or from `sets/`. In particular, no 3 consecutive non-blank lines of an Example_Reading SHALL equal 3 consecutive non-blank lines of any file under `sets/`.
15. THE Instructions SHALL tell the model two things: each line of the Pattern_Text, blank lines included, arrives prefixed with its line number followed by `| `, and each line of the Reading starts with a Source_Prefix as Requirement 3 states.
16. THE Instructions SHALL teach how to write each form of the notation, and SHALL say what a kind of line or an element means only where the choice between forms depends on it: the stretches (`to end`, `to last N sts`), markers, stitches put on hold, rows worked again, and the three lines `Chart:`, `Unclear:` and `Work even:`. THE Instructions SHALL contain none of the colour rules and none of the error handling of sections 5 to 7 of `docs/notation.md`.
17. WHERE the Instructions teach `Repeat the last N lines M more times`, THE Instructions SHALL state that N is the number of the Reading's own lines that hold the rows the pattern says to repeat, as section 4 of `docs/notation.md` defines it; that N equals the pattern's printed number when each of those rows is one line of the Reading, and is otherwise the number of those lines; and that M is the number of times more: it is the pattern's number when the pattern counts the times more ("4 times more"), and when the pattern gives the times in all for rows written once in the Reading, M is one less ("work the 10-round pattern (below) 4 times" is `Repeat the last 10 lines 3 more times`), as `knitting.md`'s rule for rows printed apart writes it. THE Instructions SHALL contain a second Example_Reading in which the pattern's number of rows and N differ: a decrease row, then "Work 3 rows even", then "Rep the last 4 rows 4 times more" with a stated count, read as the decrease row on one line, the three plain rows on one `Work even:` line, and `Repeat the last 2 lines 4 more times` with the stated count, followed by a note saying that N is 2 because the four rows are two lines of the Reading. Beside the wording "repeat the decrease row every 4th row 5 times more" that `knitting.md` lists, THE Instructions SHALL say in one sentence that the wording stands for the decrease row and the plain rows after it, as the Reading's two lines.
18. THE Instructions SHALL keep `Unclear:` to the cases `knitting.md` lists under "What the notation cannot say", to a row that binds off, turns part-way or leaves stitches on another needle (criterion 21 (b)), and to parts that no line of the notation can say as the pattern writes them. THE Instructions SHALL say that a part written `Unclear:` is never counted; that a schedule of shaping at one edge and a repeat that ends with stitches but no number are never `Unclear:`; that a repeat the knitter may stop anywhere is a `Work even:` line; and that rows the body works a set number of times are row lines, never a `Work even:` line, written where the body works them, each with the Source_Prefix of the pattern line it was read from, so that a line's Source_Prefix may hold a larger number than the next line's.
19. THE Instructions SHALL contain a third Example_Reading, beside an invented pattern excerpt, that shows together a schedule of decreases at one edge with a stated count after it, a "rep from * once" read as `x2`, and rows printed below the finishing that the body works a number of times. THE third Example_Reading SHALL be one that the counter (spec `counter`) counts with no red line in any size; this is checked once by a throwaway script, not by the Test_Suite, since `src/reader` imports nothing from `src/counter` (Requirement 7.3).
20. THE Instructions SHALL state, near the top, the order of the reader's duties: first, never write a count or a repeat that the pattern does not state, and when not sure write `Unclear:` or `Work even:` with the pattern's words; second, inside that limit, write every row that can be counted as a row. THE Instructions SHALL name the parts they teach as rows as outside that doubt: a schedule of shaping at one edge with the times it prints (a count stated after it going on its last line), a repeat that ends with stitches, "rep from * once" as `x2`, and rows the body works a set number of times.
21. THE Instructions SHALL carry each of these four rules: (a) a repeat the knitter may stop anywhere ("rep rows 1-12 ten times, or until the edging fits") is a `Work even:` line with the pattern's words, never `Repeat the last N lines M more times`; (b) the count of `Start with` is a count the pattern states for the needle at that point, never a sum made from the stitches a row works, and a row that binds off, turns part-way or leaves stitches on another needle is `Unclear:` with the pattern's words, followed by `Start with unknown stitches` unless the pattern states the count; (c) `Stitch pattern over ...` and its rows go where the pattern prints them, before the cast-on or after the finishing, never between two lines of a piece; (d) a row that only some sizes work carries an `only` prefix, and a `-` stands only where the pattern prints one, inside a row that the size works. THE note under the third Example_Reading SHALL say what would make its band a `Work even:` line (the pattern adding "or until…" to the times) and where a stitch pattern printed before the cast-on would go.

---

### Requirement 2: Numbering the pattern's lines

**User Story:** As a knitter, I want every line of the reading tied to the pattern's own lines, so that the page can show each reading line beside the words it came from and I can see where a wrong reading turned a good row red.

#### Acceptance Criteria

1. WHEN the Read_Function or the Stream_Function is given a Pattern_Text, THE Read_Function or Stream_Function SHALL send the model the Numbered_Text of that Pattern_Text. In the Numbered_Text, each numbered line starts with its line number in decimal digits, with no leading zeros and nothing before the number. The number is followed by `|` and exactly one space, and then the line's text.
2. THE Numbered_Text SHALL keep, after each prefix, exactly the characters of that line of the Pattern_Text with only its line break removed. Leading and trailing spaces, tabs and every other character stay unchanged, and no character is added, removed or replaced.
3. THE Numbered_Text SHALL treat `\n` and `\r\n` each as the end of a line. The `\r` of a `\r\n` SHALL not be part of the line's text. A `\r` not followed by `\n` SHALL stay part of the line's text. A line break at the very end of the Pattern_Text SHALL end the last line and SHALL not start another line.
4. THE Numbered_Text SHALL number every line of the Pattern_Text, blank lines included, in the order of the Pattern_Text. The first line SHALL be number 1 and each line's number SHALL be exactly 1 greater than the number of the line before it, so that a line's number is its position in the Pattern_Text. A blank line SHALL be written as its number followed by `| ` and nothing else.
5. IF the Pattern_Text is the empty text, THEN THE Numbered_Text SHALL be the empty text, with no numbered line.
6. THE Numbered_Text SHALL separate its lines with `\n`, whichever of `\n` and `\r\n` the Pattern_Text used.
7. WHEN the Read_Function and the Stream_Function are each given the same Pattern_Text, THE Read_Function and the Stream_Function SHALL send the model the same Numbered_Text, character for character.

---

### Requirement 3: Source lines in the reading

**User Story:** As a knitter, I want each line of the reading to name the pattern lines it was read from, so that I can check a reading line against the pattern's words.

#### Acceptance Criteria

1. THE Instructions SHALL tell the model to start every line of the Reading with a Source_Prefix, in one of the two forms of section 1 of `docs/notation.md`: `N| ` for an instruction read from one line of the Pattern_Text, and `N-M| ` for an instruction read from lines N to M of the Pattern_Text, where M is greater than N. THE Instructions SHALL name these two as the only forms.
2. THE Instructions SHALL tell the model that an instruction read from lines that are not next to each other takes the `N-M| ` form from its first line to its last: an instruction read from lines 12 and 15 is `12-15| `.
3. THE Instructions SHALL tell the model that the numbers in a Source_Prefix are the line numbers that prefix the lines of the Numbered_Text the model receives, copied as printed there, and that the model does not count or renumber the lines itself.
4. THE Instructions SHALL tell the model that a line with both a Source_Prefix and an `only` prefix is written in the order `[source] [only] instruction` of section 1 of `docs/notation.md` (`12| Sizes 3-5 only: …`).
5. THE Instructions SHALL tell the model that one line of the Pattern_Text may give several lines of the Reading, and that each of those lines then carries the same Source_Prefix.
6. WHEN each Example_Reading in the Instructions is parsed by the Parser, THE Parser SHALL give a `source` on every line of it, the `Sizes:` line included.
7. THE Example_Readings SHALL include, across all of them, at least one line with an `N-M| ` Source_Prefix, at least one line with both a Source_Prefix and an `only` prefix, and at least one Pattern_Text line that gives two or more Reading lines with the same Source_Prefix.
8. WHEN the Source_Prefix numbers of an Example_Reading are compared with the line numbers of the invented pattern excerpt beside it, numbered as the Numbered_Text numbers a Pattern_Text (Requirement 2), THE Example_Reading SHALL use only numbers that number a line of that excerpt.

---

### Requirement 4: The call

**User Story:** As a developer, I want one function that turns a pattern's text into a reading, so that the CLI and a Worker can both use it.

#### Acceptance Criteria

1. WHEN the Read_Function is called, THE Read_Function SHALL make exactly one request to the Messages_API. It SHALL make no second request for the same call, whether the first one succeeds or fails.
2. WHEN the Read_Function makes its request, THE request body SHALL have exactly four fields: `model` with the value `claude-opus-5-5`, `max_tokens` with the value `32000`, `system` with the Instructions unchanged, and `messages` with one message from the user whose content is the Numbered_Text of Requirement 2 unchanged. The body SHALL carry no sampling setting such as `temperature`, `top_p` or `top_k`.
3. THE Read_Function SHALL send the Key in the request's API key header. The Key SHALL appear nowhere else in the request: not in the address, not in another header, and not in the body.
4. WHERE the caller passes `fetch`, THE Read_Function SHALL make its one request with that function and SHALL not call the global `fetch`. Where the caller passes no `fetch`, THE Read_Function SHALL use the global `fetch`.
5. WHERE the caller passes `signal`, THE Read_Function SHALL pass that same signal to `fetch`, so that aborting the signal aborts the request.
6. WHEN the Messages_API answers with a success status (200 to 299) and the answer is a Finished_Answer, THE Read_Function SHALL resolve with a Read_Result whose `reading` is the text the model wrote and whose `complete` is `true`. If there are several text parts, they SHALL be joined in the order they arrived. The text SHALL be returned unchanged: no trimming, no lines added or removed, and no Source_Prefix or other part of a line altered.
7. WHEN the answer is a Finished_Answer whose text is empty, THE Read_Function SHALL resolve with `{ reading: "", complete: true }`, and SHALL not reject.
8. WHEN the Messages_API answers with a success status and the answer is Cut_Short, THE Read_Function SHALL resolve with a Read_Result whose `reading` is the Whole_Lines of the text the model wrote and whose `complete` is `false`, and SHALL not reject.
9. IF the Messages_API answers with a success status and a Stop_Reason other than `end_turn` and `max_tokens`, THEN THE Read_Function SHALL reject with an error that names that Stop_Reason.
10. IF the Messages_API answers with a status outside 200 to 299, THEN THE Read_Function SHALL reject with an error that carries that HTTP status as a number. If the answer's body contains an error message, the error SHALL also carry that message.
11. IF `fetch` throws or rejects (a network failure, or an aborted `signal`), THEN THE Read_Function SHALL reject with an error that carries the failure's message and no HTTP status, and SHALL make no further request.
12. IF the Messages_API answers with a success status but the body cannot be read as a Messages_API answer, THEN THE Read_Function SHALL reject with an error indicating that the answer could not be read, and SHALL return no partial Reading.
13. IF the Read_Function rejects for any reason in criteria 9 to 12, THEN the error's message and every property of the error SHALL not contain the Key.

---

### Requirement 5: The streamed call

**User Story:** As a knitter on the live page, I want each line of the reading shown and counted as the model writes it, so that I do not wait for the whole pattern before seeing the first rows.

#### Acceptance Criteria

1. WHEN the Stream_Function is called, THE Stream_Function SHALL make exactly one streaming request to the Messages_API whose body has exactly the four fields of Requirement 4.2 with the same values, and a fifth field `stream` with the value `true`. The request SHALL meet criteria 3 to 5 of Requirement 4.
2. WHILE the model writes the Reading, THE Stream_Function SHALL give each line of the model's text, without its line break, as soon as the chunk holding that line's `\n` has been received, and before it reads the next chunk of the response.
3. THE Stream_Function SHALL treat `\n` as the only line break, and SHALL give every line, an empty one included, exactly once, in the order the model wrote the lines.
4. THE Stream_Function SHALL give no line before that line's `\n` has been received, unless the line is the final line of criterion 5.
5. WHEN the stream ends with a Finished_Answer, THE Stream_Function SHALL give the text after the last `\n` as a final line if that text is not empty, and SHALL then end without an error, reporting `complete: true`.
6. WHEN the stream ends with a Cut_Short answer, THE Stream_Function SHALL give no line for the text after the last `\n`, and SHALL end without an error, reporting `complete: false`.
7. THE Stream_Function SHALL report `complete` exactly once, after its last line, as part of how it ends, so that a caller who has taken every line can read `complete`.
8. FOR ALL Finished_Answers and Cut_Short answers, and all ways of dividing the streamed answer into chunks (a `\n` falling at the start, middle or end of a chunk included), THE Stream_Function SHALL give the same lines and report the same `complete`. Those lines SHALL equal the `reading` the Read_Function returns for the same answer, split at every `\n`, without the empty text after a final `\n`, and the reported `complete` SHALL equal the Read_Function's `complete`.
9. THE Stream_Function SHALL build lines only from the text the model writes, and SHALL give no line for a stream event that carries no text.
10. IF the stream ends with a Stop_Reason other than `end_turn` and `max_tokens`, THEN THE Stream_Function SHALL end with an error that names that Stop_Reason, after the whole lines it has given.
11. IF the Messages_API answers with an error status, sends an error event in the stream, or `fetch` fails, THEN THE Stream_Function SHALL end with an error that meets criteria 10 to 13 of Requirement 4 and Requirement 6.2, and SHALL give no line after that error.
12. WHEN the caller stops taking lines early, the signal aborts, or the Stream_Function ends with an error or normally, THE Stream_Function SHALL cancel the response body's reader, so that the connection to the Messages_API is closed.

---

### Requirement 6: The key

**User Story:** As the owner of an API key, I want the key kept out of every file, log and error, so that it cannot leak through the tool.

#### Acceptance Criteria

1. THE Read_Function and the Stream_Function SHALL take the Key only from the caller's `apiKey` argument, and SHALL read the Key from no environment variable, no file and no other source.
2. IF the Read_Function or the Stream_Function ends with an error, THEN THE Read_Function or the Stream_Function SHALL end with an error in which the message, the stack and every property reachable from the error (including its `cause` and the properties of nested objects) do not contain the Key as a substring.
3. IF the error message returned by the Messages_API or the error thrown by `fetch` contains the Key, THEN THE Read_Function or the Stream_Function SHALL still end with an error that meets criterion 2, and that error SHALL still carry the HTTP status under criteria 10 and 11 of Requirement 4.
4. THE Read_Function and the Stream_Function SHALL write the Key to no file, no log and no output stream, whether the call succeeds or fails.
5. WHEN the Read_Command runs, THE Read_Command SHALL write the Key to no file, and neither stdout nor stderr SHALL contain the Key as a substring. This holds in every outcome of criteria 3 to 8 of Requirement 8.

---

### Requirement 7: Where the reader runs

**User Story:** As a developer, I want the reader to run unchanged in a Cloudflare Worker and in Node, so that the live page's Worker and the CLI share one implementation.

#### Acceptance Criteria

1. THE modules in `src/reader` SHALL use no dependency: none of their import specifiers names an npm package or a Node built-in module (neither a `node:` specifier nor a bare name such as `fs`).
2. THE modules in `src/reader` SHALL use, of the platform's globals, only the Shared_Globals. They SHALL contain no reference to `process`, `Buffer`, `require`, `__dirname`, any Node built-in module, or any API that exists only on Cloudflare.
3. THE modules in `src/reader` SHALL import only from `src/reader` and `src/notation`, and SHALL import nothing from `src/counter`, `src/score` or `src/cli`.
4. THE modules in `src/notation` and `src/counter` SHALL import nothing from `src/reader`.
5. THE Read_Command SHALL live in `src/cli`, and SHALL be the only part of the reader's code that uses Node's built-in modules.

---

### Requirement 8: The read command

**User Story:** As a developer, I want `npm run read -- <pattern.txt>` to print the reading of a pattern, so that I can see what the model reads without a page.

#### Acceptance Criteria

1. THE `package.json` SHALL define a `read` script that runs the Read_Command from `src/cli/` with `node --import tsx`, as the existing `check` and `score` scripts do.
2. WHEN `npm run read -- <path>` is run, the file at `<path>` can be read, and `ANTHROPIC_API_KEY` is set to a non-empty value, THE Read_Command SHALL read the file's whole content as UTF-8 text and call the Read_Function exactly once, with that text as the Pattern_Text and the value of `ANTHROPIC_API_KEY` as `apiKey`.
3. WHEN the Read_Function resolves with `complete: true`, THE Read_Command SHALL write the `reading` to stdout unchanged, followed by one `\n`, write nothing to stderr, and exit with status 0.
4. WHEN the Read_Function resolves with `complete: false`, THE Read_Command SHALL write the `reading` to stdout unchanged, write one line to stderr saying that the reading stopped at the length limit after the last line printed, and exit with status 0.
5. IF the first argument after `--` is missing or is the empty string, THEN THE Read_Command SHALL write the single line `usage: npm run read -- <pattern.txt>` to stderr, write nothing to stdout, exit with status 1, and neither read a file nor call the Messages_API.
6. IF the file at `<path>` cannot be read, THEN THE Read_Command SHALL write one line to stderr made of the path, `: ` and the system's error message (`<path>: <message>`, the form `src/cli/check.ts` uses), write nothing to stdout, exit with status 1, and not call the Messages_API, whether or not `ANTHROPIC_API_KEY` is set.
7. IF the file at `<path>` can be read and `ANTHROPIC_API_KEY` is not set or is the empty string, THEN THE Read_Command SHALL write one line to stderr that names `ANTHROPIC_API_KEY`, write nothing to stdout, exit with status 1, and not call the Messages_API.
8. IF the Read_Function rejects, THEN THE Read_Command SHALL write one line to stderr holding the error's message (or the rejected value as text, when it is not an `Error`), write nothing to stdout, and exit with status 1.
9. THE Read_Command SHALL write the Key to neither stdout nor stderr in any of the outcomes of criteria 3 to 8, under criterion 5 of Requirement 6.

---

### Requirement 9: Tests

**User Story:** As a developer, I want the reader tested without calling the model, so that `npm test` stays free, fast and repeatable.

#### Acceptance Criteria

1. THE Test_Suite SHALL pass a Fake_Fetch as the `fetch` argument in every call it makes to the Read_Function or the Stream_Function, and no test SHALL make a network request to the Messages_API.
2. THE Test_Suite SHALL check, for a Pattern_Text of at least 3 lines that holds at least one blank line, that the Numbered_Text has one line per Pattern_Text line, that the first line's number is 1 and each number is 1 more than the one before it, that each line is its number followed by `| ` and then that Pattern_Text line unchanged, and that the blank line is its number followed by `| ` and nothing else.
3. THE Test_Suite SHALL check that the same Pattern_Text with `\r\n` line ends gives exactly the Numbered_Text of its `\n` version, with no `\r` left in it.
4. THE Test_Suite SHALL check that the empty Pattern_Text gives the empty Numbered_Text, and that a Pattern_Text ending in a line break gives no numbered line after its last line.
5. WHEN the Read_Function or the Stream_Function is called once with a Fake_Fetch, THE Test_Suite SHALL check that the Fake_Fetch received exactly one request; that the body has exactly the fields `model` (`claude-opus-5-5`), `max_tokens` (`32000`), `system` (the Instructions unchanged) and `messages` (one user message holding the Numbered_Text unchanged), plus `stream` (`true`) for the Stream_Function only, and no other field; and that the Key appears in the API key header and nowhere in the URL, the other headers or the body.
6. WHEN the Fake_Fetch returns a Cut_Short answer whose text ends in a line without its line end, THE Test_Suite SHALL check that the Read_Function resolves with `complete: false` and a `reading` equal to the Whole_Lines of that text, and that the Stream_Function gives those whole lines, gives no line for the text after the last `\n`, and ends without an error reporting `complete: false`.
7. WHEN the Fake_Fetch returns a Finished_Answer with empty text, THE Test_Suite SHALL check that the Read_Function resolves with `{ reading: "", complete: true }` and that the Stream_Function gives no line and ends reporting `complete: true`.
8. THE Test_Suite SHALL include a `fast-check` property test that runs at least 100 cases. Each case generates an answer of 0 to 50 lines that may include empty lines, a trailing line break or none, and non-ASCII characters such as `–`, and ends it either as a Finished_Answer or as a Cut_Short answer. The Fake_Fetch returns the answer as a streamed response whose bytes are cut into chunks at random positions, including positions inside an event and inside a multi-byte character. The property holds when no line the Stream_Function gives contains `\n`, when the lines it gives, in order, equal the lines of the `reading` the Read_Function returns for the same answer, and when both report the same `complete` (Requirement 5.8).
9. IF the Fake_Fetch answers with an error status and an error message, sends an error event inside a streamed response, or ends the answer with a Stop_Reason other than `end_turn` and `max_tokens`, THEN THE Test_Suite SHALL check that the Read_Function rejects and the Stream_Function ends with an error. The error SHALL carry the status (when there is one) and the Messages_API's error message or the Stop_Reason, under Requirement 4.9 to 4.11.
10. IF the Read_Function or the Stream_Function ends with an error in a test of criterion 9, THEN THE Test_Suite SHALL check that the Key, a distinctive test value, appears in none of these: the error's message, its stack, or the text form of each of its own properties.
11. THE Test_Suite SHALL find every Example_Reading in the Instructions text, and SHALL fail if it finds none.
12. WHEN the Test_Suite parses an Example_Reading with `parseReading`, THE Test_Suite SHALL fail if any line has kind `NotNotation`, or if any element has kind `unknown`. The search for `unknown` elements SHALL include elements nested inside the bodies of `group` and `groupTo` elements at any depth. A failure SHALL name the Example_Reading and the line that failed.
13. THE Test_Suite SHALL check, in `test/read.test.ts`, the source files of `src/reader`, `src/notation` and `src/counter` for Requirement 7: every import specifier of `src/reader` points inside `src/reader` or `src/notation`, no file of `src/reader` names an npm package, a Node built-in module, `process`, `Buffer`, `require` or `__dirname`, and no file of `src/notation` or `src/counter` imports from `src/reader`.
14. THE Test_Suite SHALL keep one test file per module, named after it (`test/instructions.test.ts`, `test/read.test.ts`), and SHALL run under `node --test` through `tsx` as part of `npm test`.
15. WHEN a caller of the Stream_Function breaks out of its loop after the first line, THE Test_Suite SHALL check that the stream of the Fake_Fetch's response has been cancelled (Requirement 5.12).
16. THE Test_Suite SHALL fail if a wording or a notation of the paragraphs Sizes to Pieces of `knitting.md`, the wordings added for the faults of the Introduction included, is missing from the Instructions. THE Test_Suite SHALL also fail if the test no longer takes those added wordings from `knitting.md`, checked by a guard that lists a few of them (for example "rep from * to ** once", "end p2tog, p1, k1" and "Long sleeves"). THE Test_Suite SHALL check the sentences of Requirement 1.18 and the cases that the third Example_Reading of Requirement 1.19 shows.
17. THE guard of criterion 16 SHALL also list wordings added to `knitting.md` for the false red lines of the Introduction: "rep rows 1-12 ten times, or until the edging fits", "58 sts remain for the front", "BO 6, p1, k40, p2, turn; leave the rest on a spare needle" and `Sizes 1-4 only:`. THE Test_Suite SHALL check the sentences of Requirements 1.20 and 1.21, and SHALL check that the two duties of Requirement 1.20 come before the rule on numbers of Requirement 1.9 in the Instructions.
