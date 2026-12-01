# Requirements Document

## Introduction

Frogproof's live page at https://frogproof.dev. A visitor sees saved checks of real patterns, counted in the browser
by the same `check()` from `src/counter` that the tests run, and can paste a pattern of their own: the Worker gates
the request, sets money aside in a budget ledger, streams the reader's reading back line by line, and the browser
counts it as it arrives. A results page shows the score of the frozen sets, made at build time by the code of
`npm run score`.

The site has three kinds of page: `/` (the saved check of the Mossbank back), `/patterns/<name>/` (each other saved
check: `bpt`, `love-letter`, `elf-hat`) and `/results/` ("How well it counts"), and one missing page for every other
address. Every visual rule and every word of the page's own (colours, type, the seam, bands, cells, sentences, marks,
the headline and the found list, corrections, the paste box and its states, the frog, the missing page, the phone,
the results page, motion, words, page titles, the share picture and the icon, access, rights) is in
`.kiro/steering/look.md`. These requirements point to its sections by name ("look.md, A band") and do not copy them.
Where this document and look.md differ on a visual rule or a word, look.md holds.

The contracts are `docs/notation.md` (the reading and the result), `src/reader/instructions.ts` (the six numbers the
reader may write without the pattern printing them), the steering files `product.md`, `tech.md`, `structure.md`,
`knitting.md` and `look.md`, and the existing code: `src/reader/read.ts`, `src/counter/check.ts`,
`src/counter/result.ts`, `src/messages.ts`, `src/score/score.ts` and `src/cli/`.

Out of scope: keeping or showing a pasted pattern after the page closes, sign-in, analytics, the fresh set's number,
and any change under `sets/`, `src/notation/` or `src/counter/`. Deploying and setting secrets are done by a person;
no task deploys or sets a secret.

## Glossary

- **Site**: the whole of Frogproof at https://frogproof.dev: the Pages, the Missing_Page, the Browser_Code and the
  Worker.
- **Page**: one of the Site's three kinds of page: the Home_Page `/`, a Pattern_Page `/patterns/<name>/`, and the
  Results_Page `/results/`.
- **Home_Page**: `/`, which shows the Saved_Check `mossbank`.
- **Pattern_Page**: `/patterns/<name>/`, which shows the Saved_Check `<name>`, one of `bpt`, `love-letter`,
  `elf-hat`.
- **Results_Page**: `/results/`, "How well it counts".
- **Missing_Page**: the page of look.md's "The page that isn't there", answered for every address that is none of
  the Pages and none of the Built_Files.
- **Browser_Code**: the TypeScript under `site/src/`, bundled by esbuild, that draws a Check_View, runs the
  Paste_Box and imports `check()` from `src/counter` and the Number_Check.
- **Worker**: the one Cloudflare Worker in `worker/`, named `frogproof`, which serves the Built_Files, the
  Missing_Page and the two routes `GET /api/state` and `POST /api/read`.
- **Built_Files**: everything `npm run build` writes into `dist/`.
- **Saved_Check**: a folder `site/checks/<name>/` prepared by a person, holding Words_File, Saved_Reading and
  Check_File. The four Saved_Checks, in their listing order, are `mossbank`, `bpt`, `love-letter`, `elf-hat`.
- **Words_File**: `words.txt` of a Saved_Check: one piece of a pattern in its own words, one line per line of text.
- **Saved_Reading**: `reading.txt` of a Saved_Check: a real reading of the Words_File by the reader, whose source
  prefixes number lines of the Words_File.
- **Check_File**: `check.json` of a Saved_Check, with `title`, `by`, `edition`, `page`, `sizes` (the size names,
  empty for a pattern in one size), `found` (the line under its name in "PATTERNS WE CHECKED") and `notes`.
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
- **Sizes_Line**: the Reading_Line `Sizes: N`.
- **Check_View**: the part of a Page that shows one counted pattern: title, headline, counts line, found list,
  column heads and Bands, as look.md's "The page, top to bottom" items 2 to 4 describe.
