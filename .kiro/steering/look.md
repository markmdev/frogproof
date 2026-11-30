---
inclusion: auto
name: look
description: How Frogproof's pages look, read and move: colours, type, the seam, each line's counts and sentences, the paste box and its states, the frog, the phone layout, the results page, the missing page, the share picture and the icon. Use when building or changing anything a person sees on the site.
---

# The look: the seam

Frogproof's every page is two cloths sewn down one seam. On the left, cream paper: the pattern's own words. On the
right, dark slate: what the model read and the stitches the code counted. Gold stitches run down the join. Where a
line doesn't add up, the seam opens and shows red. The product is a model's reading stitched onto plain counting
code, and the page shows exactly that.

The pictures in `docs/look/` show every part of this file on real counter output: the Mossbank back (`gallery-*`),
a pasted three-size hat with one misprint while it is read and once it is counted (`reading-*`, `pasted-*`), the same
hat corrected (`clean-*`), a 19-size pattern (`sizes-*`), the paste box's states with the frog (`box-states.png`,
`own-phone.png`), the results page (`results.png`), the missing page (`not-found-*`), the share picture (`share.png`),
the icon (`icon.svg`), the top of every page (`top-*`) and the frog (`frog.svg`, `frog-asleep.svg`). Where this file and a picture differ, this file
holds.

## Colours

| Name | Value | Used for |
|---|---|---|
| paper | `#f2ead9` | the left cloth |
| paper-2 | `#e8dec9` | rules between lines on paper; a line's words on the phone; a correction's slip |
| ink | `#201c17` | the pattern's words, titles |
| ink-soft | `#655d50` | small labels and quiet lines on paper |
| slate | `#16232b` | the right cloth |
| slate-2 | `#20323d` | a count's cell, a found entry, rules between lines on slate |
| chalk | `#e9f1ee` | text on slate |
| chalk-soft | `#93a6ad` | the reading, small text on slate |
| dim | `#7f939c` | lines that change no count, on slate; a size that isn't worked |
| thread | `#e0a63a` | the seam's stitches, the main button, a count that settles a misprint |
| good | `#8fe3b3` | a count that adds up |
| bad | `#ff6a55` | a count that doesn't, the open seam, the numbers that disagree |
| bad-ink | `#2a0c07` | text on bad |

Red means a disagreement and nothing else. Green means a count that adds up and nothing else. Gold is only the
seam, the main button, the frog's stitches and the outline of a count that settles a misprint. Nothing else on the
page is coloured: no gradients, no shadows, no glow.

## Type

Three families, all under the SIL Open Font License, served from the site itself as woff2 files (no font service):
Newsreader for the pattern's words and the titles, Hanken Grotesk for the page's own words, DM Mono for the
reading and every count.

| What | Font | Size / line height | Weight |
|---|---|---|---|
| Title of the pattern | Newsreader | 46 / 1.0 (phone 34) | 500 |
| The pattern's words | Newsreader | 17 / 1.42 (phone 16.5) | 400 |
| The headline on slate | Hanken Grotesk | 46 / 1.0 (phone 34), letter-spacing -1.6px | 800 |
| A red line's sentence | Hanken Grotesk | 19 / 1.25 (phone 18) | 700 |
| Small labels over a part ("THE PATTERN SAYS") | Hanken Grotesk | 11.5, capitals, letter-spacing 1.2px | 700 |
| Body text, notes | Hanken Grotesk | 13 to 15 | 400 |
| The reading | DM Mono | 12.5 / 1.45 | 400 |
| A count in its cell | DM Mono | 15 (phone 14.5), tabular figures | 500 |

## The page, top to bottom

Every band of the page is the same three columns: paper 44%, the seam 22px, slate the rest, at most 1440px wide and
centred, slate beyond it. Paper's padding is 44px left and 30px right; slate's 30px left and 44px right.

