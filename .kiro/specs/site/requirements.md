# Requirements Document

## Introduction

Frogproof's live page at https://frogproof.dev. A visitor sees saved checks of real patterns, counted in the browser
by the same `check()` from `src/counter` that the tests run, and can paste a pattern of their own: the Worker gates
the request, sets money aside in a budget ledger, streams the reader's reading back line by line, and the browser
counts it as it arrives. A results page shows the score of the frozen sets, made at build time by the code of
`npm run score`.

The site has three kinds of page: `/` (the saved check of the Mossbank back), `/patterns/<name>/` (each other saved
check: `bpt`, `love-letter`, `elf-hat`) and `/results/` ("How well it counts"). Every visual rule (colours, type, the
seam, bands, cells, sentences, marks, the headline and the found list, corrections, the paste box and its states,
the phone, the results page, motion, words, the share picture and the icon, access, rights) is in
`.kiro/steering/look.md`. These requirements point to its sections by name ("look.md, A band") and do not copy them.
Where this document and look.md differ on a visual rule, look.md holds, except where a requirement below adds to it
on purpose (the paused state of Requirement 4).

The contracts are `docs/notation.md` (the reading and the result), `src/reader/instructions.ts` (the six numbers the
reader may write without the pattern printing them), the steering files `product.md`, `tech.md`, `structure.md`,
`knitting.md` and `look.md`, and the existing code: `src/reader/read.ts`, `src/counter/check.ts`,
`src/counter/result.ts`, `src/messages.ts`, `src/score/score.ts` and `src/cli/`.

Out of scope: keeping or showing a pasted pattern after the page closes, sign-in, analytics, the fresh set's number,
and any change under `sets/`, `src/notation/` or `src/counter/`. Deploying and setting secrets are done by a person;
no task deploys or sets a secret.

## Glossary

- **Site**: the whole of Frogproof at https://frogproof.dev: the Pages, the Browser_Code and the Worker.
- **Page**: one of the Site's three kinds of page: the Home_Page `/`, a Pattern_Page `/patterns/<name>/`, and the
  Results_Page `/results/`.
- **Home_Page**: `/`, which shows the Saved_Check `mossbank`.
- **Pattern_Page**: `/patterns/<name>/`, which shows the Saved_Check `<name>`, one of `bpt`, `love-letter`,
  `elf-hat`.
- **Results_Page**: `/results/`, "How well it counts".
- **Browser_Code**: the TypeScript under `site/src/`, bundled by esbuild, that draws a Check_View, runs the
  Paste_Box and imports `check()` from `src/counter` and the Number_Check.
- **Worker**: the one Cloudflare Worker in `worker/`, named `frogproof`, which serves the Built_Files and the two
  routes `GET /api/state` and `POST /api/read`.
- **Built_Files**: everything `npm run build` writes into `dist/`.
- **Saved_Check**: a folder `site/checks/<name>/` prepared by a person, holding Words_File, Saved_Reading and
  Check_File.
- **Words_File**: `words.txt` of a Saved_Check: one piece of a pattern in its own words, one line per line of text.
- **Saved_Reading**: `reading.txt` of a Saved_Check: a real reading of the Words_File by the reader, whose source
  prefixes number lines of the Words_File.
- **Check_File**: `check.json` of a Saved_Check, with `title`, `by`, `edition`, `page`, `sizes` (the size names,
  empty for a pattern in one size), `found` (the one line under its name in "PATTERNS WE CHECKED") and `notes`.
- **Note_Entry**: one entry of a Check_File's `notes`, keyed by a line number of the Words_File, holding either a
  `slip` (`label`, `words`: a correction) or a `box` (`label`, `words`: no correction), and a `chip` (`words`,
  `red`).
- **Pattern_Words**: the pattern's own text that a Check_View shows on paper: a Words_File, or a pasted pattern.
- **Pattern_Line**: one line of Pattern_Words, numbered from 1 as the reader numbers them (`src/reader/read.ts`,
  blank lines included). It is the "line" of look.md's Words section.
- **Reading_Line**: one non-blank line of a reading.
- **Source**: the `N| ` or `N-M| ` prefix of a Reading_Line, naming Pattern_Lines N to M.
- **Band_Line**: of a Reading_Line, the first Pattern_Line of its Source; for a Reading_Line with no Source, the
  Band_Line of the next Reading_Line that has one.
