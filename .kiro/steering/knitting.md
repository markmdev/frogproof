# Knitting: the craft's words, and how designers write the same thing

This is what the reader (the model that transcribes a pattern into the notation of `docs/notation.md`) has to know.
It was collected from the patterns in the test sets. Use it when you write or change the reader's instructions, a
test reading, or a message a knitter will see.

## What the reader is

A transcriber, not an editor. It repairs nothing. If a row as written works too many stitches, repeats the wrong
number of times, or states a count that looks wrong, it is written exactly as the pattern has it: finding such places
is the counter's job, and one the reader repairs is one the counter can no longer find. The reader never works out
what a number should be, never does arithmetic, and never adds a count the pattern does not state. Every number in a
reading is a number the pattern prints.

## Abbreviations

| The pattern says | Notation | Stitches in → out |
|---|---|---|
| k, K, knit; p, P, purl; "k1 tbl", "knit through the back loop" | `k1`, `p1` | 1 → 1 |
| sl, slip, "sl1 wyif", "slip 1 purlwise" | `sl1` | 1 → 1 |
| k2tog, "knit 2 together"; p2tog; ssk; ssp; skp, skpo, "sl1 k1 psso" | `k2tog`, `p2tog`, `ssk`, `ssp`, `ssk` | 2 → 1 |
| k3tog, p3tog, sssk | `k3tog`, `p3tog`, `sssk` | 3 → 1 |
| sk2p, s2kp, cdd, "sl1 k2tog psso", "sl2 k1 p2sso" (any 3 into 1) | `sk2p` | 3 → 1 |
| yo, yfwd, yrn, yon, "yarn over" | `yo` | 0 → 1 |
| m1, M1L, M1R, m1p, "make one" | `m1` | 0 → 1 |
| kfb, "k1f&b", "inc in next st"; pfb | `kfb`, `pfb` | 1 → 2 |
| C4F, C6B, "2/2 LC" (a cable crossing of N stitches in all) | `c4f`, `c6b` | N → N |
| "dec 1", "decrease" with no stitch named | `dec` | 2 → 1 |
| "inc 1", "increase" with no stitch named | `m1` | 0 → 1 |
| BO, "bind off", "cast off" N stitches inside a row | `boN` | N → 0 |
| CO, "cast on" N stitches inside a row | `coN` | 0 → N |
| N stitches put on a holder, a spare needle or waste yarn inside a row | `holdN` | N → 0 |
| pm, sm, "place marker", "slip marker", turn, yarn moved without a stitch | left out | |

A stitch that turns one stitch into one stitch, however it is worked, is `k1`, `p1` or `sl1`.

## The same thing, written many ways

**Sizes.** "80 [88, 96]", "80 (88, 96)", "80-88-96", "80/88/96" are all `80 (88, 96)`. The first size is outside the
brackets. A size with no number ("-", "–", "x") keeps `-`. Each number keeps its place, a wrong-looking one too.

- A row that only some sizes work carries `Sizes 1-4 only:` in front of it. It is never written once for every size
  with `-` for the sizes that skip it: the stitches the row gives without a size, such as a `p4` that all its sizes
  work, would then be worked in the sizes that have no stitches there. A `-` stands only where the pattern prints
  one, inside a row that those sizes do work.

**Repeats.** These all mean the group is worked until the row ends: "*k2, p2; rep from * to end", "*K2, P2* repeat
between *s across row", "(k2, p2) around", "[k2, p2] to end of rnd". Notation: `(k2, p2) to end`.
- "rep from * to last 3 sts" is `(…) to last 3 sts`.
- "rep from * 5 times", "[k2, p2] 5 times", "(k2, p2) x5" are `(k2, p2) x5`.
- "rep from * twice more" is three times in all: `x3`. "Rep from * 2 times" after the stitches were already written
  once is ambiguous: write the number the pattern prints, `x2`. Never pick the one that makes the row fit.
- "rep from * once", "rep from * to ** once", "repeat from * once more", after the group was written once, is twice
  in all: `x2`. A repeat that added nothing would not be written, so `x1` is never right here.
- "*p2tog, p1, k2; rep from *, end p2tog, p1, k1", "rep from * to last 4 sts, p2tog, p1, k1", "... ending k3" are a
  repeat that stops when only the ending's stitches are left: `(p2tog, p1, k2) to last 4 sts, p2tog, p1, k1`. When
  the pattern gives no number, it is the number of stitches the ending works over, counted from the ending as
  written (here 2 + 1 + 1). It is not `Unclear:`.
- "k to end", "knit across", "knit all sts", "work in pattern as established to end" are `k to end`.
- "k to last 3 sts", "knit until 3 sts remain", "k to 3 sts before end" are `k to last 3 sts`.
- "k to m", "knit to marker", "work to next marker" are `k to marker`; "k to 3 sts before m" is
  `k to 3 sts before marker`.