1. **Top.** Paper: "Frogproof" (Hanken Grotesk 800, 21px) and beside it "Counts a knitting pattern's stitches, row
   by row, in every size" (13.5px, ink-soft). Under them, 10px down, who it is for and why, in Hanken Grotesk
   15px / 1.42, ink, at most 470px wide: "Forty rows into a sleeve and the count is off. Is it you or the pattern?
   Frogproof checks the pattern before you frog the sleeve." 6px under that, in 13px ink-soft, what the name means:
   "Frog: what knitters call ripping rows back. Rip it, rip it.", its "Frog:" in 700 and ink. Every page has this
   top (`docs/look/top-laptop.png`, `docs/look/top-phone.png`). Slate: the main button, right-aligned: "Check your own pattern", or
   "Check another pattern" once a pasted pattern is shown. It scrolls to the paste box.
2. **Title.** Paper: "THE PATTERN SAYS", the pattern's title, and one line under it: for a saved check the designer,
   "as first published, in 7 sizes" and a link "the pattern's own page" to the designer's page; for a pasted one
   "Pasted just now · 17 lines, 3 sizes". Slate: "THE COUNT SAYS", the headline, a line of counts under it in DM Mono
   ("14 add up · 2 it can't follow", the numbers in chalk, the words in chalk-soft), then the found list.
3. **Column heads,** sticky at the top of the screen while the lines scroll under them. Paper: "THE PATTERN'S OWN
   WORDS". Slate: "WHAT THE MODEL READ, AND THE STITCHES AFTER EACH LINE", and under it the sizes' names in the same
   grid as the cells below, 12px Hanken Grotesk 700 in chalk-soft; a size's name is bad when one of its lines is
   red, unless every size has one. A 2px rule under each side: ink on paper, chalk on slate.
4. **One band per line of the pattern's text,** in the pattern's order (below).
5. **Your own pattern.** The frog sits on the seam (below). Paper: "Does yours add up?" (Newsreader 30px) and the
   paste box. Slate: "Count it." (Hanken Grotesk 800, 30px), the button "Count the stitches" with "Frogproof doesn't
   keep your pattern." beside it, the box's state, and "PATTERNS WE CHECKED": each saved check as its name in bold
   and under it the designer and what was found, one line each, linked.
6. **Foot.** Paper: "Only the lines a check needs are shown. Each pattern belongs to its designer." Slate: "A model
   reads each line and changes no number. Plain code counts every size." and a link "How well it counts" to the
   results page.

## A band

A band is one instruction of the pattern's text and everything read from it. It runs from a line to the last line
its reading lines' `source` reaches: a reading line sourced `29-30` makes one band over lines 29 and 30, and sources
that overlap join one band. Reading lines in one band sit one under the other, 14px apart. On paper each of the
band's lines sits under the one before, 8px apart, with its own number in the gutter and its own correction under
it; the seam runs the band's full height. A found row names its band: "line 9", or "lines 29–30".

- **Paper:** in a 32px gutter, the pattern's line number (DM Mono 12px, ink-soft; bad and weight 500 when the band
  holds a red), then the words. A correction slip or a "nobody has corrected this" box sits under the words (below).
- **Slate:** for each reading line, its text as read (DM Mono 12.5px, chalk-soft, without its source prefix), then
  its cells, then its sentences.
- **A quiet band** is one where nothing is counted: headings, notes, "work even" lines. Its words are Hanken Grotesk
  14px in ink-soft instead of the serif, its reading is in dim, it has no cells, and its padding is 8px instead of 12px.
- 1px rules between bands: paper-2 on paper, slate-2 on slate.
- **The seam** is paper and slate meeting in the middle of its 22px, with gold stitches across it: 3px of thread
  every 16px down the band. When the band holds a red, the stitches are gone and the middle 56% of the seam's width
  is bad, the full height of the band. When every counted line in the band is grey, the stitches show at 28% opacity.

## Cells

Each reading line that counts shows one cell per size, in a grid under its reading, 6px apart. The grid's columns
are the same as the size heads' above, so a size's cells line up all the way down.