- **Band**: one Pattern_Line and every Reading_Line whose Band_Line it is (look.md, A band).
- **Check_View**: the part of a Page that shows one counted pattern: title, headline, counts line, found list,
  column heads and Bands, as look.md's "The page, top to bottom" items 2 to 4 describe.
- **Found_Row**: one row of the found list: one Reading_Line that is red in at least one size (look.md, The headline
  and the found list).
- **Counter**: `check()` in `src/counter/check.ts`, which returns a Result (`src/counter/result.ts`).
- **Stitch_Number**: a number a Reading_Line writes for stitches: the count of an element (`k12`, `p1`, `sl1`,
  `bo3 (4, 4)`, `hold70`, `co7`), the N of `to last N sts` and `to N sts before marker`, a stated count
  `(24 sts)`, and the number of a `Cast on`, `Pick up`, `Start with` (each part of `A + B + C`), `Count` or
  `Set aside` line. A per-size list holds one Stitch_Number per size; `-` is none.
- **Exempt_Number**: a number in a Reading_Line that is not a Stitch_Number or that the Number_Check does not check:
  the six numbers `src/reader/instructions.ts` names (a number of times read from counting words, the row numbers of
  rows repeated, the N of `Sizes: N`, a size's position in an `only` part, the N and M of
  `Repeat the last N lines M more times`, the N of `to last N sts` of a group that stretches and is followed by an
  ending), the number of times of a group or a row (`xN`), row and round numbers, Source numbers, and the digits
  inside a stitch's name (`k2tog`, `p3tog`, `sk2p`, `m1`).
- **Printed_Numbers**: of a Reading_Line, every run of decimal digits in the Pattern_Words of its Source lines.
- **Number_Check**: the step, before the Counter, that compares each Reading_Line's Stitch_Numbers with its
  Printed_Numbers (Requirement 3).
- **Paste_Box**: the textarea, its button and its state (look.md, The paste box).
- **Box_State**: one of the states of look.md's paste-box table, or the Paused_State.
- **Paused_State**: the Box_State of Requirement 4.4, when counting is paused with no time to restart.
- **Turnstile**: Cloudflare Turnstile, set to invisible in Cloudflare, with its siteverify endpoint.
- **Token**: a Turnstile token, taken fresh for each reading.
- **Gate**: the three checks of `POST /api/read`, in order: length, Turnstile, set-aside.
- **Ledger**: the D1 table, created by a migration in `migrations/`, that holds one row per call: an id, the UTC
  day, times and costs, in whole millionths of a dollar (micro-dollars).
- **Day_Limit**: 5,000,000 micro-dollars per UTC date.
- **Total_Limit**: 60,000,000 micro-dollars in all.
- **Set_Aside**: a call's worst cost: (characters of the reader's system text + characters of the numbered
  pattern) × 4, plus the reader's `max_tokens` (32,000) × 20, in micro-dollars.
- **Real_Cost**: input tokens × 4 + output tokens × 20, in micro-dollars, rounded up to a whole micro-dollar.
- **Usage**: `{ input, output }`, the input and output tokens Anthropic reports in a stream's `message_start` and
  `message_delta` events.
- **Stream_Function**: `readLines` in `src/reader/read.ts`.
- **Read_Stream**: the newline-delimited JSON that `POST /api/read` answers with once the Gate passes.
- **No_Credit**: Anthropic's answer that the account's credit balance is too low.
- **Score_Code**: the code of `npm run score`: `src/score/score.ts` and what `src/cli/score.ts` reads from `sets/`.
- **Test_Suite**: the tests in `test/` run by `npm test`.

---

## Requirements

### Requirement 1: The three kinds of page

**User Story:** As a knitter, I want to open a saved check, the checks of other patterns, and the results, on a laptop or a phone, so that I can see what Frogproof finds before I paste my own pattern.

#### Acceptance Criteria

