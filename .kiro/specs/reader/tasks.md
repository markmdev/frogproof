# Implementation Plan: reader

## Overview

The plan builds the reader in four steps, each ending with `npm test` passing: `read` with the line numbering, the
request, the errors and the Key scrubbing (and the import scan of Requirement 7); then `readLines`, the streamed form,
checked against `read` by a `fast-check` property; then the Instructions with their Example_Reading and
`test/instructions.test.ts`; then `npm run read`. Every test passes a Fake_Fetch and nothing reaches the network. The
tests that Requirement 9 asks for are required; the other property tests of the design are marked optional, as in
the counter's plan. Throwaway scripts go in `.kiro-run/`. No task writes under `sets/`, `.kiro/steering/knitting.md`
or `docs/notation.md`, and no package is added.

All code is TypeScript (strict, ES modules), with imports between source files using the `.ts` extension.

## Tasks

- [x] 1. `read`: numbering, request, answer, errors and the Key
  - [x] 1.1 Implement `src/reader/read.ts` with `read`
    - Create `src/reader/instructions.ts` exporting `instructions` as a short fixed placeholder string with no
      interpolation; task 3.1 writes it in full
    - In `src/reader/read.ts`: the constants `URL`, `MODEL`, `MAX_TOKENS`, `VERSION` (`2026-10-21`); the types
      `ReadOptions`, `ReadResult`, `ReaderError`; the private helpers `numberLines`, `requestBody`, `send` (calling
      `fetch` through a local variable), `failedAnswer`, `wholeLines`, `scrub` and `readerError` (no `cause`), as in
      the design's table
    - `read` as the design's steps 1 to 5: one request, text of `text` blocks joined in order, `end_turn` gives the
      text unchanged with `complete: true`, `max_tokens` gives the Whole_Lines with `complete: false`, any other
      Stop_Reason, a status outside 200 to 299, a failed `fetch` or body read, and an unreadable answer reject with
      the error words of the design's table
    - Import only `./instructions.ts`; no `process`, `console`, `Buffer` or `node:` import
    - _Requirements: 1.1, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 4.10, 4.11, 4.12, 4.13, 6.1, 6.2, 6.3, 6.4, 7.1, 7.2, 7.3_

  - [ ]* 1.2 Write property test: the numbered text is the pattern's lines, numbered 1 to n
    - **Property 1: The numbered text is the pattern's lines, numbered 1 to n**
    - In `test/read.test.ts`, through `read` and a Fake_Fetch, `numRuns: 100`, tagged
      `Feature: reader, Property 1: …`
    - **Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5, 2.6**

  - [x] 1.3 Write the example tests of `read` and the import scan in `test/read.test.ts`
    - The Fake_Fetch of the design's Testing Strategy (records `(url, init)`, returns a prepared `Response`)
    - Numbering: a 3-line text with a blank line; its `\r\n` version; the empty text; a text ending in `\n`
    - The request: `globalThis.fetch` replaced by a function that fails the test; the given `signal` reaches `fetch`;
      exactly the four body fields; the Key (`sk-test-KEY-4d1c9`) in `x-api-key` only
    - Answers: Cut_Short ending in a partial line; Finished_Answer with empty text; a thinking block before two text
      blocks
    - Errors: a 529 with `Overloaded`; `fetch` rejecting, also after an abort; a 200 whose body is not JSON; Stop_Reasons
      `refusal` and `model_context_window_exceeded`; for each, the status when there is one, the Key in none of the
      message, stack and own properties, and one call to the Fake_Fetch
    - Imports: every `.ts` file of `src/reader` has only `./` or `../notation/` specifiers and contains none of
      `node:`, `process`, `Buffer`, `require(`, `__dirname`, `console`; no file of `src/notation` or `src/counter` has
      a specifier containing `reader`
    - `npm test` passes
    - _Requirements: 7.4, 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.9, 9.10, 9.13, 9.14_