- **How many per row:** at most 10 on a laptop and 7 on a phone; when there are more sizes, they wrap into rows of
  equal length: rows = ceil(sizes / most), per row = ceil(sizes / rows). 19 sizes make 10 and 9 on a laptop, 7, 6
  and 6 on a phone.
- **One size:** one cell, 88px wide, and no size heads.
- **Every size the same** (same colour, same count, same short words), with more than one size: one bar the width
  of the grid instead of the cells: "8 in every size", "Can't follow here", "5 in every size · needs 6".

| The size's result | The cell |
|---|---|
| green, with a count | the count in good, on slate-2 |
| green, no count (the piece is bound off) | ✓ in good, on slate-2 |
| no colour, on a line that starts a piece (cast on, pick up, start with, stitch pattern over) | the count in chalk, no fill, a 1.5px slate-2 outline: the count starts here, nothing was checked |
| red | filled bad, bad-ink text: the number the rows leave large (16px), and under it the pattern's side in 10.5px Hanken Grotesk: "says 72", "works 101", "needs 6", "takes 4", "binds 6", "2 over" |
| grey | slate-2 stripes at 135° on slate, the count carried in chalk-soft, or "?" when there is none |
| not worked in this size | "–" in dim, no fill |
| a count that settles an earlier misprint (`settles`) | the green cell with a 1.5px thread outline |

The large number of a red cell: for "the rows make 82, the pattern says 72" it is 82; for a row that works 101 of
105 stitches it is 105, the stitches on the needle; for a repeat with stitches left over it is ✕.

## Sentences under the cells

Sizes with the same message share one sentence, which starts with the sizes: "Size 4X:", "Sizes S and M:", "Every
size:". With one size there is no lead.

- **Red:** Hanken Grotesk 700, 19px, chalk, the numbers in bad: "Size 4X: the rows make 82, the pattern says 72."
- **A misprint settled:** 13px chalk-soft, a 2px thread rule on its left: "Size 4X: the rows go on from 82, so the
  72 printed on line 9 looks like the misprint."
- **Grey:** 13px chalk-soft, no lead when every size shares it: "A chart: the count is carried over it, unchecked."
  A reading line with a number the pattern's words don't print is grey too, its reading shown as the model wrote it:
  "The reading has a number the pattern doesn't print, so this line isn't counted."

Every line a sentence names is the pattern's line number from the left gutter, never the reading's own numbering.

## Marks in the pattern's words

When a red count disagrees with a count the pattern prints, and the reading's stated count appears in the line's
words as written, that size's number in it is marked: a bad band 9px high under the number at 45% opacity, like a
highlighter. "24 (24, 36…)" marks both 24s when S and M are red. When a red line has no printed count to mark and a
correction on one of its band's lines changes numbers, the numbers that correction changes are marked on that line
("p4[4, 6, 6]" corrected to "p4[6, 6, 6]" marks the 4); otherwise the instruction's last line is marked whole.

## The headline and the found list

- **Counted, with reds:** "3 lines don't add up" in bad ("1 line doesn't add up").
- **Counted, no red:** "It adds up" in good. The counts line still says how many it couldn't follow. Where the found
  list would be: "Nothing to frog: no row to rip back." in Hanken Grotesk 15px, chalk-soft.
- **While the model reads:** "Reading line 10 of 17" in chalk, and the counts line ends with "so far".
- Lines are counted from the reading lines that have a colour: a line with any red size doesn't add up, a line
  with any grey and no red is one it can't follow, the rest add up.
- **The found list:** one row per reading line with a red, on slate-2, 10px corners, 10px 14px padding: "line 9" in
  DM Mono chalk-soft, then the sizes and the message in Hanken Grotesk 600 with its numbers in bad. A saved check's
  row ends with a chip: "Nobody has corrected this" filled bad, or "Corrected 7 Aug 2023" outlined in dim.