- A repeat the knitter may stop anywhere has no count: "rep rows 1-12 ten times, or until the edging fits",
  "work 15 repeats or to desired length", "repeat until the band reaches the neck". It is `Work even:` and the
  pattern's words, never `Repeat the last N lines M more times`: the number is a suggestion, and a count made from
  it would mark a good pattern wrong.

**Rows.** "Row 5 (RS):", "Rnd 5:", "5th row:" are `Row 5:` or `Round 5:`. "Rows 4-7:", "Rows 4 to 7:", "Rows 4
through 7:" are `Rows 4-7:`. A row with no number ("Next row:", "Dec row:", "Set-up row (WS):") is `Next row:`.
- "K 4 rows", "knit 4 rounds" are a `Work even:` line, or `Next row x4: k to end`.
- "Dec 1 st each end of every 4th row 6 times" is `Next row x6: dec, k to last 2 sts, dec`.
- A schedule of shaping at one edge, "Dec 1 st at beg of next row, then every foll 2nd row 3 times, then every foll
  4th row 4 (4, 4, 2, 2) times", is one shaping line for each part, with the times the pattern prints:
  `Next row: dec, k to end`, `Next row x3: dec, k to end`, `Next row x4 (4, 4, 2, 2): dec, k to end`. The plain rows
  between them leave the count alone and are not written. A count stated after the schedule goes on its last line.
  It is not `Unclear:`; only two edges shaped on different schedules "at the same time" are.
- "BO 3 sts at beg of next 2 rows" is `Next row x2: bo3, k to end`.
- "Inc 12 sts evenly across next row" is `Next row: (m1) x12, k to end`.
- "Repeat rows 1-2", "Rep Rows 1 and 2 twice more" name rows: `Rows 3-6: repeat rows 1-2`.
- "Repeat these 2 rows 5 times more", "rep last 2 rows 5 more times", "repeat the decrease row every 4th row 5 times
  more" count back over the reading's own lines: `Repeat the last 2 lines 5 more times`.

**Stated counts.** "(24 sts)", "– 24 sts", "24 sts rem", "24 sts remain", "you should have 24 sts", "[24]" after a
row are `(24 sts)` at the end of that row's line. A count on its own, away from a row ("There should now be 200
sts") is `Count: 200 sts`. "11 sts rem each side", "11 sts for each shoulder" after a row that divided the work is
`Count: 11 sts each side`. Counts given per piece beside a total already written ("65 sts each for Front and Back;
47 sts for each Sleeve") are a `Note:`.

**Pieces.** "CO 80 sts", "Cast on 80", "Using the long-tail method, cast on 80 stitches" are `Cast on 80 stitches`.
"Pick up and knit 80 sts" is `Pick up 80 stitches`. Going on from held stitches, or joining pieces on one needle, is
`Start with N stitches` or `Start with A + B + C stitches`; `Start with unknown stitches` when the pattern never says
how many.
- Rows printed apart from where they are worked: "Work the 10-round basketweave pattern (below) 4 times", with the
  ten rounds printed after the finishing. Write the rounds where the pattern works them, in the body, and then
  `Repeat the last N lines 3 more times`. Do not write them a second time where the pattern prints them, and never
  after a `Start with unknown stitches`: they are rows of this piece, and the count they are worked over is the
  piece's count. A stitch pattern the body only names for rows that leave the count alone ("work in moss stitch for
  5 inches") stays a `Work even:` line, with its rows under `Stitch pattern over ...`.
- A second way to make the same part ("Long sleeves" after "Short sleeves", "For a cropped body") starts again from
  where the first way started, not from where the first way ended: `Start with` and the count the pattern gave at
  that point, such as the stitches picked up for the sleeve, or `Start with unknown stitches` when it gave none.
- The count of `Start with` is a number the pattern states for the needle at that point ("58 sts remain for the
  front", "you now have 29 + 22 + 29 sts"). It is never a sum made from the stitches a row works. After a row that
  binds off, turns part-way or leaves stitches on another needle ("BO 6, p1, k40, p2, turn; leave the rest on a
  spare needle"), the row is `Unclear:` and the pattern's words, and what follows is `Start with unknown stitches`
  unless the pattern states the count. A count nobody stated is not checked; a guessed one marks good rows wrong.
- `Stitch pattern over ...` and its rows go where the pattern prints them, before the cast-on or after the
  finishing. They never go between two lines of a piece: a stitch pattern starts a piece of its own, and the lines
  after it would lose the body's count.

**What the notation cannot say** is written as it is, never guessed and never left out:
- `Chart:` and the pattern's words, for rows worked from a chart that the pattern does not write out;
- `Unclear:` and the pattern's words, for short rows ("wrap and turn"), shaping at two edges on different schedules
  "at the same time", both sides of a neck worked at once, a count given only per needle;
- `Work even:` and the pattern's words, for rows that leave the count alone ("work in rib for 5 inches", "work 11
  rows in pattern as set", "continue until piece measures 12 inches").

Materials, gauge, measurements, schematics, assembly and finishing are left out.

## Words in messages

Say "stitches", "row", "round", "the pattern says", "the rows make". Do not say "token", "parse", "node", "state" or
"notation" to a knitter.