- **Found_Row**: one row of the found list: one Reading_Line that is red in at least one size (look.md, The headline
  and the found list).
- **Counter**: `check()` in `src/counter/check.ts`, which returns a Result (`src/counter/result.ts`).
- **Digit_Run**: a longest run of the decimal digits 0 to 9 in a text, taken as a whole number as written: "12½"
  gives 12, "Row 1" gives 1, "twice" gives none.
- **Own_Printed_Numbers**: of a Reading_Line, every Digit_Run in the Pattern_Lines of its Source, from its first
  line to its last.
- **Earlier_Printed_Numbers**: of a Reading_Line, every Digit_Run in the Pattern_Lines from line 1 to the last line
  of its Source.
- **Stated_Number**: a number of a stated count, `(24 sts)` or `(64 (70, …) sts)`, at the end of a Reading_Line, and
  the number of a `Count: N sts` or `Count: N sts each side` line. A per-size list holds one Stated_Number per size;
  `-` is none.
- **Worked_Number**: a number a Reading_Line writes for stitches worked or held, other than a Stated_Number: the
  count of an element (`k12`, `p1`, `sl1`, `bo3 (4, 4)`, `hold70`, `co7`), the N of `to last N sts` and of
  `to N sts before marker`, the N of `Bind off the remaining N stitches`, and the number of a `Cast on`, `Pick up`,
  `Start with` (each part of `A + B + C`) or `Set aside` line. A per-size list holds one Worked_Number per size; `-`
  is none.
- **Stitch_Number**: a Stated_Number or a Worked_Number.
- **Exempt_Number**: a number in a Reading_Line that the Number_Check leaves unchecked: (1) a number of times read
  from counting words; (2) the row numbers of rows repeated (`repeat rows 1-2`); (3) the N of `Sizes: N`; (4) a
  size's position in an `only` part; (5) the N and M of `Repeat the last N lines M more times`; (6) the N of
  `to last N sts` of a group that stretches and is followed by more elements in the same body (these six as
  `src/reader/instructions.ts` names them); the number of times of a group or a row (`xN`); row and round numbers
  of a row line's head; Source numbers; the N of `Stitch pattern over N stitches`, `over a multiple of N stitches`
  and `over a multiple of N + M stitches` (both N and M); the digits inside a stitch's name (`k2tog`, `p3tog`,
  `sk2p`, `m1`, `c6b`, `c6f`); and every number inside the pattern's words that follow `Note:`, `Work even:`,
  `Chart:` or `Unclear:`.
- **Number_Check**: the step, before the Counter, that compares each Reading_Line's Stitch_Numbers with the
  Pattern_Words (Requirement 3).
- **Replaced_Line**: a Reading_Line the Number_Check does not accept, and the `Unclear:` line it hands the Counter in
  its place.
- **Paste_Box**: the textarea, its button and its state (look.md, The paste box).
- **Box_State**: one of the states of look.md's paste-box table.
- **Frog**: the frog of look.md's "The frog", awake (`docs/look/frog.svg`) or asleep (`docs/look/frog-asleep.svg`).
- **Turnstile**: Cloudflare Turnstile, set to invisible in Cloudflare, with its siteverify endpoint.
- **Token**: a Turnstile token, taken fresh for each reading.
- **Site_Key**: the Turnstile site key written into the built Pages.
- **Gate**: the three checks of `POST /api/read`, in order: length, Turnstile, set-aside.
- **Ledger**: the D1 table, created by a migration in `migrations/`, that holds one row per call: an id, the UTC
  day, times, costs in whole millionths of a dollar (micro-dollars), and `no_credit` (0 or 1).
- **Day_Limit**: 5,000,000 micro-dollars per UTC date.
- **Total_Limit**: the cap in force: $5 in all before 16 December 2026, $15 in all from then on, set in wrangler.jsonc's vars.
- **Numbered_Pattern**: the pasted pattern with each line prefixed by its number as `src/reader/read.ts` numbers it
  for the model.