- **A found row is a link to its band** (`docs/look/jump-row.png`, `jump-laptop.png`, `jump-phone.png`). Each band's
  id is `line-` and its first line's number, and a row's address is `#line-9`. After "line 9", an arrow "↓" (Hanken
  Grotesk 700, 13px, chalk). On hover a 1.5px chalk-soft outline inside the row's corners and "line 9" in chalk.
  Following it scrolls the band to just under the sticky heads, and the band shows where you landed for as long as
  the address names it: its paper turns paper-2 with a 4px bad rule down its left edge, and its seam opens again
  once, 240ms after a 200ms wait. The browser's Back returns to the list.

## Corrections, on saved checks

Under the words of a line the designer later corrected: a slip of paper-2 with a 3px ink rule on its left, a label
"UNIVERSAL YARN CORRECTED THIS ON 7 AUGUST 2023" (10.5px capitals, ink-soft) and the corrected words in Newsreader
15px. A red no correction mentions gets instead a box with a 2px ink border, "NOBODY HAS CORRECTED THIS" and "In no
correction. Still printed in the publisher's file today. Check it with a pencil."

## Folds, on saved checks

A saved check may fold a run of lines with no red in it, so its red line is on the first or second screen: `fold` in
its `check.json`, with the first and last line and its words. BPT folds its 23 lines of cable definitions. The fold
is one band in place of the bands it holds. Paper: "Lines 1–23" (DM Mono 12px, ink-soft), " · How the four cables are
worked" (Hanken Grotesk 14px, ink), then a button "Show these 23 lines" (Hanken Grotesk 700, 13px, ink, underlined),
which shows the bands under it and becomes "Hide these 23 lines". Slate: the counts line for the folded lines alone
("32 add up · 0 it can't follow"). A run with a red line in it is never folded, and nothing folds while a pasted
pattern is read.

## While a pasted pattern is read

The pattern's words are all shown at once. Bands fill in as their reading arrives: the band being read shows
"reading…" in DM Mono thread on slate and the top 30% of its seam stitched; bands below it show their words in
ink-soft only, with no stitches and no red. A band's stitches sew down when its reading lands (below). Nothing turns red or
grey before its line is read, the size heads included.

## The paste box

A textarea on `#fbf6ea`, 1.5px ink border, 6px corners, at least 168px tall, DM Mono 14px. Its placeholder: "Paste
the written directions here, from the cast-on to the bind-off." Under it, once there is text, in ink-soft 12.5px:
"17 lines · 808 of 30,000 characters". Over 30,000 characters, the most one reading takes, the line turns ink and
the character count is marked like a red line's number: "762 lines · 41,180 of 30,000 characters", 41,180 marked.
A state shows under the button on slate-2 with 10px corners, a bold first sentence and a second
one; a state that asks the person to change something has a 3px bad rule on its left.

| State | Button | Words |
|---|---|---|
| empty | "Count the stitches", disabled | "Paste a pattern and I'll count it." / "Every stitch, in every size, from the cast-on to the bind-off." |
| ready | "Count the stitches" | none |
| over 30,000 characters | disabled | "That's a whole jumper." / "One reading takes up to 30,000 characters. Paste one piece at a time, like the back or a sleeve." |
| counting paused by the day's limit | disabled | "Zzz. Back at HH:MM." / "Counting new patterns is paused for today. The checked patterns on this page still open." HH:MM is 00:00 UTC, written by the browser in the visitor's own time. The frog is asleep. |
| counting paused with no time to start again | disabled | "Zzz. Napping for now." / "Counting new patterns is paused. The checked patterns on this page still open." The frog is asleep. |
| the check that you're a person didn't pass, or didn't run | "Count it again" | "I couldn't tell you from a robot." / "Count it again, or try another browser." |
| Frogproof can't be reached (the call fails before any line is read) | disabled until the page is opened again | "I've lost the thread." / "Frogproof can't be reached right now. The checked patterns on this page still open." |
| nothing in it reads as rows | "Count the stitches" | "Not a stitch in that." / "Paste the written directions, from the cast-on to the bind-off." |
| the reading stopped partway | "Count it again" | "I dropped a stitch at line 10 of 17." / "Nothing was kept. Count it again." |