1. WHEN a visitor opens `/`, THE Site SHALL show the Check_View of the Saved_Check `mossbank`, laid out as look.md's "The page, top to bottom" items 1 to 6.
2. WHEN a visitor opens `/patterns/<name>/` for `<name>` one of `bpt`, `love-letter` and `elf-hat`, THE Site SHALL show the Check_View of that Saved_Check, with the same top, paste box and foot as the Home_Page.
3. WHEN a visitor opens `/results/`, THE Site SHALL show the Results_Page of Requirement 8.
4. WHILE the window is 700px wide or wider, THE Site SHALL lay out every Page as look.md's laptop rules (the three columns of "The page, top to bottom", at most 1440px wide and centred).
5. WHILE the window is narrower than 700px, THE Site SHALL lay out every Page as look.md's "The phone".
6. THE Site SHALL follow look.md's "Motion" on every Page, and SHALL move nothing WHILE the visitor's system asks for `prefers-reduced-motion`.
7. THE Site SHALL follow look.md's "For everyone": each Band's accessible name with its sentence, focus shown as a 2px thread outline, links and the Paste_Box working by keyboard.
8. THE Site SHALL use on every Page only the words of look.md's "Words" for the page's own words: knitters' words, Pattern_Line numbers as the left gutter shows them, size names from the Check_File's `sizes` or 1, 2, 3 when they are empty.
9. IF a visitor opens a path that is none of the three kinds of page and none of the Built_Files, THEN THE Worker SHALL answer with status 404.

---

### Requirement 2: Saved checks

**User Story:** As a knitter, I want saved checks of real patterns shown with their designers' own corrections, with no model call, so that I can trust what a red line means before I try my own pattern.

#### Acceptance Criteria

1. THE Site SHALL show a Saved_Check with no call to the model: the Browser_Code SHALL count the Saved_Reading, after the Number_Check, with the Counter in the visitor's browser.
2. THE Check_View of a Saved_Check SHALL show one Band per Pattern_Line of its Words_File, in the Words_File's order, each Band holding the Reading_Lines whose Band_Line is that Pattern_Line, in the Saved_Reading's order (look.md, A band).
3. WHEN a Reading_Line has no Source, THE Browser_Code SHALL place the Reading_Line in the Band of the Band_Line of the next Reading_Line that has a Source.
4. THE Check_View of a Saved_Check SHALL show under the title the Check_File's `by`, its `edition`, and a link "the pattern's own page" to its `page` (look.md, The page, top to bottom, item 2).
5. WHERE a Note_Entry holds a `slip`, THE Check_View SHALL show under that Pattern_Line's words a correction slip with the slip's `label` and `words` as the Check_File writes them (look.md, Corrections, on saved checks).
6. WHERE a Note_Entry holds a `box`, THE Check_View SHALL show under that Pattern_Line's words a box with the box's `label` and `words` as the Check_File writes them (look.md, Corrections, on saved checks).
7. WHEN a Found_Row's Reading_Line has a Source that covers the Pattern_Line of a Note_Entry, THE Check_View SHALL end the Found_Row with that Note_Entry's chip: its `words` as the Check_File writes them, filled bad when `red` is true and outlined in dim when `red` is false.
8. THE Browser_Code SHALL take the words of every chip, slip and box from the Check_File only, and SHALL add no words to them.
9. THE Site SHALL list every Saved_Check under "PATTERNS WE CHECKED" as its `title` in bold and under it its `by` and its `found`, linked to its Page (look.md, The page, top to bottom, item 5).
10. THE Check_View SHALL show every number as the Pattern_Words print it or as the Counter counted it, with no rounding and no estimate.

---

### Requirement 3: The number check

**User Story:** As a knitter, I want every stitch number in a reading checked against the pattern's own words before anything is counted, so that a model that invents a number cannot turn a good row red.

#### Acceptance Criteria

1. WHEN a reading is to be counted, a Saved_Reading or a pasted reading, THE Browser_Code SHALL run the Number_Check on each Reading_Line before the Counter counts the reading.
2. THE Number_Check SHALL accept a Reading_Line when every Stitch_Number it writes is equal to one of its Printed_Numbers.
3. IF a Reading_Line writes a Stitch_Number that is equal to none of its Printed_Numbers, THEN THE Number_Check SHALL hand the Counter, in that Reading_Line's place, the line `Unclear:` followed by the Pattern_Words of its Source lines, with the same Source, so that the line is grey and the Counter carries its doubt as for any line it cannot read.
4. THE Number_Check SHALL leave Exempt_Numbers unchecked.
5. THE Number_Check SHALL hand the Counter a Reading_Line it accepts with its text unchanged.
6. THE Check_View SHALL show each Reading_Line's text as the reader wrote it, also where the Number_Check replaced it (look.md, A band).
7. WHEN the Number_Check runs on the Saved_Reading of each of the four Saved_Checks, THE Number_Check SHALL accept every Reading_Line (see note 1 in "Notes for the design").
8. THE Number_Check SHALL be one module used by the Saved_Checks, the Paste_Box and the Test_Suite, and SHALL touch no platform API, as the Counter does (`tech.md`).