- **Set_Aside**: a call's worst cost in micro-dollars: (UTF-8 bytes of the reader's system text + UTF-8 bytes of the
  Numbered_Pattern) × 4 + 32,000 × 20, 32,000 being the reader's `max_tokens`.
- **Real_Cost**: input tokens × 4 + output tokens × 20, in micro-dollars, rounded up to a whole micro-dollar.
- **Usage**: `{ input, output }`, the input and output tokens Anthropic reports in a stream's `message_start` and
  `message_delta` events.
- **Stream_Function**: `readLines` in `src/reader/read.ts`.
- **Read_Command**: `npm run read -- <pattern.txt>`, the command in `src/cli/` that reads a pattern with the reader.
- **Read_Stream**: the newline-delimited JSON that `POST /api/read` answers with once the Gate passes.
- **No_Credit**: an error answer from Anthropic's Messages API, before the stream's first event, with status 400 or
  402 and an error message that contains "credit balance is too low", ignoring case. Measured on the team's own empty
  key, Anthropic answered status 400, error type `invalid_request_error`, message "Your credit balance is too low to
  access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits."
- **No_Credit_Pause**: the time while the newest Ledger row has `no_credit` = 1 and was written less than 10 minutes
  ago.
- **Total_Pause**: the time while the sum of all Ledger rows leaves no room for one Set_Aside under the Total_Limit.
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
4. WHILE the window is 700px wide or wider, THE Site SHALL lay out every Page and the Missing_Page as look.md's laptop rules (the three columns of "The page, top to bottom", at most 1440px wide and centred).
5. WHILE the window is narrower than 700px, THE Site SHALL lay out every Page and the Missing_Page as look.md's "The phone".
6. THE Site SHALL follow look.md's "Motion" on every Page, and SHALL move nothing WHILE the visitor's system asks for `prefers-reduced-motion`.
7. THE Site SHALL follow look.md's "For everyone": each Band's accessible name with its sentence, focus shown as a 2px thread outline, links and the Paste_Box working by keyboard.
8. THE Site SHALL use for the page's own words only the words of look.md's "Words": knitters' words, Pattern_Line numbers as the left gutter shows them, size names from the Check_File's `sizes` or 1, 2, 3 when they are empty.
9. THE Site SHALL show the Frog only where look.md's "The frog" places it: on the seam of the "Your own pattern" band of the Home_Page and of each Pattern_Page, and on the seam of the Missing_Page's title band. The Results_Page and the Missing_Page have no "Your own pattern" band, and their top button links to `/#count-it`.

---

### Requirement 2: Saved checks

**User Story:** As a knitter, I want saved checks of real patterns shown with their designers' own corrections, with no model call, so that I can trust what a red line means before I try my own pattern.

#### Acceptance Criteria

1. THE Site SHALL show a Saved_Check with no call to the model: the Browser_Code SHALL count the Saved_Reading, after the Number_Check, with the Counter in the visitor's browser.
2. THE Check_View of a Saved_Check SHALL show one Band per Pattern_Line of its Words_File, in the Words_File's order, each Band holding the Reading_Lines whose Band_Line is that Pattern_Line, in the Saved_Reading's order (look.md, A band).
3. WHEN a Reading_Line has no Source, THE Browser_Code SHALL place the Reading_Line in the Band of the Band_Line of the next Reading_Line that has a Source.
4. THE Check_View SHALL show the Sizes_Line in the Band of its Band_Line as a quiet reading line: its text in dim, with no cells and no sentence (look.md, Words).
5. THE Check_View of a Saved_Check SHALL show under the title the Check_File's `by`, its `edition`, and a link to its `page` (look.md, The page, top to bottom, item 2).
6. WHERE a Note_Entry holds a `slip`, THE Check_View SHALL show under that Pattern_Line's words a correction slip with the slip's `label` and `words` as the Check_File writes them (look.md, Corrections, on saved checks).
7. WHERE a Note_Entry holds a `box`, THE Check_View SHALL show under that Pattern_Line's words a box with the box's `label` and `words` as the Check_File writes them (look.md, Corrections, on saved checks).
8. WHEN a Found_Row's Reading_Line has a Source that covers the Pattern_Line of a Note_Entry, THE Check_View SHALL end the Found_Row with that Note_Entry's chip: its `words` as the Check_File writes them, filled bad when `red` is true and outlined in dim when `red` is false.
9. THE Browser_Code SHALL take the words of every chip, slip and box from the Check_File only, and SHALL add no words to them.
10. THE Site SHALL list all four Saved_Checks under "PATTERNS WE CHECKED" on the Home_Page and on each Pattern_Page, in the order `mossbank`, `bpt`, `love-letter`, `elf-hat`, each as its `title` and under it its `by` and its `found`, linked to its Page (look.md, The page, top to bottom, item 5).
11. WHILE a Page shows a Saved_Check, THE Site SHALL show that Saved_Check's entry in "PATTERNS WE CHECKED" with no link and its name in chalk-soft (look.md, Words).
12. THE Check_View SHALL show every number as the Pattern_Words print it or as the Counter counted it, with no rounding and no estimate.
13. WHEN a Check_View is counted and no Reading_Line is red in any size, THE Check_View SHALL show the no-red headline and, in place of the found list, the no-red line of look.md's "The headline and the found list".