The first sentence smiles and the second says what to do next; never the other way round, and never a joke without
the second sentence.

A disabled button is slate-2 with dim text. A pasted pattern's result replaces the saved check at the top of the
page, titled "Your pattern", and the page scrolls to its title.

## The frog

The page's one bit of mischief. `docs/look/frog.svg` is a frog sewn from the page's two cloths: its left half paper
with an ink outline, its right half slate-2 with a chalk-soft outline, gold stitches across its middle, one eye an
ink dot and the other sewn shut with a gold X. The paste box's states are its words, in the first person where they
have a speaker ("I'll count it", "I dropped a stitch").

- **Where:** on the seam of the "Your own pattern" band, 64×46, centred on the seam's middle, 26px from the band's
  top, beside "Count it.", over the stitches; on the seam of the missing page's title band; and perched on top of
  the first red seam of a check, 44×32, centred on the seam, its top 14px above the band's, as if it had just ripped
  the seam open (only the first: a check with four red lines has one frog). Nowhere else: not on the results page or
  the share picture.
- **Phone, on the red seam:** 40×29 on the sideways seam, 12px from the right, centred on the seam's height.
- **Asleep:** while counting is paused, for the day or with no time to start again, it is `frog-asleep.svg`, its dot
  eye closed.
- **Phone:** 56×40 on the sideways seam, 16px from the right, centred on the seam's height.
- It never moves, has no speech bubble and no alt text of its own (`alt=""`): the state's words carry the message.

## The page that isn't there

Any address the site doesn't have. Same top and foot, and one title band. Paper: "PAGE NOT FOUND", "This page got
frogged." as the pattern's title is set, and under it "Ripped back to nothing, the way knitters undo a mistake." in
ink-soft. Slate: "THE COUNT SAYS", "Nothing to count here" as the headline in chalk, and a quiet button (no fill,
chalk text, a 1.5px chalk-soft outline) "See a checked pattern" that opens the gallery. The frog sits on its seam.
The title band fills the window down to the foot, so both cloths and the seam run the full height; on a phone the
slate under the seam grows.

## The phone (under 700px wide)

The two cloths stack inside each band: paper on top, the seam turned sideways (stitches running down, 3px every
16px across), slate under it. Paddings 16px.

- Top: paper only. "Frogproof" and the button (ink fill, paper text, 40px tall) on one line; under them, full width,
  the tagline 12px down, then the why line and the frog line as on a laptop. Nothing in the top is hidden on a phone:
  it is the only place the first screen says what Frogproof is and who it is for.
- Title: paper over slate, headline 34px; each found row stacks its parts, the chip under the words.
- Column heads: only the slate part, with the size names; it stays sticky.
- A band's words sit on paper-2 and bands are 10px apart. A quiet band is its words alone on paper, 6px padding, no
  seam and no slate.
- While a pattern is read, a band not yet read is its words alone on paper, like a quiet band.
- The paste box's button is full width and 50px tall.

## The results page ("How well it counts")