---

### Requirement 4: The paste box

**User Story:** As a knitter, I want to paste my own pattern and watch it counted line by line, so that I can find the row where the numbers stop adding up without anything I paste being kept.

#### Acceptance Criteria

1. WHEN a Page loads, THE Browser_Code SHALL ask `GET /api/state` for the Box_State and SHALL show it before anything is pasted: `open` as empty or ready, `day` as "counting paused by the day's limit" with its HH:MM from `opens` in the visitor's own time, and `paused` as the Paused_State.
2. THE Paste_Box SHALL show the states of look.md's paste-box table, with their buttons and words.
3. WHILE the Paste_Box holds text, THE Paste_Box SHALL show under it its count of Pattern_Lines and of characters out of 30,000 (look.md, The paste box).
4. WHILE counting is paused with no time to restart (the Total_Limit is spent, or No_Credit), THE Paste_Box SHALL show the Paused_State: the button disabled and the words "Counting new patterns is paused." / "The checked patterns on this page still open."
5. WHEN the visitor presses "Count the stitches", THE Browser_Code SHALL run the invisible Turnstile widget, which shows no box of its own, take a fresh Token, and send `POST /api/read` with `{ "pattern", "token" }`.
6. WHEN a pasted pattern is sent, THE Browser_Code SHALL show its Check_View in place of the Saved_Check at the top of the Page, titled "Your pattern", with every Pattern_Line shown at once, and SHALL scroll to its title.
7. WHEN a Reading_Line arrives on the Read_Stream, THE Browser_Code SHALL run the Number_Check and the Counter on every Reading_Line arrived so far and SHALL fill the Bands as look.md's "While a pasted pattern is read" says.
8. WHEN the Read_Stream ends with `complete`, THE Browser_Code SHALL show the counted Check_View with its headline (look.md, The headline and the found list).
9. WHEN the Read_Stream ends with `cut` or `stopped`, or the stream breaks before an end, THE Paste_Box SHALL show the state "the reading stopped partway".
10. WHEN `POST /api/read` answers with a Box_State (`day` or `paused`), THE Paste_Box SHALL show that Box_State.
11. THE Browser_Code SHALL keep a pasted pattern and its reading in the page's memory only: not in `localStorage`, `sessionStorage`, IndexedDB, cookies or the address.
12. THE Worker SHALL keep no pasted pattern and no reading: not in the Ledger, not in a log.

---

### Requirement 5: The Worker

**User Story:** As the person who pays for the model, I want one Worker that serves the site and lets a call reach the model only when the pattern's length, Turnstile and the budget all allow it, so that no request costs money it was not allowed to.

#### Acceptance Criteria

1. THE Worker SHALL serve the Built_Files from `dist/`.
2. WHEN `GET /api/state` is asked, THE Worker SHALL answer `{ "state": "open" }`, `{ "state": "day", "opens": "<ISO time of the next 00:00 UTC>" }` while the Day_Limit leaves no room for one Set_Aside, or `{ "state": "paused" }` while counting is paused with no time to restart.
3. WHEN `POST /api/read` is asked, THE Worker SHALL run the Gate in this order: (a) the pattern has 1 to 30,000 characters; (b) Turnstile's siteverify accepts the Token with the secret `TURNSTILE_SECRET` and the visitor's address from `CF-Connecting-IP`; (c) the Ledger sets aside the call's Set_Aside.
4. IF the pattern has fewer than 1 or more than 30,000 characters, THEN THE Worker SHALL answer `{ "refused": "length" }` and SHALL ask neither Turnstile nor the Ledger nor the model.
5. IF Turnstile's siteverify refuses the Token, THEN THE Worker SHALL answer `{ "refused": "turnstile" }` and SHALL ask neither the Ledger nor the model.
6. IF the Ledger refuses the Set_Aside, THEN THE Worker SHALL answer with the Box_State, `{ "state": "day", "opens": … }` or `{ "state": "paused" }`, and SHALL not call the model.
7. WHEN the Gate passes, THE Worker SHALL call the Stream_Function with the secret `ANTHROPIC_API_KEY` and SHALL answer with the Read_Stream: `{ "line": "<a Reading_Line>" }` for each line as it arrives, then one of `{ "end": "complete" }`, `{ "end": "cut" }` (the reading stopped at its token limit) or `{ "end": "stopped" }` (the stream broke).
8. IF Anthropic answers No_Credit before any Reading_Line, THEN THE Worker SHALL answer `{ "state": "paused" }`.
9. THE Worker SHALL write the key, the Token and the pattern in no answer, no log and no error message.