---

### Requirement 3: The number check

**User Story:** As a knitter, I want every stitch number in a reading checked against the pattern's own words before anything is counted, so that a model that invents a number cannot turn a good row red.

#### Acceptance Criteria

1. WHEN a reading is to be counted, a Saved_Reading or a pasted reading, THE Browser_Code SHALL run the Number_Check on each Reading_Line before the Counter counts the reading.
2. THE Number_Check SHALL accept a Stated_Number of a Reading_Line when the Stated_Number is equal to one of the Reading_Line's Own_Printed_Numbers.
3. THE Number_Check SHALL accept a Worked_Number of a Reading_Line when the Worked_Number is equal to one of the Reading_Line's Earlier_Printed_Numbers.
4. THE Number_Check SHALL accept a Reading_Line when every Stitch_Number the Reading_Line writes is accepted.
5. IF a Reading_Line writes a Stitch_Number that is not accepted, THEN THE Number_Check SHALL hand the Counter, in that Reading_Line's place, the line `Unclear:` followed by the Pattern_Words of its Source lines, with the same Source and the same `Sizes … only:` prefix when the Reading_Line has one, so that the line is grey and the Counter carries its doubt as for any line it cannot read.
6. THE Number_Check SHALL leave Exempt_Numbers unchecked.
7. THE Number_Check SHALL hand the Counter a Reading_Line it accepts with its text unchanged.
8. THE Check_View SHALL show a Replaced_Line's reading as the reader wrote it, grey, with the sentence "The reading has a number the pattern doesn't print, so this line isn't counted." (look.md, Sentences under the cells, Grey).
9. THE sentence of a Replaced_Line SHALL be built in `src/messages.ts`, with the other plain-words messages.
10. WHEN the Number_Check runs on the Saved_Reading of each of the four Saved_Checks, THE Number_Check SHALL accept every Reading_Line.
11. THE Number_Check SHALL be one module used by the Saved_Checks, the Paste_Box and the Test_Suite, and SHALL touch no platform API, as the Counter does (`tech.md`).

---

### Requirement 4: The paste box

**User Story:** As a knitter, I want to paste my own pattern and watch it counted line by line, so that I can find the row where the numbers stop adding up without anything I paste being kept.

#### Acceptance Criteria