- [x] 2. `readLines`: the streamed call
  - [x] 2.1 Implement `readLines` in `src/reader/read.ts` with its example tests
    - The private helpers `takeLines`, `takeEvents` (`\r\n` to `\n`, events split at a blank line, a final `\r` kept in
      `rest`) and `eventData` (joined `data:` lines parsed as JSON)
    - `readLines` as the design's async generator: the request with `stream: true`; one `TextDecoder` with
      `{ stream: true }` over `response.body.getReader()`; text from `content_block_start` text blocks and
      `text_delta` deltas only; each line yielded before the next chunk is read; `message_delta` sets the Stop_Reason;
      an `error` event throws; at the end, `end_turn` yields the last partial line and returns `{ complete: true }`,
      `max_tokens` drops it and returns `{ complete: false }`, another Stop_Reason or none throws
    - In `test/read.test.ts`: a helper that turns an answer (text blocks, thinking blocks, extra events, Stop_Reason)
      into event text and UTF-8 bytes, and a `ReadableStream` that hands out one chunk per `pull` and counts its pulls;
      the body of the streamed request (the four fields and `stream: true`) and the Key in `x-api-key` only; line
      timing (the first line yielded after exactly two pulls when the second chunk holds the first `\n`); Cut_Short and
      empty Finished_Answer; an error event after one whole line (that line, then the error, then nothing); a 529;
      `fetch` rejecting; Stop_Reason `refusal`; the Key in no error
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.9, 5.10, 5.11, 6.2, 9.1, 9.5, 9.6, 9.7, 9.9, 9.10_

  - [ ]* 2.2 Write property test: one request, with exactly the fields it needs and the Key in one header
    - **Property 2: One request, with exactly the fields it needs and the Key in one header**
    - Both `read` and `readLines`, `numRuns: 100`, tagged `Feature: reader, Property 2: …`
    - **Validates: Requirements 1.1, 2.7, 4.1, 4.2, 4.3, 5.1**

  - [ ]* 2.3 Write property test: no error holds the Key
    - **Property 4: No error holds the Key**
    - Every failure of the design's property, in both forms, `numRuns: 100`, tagged `Feature: reader, Property 4: …`
    - **Validates: Requirements 4.10, 4.11, 4.13, 5.11, 6.2, 6.3**

  - [x] 2.4 Write property test: the streamed lines are the lines of the reading, however the stream is cut
    - **Property 3: The streamed lines are the lines of the reading, however the stream is cut**
    - Answers of 0 to 50 lines with empty lines, `–` and other non-ASCII text, a final `\n` or none, several text
      blocks, thinking blocks first, `ping` and unknown events anywhere, ended as Finished_Answer or Cut_Short; bytes
      cut at random positions over the whole array; `numRuns: 200`, tagged `Feature: reader, Property 3: …`
    - `npm test` passes
    - **Validates: Requirements 4.6, 4.7, 4.8, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 9.8**

  - [x] 2.5 Cancel the stream's reader when readLines ends
    - In `readLines`, put the reading of the stream (the design's steps 3 and 4) in a `try` whose `finally` calls
      `reader.cancel()` with its own failure ignored (`await reader.cancel().catch(() => {})`), as step 5 of the
      design: it runs on a normal end, on a thrown error, on an aborted `signal`, and when the caller stops early
    - In `test/read.test.ts`: the Fake_Fetch returns a `ReadableStream` with a `cancel` callback that sets a flag the
      test sees; the caller breaks out of `for await` after the first line; the test checks the stream was cancelled
    - `npm test` passes
    - _Requirements: 5.12, 9.1, 9.15_

- [x] 3. The Instructions and their tests
  - [x] 3.1 Write `src/reader/instructions.ts` in full
    - One template literal with no interpolation, to the model in the second person, in the design's twelve parts:
      what you are (the three cases written as the pattern has them), numbers (the three numbers not printed as
      digits), what arrives, what you answer, the parts of a line, sizes and numbers, kinds of line, a row's body, the
      craft's words of `knitting.md` copied word for word, what the notation cannot say, what you leave out, examples
    - The design's invented example between `<example-pattern>` / `</example-pattern>` and `<example-reading>` /
      `</example-reading>`, each marker on its own line and nowhere else
    - Nothing of sections 5 to 7 of `docs/notation.md`: no `green`, `red`, `grey` or `doubt`
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 1.10, 1.11, 1.12, 1.13, 1.14, 1.15, 1.16, 3.1, 3.2, 3.3, 3.4, 3.5, 3.7_

  - [x] 3.2 Write `test/instructions.test.ts`
    - A non-empty string; each form of Requirements 1.2, 1.4 and 1.5, `(N sts)` and the per-size stated count, the
      key words of Requirements 1.3, 1.8 to 1.12, 1.15 and 3.1 to 3.5; none of `green`, `red`, `grey`, `doubt` as
      whole words, case ignored
    - Reads `.kiro/steering/knitting.md`: every backticked notation and every wording of the abbreviations table, and
      every quoted wording and backticked notation of the paragraphs Sizes, Repeats, Rows, Stated counts and Pieces,
      each found in `instructions`
    - Finds every Example_Reading (fails if none, or a marker outside a pair); parses each with `parseReading`: no
      `NotNotation` line, no `unknown` element at any depth of `group` and `groupTo`, `Sizes` first, a `source` on
      every line, failures naming the block and the line; source numbers are line numbers of the `<example-pattern>`
      before it; across all blocks a range prefix, a line with both prefixes, two lines with the same source
    - Nothing copied: no 3 consecutive non-blank lines of an Example_Reading, prefix removed and trimmed, equal 3
      consecutive non-blank trimmed lines of any file under `sets/` (read only)
    - `npm test` passes
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 1.10, 1.11, 1.12, 1.13, 1.14, 1.15, 1.16, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 9.11, 9.12, 9.14_

  - [x] 3.3 Five numbers, the Repeat the last rule and the second example
    - In `src/reader/instructions.ts`, the Numbers part names five numbers not printed as digits, as the design's item
      2, and says none of them is a stitch number; the stitch rule stays as it is
    - The `Repeat the last N lines M more times` entry states the rule of the design's item 7 in place of "N and M are
      the numbers the pattern prints"
    - Beside "repeat the decrease row every 4th row 5 times more", one sentence: it stands for the decrease row and the
      plain rows after it, as the reading's two lines; the wording and its notation stay as `knitting.md` has them
    - The design's second example after the first, between the same `<example-pattern>` / `<example-reading>` markers,
      with its note saying why N is 2; the first example and its note unchanged
    - A throwaway script in `.kiro-run/` that takes both Example_Readings out of `instructions`, parses each with
      `parseReading`, counts each with the counter, and shows no `NotNotation` line, no `unknown` element and no red
      line in any size
    - In `test/instructions.test.ts`: the checks of Requirement 1.9 updated for the five numbers (`Size 2 only:`
      beside "Adult size only" among them), and a check for the rule of Requirement 1.17
    - `npm test` passes
    - _Requirements: 1.9, 1.13, 1.14, 1.17, 3.6, 3.8, 9.11, 9.12_

- [x] 4. The `npm run read` command
  - Create `src/cli/read.ts` in the shape of `src/cli/check.ts` (its `problem` and `fail` helpers): usage line when
    the argument is missing or empty; `<path>: <message>` when the file cannot be read, before the key is looked at;
    `ANTHROPIC_API_KEY is not set` when the key is missing or empty; one call to `read`; on rejection the error's
    message; `complete: true` writes `reading + '\n'`; `complete: false` writes `reading` and the length-limit line
    on stderr; no `process.exit` on success
  - Add `"read": "node --import tsx src/cli/read.ts"` to the scripts of `package.json`
  - Check by hand, without a key and with no call to the Messages API: no argument, a missing file with and without
    `ANTHROPIC_API_KEY` set, a readable file with no key; each prints its one stderr line, nothing on stdout, status 1
  - `npm test` passes
  - _Requirements: 6.5, 7.5, 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 8.9_

- [x] 5. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional property tests that the design names and Requirement 9 does not demand; the
  property test of Requirement 9.8 (task 2.4) is required
- Each task references the requirements it covers; each top-level task ends with `npm test` passing
- The command's paths that reach `read` need the network and are not tested; the live call to the model is left to
  the user

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["1.3"] },
    { "id": 3, "tasks": ["2.1"] },
    { "id": 4, "tasks": ["2.2"] },
    { "id": 5, "tasks": ["2.3"] },
    { "id": 6, "tasks": ["2.4"] },
    { "id": 7, "tasks": ["3.1"] },
    { "id": 8, "tasks": ["3.2"] },
    { "id": 9, "tasks": ["2.5", "3.3"] },
    { "id": 10, "tasks": ["4"] },
    { "id": 11, "tasks": ["5"] }
  ]
}
```