---

### Requirement 6: The budget ledger

**User Story:** As the person who pays for the model, I want every call's worst cost set aside before it starts and its real cost booked after, within a daily and a total limit, so that the bill can never pass the limits, even when two people press the button at once.

#### Acceptance Criteria

1. THE Ledger SHALL hold only ids, UTC days, times and costs in whole micro-dollars, in one table created by a migration in `migrations/`.
2. WHEN a call is to be made, THE Worker SHALL insert the call's Set_Aside in one SQL statement that inserts the row only IF today's sum plus the Set_Aside is at most the Day_Limit AND the sum of all rows plus the Set_Aside is at most the Total_Limit.
3. WHEN two Set_Asides are asked at once and only one fits within the limits, THE Ledger SHALL accept exactly one of them.
4. THE Worker SHALL take the day of a Ledger row as the UTC date at the time of the Set_Aside, so the Day_Limit starts again at 00:00 UTC.
5. WHEN a call ends with Usage known, THE Worker SHALL book the call's row at its Real_Cost.
6. WHEN a call ends with Usage not known (the visitor left, the stream broke), THE Worker SHALL leave the call's row booked at its Set_Aside.
7. WHEN Anthropic answers No_Credit before reading, THE Worker SHALL book the call's row at 0.
8. WHEN a person runs `npm run ledger`, THE Ledger command SHALL print today's spend and the total spend from the live database, in micro-dollars as the Ledger holds them.

---

### Requirement 7: The reader reports usage

**User Story:** As the person who pays for the model, I want the reader to say how many tokens a reading used, so that the Ledger books what the call really cost.

#### Acceptance Criteria

1. WHEN the Stream_Function ends, THE Stream_Function SHALL return `{ complete, usage }`, where `usage` is the Usage Anthropic reported: the input tokens from `message_start` and the output tokens from the last `message_delta`.
2. IF the stream did not report the input or the output tokens, THEN THE Stream_Function SHALL return no `usage`.
3. THE Stream_Function SHALL keep every other behaviour the spec `reader` gives it: the lines it gives, its endings and its errors, with the Key in no error message.
4. WHEN a person runs `npm run read -- <pattern.txt>`, THE Read_Command SHALL keep working as before.

---

### Requirement 8: The results page

**User Story:** As a knitter or a designer, I want to see how well Frogproof counts on patterns with known errors and on patterns with none, so that I know how far to trust a red line.

#### Acceptance Criteria

1. WHEN `npm run build` runs, THE build SHALL make the Results_Page's numbers with the Score_Code, from the frozen sets in `sets/`.
2. THE Results_Page SHALL show the three sets as look.md's "The results page" lays them out, in this order and with these names: "Small patterns", "Garments in several sizes", "Patterns with no known error".
3. THE Results_Page SHALL show, for "Small patterns", the words: "Fifteen hats, cowls, toys and dishcloths, each with a correction its designer published. A pattern counts as found when the first red line in the corrected piece is the row the correction changed, and the corrected version has no red there." (see note 9 in "Notes for the design")
4. THE Results_Page SHALL show, for "Garments in several sizes", the words: "Nine garments from Knitty's issues of 2003 and 2004, chosen by a rule written before any was read: every pattern of those issues whose correction changes a count in the written directions."
5. THE Results_Page SHALL show, for "Patterns with no known error", the words: "Five patterns that thousands of people have knitted. Any red line here is a false alarm."
6. THE Results_Page SHALL show, for "Small patterns" and "Garments in several sizes", the set's number of hits with "of T found", T being the set's own number of patterns, and for "Patterns with no known error" its number of patterns with a red line as "N of T with a false red", in good while N is 0 and in bad above 0.
7. THE Results_Page SHALL list every pattern of the three sets by its `title` from `expected.json`, linked to its `source`, with a miss in bad followed by " · missed".
8. THE Results_Page SHALL leave out the fresh set's part of the title.
9. THE Results_Page SHALL show only numbers the Score_Code made, none typed in.