Same top and foot. Title: paper "HOW WELL IT COUNTS", "Every pattern we tried" and a line on how they were read and
frozen; slate "ON PATTERNS IT HAD NEVER SEEN" and the fresh set's number large in good ("N of M found"), then
"Counted once, on the build we entered · F false alarms" ("1 false alarm"). N, M and F are values the fresh set's one
run prints in `npm run score`, never typed in; until that run exists, this part of the title is left out. Then one band
per set: paper, the set's name in Newsreader 24px and what is in it in two or three sentences; slate, the set's number
large in good (Hanken Grotesk 800, 44px) with "of T found" beside it, T being that set's own number of patterns ("of 15
found", "of 9 found"); the set of patterns with no known error has nothing to find, so it shows its false reds instead,
"0 of 5 with a false red", in good while it is 0, in bad above 0. Every number comes from `npm run score`. Then every pattern it found by its title, three columns. A pattern with a saved check opens that
check on Frogproof, where the designer's page is linked; every other title opens its designer's page and ends with
" ↗" in chalk-soft. Under them, after a 1px slate-2 rule, one line per miss: its title in bad followed by
" · missed", and under it, in 13px chalk-soft, why it missed, from `npm run score`: "It turned the right row red, but
the corrected pattern turned red too.", "An earlier row turned red first, before the misprinted one.", "It couldn't
follow the misprinted row, so that row stayed grey." or "No row turned red: the misprinted rows still add up as
read." A false red in the set with no known error is listed the same way. A
last band: "Check it yourself", and `npm run score` in DM Mono.

## Motion

Only what shows a change of state, all with `cubic-bezier(0.23, 1, 0.32, 1)`:

- A band's stitches sew down from top to bottom in 220ms when its reading lands.
- A band that turns red opens: the stitches fade out and the red widens from the middle in 240ms.
- Following a found row: the page scrolls to the band, and the band's seam opens again once.
- A button scales to 0.97 while pressed, 120ms.

Nothing moves on a saved check when the page opens, and nothing moves at all under `prefers-reduced-motion`.

## Words

- Knitters' words. Never "parse", "token", "output", "error code", "invalid" or "AI". "Frog" is theirs too: to rip
  knitting back.
- "Line" is a line of the pattern's text as the left gutter numbers it.
- Numbers are shown exactly as the pattern printed them or the code counted them, in DM Mono.
- The reader's first line, "Sizes: 7", is a quiet reading line in its band, with no cells.
- "PATTERNS WE CHECKED" lists every saved check on every page; the one on screen is not linked, its name in
  chalk-soft.
- Page titles: "Frogproof: does your knitting pattern add up?" at home; "<the check's title> · Frogproof" for a saved
  check; "How well it counts · Frogproof"; "This page got frogged · Frogproof". Every page's description: "Paste a
  knitting pattern. Frogproof counts its stitches row by row, in every size, and shows where the numbers stop adding
  up."
- Size names are the pattern's own ("S", "1X", "Child") when the page has them, otherwise 1, 2, 3; the heads then
  read "…AFTER EACH LINE, SIZE BY SIZE".

## The share picture and the icon

- The share picture (Open Graph and X card), 1200×630: paper 520px wide with "THE PATTERN SAYS" and the Mossbank's
  4X line in Newsreader 33px with the 72 marked, and "A cardigan pattern, as published" at its foot; a 22px seam,
  stitched above and below and open red beside the counts; slate with "THE COUNT SAYS", the line's seven cells
  (the last one red, 82 says 72), "The largest size: the rows make 82, the pattern says 72." in Hanken Grotesk 40px,
  the chip "Nobody has corrected it", and at its foot "Frogproof" and "checks a knitting pattern's stitch counts". No
  pattern or designer name on it.
- The icon is `docs/look/icon.svg`: the two cloths, the seam stitched in gold and open red in the middle. It is the
  favicon and the touch icon.

## For everyone

- Colour is never the only sign: a red cell carries its words ("says 72"), a grey one its stripes, and each band has
  an accessible name with its sentence ("Line 9. Size 4X: the rows make 82, the pattern says 72.").
- Every text meets 4.5:1 on its own background in these colours. Keyboard focus shows as a 2px thread outline 2px
  outside the element.
- The page works with no model call for saved checks; links and the paste box work by keyboard.

## Rights

Nothing on the page that the team lacks the rights to: the three fonts are under the SIL Open Font License, the
icon and the frog are ours, and a saved check shows only the lines it needs, each with a link to the designer's own
page. No stock pictures, no other icon set, no pattern photographs.