1. WHEN the Home_Page or a Pattern_Page loads, THE Browser_Code SHALL ask `GET /api/state` for the Box_State and SHALL show it before anything is pasted: `open` as empty or ready, `day` as the paused-by-the-day's-limit state with its time from `opens` in the visitor's own time, and `paused` as the paused-with-no-time-to-start-again state.
2. THE Paste_Box SHALL show each Box_State with the button and the words of look.md's paste-box table, as the table writes them.
3. WHILE the Paste_Box holds text, THE Paste_Box SHALL show under it its count of Pattern_Lines and of characters out of 30,000, the characters counted as JavaScript's `length` counts them (look.md, The paste box).
4. WHILE the Paste_Box shows one of the two paused states, THE Paste_Box SHALL show the Frog asleep; WHILE the Paste_Box shows any other Box_State, THE Paste_Box SHALL show the Frog awake (look.md, The frog).
5. WHEN the visitor presses the count button, THE Browser_Code SHALL run the invisible Turnstile widget, which shows no box of its own, take a fresh Token, and send `POST /api/read` with `{ "pattern", "token" }`.
6. IF the Turnstile widget fails to run or gives no Token, or `POST /api/read` answers `{ "refused": "turnstile" }`, THEN THE Paste_Box SHALL show the state of look.md's table for the check that you're a person that didn't pass or didn't run.
7. IF `GET /api/state` fails, or `POST /api/read` fails before its first Reading_Line (no answer, an answer that is not one of Requirement 5's, a broken connection, or a Read_Stream that ends with `cut` or `stopped` before any Reading_Line), THEN THE Paste_Box SHALL show the state of look.md's table for Frogproof that can't be reached, with its button disabled until the Page is opened again.
8. WHEN the answer to `POST /api/read` starts its Read_Stream, THE Browser_Code SHALL show the pasted pattern's Check_View in place of the Saved_Check at the top of the Page, titled as look.md's "The paste box" titles it, with every Pattern_Line shown at once (look.md, While a pasted pattern is read), SHALL scroll to its title, and SHALL keep that Check_View as it is after the Read_Stream ends until the visitor counts again or opens a Saved_Check; an answer that is not a Read_Stream SHALL leave the Saved_Check shown and change only the Box_State.
9. WHEN a Reading_Line arrives on the Read_Stream, THE Browser_Code SHALL run the Number_Check and the Counter on every Reading_Line arrived so far and SHALL fill the Bands as look.md's "While a pasted pattern is read" says.
10. WHEN the Read_Stream ends with `complete` and at least one Reading_Line has a colour in at least one size, THE Browser_Code SHALL show the counted Check_View with its headline (look.md, The headline and the found list).
11. WHEN the Read_Stream ends with `complete` and no Reading_Line has a colour in any size, THE Paste_Box SHALL show the state of look.md's table for nothing in it reading as rows.
12. WHEN the Read_Stream ends with `cut` or `stopped` after its first Reading_Line, or the stream breaks after its first Reading_Line and before an end, THE Paste_Box SHALL show the state of look.md's table for the reading that stopped partway, its first number being the Pattern_Line of the last Band that received a Reading_Line and its second the number of Pattern_Lines of the pasted pattern.
13. WHEN `POST /api/read` answers with a state (`day` or `paused`) or with `{ "refused": "length" }`, THE Paste_Box SHALL show the Box_State of that state, as in criterion 1, or for `length` the state of look.md's table for over 30,000 characters.
14. THE Browser_Code SHALL keep a pasted pattern and its reading in the page's memory only: not in `localStorage`, `sessionStorage`, IndexedDB, cookies or the address.
15. THE Worker SHALL keep no pasted pattern and no reading: not in the Ledger, not in a log.

---

### Requirement 5: The Worker

**User Story:** As the person who pays for the model, I want one Worker that serves the site and lets a call reach the model only when the pattern's length, Turnstile and the budget all allow it, so that no request costs money it was not allowed to.

#### Acceptance Criteria

1. THE Worker SHALL serve the Built_Files from `dist/`.
2. WHEN a visitor asks for an address that is none of the Pages and none of the Built_Files, THE Worker SHALL answer with status 404 and the Missing_Page (look.md, The page that isn't there).
3. WHEN `GET /api/state` is asked during the Total_Pause or the No_Credit_Pause, THE Worker SHALL answer `{ "state": "paused" }`.
4. WHEN `GET /api/state` is asked outside both pauses while the Day_Limit leaves no room for one Set_Aside, THE Worker SHALL answer `{ "state": "day", "opens": "<ISO time of the next 00:00 UTC>" }`.
5. WHEN `GET /api/state` is asked outside both pauses while the Day_Limit leaves room for one Set_Aside, THE Worker SHALL answer `{ "state": "open" }`.
6. WHEN `POST /api/read` is asked, THE Worker SHALL run the Gate in this order: (a) the pattern has 1 to 30,000 characters, counted as JavaScript's `length` counts them; (b) Turnstile's siteverify accepts the Token with the secret `TURNSTILE_SECRET` and the visitor's address from `CF-Connecting-IP`; (c) the Ledger sets aside the call's Set_Aside.
7. IF the pattern has fewer than 1 or more than 30,000 characters, THEN THE Worker SHALL answer `{ "refused": "length" }` and SHALL ask neither Turnstile nor the Ledger nor the model.
8. IF Turnstile's siteverify refuses the Token, THEN THE Worker SHALL answer `{ "refused": "turnstile" }` and SHALL ask neither the Ledger nor the model.
9. IF the Ledger refuses the Set_Aside, THEN THE Worker SHALL answer with the state of criteria 3 and 4, `{ "state": "day", "opens": … }` or `{ "state": "paused" }`, and SHALL not call the model.
10. WHEN the Gate passes, THE Worker SHALL call the Stream_Function with the secret `ANTHROPIC_API_KEY` and SHALL answer with the Read_Stream: `{ "line": "<a Reading_Line>" }` for each line as it arrives, then one of `{ "end": "complete" }`, `{ "end": "cut" }` (the reading stopped at its token limit) or `{ "end": "stopped" }` (the stream broke).
11. IF Anthropic answers No_Credit before any Reading_Line, THEN THE Worker SHALL answer `{ "state": "paused" }`.
12. THE Worker SHALL write the key, the Token and the pattern in no answer, no log and no error message.

---

### Requirement 6: The budget ledger

**User Story:** As the person who pays for the model, I want every call's worst cost set aside before it starts and its real cost booked after, within a daily and a total limit, so that the bill can never pass the limits, even when two people press the button at once.

#### Acceptance Criteria

1. THE Ledger SHALL hold only ids, UTC days, times, costs in whole micro-dollars and the `no_credit` mark (0 or 1), in one table created by a migration in `migrations/`.
2. WHEN a call is to be made, THE Worker SHALL insert the call's Set_Aside, with `no_credit` = 0, in one SQL statement that inserts the row only IF today's sum plus the Set_Aside is at most the Day_Limit AND the sum of all rows plus the Set_Aside is at most the Total_Limit.
3. WHEN two Set_Asides are asked at once and only one fits within the limits, THE Ledger SHALL accept exactly one of them.
4. THE Worker SHALL take the day of a Ledger row as the UTC date at the time of the Set_Aside, so the Day_Limit starts again at 00:00 UTC.
5. WHEN a call ends with Usage known, THE Worker SHALL book the call's row at its Real_Cost.
6. WHEN a call ends with Usage not known (the visitor left, the stream broke), THE Worker SHALL leave the call's row booked at its Set_Aside.
7. WHEN Anthropic answers No_Credit before reading, THE Worker SHALL book the call's row at 0 and set its `no_credit` to 1.
8. WHEN the No_Credit_Pause has ended, THE Worker SHALL let the next call through the Gate to the model as for any other call.
9. WHEN a person runs `npm run ledger`, THE Ledger command SHALL print today's spend and the total spend from the live database, in micro-dollars as the Ledger holds them.

---

### Requirement 7: The reader reports usage

**User Story:** As the person who pays for the model, I want the reader to say how many tokens a reading used, so that the Ledger books what the call really cost.

#### Acceptance Criteria

1. WHEN the Stream_Function ends, THE Stream_Function SHALL return `{ complete, usage }`, where `usage` is the Usage Anthropic reported: the input tokens from `message_start` and the output tokens from the last `message_delta`.
2. IF the stream did not report the input or the output tokens, THEN THE Stream_Function SHALL return no `usage`.
3. THE Stream_Function SHALL keep every other behaviour the spec `reader` gives it: the lines it gives, its endings and its errors, with the key in no error message.
4. WHEN a person runs the Read_Command, THE Read_Command SHALL keep working as before.

---

### Requirement 8: The results page

**User Story:** As a knitter or a designer, I want to see how well Frogproof counts on patterns with known errors and on patterns with none, so that I know how far to trust a red line.

#### Acceptance Criteria

1. WHEN `npm run build` runs, THE build SHALL make the Results_Page's numbers with the Score_Code, from the frozen sets in `sets/`.
2. THE Results_Page SHALL show under its title "Every pattern we tried" the line: "Each pattern was read once, before this counter was written, and the readings were frozen. Every number here is the counter run on them."
3. THE Results_Page SHALL show the three sets as look.md's "The results page" lays them out, in this order and with these names: "Small patterns", "Garments in several sizes", "Patterns with no known error".
4. THE Results_Page SHALL show, for "Small patterns", the words: "Fifteen hats, cowls, toys and dishcloths, each with a correction its designer published. A pattern counts as found when the first red line in the piece as first published is the row its correction changed, and the corrected version has no red there."
5. THE Results_Page SHALL show, for "Garments in several sizes", the words: "Nine garments from Knitty's issues of 2003 and 2004, chosen by a rule written before any was read: every pattern of those issues whose correction changes a count in the written directions."
6. THE Results_Page SHALL show, for "Patterns with no known error", the words: "Five patterns that thousands of people have knitted. Any red line here is a false alarm."
7. THE Results_Page SHALL show, for "Small patterns" and "Garments in several sizes", the set's number of hits with "of T found", T being the set's own number of patterns, and for "Patterns with no known error" its number of patterns with a red line as "N of T with a false red", in good while N is 0 and in bad above 0.
8. THE Results_Page SHALL list every pattern of the three sets by its `title` from `expected.json`, linked to its `source`.
9. WHERE a pattern of "Small patterns" or "Garments in several sizes" is a miss, THE Results_Page SHALL show its title in bad followed by " · missed".
10. WHERE a pattern of "Patterns with no known error" has a red line, THE Results_Page SHALL show its title in bad followed by " · false red".
11. THE Results_Page SHALL leave out the fresh set's part of the title.
12. THE Results_Page SHALL show only numbers the Score_Code made, none typed in.

---

### Requirement 9: Head and meta

**User Story:** As a knitter who shares a link, I want every page to carry a title, a description, the share picture and the icon, so that a shared link shows what Frogproof is.

#### Acceptance Criteria

1. THE Site SHALL give the Home_Page, each Pattern_Page, the Results_Page and the Missing_Page the `<title>` that look.md's "Words" gives that page, a Pattern_Page's taking its Check_File's `title`.
2. THE Site SHALL give every Page and the Missing_Page a `<meta name="description">` with the one description of look.md's "Words".
3. THE Site SHALL give every Page Open Graph and X card tags whose picture is `docs/look/share.png`, at an absolute address on https://frogproof.dev.
4. THE Site SHALL give every Page `docs/look/icon.svg` as its favicon and `docs/look/touch-icon.png` (180×180, made from `icon.svg`) as its touch icon, linked as `<link rel="apple-touch-icon" href="/touch-icon.png">`.
5. THE Site SHALL load fonts only from the woff2 files of `site/fonts/`, served by the Site itself (look.md, Type), and from no font service.
6. THE Site SHALL load no script, style, font or picture from an address outside the Site, except Turnstile's script.

---

### Requirement 10: Commands and settings

**User Story:** As the person who runs the site, I want one command each to build, to run the site on my own machine and to deploy, so that I can try every change locally before I deploy it myself.

#### Acceptance Criteria

1. WHEN a person runs `npm run build`, THE build SHALL write into `dist/` the Pages, the Missing_Page, the Browser_Code bundled by esbuild, the fonts, the icon, the touch icon, the Frog's two pictures, the share picture, each Saved_Check as JSON and the Results_Page's numbers as JSON.
2. WHEN `npm run build` runs and the environment gives `TURNSTILE_SITE_KEY`, THE build SHALL write that value into the Pages as the Site_Key.
3. WHEN `npm run build` runs and the environment gives no `TURNSTILE_SITE_KEY`, THE build SHALL write the live key `0x4AAAAAAGUd6R2Jr9UgPm2-` into the Pages as the Site_Key.
4. WHEN a person runs `npm run dev`, THE command SHALL build with `TURNSTILE_SITE_KEY` set to the test site key `1x00000000000000000000AA`, and run `wrangler dev` on 127.0.0.1 with a local database and the test secret `1x0000000000000000000000000000000AA` in `.dev.vars`.
5. THE repository SHALL list `.dev.vars` in `.gitignore`.
6. WHEN a person runs `npm run deploy`, THE command SHALL build, apply the migrations to the live database and deploy the Worker.
7. THE file `wrangler.jsonc` SHALL set the Worker `frogproof`, the custom domain `frogproof.dev`, workers.dev kept on, the D1 database `frogproof` with id `ce25c82b-a6c3-4dd4-a2e7-de0d86dd6344` and binding `LEDGER`, and the built files from `dist/`.
8. THE file `package.json` SHALL name the package `frogproof` and SHALL add only `wrangler`, `esbuild` and `@cloudflare/workers-types` to its dev dependencies.
9. THE repository SHALL hold no value of `ANTHROPIC_API_KEY` or of the live `TURNSTILE_SECRET` in any file.

---

### Requirement 11: Tests

**User Story:** As the person who runs the site, I want tests wherever a mistake costs money or shows a wrong number, so that a change cannot spend past the budget or put a wrong red line on a page.

#### Acceptance Criteria

1. THE Test_Suite SHALL test the Ledger against `node:sqlite`, with the migration's own SQL and the Worker's own statements: the Day_Limit, the Total_Limit, two Set_Asides at once where only one fits, booking the Real_Cost, the Set_Aside left booked when Usage is unknown, and a No_Credit row booked at 0 with `no_credit` = 1.
2. THE Test_Suite SHALL test the state `GET /api/state` answers: `paused` during the Total_Pause, `paused` during the No_Credit_Pause, `open` once the No_Credit_Pause has ended, and `day` while the Day_Limit leaves no room.
3. THE Test_Suite SHALL test the Set_Aside on a pattern whose UTF-8 bytes outnumber its JavaScript characters, and that the 30,000 cap counts JavaScript characters.
4. THE Test_Suite SHALL test the Gate's order with a fake `fetch`: a too-long pattern, a refused Token and a refused Set_Aside each SHALL mean no call to the model.
5. THE Test_Suite SHALL test the Read_Stream's lines and each of its three endings, `complete`, `cut` and `stopped`.
6. WHEN a person runs `npm run dev`, THE person SHALL check by hand that an address that is none of the Pages and none of the Built_Files is answered with status 404 and the Missing_Page; THE Test_Suite leaves this out, because such a test would only restate `wrangler.jsonc`.
7. THE Test_Suite SHALL test the Stream_Function's Usage on a recorded stream, and its missing Usage on a stream that does not report it.
8. THE Test_Suite SHALL test the Number_Check on invented Reading_Lines: lines it accepts, lines it replaces, a Stated_Number printed only on an earlier Pattern_Line (replaced), a Worked_Number printed only on an earlier Pattern_Line (accepted), and each kind of Exempt_Number left unchecked.
9. THE Test_Suite SHALL test that the Number_Check changes no Reading_Line of the four Saved_Readings.
10. THE Test_Suite SHALL test, for each Saved_Check, that after the Number_Check and the Counter the Pattern_Lines covered by the Source of a Reading_Line red in at least one size include the line of every Note_Entry, and that every Reading_Line red in at least one size has a Source that covers the line of a Note_Entry.
11. WHEN `npm test` runs, THE Test_Suite SHALL pass with no network call and no secret.