---

### Requirement 9: Head and meta

**User Story:** As a knitter who shares a link, I want every page to carry a title, a description, the share picture and the icon, so that a shared link shows what Frogproof is.

#### Acceptance Criteria

1. THE Site SHALL give every Page a `<title>` and a `<meta name="description">`.
2. THE Site SHALL give every Page Open Graph and X card tags whose picture is `docs/look/share.png`, at an absolute address on https://frogproof.dev.
3. THE Site SHALL give every Page `docs/look/icon.svg` as its favicon and its touch icon.
4. THE Site SHALL load fonts only from the woff2 files of `site/fonts/`, served by the Site itself (look.md, Type), and from no font service.
5. THE Site SHALL load no script, style, font or picture from an address outside the Site, except Turnstile's script.

---

### Requirement 10: Commands and settings

**User Story:** As the person who runs the site, I want one command each to build, to run the site on my own machine and to deploy, so that I can try every change locally before I deploy it myself.

#### Acceptance Criteria

1. WHEN a person runs `npm run build`, THE build SHALL write into `dist/` the Pages, the Browser_Code bundled by esbuild, the fonts, the icon, the share picture, each Saved_Check as JSON and the Results_Page's numbers as JSON.
2. WHEN a person runs `npm run dev`, THE command SHALL run `wrangler dev` on 127.0.0.1 with a local database and Turnstile's test keys: site key `1x00000000000000000000AA` and secret `1x0000000000000000000000000000000AA` in `.dev.vars`.
3. THE repository SHALL list `.dev.vars` in `.gitignore`.
4. WHEN a person runs `npm run deploy`, THE command SHALL build, apply the migrations to the live database and deploy the Worker.
5. THE file `wrangler.jsonc` SHALL set the Worker `frogproof`, the custom domain `frogproof.dev`, workers.dev kept on, the D1 database `frogproof` with id `ce25c82b-a6c3-4dd4-a2e7-de0d86dd6344` and binding `LEDGER`, and the built files from `dist/`.
6. THE built Pages SHALL use the live Turnstile site key `0x4AAAAAAGUd6R2Jr9UgPm2-`, except under `npm run dev`, which uses the test site key.
7. THE file `package.json` SHALL name the package `frogproof` and SHALL add only `wrangler`, `esbuild` and `@cloudflare/workers-types` to its dev dependencies.
8. THE repository SHALL hold no value of `ANTHROPIC_API_KEY` or of the live `TURNSTILE_SECRET` in any file.

---

### Requirement 11: Tests

**User Story:** As the person who runs the site, I want tests wherever a mistake costs money or shows a wrong number, so that a change cannot spend past the budget or put a wrong red line on a page.

#### Acceptance Criteria

1. THE Test_Suite SHALL test the Ledger against `node:sqlite`, with the migration's own SQL and the Worker's own statements: the Day_Limit, the Total_Limit, two Set_Asides at once where only one fits, booking the Real_Cost, and the Set_Aside left booked when Usage is unknown.
2. THE Test_Suite SHALL test the Gate's order with a fake `fetch`: a too-long pattern, a refused Token and a refused Set_Aside each SHALL mean no call to the model.
3. THE Test_Suite SHALL test the Read_Stream's lines and each of its three endings, `complete`, `cut` and `stopped`.
4. THE Test_Suite SHALL test the Stream_Function's Usage on a recorded stream, and its missing Usage on a stream that does not report it.
5. THE Test_Suite SHALL test the Number_Check on invented Reading_Lines: lines it accepts, lines it replaces, and each kind of Exempt_Number left unchecked.
6. THE Test_Suite SHALL test that the Number_Check changes no Reading_Line of the four Saved_Readings.
7. THE Test_Suite SHALL test, for each Saved_Check, that after the Number_Check and the Counter the Reading_Lines red in at least one size are exactly those whose Source covers the Pattern_Line of a Note_Entry, as the Check_File puts its Found_Rows.
8. WHEN `npm test` runs, THE Test_Suite SHALL pass with no network call and no secret.

---

## Notes for the design

Where the request and look.md, or the request and the files in the repository, disagree or are silent. The design
lists each as an open question and does not decide it.

