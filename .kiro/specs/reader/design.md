# Design Document: reader

## Overview

The reader turns a knitting pattern's text into a reading in the notation of `docs/notation.md` with one call to
Claude Opus 5.5 (`claude-opus-5-5`) through Anthropic's Messages API. It numbers the pattern's lines, sends them with
fixed instructions, and hands back the model's text unchanged, together with whether the model finished it. It has
two forms: `read`, which returns the whole reading at once, and `readLines`, which gives the reading's lines one at a
time as the model writes them, for the live page. `npm run read -- <pattern.txt>` prints one pattern's reading.

The reader does no counting and repairs nothing. The counter (spec `counter`) counts what it returns.

### What Anthropic's pages say

The user named two pages: <https://docs.anthropic.com/en/api/messages> and
<https://docs.anthropic.com/en/api/messages-streaming>. Both now answer with a 301 redirect, to
<https://platform.claude.com/docs/en/api/messages> and <https://platform.claude.com/docs/en/api/messages-streaming>
(the second serves the page titled "Streaming messages", whose own address is
<https://platform.claude.com/docs/en/build-with-claude/streaming>). The design follows those pages, read when this
design was written, and four pages they link to: [API overview](https://platform.claude.com/docs/en/api/overview),
[API versions](https://platform.claude.com/docs/en/api/versioning),
[Errors](https://platform.claude.com/docs/en/api/errors) and
[Thinking](https://platform.claude.com/docs/en/build-with-claude/thinking). What they say, in short:

- **The request.** `POST https://api.anthropic.com/v1/messages` with the headers `x-api-key`, `anthropic-version`
  and `content-type: application/json`. The latest version on the versions page is `2026-10-21`, and every example
  uses it. The overview lists `x-api-key` as "your API key from Console", still supported beside
  `Authorization: Bearer`; the streaming, thinking and errors pages' examples send `x-api-key`.
- **No sampling settings.** Version `2026-10-21` removed `temperature`, `top_p` and `top_k`: a request that sends
  any of them gets a 400. The body carries only `model`, `max_tokens`, `system`, `messages` and, for the stream,
  `stream`.
- **The answer.** A JSON message with a `content` array of blocks and a `stop_reason`. Text blocks are
  `{ type: "text", text }`; other kinds exist (`thinking` among them). `stop_reason` is one of `end_turn`,
  `max_tokens`, `stop_sequence`, `tool_use`, `pause_turn`, `refusal` and `model_context_window_exceeded`, and is
  never null outside a stream.
- **Errors.** An error answer is JSON: `{ "type": "error", "error": { "type": "…", "message": "…" }, "request_id":
  "…" }`. New error types may appear.
- **The stream.** Server-sent events, each with an `event:` name and a `data:` JSON whose `type` is the same name.
  The order is `message_start`, then for each content block `content_block_start`, any number of
  `content_block_delta` and `content_block_stop`, then one or more `message_delta` (whose `delta.stop_reason` is the
  Stop_Reason), then `message_stop`. `ping` events may come anywhere. An `error` event may come after a 200, for
  example `{"type": "error", "error": {"type": "overloaded_error", "message": "Overloaded"}}`. New event types may
  be added and must be ignored. Delta types are `text_delta` (with `text`), `thinking_delta`, `signature_delta` and
  `input_json_delta`.
- **Thinking on Opus 5.5.** Thinking is always on: with no `thinking` field the model thinks adaptively, and
  `thinking: {type: "disabled"}` is a 400. `display` defaults to `"omitted"`, so thinking blocks arrive before the
  text blocks with an empty `thinking` text and a signature (in a stream: a `thinking_delta` with empty text, then
  one `signature_delta`). Thinking tokens count toward `max_tokens`.

### What follows from them

- Only text makes the Reading: the `text` of `text` blocks, and in a stream the `text` of `content_block_start`
  text blocks and of `text_delta` deltas. Thinking blocks, signatures and every other block or delta are ignored.
- The request sends no `thinking` field and no effort field. On Claude Opus 5.5 thinking is adaptive and always on,
  and its tokens count toward `max_tokens` (Anthropic's models page gives the model a 128K output limit).
  `max_tokens` is 32000: a reading of the longest pattern the page takes (30,000 characters) is well under 10,000
  tokens, which leaves the thinking more than 20,000. If an answer still reaches the limit, the `complete: false`
  path of Requirements 4.8, 5.6 and 8.4 covers it.
- `refusal` and `model_context_window_exceeded` are the Stop_Reasons other than `end_turn` and `max_tokens` most
  likely to occur here. They end the call with an error that names them (Requirements 4.9, 5.10).

### Decisions in brief

| Decision | Choice | Why |
|---|---|---|
| Files | `src/reader/instructions.ts` (one exported string) and `src/reader/read.ts` (everything else). `src/cli/read.ts` for the command. | The requirements name these; the helpers are small and used only by `read.ts`. |
| What `read.ts` exports | `read`, `readLines` and the types `ReadOptions`, `ReadResult`, `ReaderError`. The line numbering, the request, the event parsing and the line splitting are not exported. | Tests see the Numbered_Text in the request body the Fake_Fetch records (Requirement 9.2 to 9.5 check what the model is sent), so nothing else needs exporting. |
| The streamed function | An async generator: `readLines(text, options)` yields each line as a string and returns `{ complete }`. | One object carries the lines and the ending; it reads the next chunk only when the caller asks for the next line (Requirement 5.2); `complete` comes exactly once, as the generator's return value, after the last line (Requirement 5.7); and an error ends it by throwing from `next()`. |
| `read` and `readLines` share no request | `read` sends the four fields and reads one JSON answer; `readLines` adds `stream: true` and reads events. They share the numbering, the headers, the error building and the Whole_Lines rule. | Requirement 4.2 allows exactly four fields for `read`. Two independent paths also make Requirement 5.8 a real check: a property test compares them on the same answer. |
| Errors | Plain `Error` objects with an optional numeric `status`, built by one function from text that has had every occurrence of the Key replaced. No `cause`. | Requirements 4.10 to 4.13 and 6.2 to 6.3. An error built only from scrubbed strings has no other place for the Key to hide. |
| Where the error words live | In `read.ts`, not `src/messages.ts`. | They are for the developer and the page, not knitter-facing results of the counter; `src/messages.ts` stays the counter's. The reader adds nothing to it. |
| Decoding the stream | `response.body.getReader()` and one `TextDecoder` with `{ stream: true }`. | Both are Shared_Globals (Requirement 7.2); `getReader` works the same in a Worker and in Node, and the decoder keeps a multi-byte character split across chunks whole. |
| Calling `fetch` | Through a local variable (`const send = options.fetch ?? fetch; send(url, init)`), never as `options.fetch(…)`. | In a Cloudflare Worker, `fetch` called with another object as `this` throws "Illegal invocation". |
| Example readings | Between the lines `<example-reading>` and `</example-reading>`; the invented excerpt beside each between `<example-pattern>` and `</example-pattern>`, shown numbered as the model receives a pattern. | Requirement 3.13 needs fixed markers a test can find; the excerpt's markers let the test of Requirement 3.8 read the excerpt's line numbers. |
| Checking the Instructions against `knitting.md` | `test/instructions.test.ts` reads `.kiro/steering/knitting.md` and takes the wordings and notations from it. | Requirements 1.6 and 1.7 are about every entry of that file; a test that reads it stays right when the file changes. |
| No extra type-check pass | `src/reader` is type-checked by `tsc --noEmit` with the rest; Requirement 7 is checked by the test of Requirement 9.13. | `tsconfig.core.json` has no `fetch` types; a third tsconfig would add a file for what one test already checks. |

## Architecture

```mermaid
flowchart LR
  P[pattern text] --> N[numberLines]
  I[instructions.ts<br/>instructions] --> B[requestBody]
  N --> B
  B --> F{{fetch<br/>POST /v1/messages}}
  F -->|read: JSON answer| J[textOf + stopOf]
  F -->|readLines: event stream| D[TextDecoder<br/>stream: true]
  D --> E[takeEvents<br/>blank-line separated]
  E --> T[text of text blocks]
  T --> L[takeLines<br/>split at \n]
  J --> R1["{ reading, complete }"]
  L --> R2["yield line … return { complete }"]
  F -->|status, error event, failure| X[readerError<br/>Key scrubbed]
  R1 --> C[cli/read.ts<br/>npm run read]
```

Dependencies point one way. `src/reader/read.ts` imports only `./instructions.ts`. `src/reader/instructions.ts`
imports nothing. Neither imports `src/notation`: the reader hands text on and never parses it; only the tests parse
the Example_Readings. `src/cli/read.ts` imports `src/reader/read.ts` and `node:fs`, and is the only reader code that
touches `fs` or `process`.

### Files

```
src/reader/instructions.ts   export const instructions: string
src/reader/read.ts           read, readLines; types ReadOptions, ReadResult, ReaderError
src/cli/read.ts              npm run read -- <pattern.txt>
package.json                 adds "read": "node --import tsx src/cli/read.ts"
test/instructions.test.ts    the Instructions' content and every Example_Reading
test/read.test.ts            numbering, requests, answers, stream, errors, Key, imports; the property tests
```

### `package.json`

One script is added beside `check` and `score`:

```json
"read": "node --import tsx src/cli/read.ts"
```

No dependency is added.

## Components and Interfaces

### The instructions (`src/reader/instructions.ts`)

```ts
export const instructions: string;
```

A single template literal with no interpolation, so its value is fixed at load and holds nothing from a call
(Requirement 1.1). It is written to the model, in the second person, in this order:

1. **What you are.** A transcriber, not an editor. You repair nothing. Three cases are named and each is written
   exactly as the pattern has it: a row that works too many or too few stitches, a repeat count that looks wrong, and
   a stated count that looks wrong (Requirement 1.8).

   **Your two duties, in this order**, follows as a part of its own, before "Numbers" (Requirement 1.20). First,
   never write a count or a repeat that the pattern does not state; when not sure, write `Unclear:` or `Work even:`
   with the pattern's words, because a count nobody stated is not checked and a guessed one marks good rows wrong.
   Second, inside that limit, write every row that can be counted as a row. The parts the text teaches as rows are
   named as ones the model can be sure of: a schedule of shaping at one edge with the times it prints, a repeat that
   ends with stitches, "rep from * once" as `x2`, and rows the body works a set number of times. The part keeps the
   items below numbered as they were.
2. **Numbers.** You never work out a stitch number, and you do no arithmetic except where one of the six numbers
   says so. Every stitch count, every count stated after a row and every number of stitches in an element is a
   number the pattern prints, and you add no stated count the pattern does not print. Only six numbers you write are
   not printed as digits, and none of them is a stitch number: a number of times read from counting words ("twice
   more" is `x3`, and "rep from * once", after the group was written once, is `x2`); the row numbers of rows the
   pattern tells the knitter to repeat (`Rows 3-6: repeat rows 1-2`); the N of `Sizes: N`, from counting the sizes
   the pattern names; a size's position in the pattern's list of sizes, in an `only` prefix ("Adult size only" is
   `Size 2 only:`); the N of `Repeat the last N lines M more times`, the number of the reading's own lines that hold
   the rows the pattern says to repeat, and its M when the pattern gives the times in all (item 7); and the N of
   `to last N sts` when the pattern gives the ending of a repeat without a number ("*p2tog, p1, k2; rep from *, end
   p2tog, p1, k1" is `(p2tog, p1, k2) to last 4 sts, p2tog, p1, k1`, from 2 + 1 + 1), the number of stitches the
   ending works over, counted from the ending as written, and not the row's stitch count (item 8) (Requirement 1.9).
3. **What arrives.** Every line of the pattern, blank lines included, comes prefixed with its line number and `| `
   (Requirement 1.15).
4. **What you answer.** The Reading and nothing else: no text before its first line or after its last, no comment
   between lines, no Markdown, no code fence, no tags (Requirement 1.12).
5. **The parts of a line.** `[source] [only] instruction`. The source prefix `N| ` or `N-M| ` starts every line, and
   these are the only two forms; an instruction read from lines that are not next to each other takes `N-M| ` from
   its first to its last (`12-15| `); the numbers are copied from the prefixes received, never counted; one pattern
   line may give several reading lines, each with the same prefix; with an `only` prefix the order is
   `12| Sizes 3-5 only: …`. The `only` forms: `Size N only:`, `Sizes N-M only:`, lists joined by commas or "and"
   (Requirements 1.4, 3.1 to 3.5).
6. **Sizes and numbers.** `Sizes: N` is the first line. The per-size number `A (B, C)`, first size outside the
   brackets, `-` for a size with no number (Requirements 1.3, 1.4). A `-` is written only where the pattern prints
   one, inside a row that the size works; a row that only some sizes work has an `only` prefix, as the Sizes wordings
   of item 9 teach (Requirement 1.21 (d)).
7. **Kinds of line.** Each line form of section 3 of `docs/notation.md` as listed in Requirement 1.2, with the stated
   count `(N sts)` and `(A (B, C) sts)`. Meaning is given only where the choice between forms depends on it
   (Requirement 1.16): `Repeat the last N lines M more times` counts back over the Reading's own lines; `Work even:`
   is for rows that leave the count alone; `Chart:` and `Unclear:` as in item 10. In place of "N and M are the
   numbers the pattern prints", the `Repeat the last` entry states the rule of section 4 of `docs/notation.md`
   (Requirement 1.17): N is the number of the reading's own lines that hold the rows the pattern says to repeat. It
   is the pattern's printed number when each of those rows is one line of the reading ("rep last 2 rows 5 more times"
   after two row lines is `Repeat the last 2 lines 5 more times`). When the reading holds those rows in fewer or more
   lines, N is the number of lines: "Rep the last 4 rows" over a decrease row and a `Work even:` line holding three
   plain rows is `Repeat the last 2 lines`. The second example shows the case. M is the number of times more. It is
   the pattern's number when the pattern counts the times more ("4 times more", "5 more times"). When the pattern
   gives the times in all, for rows written once in the reading, M is one less: "work the 10-round pattern (below) 4
   times", after the ten rounds are written as ten lines, is `Repeat the last 10 lines 3 more times`. The third
   example shows the case. M counts only the times more, while a group's `xN` counts every time the group is worked.
   Rows the pattern writes out and the body works a set number of times are row lines, never a `Work even:` line
   (item 9); a repeat the knitter may stop anywhere is a `Work even:` line (Requirement 1.21 (a)). The `Start with`
   entry says that N, A, B and C are counts the pattern states for the needle at that point, never a sum made from
   the stitches a row works (Requirement 1.21 (b)). The `Stitch pattern over` entry says that the line and its rows
   go where the pattern prints them, before the cast-on or after the finishing, and never between two lines of a
   piece (Requirement 1.21 (c)). Both point to the Pieces wordings of item 9.
8. **A row's body.** Each element of section 4 as listed in Requirement 1.5, the group `(…) xN`, each stretch
   (`k to end`, `k to last N sts`, `k to marker`, `k to N sts before marker`, a group that stretches) with what each
   stops at, `holdN` for stitches put on a holder inside a row, and the rows worked again (`repeat row N`,
   `repeat rows N-M`, `repeat round N`, `repeat rounds N-M`). A repeat that stops when only its ending is left
   ("rep from *, end p2tog, p1, k1") is a group that stretches to the last N sts, followed by the ending:
   `(p2tog, p1, k2) to last 4 sts, p2tog, p1, k1`. When the pattern gives no number, N is the number of stitches the
   ending works over, counted from the ending as written: the sixth number of item 2 (Requirement 1.9).
9. **The craft's words.** The abbreviations table of `knitting.md`, every "The pattern says" wording beside its
   notation, and the stitches left out (pm, sm, place marker, slip marker, turn, moving the yarn without a stitch)
   (Requirement 1.6). Then every wording of the paragraphs Sizes, Repeats, Rows, Stated counts and Pieces of
   `knitting.md`, each beside its notation, copied word for word so the test of Requirement 1.7 finds them
   (Requirement 1.7). Beside "repeat the decrease row every 4th row 5 times more", one sentence says that it stands
   for the decrease row and the plain rows after it, as the reading's two lines (Requirement 1.17); the wording
   itself and its notation stay as `knitting.md` has them. The wordings `knitting.md` added for the faults found on
   real patterns sit beside their neighbours, in the same paragraphs: under Repeats, "rep from * once", "rep from *
   to ** once", "repeat from * once more" as `x2`, and the repeat with an ending ("*p2tog, p1, k2; rep from *, end
   p2tog, p1, k1", "rep from * to last 4 sts, p2tog, p1, k1", "... ending k3"); under Rows, the schedule of shaping
   at one edge as one shaping line for each part; under Pieces, rows printed apart from where they are worked
   ("Work the 10-round basketweave pattern (below) 4 times") and a second way to make the same part ("Long sleeves"
   after "Short sleeves", "For a cropped body"). The Pieces rule for rows printed apart adds one sentence: each of
   those rows keeps the source of the pattern line it was read from, so its source can be a larger number than the
   source of the line after it (Requirement 1.18). The bullets `knitting.md` added for the false red lines also sit
   beside their neighbours, copied word for word (Requirement 1.21): under Sizes, a row that only some sizes work
   carries `Sizes 1-4 only:` and a `-` stands only where the pattern prints one; at the end of Repeats, a repeat the
   knitter may stop anywhere ("rep rows 1-12 ten times, or until the edging fits", "work 15 repeats or to desired
   length", "repeat until the band reaches the neck") is `Work even:`, never `Repeat the last N lines M more times`;
   at the end of Pieces, the count of `Start with` is a number the pattern states ("58 sts remain for the front",
   "you now have 29 + 22 + 29 sts"), a row that binds off, turns part-way or leaves stitches on another needle ("BO 6,
   p1, k40, p2, turn; leave the rest on a spare needle") is `Unclear:` followed by `Start with unknown stitches`
   unless the pattern states the count, and `Stitch pattern over ...` and its rows go before the cast-on or after the
   finishing, never between two lines of a piece.
10. **What the notation cannot say.** Each case of `knitting.md` with its line: `Chart:` for rows worked from a chart
    the pattern does not write out; `Unclear:` for short rows, shaping at two edges on different schedules "at the
    same time", both sides of a neck worked at once, a count given only per needle; `Work even:` for rows that leave
    the count alone. Each is followed by the pattern's own words, never guessed and never left out (Requirement
    1.10). Then a closing paragraph narrows `Unclear:` and `Work even:` (Requirement 1.18): `Unclear:` is for the
    cases named, for a row that binds off, turns part-way or leaves stitches on another needle (as Pieces teaches),
    and otherwise only for a part no line of the notation can say as the pattern writes it; a part written
    `Unclear:` is never counted, so a mistake in it is never found; a schedule of shaping at one edge and a repeat
    that ends with stitches but no number are never `Unclear:`, because the notation says them; rows the body works
    a set number of times are never a `Work even:` line, as Pieces teaches; and rows the knitter may stop anywhere
    ("or until the edging fits") are always one, as Repeats teaches.
11. **What you leave out.** Materials, gauge, measurements, schematics, assembly and finishing (Requirement 1.11).
12. **Examples.** Three invented excerpts and their readings (below).

Nothing from sections 5 to 7 of `docs/notation.md` appears: no colours, no doubt, no carried counts, no error
handling (Requirement 1.16).

**The examples.** Each example is two blocks, each opened and closed by a marker on a line of its own. The first
example is the one now in `src/reader/instructions.ts`:

```
<example-pattern>
1| Sizes: Child (Adult)
2| 
3| CO 40 (48) sts.
4| Row 1 (RS): *K2, p2; rep from * to end.
5| Rep Row 1 until work measures 5 cm.
6| Dec row (RS): K1, ssk, knit to last 3 sts, k2tog, k1 – 38 (46) sts.
7| Next row (WS): Purl.
8| Rep these 2 rows 4 times more.
9| 30 (38) sts remain.
10| Adult size only: Next row: BO 4 sts, knit to end. 34 sts.
11| Next row: Purl across. Place these 30 (34) sts on a holder.
</example-pattern>
<example-reading>
1| Sizes: 2
3| Cast on 40 (48) stitches
4| Row 1: (k2, p2) to end
5| Work even: Rep Row 1 until work measures 5 cm.
6| Next row: k1, ssk, k to last 3 sts, k2tog, k1 (38 (46) sts)
7| Next row: p to end
8-9| Repeat the last 2 lines 4 more times (30 (38) sts)
10| Size 2 only: Next row: bo4, k to end (34 sts)
11| Next row: p to end
11| Set aside 30 (34) stitches
</example-reading>
```

The excerpt is invented for the Instructions. It shows, in one place, the three cases of Requirement 3.7: a range
prefix (`8-9| `), a source prefix with an `only` prefix (`10| Size 2 only:`), and one pattern line giving two reading
lines (line 11). Line 2 is blank and gives no reading line; its prefix keeps its trailing space, as the model
receives it. Here each of the 2 rows repeated is one line of the reading, so N is the pattern's 2. The note under it
in the Instructions stays as it is.

The second example (Requirement 1.17) is short and shows the case where the pattern's number of rows and N differ:

```
<example-pattern>
1| Sizes: S (L)
2| Cast on 50 (58) sts.
3| Dec row (RS): K1, k2tog, knit to last 3 sts, ssk, k1. 48 (56) sts.
4| Work 3 rows even.
5| Rep the last 4 rows 4 times more. 40 (48) sts.
</example-pattern>
<example-reading>
1| Sizes: 2
2| Cast on 50 (58) stitches
3| Next row: k1, k2tog, k to last 3 sts, ssk, k1 (48 (56) sts)
4| Work even: Work 3 rows even.
5| Repeat the last 2 lines 4 more times (40 (48) sts)
</example-reading>
```

The note under it says: the pattern repeats 4 rows, and the reading holds those 4 rows in two lines, the decrease row
on line 3 and the three plain rows on one `Work even:` line, so N is 2; M is the pattern's 4. Every number of
stitches and every stated count is one the excerpt prints.

The third example (Requirement 1.19) shows three of the faults found on real patterns together: a group repeated
once read as `x2`, a band printed after the finishing and worked in the body, and a schedule of shaping at one edge
with a count after it. It is copied from `src/reader/instructions.ts`:

```
<example-pattern>
1| Sizes: S (M)
2| Cast on 30 (34) sts.
3| Set-up row (RS): *K2, p2; rep from * once, knit to end.
4| Work the 4-row eyelet band (below) 3 times.
5| Shape side: Dec 1 st at beg of next row, then every foll 2nd row 2 (3) times, then every foll 4th row twice. 25 (28) sts.
6| BO rem 25 (28) sts.
7| 
8| Finishing: Weave in ends and block.
9| 
10| Eyelet band
11| Row 1 (RS): Knit.
12| Row 2: K1, *yo, k2tog; rep from * to last st, k1.
13| Row 3: Knit.
14| Row 4: Purl.
</example-pattern>
<example-reading>
1| Sizes: 2
2| Cast on 30 (34) stitches
3| Next row: (k2, p2) x2, k to end
10| Note: Eyelet band
11| Row 1: k to end
12| Row 2: k1, (yo, k2tog) to last st, k1
13| Row 3: k to end
14| Row 4: p to end
4| Repeat the last 4 lines 2 more times
5| Next row: dec, k to end
5| Next row x2 (3): dec, k to end
5| Next row x2: dec, k to end (25 (28) sts)
6| Bind off the remaining 25 (28) stitches
</example-reading>
```

The note under it says: line 3 writes the group once and repeats it once, so it is worked twice in all, `x2`. Line 4
works the band of lines 10 to 14 three times, so its four rows are written in the body, where line 4 works them,
with the sources of the lines they were read from, and then `Repeat the last 4 lines 2 more times`: the pattern
gives the times in all and the rows are written once, so 3 times in all is 2 more times. The `Note:` line of the
heading is not counted among the lines `Repeat the last` counts back over. Line 8 is finishing and gives no line, and
the band is not written a second time after it. Line 5 is one line for each part of the schedule, with the times the
pattern prints ("twice" is `x2`); the plain rows between the decreases are not written, and the count stated after
the schedule goes on its last line. The sources run 10 to 14 and then back to 4: a source may be larger than the next
line's (Requirement 1.18). Two sentences end the note (Requirement 1.21): "Had line 4 said "3 times, or until the
piece fits", the times would be a suggestion: line 4 would be `Work even:` and its words, and the band would not be
written as rows. Had the pattern printed the band before the cast-on and named it only in a `Work even:` line, its
rows would go under `Stitch pattern over ...` before the cast-on, never between lines 3 and 5."

Counted by the counter, every line of the third example is green or without colour in both sizes: 30 (34) stitches
through the band and its repeats, then 29 (33) after the first decrease, 27 (30) after the second part of the
schedule, and 25 (28) after the last, which is the count the pattern states and the count bound off.

All three examples meet the same conditions, and so must any example added later:

- every source number is the number of a line of its own excerpt (Requirement 3.8);
- the reading parses with no `NotNotation` line and no `unknown` element (Requirements 3.6, 9.12);
- the excerpt's printed counts add up, so the counter gives no red line in any size. In the second, the decrease row
  takes 2 stitches away (50 to 48, 58 to 56), the `Work even:` line leaves the count alone, and 4 more times take
  8 more (48 to 40, 56 to 48). This is checked once with the counter in a throwaway script in `.kiro-run/` (task
  3.3), not by a test: `src/reader` imports nothing from `src/counter` (Requirement 7.3);
- nothing is copied from `sets/` (Requirement 1.14).

The four markers appear nowhere else in the Instructions (Requirement 1.13).

**Open decision: numbers for the sizes an `only` row skips.** Section 2 of `docs/notation.md` makes a line whose
list length is not the number of sizes grey, so a row under `Sizes 1-4 only:` in an 8-size pattern still needs 8
numbers in each list. When the pattern prints numbers only for sizes 1-4 ("Sizes XS-L only: dec 3 (2, 1, 0) times"),
the reader can copy the four numbers (the line is grey in sizes 1-4, never red) or write `-` for sizes 5-8 (the line
is counted, and those `-` are never used because the line is skipped there, but `knitting.md` now says a `-` stands
only where the pattern prints one). The user decides. Until then the Instructions say nothing beyond the words of
`knitting.md`, so a model that copies the four numbers gets a grey line, which is safe.

### The call (`src/reader/read.ts`)

```ts
export type ReadOptions = { apiKey: string; fetch?: typeof fetch; signal?: AbortSignal };
export type ReadResult = { reading: string; complete: boolean };
export type ReaderError = Error & { status?: number };

export function read(patternText: string, options: ReadOptions): Promise<ReadResult>;
export function readLines(
  patternText: string,
  options: ReadOptions,
): AsyncGenerator<string, { complete: boolean }, undefined>;
```

Constants: `URL = 'https://api.anthropic.com/v1/messages'`, `MODEL = 'claude-opus-5-5'`, `MAX_TOKENS = 32000`,
`VERSION = '2026-10-21'`.

**Private helpers**, each a small pure function except `send`:

| Function | What it does |
|---|---|
| `numberLines(text)` | `''` for the empty text. Otherwise split at `/\r?\n/`; drop the last part if the text ends with a line break; return `${i + 1}| ${line}` for each part, joined with `\n`. A lone `\r` is not matched by the split and stays in its line. (Requirement 2) |
| `requestBody(patternText, stream)` | `{ model, max_tokens, system: instructions, messages: [{ role: 'user', content: numberLines(patternText) }] }`, plus `stream: true` when `stream` is true. No other field. (Requirements 4.2, 5.1) |
| `send(body, options)` | `const fetchFn = options.fetch ?? fetch`; `fetchFn(URL, { method: 'POST', headers: { 'x-api-key': apiKey, 'anthropic-version': VERSION, 'content-type': 'application/json' }, body: JSON.stringify(body), signal })`, with `signal` set only when given. A thrown or rejected `fetch` becomes `readerError(message, key)` with no status. (Requirements 4.1, 4.3 to 4.5, 4.11) |
| `failedAnswer(response, key)` | For a status outside 200 to 299: reads the body as text (a failure to read it is ignored), takes `error.message` from it when it is JSON of the error shape, and returns `readerError` with the status and that message. (Requirement 4.10) |
| `wholeLines(text)` | `text.slice(0, text.lastIndexOf('\n') + 1)`: the empty text when there is no `\n`. |
| `takeLines(pending, text)` | Appends `text` to `pending` and splits off every complete line: `{ lines, rest }`, where each line has no `\n` and `rest` holds no `\n`. |
| `takeEvents(buffer, text)` | Appends `text` to `buffer`, turns every `\r\n` into `\n`, and splits off every event ended by a blank line (`\n\n`): `{ events, rest }`. A `\r` at the very end waits in `rest` for its `\n`. |
| `eventData(block)` | Joins the `data:` lines of one event (one leading space after the colon removed) with `\n`, ignoring comment lines (`:`) and other fields, and parses it as JSON. `null` when the block has no `data:` line. A parse failure is "could not be read". |
| `scrub(text, key)` | Every occurrence of `key` in `text` replaced by `[key]`; `text` unchanged when `key` is empty. |
| `readerError(message, key, status?)` | `Object.assign(new Error(scrub(message, key)), status === undefined ? {} : { status })`. The message is scrubbed before the `Error` exists, so its stack holds the scrubbed text. No `cause`. |

**`read`.**

1. `response = await send(requestBody(patternText, false), options)`. One request, whatever happens next
   (Requirement 4.1).
2. If `!response.ok`: throw `await failedAnswer(response, key)`.
3. Read the body with `response.text()`; a rejection is a failure of the call with its scrubbed message, as in `send`.
   `JSON.parse` it. If that fails, or the value is not an object with an array `content` and a string
   `stop_reason`, throw "could not be read" (Requirement 4.12).
4. `text` = the `text` of every block whose `type` is `text`, in order, joined with nothing between them.
5. `stop_reason` `end_turn`: resolve `{ reading: text, complete: true }` (Requirements 4.6, 4.7). `max_tokens`:
   resolve `{ reading: wholeLines(text), complete: false }` (Requirement 4.8). Anything else: throw an error naming it
   (Requirement 4.9).

**`readLines`.** An `async function*`. Its body, in order:

1. `response = await send(requestBody(patternText, true), options)`; if `!response.ok`, throw
   `await failedAnswer(response, key)`. A 2xx answer without a body is "could not be read".
2. `reader = response.body.getReader()`, `decoder = new TextDecoder()`, `buffer = ''`, `pending = ''`,
   `stop = null`.
3. Loop: `await reader.read()`; a rejection is a failure of the call with its scrubbed message (a dropped connection,
   an aborted `signal`). For each chunk, `takeEvents(buffer, decoder.decode(chunk, { stream: true }))`. For each event,
   in order, by its data's `type`:
   - `content_block_start` with `content_block.type === 'text'`: its `content_block.text` is model text.
   - `content_block_delta` with `delta.type === 'text_delta'`: its `delta.text` is model text.
   - `message_delta`: `stop = delta.stop_reason` when that is a string.
   - `error`: throw `readerError` with `error.type` and `error.message` from the event. No line is given after it
     (Requirement 5.11).
   - any other type (`message_start`, `content_block_stop`, `message_stop`, `ping`, thinking and signature deltas,
     types added later): nothing.

   Model text goes through `takeLines(pending, text)`, and each line is yielded at once, before the next chunk is
   read (Requirements 5.2 to 5.4, 5.9). Text inside one chunk that holds several events is split and yielded event
   by event.
4. When `reader.read()` reports `done`: `decoder.decode()` flushes the decoder, and its text is added to `buffer` as
   in step 3. An unfinished event left in `buffer` is dropped, as the server-sent events format says. Then, by `stop`:
   - `end_turn`: yield `pending` if it is not empty; return `{ complete: true }` (Requirement 5.5).
   - `max_tokens`: return `{ complete: false }` without yielding `pending` (Requirement 5.6).
   - another string: throw an error naming it, after the lines already given (Requirement 5.10).
   - `null` (the stream ended with no Stop_Reason): throw "could not be read".
5. Steps 3 and 4 sit in a `try` whose `finally` calls `reader.cancel()` and ignores its own failure
   (`await reader.cancel().catch(() => {})`). The `finally` runs however the generator ends: after its last line
   and return, when it throws (an error event, a failed read, another Stop_Reason), and when the caller stops early,
   since `break`, `return` or a throw in the caller's `for await` calls the generator's `return()`, which runs it. An
   aborted `signal` makes `reader.read()` reject, so it ends in the same `finally`. Cancelling the reader closes the
   connection to the Messages API, so a page whose visitor leaves keeps no model call running (Requirement 5.12).
   On a stream already finished, `cancel()` does nothing. A failure of `cancel()` is ignored so that it never
   replaces the generator's own result or error.

`complete` is the generator's return value, so it is reported once, at the end, after the last line (Requirement
5.7). A caller who wants it reads the generator with `next()`:

```ts
const lines = readLines(text, { apiKey });
for (let step = await lines.next(); ; step = await lines.next()) {
  if (step.done) { show(step.value.complete); break; }
  countAndShow(step.value);
}
```

`for await … of` gives the lines but drops the return value; the CLI uses `read`, so only the page needs the loop
above.

**Error words.** Built in `read.ts`, scrubbed by `readerError`:

| Case | Message | `status` |
|---|---|---|
| Status outside 200 to 299 | `the Messages API answered 529: Overloaded` (without `: …` when the body has no error message) | the status |
| `fetch` or a body read failed | the failure's own message (`fetch failed`, `This operation was aborted`) | none |
| Error event in the stream | `the Messages API sent an error: overloaded_error: Overloaded` | none |
| Other Stop_Reason | `the model stopped with stop_reason refusal` | none |
| Unreadable answer | `the answer of the Messages API could not be read` | none |

### The command (`src/cli/read.ts`)

Same shape as `src/cli/check.ts`, with its `problem` and `fail` helpers (stderr line, then `process.exit(1)`):

1. `path = process.argv[2]`. Missing or `''`: fail with `usage: npm run read -- <pattern.txt>` (Requirement 8.5).
2. `readFileSync(path, { encoding: 'utf8', flag: 'r' })`. On failure: fail with `${path}: ${problem(error)}`, before
   the key is looked at (Requirement 8.6).
3. `apiKey = process.env.ANTHROPIC_API_KEY`. Missing or `''`: fail with
   `ANTHROPIC_API_KEY is not set` (Requirement 8.7).
4. `await read(text, { apiKey })`, once (Requirement 8.2). On rejection: fail with `problem(error)` (Requirement
   8.8). The message is already scrubbed by the reader.
5. `complete: true`: write `reading + '\n'` to stdout (Requirement 8.3). `complete: false`: write `reading` to stdout,
   then `the reading stopped at the length limit after the last line printed` to stderr (Requirement 8.4). The
   process then ends by itself with status 0, so stdout is never cut short by `process.exit`.

Nothing in the command writes the Key: the only things written are the reading, the fixed lines above, a file error
naming the path, and the reader's scrubbed message (Requirements 6.5, 8.9).

## Data Models

### The request

```json
{
  "model": "claude-opus-5-5",
  "max_tokens": 32000,
  "system": "<instructions, unchanged>",
  "messages": [{ "role": "user", "content": "1| …\n2| \n3| …" }]
}
```

`readLines` adds `"stream": true`. Headers: `x-api-key: <Key>`, `anthropic-version: 2026-10-21`,
`content-type: application/json`. Method `POST`. The Key is in `x-api-key` only (Requirement 4.3).

### The answer the reader reads

Non-streamed, the fields it uses (others are ignored):

```ts
type Answer = {
  content: Array<{ type: string; text?: string }>;   // only type 'text' with a string text counts
  stop_reason: string;
};
```

Streamed, the events it acts on (all others are ignored):

```ts
type StreamEvent =
  | { type: 'content_block_start'; index: number; content_block: { type: string; text?: string } }
  | { type: 'content_block_delta'; index: number; delta: { type: string; text?: string } }
  | { type: 'message_delta'; delta: { stop_reason: string | null } }
  | { type: 'error'; error: { type: string; message: string } };
```

Error body for a status outside 200 to 299: `{ type: 'error', error: { type, message }, request_id }`; only
`error.message` is used.

### The Numbered_Text

For the pattern text `"Row 1: k\r\n\r\nRow 2: p\n"`, `numberLines` gives `"1| Row 1: k\n2| \n3| Row 2: p"`: three
lines, the blank one as `2| `, `\r\n` gone, no line after the final break.

### The results

- `ReadResult`: `{ reading: string; complete: boolean }`. For a Finished_Answer, `reading` is the model's text
  unchanged. For a Cut_Short answer, it is the Whole_Lines of that text: it is empty or ends with `\n`.
- `readLines`: a sequence of strings, none holding `\n`, then `{ complete: boolean }`.
- `ReaderError`: an `Error` whose `message` holds no Key, with `status: number` only for an answer outside 200 to 299.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

The numbering, the request, the reading of an answer and the error building are pure logic behind a `fetch` the
tests replace, so they are tested over generated inputs. The Instructions are one fixed text, and the Example_Readings
inside it are a fixed handful: checking that they parse is an example test over each of them (Testing Strategy), not
a property over generated input. The model's behaviour and the command are checked by hand.

Every property runs through the exported `read` and `readLines` with a Fake_Fetch, which records each request and
returns a prepared answer: a JSON answer when the body has no `stream`, a streamed answer when it has `stream: true`.

### Property 1: The numbered text is the pattern's lines, numbered 1 to n

*For any* pattern text built from lines of any characters (non-ASCII, tabs, spaces, `|`, digits and lone `\r`
included, blank lines included), joined by `\n` or `\r\n` in any mix, with or without a final line break: the user
message that `read` sends is the empty text when the pattern text is empty; otherwise it has one line per line of the
pattern text, the i-th line starts with `${i}| `, and removing that prefix from every line and joining them with `\n`
gives the pattern text with every `\r\n` turned into `\n` and one final `\n` removed.

**Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5, 2.6**

### Property 2: One request, with exactly the fields it needs and the Key in one header

*For any* pattern text and any Key (a distinctive non-empty string that the pattern text does not contain): `read`
makes exactly one request to `https://api.anthropic.com/v1/messages` whose body has exactly the keys `model`,
`max_tokens`, `system` and `messages`, with `claude-opus-5-5`, `32000`, the exported `instructions` and one user
message; `readLines` makes exactly one request whose body has those same four keys with equal values and `stream:
true`; the two user messages are equal; and in each request the Key is the value of `x-api-key` and appears in no
other header, not in the address and not in the body.

**Validates: Requirements 1.1, 2.7, 4.1, 4.2, 4.3, 5.1**

### Property 3: The streamed lines are the lines of the reading, however the stream is cut

*For any* answer of 0 to 50 lines (empty lines, non-ASCII characters such as `–`, a final `\n` or none), split into
any number of text blocks, with thinking blocks (empty `thinking`, a signature) before them and `ping` events and
events of unknown types anywhere, ended as a Finished_Answer or a Cut_Short answer, and *for any* cutting of the
streamed bytes into chunks (inside an event and inside a multi-byte character included): no line `readLines` yields
holds `\n`; the lines it yields are, in order, the `reading` that `read` returns for the same answer split at every
`\n` without the empty text after a final `\n`; both report the same `complete`; and that `reading` is the answer's
text for a Finished_Answer and the Whole_Lines of the text for a Cut_Short one.

**Validates: Requirements 4.6, 4.7, 4.8, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9**

### Property 4: No error holds the Key

*For any* Key and any way the call fails (a status outside 200 to 299 whose error message contains the Key, a
`fetch` that rejects with a message containing the Key, an error event in the stream whose message contains the Key,
a Stop_Reason other than `end_turn` and `max_tokens`, an answer that cannot be read), `read` rejects and `readLines`
ends by throwing; the error's message, its stack and the text form of each of its own properties do not contain the
Key; and the error has `status` equal to the answer's status when there was one and has no `status` otherwise.

**Validates: Requirements 4.10, 4.11, 4.13, 5.11, 6.2, 6.3**

## Error Handling

All errors are developer-facing and end the call; the reader never retries, never repairs and never returns part of
an answer it could not read.

| What happened | `read` | `readLines` |
|---|---|---|
| `fetch` throws or rejects (network, aborted `signal`) | rejects with the failure's message, no `status` | throws from the first `next()`, no line given |
| Status outside 200 to 299 | rejects with `status` and the answer's `error.message` when there is one | the same, from the first `next()` |
| 2xx, body is not a Messages API answer | rejects: could not be read, no reading | — |
| 2xx stream, an `error` event | — | throws with the event's error type and message, after the lines already given, and gives no more |
| 2xx stream, the body read fails (connection dropped, abort) | — | throws with the failure's message, after the lines already given |
| 2xx stream, unreadable event data, or the stream ends with no Stop_Reason | — | throws: could not be read |
| Stop_Reason `end_turn` | resolves, `complete: true` | returns `{ complete: true }` after the final partial line |
| Stop_Reason `max_tokens` (thinking counts toward it) | resolves with the Whole_Lines, `complete: false` | returns `{ complete: false }`, the partial line dropped |
| Any other Stop_Reason (`refusal`, `model_context_window_exceeded`, …) | rejects naming it | throws naming it, after the lines already given |
| The caller stops taking lines early (`break`, `return` or a throw in its loop) | — | the `finally` cancels the body's reader, closing the connection; no error |

`readLines` cancels the body's reader in every row of this table that reaches the body, as step 5 of `readLines`
says; a failure of that cancel is ignored.

**The Key.** It is read once, from `options.apiKey`, and goes into one header. Every error is made by
`readerError`, which scrubs the message before creating the `Error` and attaches nothing but a numeric `status`. The
original `fetch` error, the response and the parsed body are never attached, so no `cause` or nested object can carry
the Key (Requirements 4.13, 6.2, 6.3). `src/reader` writes to no console, file or stream (Requirement 6.4).

**The command.** Each failure is one line on stderr and exit status 1: the usage line, `<path>: <message>`,
`ANTHROPIC_API_KEY is not set`, or the reader's message. A reading cut short is not a failure: the reading goes to
stdout, one line goes to stderr, and the status is 0 (Requirement 8).

## Testing Strategy

`npm test` runs `tsc --noEmit` (which now includes `src/reader` and `src/cli/read.ts`), the existing
`tsc -p tsconfig.core.json --noEmit`, and every `test/**/*.test.ts` under `node --test` through `tsx`. Every call to
`read` and `readLines` in the tests passes a Fake_Fetch; no test reaches the network (Requirement 9.1). Two test
files, one per module (Requirement 9.14).

### The Fake_Fetch

A function in `test/read.test.ts` with the signature of `fetch`. It records `(url, init)` for each call and returns
a `Response` built from the case: `new Response(JSON.stringify(answer), { status })` for a JSON answer, or
`new Response(stream, { status: 200 })` where `stream` is a `ReadableStream` that hands out prepared `Uint8Array`
chunks one per `pull` and counts its pulls. A helper turns an answer (text blocks, thinking blocks, extra events,
Stop_Reason) into the event text of the streaming page's "Full HTTP stream response" and into its UTF-8 bytes.

### `test/read.test.ts`

Example tests:

- Numbering (Requirements 9.2 to 9.4): a 3-line pattern text with a blank line gives `1| …`, `2| `, `3| …`; its
  `\r\n` version gives the same text with no `\r`; the empty text gives the empty text; a text ending in `\n` gives no
  line after its last.
- The request (Requirements 4.4, 4.5, 9.5): with `globalThis.fetch` replaced by a function that fails the test, both
  functions call only the Fake_Fetch; the given `signal` is the one `fetch` receives; the body and headers of each.
- Answers (Requirements 9.6, 9.7): a Cut_Short answer ending in a partial line; a Finished_Answer with empty text;
  a Finished_Answer with a thinking block before two text blocks.
- Line timing (Requirements 5.2, 5.4): a stream whose second chunk holds the first `\n`; when the first line is
  yielded, exactly two chunks have been pulled.
- Cancelling (Requirements 5.12, 9.15): the Fake_Fetch returns a `ReadableStream` with a `cancel` callback that sets
  a flag the test sees, and chunks holding several lines. The caller breaks out of `for await` after the first line;
  the test then checks that the stream's `cancel` was called.
- Errors (Requirements 4.9 to 4.12, 5.10, 5.11, 9.9, 9.10): a 529 with `{ error: { message: 'Overloaded' } }`; an
  error event after one whole line (that line given, then the error, then nothing); `fetch` rejecting; `fetch`
  rejecting after an abort; a 200 whose body is not JSON; Stop_Reasons `refusal` and `model_context_window_exceeded`
  in both forms; for each, the Key (`sk-test-KEY-4d1c9`) is in none of message, stack and own properties, and the
  Fake_Fetch was called once.
- Imports (Requirement 9.13): reads every `.ts` file under `src/reader`, `src/notation` and `src/counter`. In
  `src/reader`, every `from '…'` and `import('…')` specifier starts with `./` or `../notation/`, and no file contains
  `node:`, `process`, `Buffer`, `require(`, `__dirname` or `console`. No file of `src/notation` or `src/counter` has a
  specifier containing `reader`.

### `test/instructions.test.ts`

- `instructions` is a non-empty string (Requirement 1.1).
- It contains each form of Requirements 1.2, 1.4 and 1.5, `(N sts)` and the per-size stated count, the source
  forms `N| ` and `N-M| `, and the sentences that carry Requirements 1.3, 1.8 to 1.12, 1.15 and 3.1 to 3.5, checked
  by the key words of each (`twice more`, `x3`, `Rows 3-6: repeat rows 1-2`, `Sizes: N`, `12-15| `,
  `12| Sizes 3-5 only:`, and so on). For Requirements 1.9 and 1.17 the key words include the six numbers
  (`Size 2 only:` beside "Adult size only", and the `Repeat the last` rule's "number of the reading's own lines").
- It contains none of `green`, `red`, `grey` and `doubt` as whole words, case ignored (Requirement 1.16).
- Against `knitting.md` (Requirements 1.6, 1.7): the test reads `.kiro/steering/knitting.md`. From the abbreviations
  table it takes each backticked notation of the second column and each wording of the first (split at `;` and
  `,`, quotes removed); from the paragraphs Sizes, Repeats, Rows, Stated counts and Pieces it takes every quoted
  wording and every backticked notation. Each must appear in `instructions`.
- The wordings added to `knitting.md` (Requirement 9.16): a guard lists a few of the wordings added for the faults
  found on real patterns ("rep from * to ** once", "end p2tog, p1, k1", "every foll 2nd row", "Long sleeves") and
  fails if the wordings the test takes from `knitting.md` no longer include each of them, so a change to how the test
  reads `knitting.md` cannot drop the new paragraphs unnoticed. The check above then requires them, with their
  notations (`x2`, `(p2tog, p1, k2) to last 4 sts, p2tog, p1, k1`, `Next row x3: dec, k to end`), in `instructions`.
- The narrowed `Unclear:` (Requirements 1.18, 9.16): `instructions` holds the sentences of Requirement 1.18, checked
  by their key words: `Unclear:` kept to the cases named and to parts no line of the notation can say; a part written
  `Unclear:` is never counted; a schedule of shaping at one edge and a repeat that ends with stitches but no number
  are never `Unclear:`; rows the body works a number of times are never a `Work even:` line; and a row's source can
  be a larger number than the source of the line after it. Requirement 1.9's key words now include the sixth number
  (`to last 4 sts`, "counted from the ending as written") and "rep from * once" as `x2`, and Requirement 1.17's
  include the M rule (`Repeat the last 10 lines 3 more times`).
- The order of duties and the four rules (Requirements 1.20, 1.21, 9.17): the guard above also lists "rep rows 1-12
  ten times, or until the edging fits", "58 sts remain for the front", "BO 6, p1, k40, p2, turn; leave the rest on a
  spare needle" and `Sizes 1-4 only:`, so the test fails if it stops taking them from `knitting.md`. A test checks
  the sentences of Requirement 1.20 by their key words (never write a count or a repeat the pattern does not state;
  `Unclear:` or `Work even:` when not sure; every row that can be counted as a row; the four parts named as rows), and
  checks that the heading of the two duties comes before the heading of the rule on numbers in `instructions`. It
  checks the sentences of Requirement 1.21 by their key words: `Work even:` and "never `Repeat the last" for a repeat
  the knitter may stop anywhere; "never a sum" at `Start with`, with `Unclear:` and `Start with unknown stitches`
  after a row that turns part-way; "before the cast-on or after the finishing" and "never between two lines of a
  piece" at `Stitch pattern over`; the `-` written only where the pattern prints one; and the two sentences that end
  the third example's note.
- The third example (Requirements 1.19, 9.16): there are at least three Example_Readings, and one of them, parsed
  with `parseReading`, holds a group `x2` read from a pattern line with "once", a `Repeat the last` line whose source
  is smaller than the source of the line before it, and two or more shaping row lines with the same source, the last
  ending with a stated count. That it gives no red line is checked once by a throwaway script with the counter, not
  by `npm test` (Requirement 7.3).
- The Example_Readings (Requirements 1.13, 3.6 to 3.8, 9.11, 9.12): it finds every `<example-reading>` …
  `</example-reading>` block and fails if there are none or if a marker appears outside a block pair. Each block is
  parsed with `parseReading`: no line is `NotNotation`, no element at any depth inside `group` and `groupTo` is
  `unknown`, the first line is `Sizes`, every line has a `source`; a failure names the block's number and the line.
  Each block's source numbers are line numbers of the `<example-pattern>` block just before it, whose lines are
  numbered 1, 2, … as `numberLines` would number them. Across all blocks there is a range prefix, a line with both
  prefixes, and two lines with the same source.
- Nothing copied (Requirement 1.14): every file under `sets/` is read, its non-blank lines trimmed, and every run of
  3 consecutive ones collected. No run of 3 consecutive non-blank lines of an Example_Reading, with its source prefix
  removed and trimmed, is among them. Removing the prefix makes the check stricter than the requirement, since the
  frozen sets have no prefixes.

### Property tests

- Library: `fast-check`, run under `node --test` through `tsx`; nothing written from scratch.
- Each of Properties 1 to 4 is one `test(…)` in `test/read.test.ts` calling `fc.assert(fc.asyncProperty(…),
  { numRuns: 100 })` or more (Property 3 uses 200: it has the most to vary).
- Each carries a comment with the tag `Feature: reader, Property {n}: {title}`.
- Property 3 is the property test of Requirement 9.8. Its chunk cutting picks random cut positions over the whole
  byte array, so cuts fall inside events, between `\r` and `\n` of an event's end, and inside a multi-byte character.

### By hand

- **The model.** `npm run read -- <pattern.txt>` with a real key on a pattern of the user's own, to see that the
  answer is a reading with source prefixes and nothing else (Requirements 1.12, 3). This costs a call and depends on
  the model, so it is not part of `npm test`.
- **The command** (Requirement 8): with no argument, with a missing file (with and without `ANTHROPIC_API_KEY`), with
  no key, with a key that is wrong (the 401's message on stderr, the key nowhere in the output), and with a real key.
  Requirement 9 asks for no command tests, and every path that reaches `read` needs the network, so the command is
  checked by hand.