1. **The Number_Check against the Mossbank reading.** Taken as written (the numbers of a line's own Source lines),
   the Number_Check replaces three Reading_Lines of `site/checks/mossbank/reading.txt`, against Requirements 3.7 and
   11.6:
   - `5| Next row x4: k1, k2tog, …`: line 5 of `words.txt` says "Rep Dec row every 10 rows, 4 more times" and
     prints no `1`; the body was copied from the row on line 4.
   - `10| Next row x2 (4, 9, 11, 15, 16, 22): k1, k2tog, …`: line 10 prints no `1` either (`11` is another
     number). This is a found red line, so the Mossbank's main red would turn grey.
   - `21| Start with 11 stitches`: the 11 is printed on line 14, not on line 21.
   The other three Saved_Readings pass when the digits of `c6b` and `c6f` count as part of the stitch's name (BPT
   line 4 prints `k3, k3`, not `6`) and `Stitch pattern over` is not checked (BPT lines 1 and 13 print no `8` or
   `15`). Ways out that the design can weigh: Printed_Numbers taken from the Source lines and the line a "Rep"
   refers back to, from the whole piece up to the line, or from the whole Pattern_Words; or a change to the saved
   reading (which the request says is a real reading).
2. **Which numbers are Stitch_Numbers.** The request lists element counts, stated counts and the numbers of
   `Cast on`, `Pick up`, `Start with`, `Count` and `Set aside`. It does not name `Bind off the remaining N`,
   `Stitch pattern over N`, the N of a cable `cNf` / `cNb`, the N of `to last N sts` outside the sixth exempt case,
   or `xN`. This document checks `to last N sts` and `to N sts before marker`, and leaves the others unchecked; the
   design should confirm.
3. **The sixth exempt number.** Code cannot tell whether the pattern printed the N of `to last N sts`. This document
   exempts it on a group that stretches and is followed by more elements, which is where the reader may count it;
   the design should confirm.
4. **What a Printed_Number is.** This document takes every run of digits, so "Row 1" gives a `1` and "12½" gives
   `12`. This lets `k1` pass on most rows. Fractions, words for numbers ("twice") and numbers across a line break
   are not considered.
5. **A replaced line on the page.** look.md says nothing of a Reading_Line the Number_Check replaced: whether its
   grey sentence is the Counter's "this part could not be read as rows to count" or a sentence of its own in
   `src/messages.ts`, and whether its reading shows as written or as `Unclear:`.
6. **The `Sizes:` line in a Band.** Its Source puts it in a Band (Mossbank line 2, BPT line 24). look.md does not
   say whether it is shown.
7. **States look.md does not have.** No words for `{ "refused": "turnstile" }`, for a failed `GET /api/state`, for
   a network failure before the Read_Stream starts, or for a Turnstile widget that fails to run. The "nothing in it
   reads as rows" state has no rule for when it shows; one choice is a complete reading in which no Reading_Line has
   a colour in any size. "The reading stopped at line 10 of 17" does not say whether 10 is the last Band read.
8. **How `GET /api/state` knows of No_Credit.** The Ledger holds only ids, days, times and costs, so after a
   No_Credit answer (booked at 0) nothing in it says that counting is paused. The design must say where that is
   kept, or whether `paused` after No_Credit lasts only for that one answer.
9. **"A pattern counts as found".** The words for "Small patterns" say "the first red line in the corrected piece".
   `sets/README.md` counts a hit by the first red line in the piece of `original.txt` (as first published), with no
   red on the corrected lines of `corrected.txt`. The words are the user's and stay as written here; the design
   should ask whether "corrected piece" means "the piece as first published".
10. **The results page's other words.** look.md asks for "a line on how they were read and frozen" under "Every
    pattern we tried" and does not give it. A pattern of "Patterns with no known error" with a red line: is it marked
    " · missed", or by other words?
11. **Head words.** No `<title>` or description is given for any Page.
12. **"PATTERNS WE CHECKED".** Whether the list on a Page includes the Saved_Check that Page shows.
13. **The site key in `npm run dev`.** The request puts the test secret in `.dev.vars`; it does not say how the
    built Pages get the test site key instead of the live one.
14. **Set_Aside and the numbered pattern.** "Characters" of the system text and the numbered pattern: whether the
    numbered pattern is the reader's own numbering from `src/reader/read.ts` (it is today's only one), and whether
    characters are UTF-16 code units, as JavaScript's `length` counts them.
