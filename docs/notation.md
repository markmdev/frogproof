# The notation, and how it is counted

A knitting pattern is prose. A language model transcribes it, line by line, into the plain notation on this page, and
is told to repair nothing. The counter is plain code. It reads only this notation, counts the stitches of every size,
and gives each line one of three colours:

- **green**: the count adds up;
- **red**: it does not, with both numbers ("the rows make 82, the pattern says 72");
- **grey**: the counter cannot follow here, and says why. It never guesses.

This page is the contract between the reader (the model) and the counter (the code). The frozen test sets in `sets/`
are written in it.

## 1. A reading

A reading is text, one instruction per line, in the pattern's own order. Blank lines mean nothing at all: they are
dropped before anything else and reset nothing. Line numbers in results are the reading's own lines, counted from 1
with blank lines left out.

Every line has three parts, the first two optional:

```
[source] [only] instruction
```

- **source**: `12| ` or `12-14| `. The line or lines of the pattern's text this instruction was read from. The counter
  keeps it with the result, so the page can show the reading beside the pattern's words. The numbers are the pattern
  text's own line numbers as the reader was given them; the counter carries them and never works with them. A reading
  without sources is valid (the frozen sets have none).
- **only**: `Sizes 3-5 only: `. The instruction is worked in these sizes and skipped in the others. Sizes count from 1.
  The list takes numbers and ranges joined by commas or "and": `Size 2 only:`, `Sizes 1 and 3 only:`,
  `Sizes 1-4, 9 only:`. In a size outside the list the line has no colour and changes nothing. A number above the number of sizes names no
  size.

Keywords are matched without regard to case. Spaces around punctuation do not matter.

## 2. Numbers and sizes

The first line of a reading is `Sizes: N`. A reading without it has one size. Every other kind of line may come in
any order after it. A `Sizes:` line anywhere else is not a line of the notation.

Wherever the notation takes a number it also takes one number per size: `80 (88, 96)`. The first size is outside the
brackets. For size *i* the counter uses the *i*-th number. A number written alone is the same in every size.

- A `-` in place of a number means this size has no number there. As a stitch count or a repeat count it is 0. As a
  stated count it means "nothing stated". As a row's number of times it is 0: the row does nothing in this size. A count stated on a row worked 0 times is
  still compared when this size has a number there; without one the line has no colour.
- A list whose length is not the number of sizes cannot be read. Wherever it stands on the line (a stitch, a repeat,
  a stated count), the whole line is grey in every size the line is for ("3 numbers for 5 sizes"), and it is treated as an unreadable
  line.
- After a size's numbers are put in, `k0`, `p0`, `bo0`, `co0`, `hold0` and a group worked 0 times do nothing, and
  "to last 0 sts" is "to end".

**Each size counts on its own.** Checking size *i* of a reading gives exactly what checking a one-size reading gives,
where that reading is the same text with every list replaced by its *i*-th number and the lines not for size *i*
taken out.

## 3. Kinds of line

| Line | Meaning for the count |
|---|---|
| `Sizes: N` | Number of sizes. First line only. No colour. |
| `Note: words` | A heading or a remark. No colour, changes nothing. |
| `Cast on N stitches` | A new piece starts with N stitches. |
| `Pick up N stitches` | A new piece starts with N stitches. |
| `Start with N stitches`, `Start with A + B + C stitches`, `Start with unknown stitches` | A new piece starts with N, with the sum, or with a count that is not known. `Pick up` takes the same three forms. |
| `Stitch pattern over N stitches`, `Stitch pattern over a multiple of N stitches`, `Stitch pattern over a multiple of N + M stitches` | A new piece that starts with one repeat: N stitches for the first two forms, N + M for the third. It is a stitch pattern from the pattern's stitch guide, and its rows are checked over that one repeat. |
| `Row 5: body`, `Round 5: body` | One row. |
| `Rows 4-7: body`, `Rounds 4-7: body` | The same row worked once for each number. |
| `Next row: body`, `Next round: body` | One row with no number. |
| `Next row x6: body`, `Next round x6: body` | The same row worked 6 times. |
| `Repeat the last 2 lines 5 more times` | The 2 lines above are worked again, 5 times over. |
| `Work even: words` | Rows that leave the count as it is. No colour. |
| `Count: N sts` | The pattern states the count here. |
| `Count: N sts each side` | The pattern states the count of each of two equal halves, after a row that divided the work. |
| `Set aside N stitches` | N stitches leave the needle (a holder, waste yarn, a bind-off outside a row). |
| `Bind off the remaining N stitches` | The piece ends, and the pattern says N stitches are left. |
| `Chart: words` | Rows worked from a chart that the pattern does not write out. |
| `Unclear: words` | Something the notation cannot say. |

A row, a `Repeat the last` line and a `Start with` or `Pick up` line may end with a stated count: `(24 sts)`. It is
the count the pattern prints after that instruction. `(24 (26, 28) sts)` gives one per size.

Any other line is not a line of the notation: it is grey, the count after it is not known, and doubt is set (a line
that could not be read). The same holds for a line with a list of the wrong length. If that line is a `Cast on`,
`Pick up`, `Start with` or `Stitch pattern over`, it still starts a new piece, with a count that is not known.

## 4. A row's body

A body is a list of elements separated by commas.

| Element | Takes from the left needle | Leaves on the right needle |
|---|---|---|
| `kN`, `pN` (`k`, `p` alone are 1) | N | N |
| `slN` (`sl` alone is 1) | N | N |
| `cNf`, `cNb` (a cable over N stitches) | N | N |
| `k2tog`, `p2tog`, `ssk`, `ssp`, `dec` | 2 | 1 |
| `k3tog`, `p3tog`, `sk2p`, `sssk` | 3 | 1 |
| `yo`, `m1`, `m1l`, `m1r`, `m1p` | 0 | 1 |
| `kfb`, `pfb` | 1 | 2 |
| `boN` (bound off inside the row) | N | 0 |
| `holdN` (moved to a holder inside the row) | N | 0 |
| `coN` (cast on inside the row) | 0 | N |

Besides these, a body takes:

- **A group**: `(k2, p2) x3`, worked 3 times. Groups nest. `x3 (4, 5)` gives one number per size.
- **A stretch**, which works as many stitches as it finds:
  - `k to end`, `p to end`: every stitch that is left;
  - `k to last 3 sts`, `p to last st`: every stitch but the last 3 (or 1);
  - `k to marker`, `k to 3 sts before marker`: up to a marker, or to 3 stitches before it. `center st` and
    `center stitch` are read as a marker;
  - a group that stretches: `(k2, p2) to end`, `(k2, p2) to last 3 sts`, `(k2, p2) to marker`,
    `(k2, p4) to 1 st before marker`.
- **A row worked again**: the whole body is `repeat row 2`, `repeat rows 1-2`, `repeat round 4` or
  `repeat rounds 4-6`.

An element that is none of these makes the row unreadable: grey, never red.

### How a row is worked

A row is worked on the count before it, called *have*. *Fixed* means: no stretch anywhere inside. A fixed list takes
the sum of what its elements take and leaves the sum of what they leave; a group worked N times counts N times.

1. **A row with no stretch at its top level.** If a group inside it holds a stretch, see rule 3. Otherwise the row
   must take exactly *have* stitches. If not, it is wrong: "the row works 16 stitches, and there are 15". The count
   after it is what it leaves.
2. **A row with a stretch at its top level.** Take the first one. Everything before it must be fixed, or the row is
   unreadable. Call *keep* the stitches the stretch leaves unworked (3 for "to last 3 sts", 0 for "to end") and
   *room* = *have* − what comes before takes − *keep*.
   - A stretch to a marker is first read as if the marker were the end of the row: *keep* is 0 for "to marker" and
     3 for "to 3 sts before marker". It stays so when what comes after it is fixed and takes exactly *keep*
     stitches; the row is then worked like any other, and can be wrong. In every other case the marker is not at
     the end of the row: the row is unreadable by this rule, and rule 3 takes it up.
   - What comes after the stretch is worked on the *keep* stitches. If it is fixed it must take exactly *keep*, or
     the row is wrong: "the row stops 3 stitches before the end and then works 4". If it holds another stretch, and
     *keep* is more than 0, the rest of the row is worked on *keep* stitches by these same rules. If it holds another
     stretch and *keep* is 0, the row is unreadable.
   - If the stretch is the last element and *keep* is more than 0, the row stops short on purpose and those stitches
     stay as they are.
   - If *room* is less than 0 the row is wrong: "the row needs at least 6 stitches, and there are 5".
   - A plain stretch (`k to …`) works *room* stitches and leaves *room*.
   - A group that stretches is worked *room* ÷ (what one round of it takes) times. Its inside must be fixed and take at
     least one stitch, or the row is unreadable. If *room* does not divide, the row is wrong: "the repeat works 6
     stitches at a time, and 39 are left for it".
   - The count after the row is: what comes before leaves + what the stretch leaves + what comes after leaves.
3. **Markers, and stitches put on hold.** Where a marker sits cannot be known from the count. When rule 1 or 2 calls a
   row unreadable and the row stretches to a marker anywhere inside, or calls it wrong and the row has a `hold`
   anywhere inside, only the row's increases and decreases are counted: the count after it is *have* plus, for every
   element, what it leaves minus what it takes (a group worked N times counts N times; a plain stretch counts 0). If
   a group that stretches changes the count each time round, the number of rounds is not known and the row is
   unreadable. If the row takes away more stitches than *have*, it is wrong: "the row takes away 12 stitches, and
   there are 10". A row counted this way is a worked row like any other: green, unless a later rule says otherwise.

For a fixed row that takes exactly *have*, and for a fixed row followed by `k to end`, the count changes by exactly
the sum, over its elements, of what each leaves minus what it takes.

### Rows by number

- `Rows 4-7: body` works the body once per number, in order. `Next row x6: body` works it 6 times. Each time is
  worked on what the time before left, by the rules of 6 and 7; the line is red if any time is wrong. A count stated
  on the line is compared once, after the last time.
- A numbered row is remembered by its number until the next piece starts. A row that is itself a row worked again
  is remembered as what it worked: each of its numbers remembers the row worked for that number, and a line with
  fewer numbers than named rows remembers the rest under its last number. `Row 6: repeat row 2` works row 2's body
  again. `Rows 3-6: repeat rows 1-2` works rows 1, 2, 1, 2. The named rows are worked in order, starting again from
  the first, as many times as the line has numbers, and at least once each: `Next row: repeat rows 1-2` works rows 1
  and 2, and `Next row x3: repeat rows 1-2` works rows 1, 2, 1. If a named row was never read, the line is unreadable.
- `Repeat the last 2 lines 5 more times` works the bodies of the 2 lines above it again, in order, 5 times over. Each
  of those lines is worked as many times as it was itself (a `Next row x2` line twice). The lines it may reach back
  over are rows, `Work even` lines (which do nothing) and rows worked 0 times in this size (which do nothing).
  `Note` and `Count` lines, and lines outside their `only` list, are not counted among the N lines and do not stop
  it. If it reaches a line of any other kind, a row whose body could not be read, or the start of the piece, it is
  unreadable.
  A row that was red or grey for another reason can be worked again. Counts stated on
  the lines it works again are not compared again. Only its own stated count is compared, once, after the last time.

## 5. What the counter keeps for each size

Within one piece, and separately for every size:

- **the count**: a number, or *not known*;
- **the other count**: after the pattern's printed count disagreed with the rows, the printed number, carried beside
  the counter's own (see 7);
- **doubt**: set when something came before that the counter could not check, with what it was: a chart, a divided
  row, or a line that could not be read. While doubt is set, nothing is called wrong. The counter keeps two doubts
  side by side: one from a chart or a divided row (the later of the two names it), which lasts until a count is
  stated, and one from a line that could not be read, which lasts until a count is stated or a row is worked. A
  message names the first of these when it is set, else the second.

A new piece (`Cast on`, `Pick up`, `Start with`, `Stitch pattern over`) sets the count, forgets the other count,
clears doubt, forgets the numbered rows and ends the reach of `Repeat the last`.

## 6. What each line does

**Row lines.** Worked as in 4, each time on the count the time before left.
- *The count before is not known.* A fixed row says how many stitches it needs: the count before it becomes what it
  takes, and it is worked. A row with a stretch is grey ("the count before this row is not known"); the count after
  it is its stated count if it has one, else not known.
- *The row is wrong.* Red, with the two numbers of the rule that failed. The count after it is its stated count if it
  has one, else not known. The other count is forgotten.
- *The row is unreadable.* Grey, with what could not be read. The count after it is its stated count if it has one,
  else not known. Doubt is set, and it stays set although a count was stated: that count was not checked.
- *The row is worked.* The count after it is what it makes. If the line states a count, see 7. If not, the line is
  green. Doubt that a line that could not be read set is cleared. Doubt from a chart or a divided row stays until a
  count is stated.
- *The row divides the work.* A row that has a `bo` or a `hold` among its top-level elements, between other elements
  (not as its first or last element, and not inside a group) leaves two groups of stitches on the needle. After it, doubt is set, whether or not it states a count.

**`Repeat the last N lines M more times`.** Works those lines again as in 4, with the same four outcomes as a row. If
the count before it is not known it is grey. After it, it cannot itself be reached by a later `Repeat the last`.

**`Count: N sts`.** A stated count: see 7. A size whose number is `-` or 0 has nothing stated there.

**`Count: N sts each side`.** A stated count of 2 × N, by the same rule. The message gives the half and the whole
("it says 11 each side, 22 in all, and the rows make 24").

**`Set aside N stitches`.** The count goes down by N and the line is green. If N is more than the count: red ("it sets
aside 12 stitches, and there are 10"), and the count is not known after it. If the count is not known, no colour.

**`Bind off the remaining N stitches`.** If N is the count: green. If not: red ("it binds off 7 stitches, and the rows
before leave 9"). After it the count is not known. If the count was not known, no colour.

**`Work even`.** No colour. The count stays.

**`Chart`.** Grey ("a chart: the count is carried over it, unchecked"). The count stays. Doubt is set.

**`Unclear`.** Grey ("this part could not be read as rows to count"). The count is not known. Doubt is set.

**While doubt is set,** a row that would be red, a `Set aside` or `Bind off the remaining` that would be red, and a
stated count that disagrees are grey instead, and their message ends with what came before ("…, but a chart came
before", "…, but a divided row came before", "…, but a line that could not be read came before"). What happens to
the count is the same as for red.

## 7. A stated count

The pattern prints a count, *says*. The rows make a count, *made*.

- *made* is not known: the count becomes *says*. No colour on a `Count`, `Start with` or `Pick up` line; a row line
  is grey as in 6. Doubt is cleared, except after an unreadable row (6).
- *says* = *made*: green. Doubt is cleared.
- *says* ≠ *made*, doubt set: grey, with both numbers. The count becomes *says*. Doubt is cleared.
- *says* ≠ *made*, no doubt: **red, with both numbers** ("the rows make 82, the pattern says 72"). The counter cannot
  tell which is the misprint, so it carries both: the count stays *made*, its own, and *says* becomes the other
  count.

**Carrying two counts.** While there is an other count, every line is worked on both.

- A row, a `Set aside` or a `Bind off the remaining` that fits one of the two and is wrong on the other settles it:
  the one that fits is the count, the other is forgotten, and the line is green.
- A row that fits both moves both on.
- A row that is wrong on both is red by the counter's own count, as in 6.
- A stated count that equals one of the two settles it in the same way, and the line is green.
- A line whose row settles it and whose stated count then disagrees with the count that is left is red, and still
  says what it settled.
- A stated count that equals neither is red, by the counter's own count: its own count stays, and the newly printed
  number replaces the other count.
- A line that turns grey, for any reason, forgets the other count.

A line that settles it says how, with the line of the red it settles: either "the rows go on from 82, so the 72
printed on line 7 looks like the misprint", or "the rows go on from the 72 printed on line 7, so a row before line 7
works differently from what is written". This is what keeps one error to one red line: the next lines are not red
again whichever of the two numbers was the wrong one.

## 8. The result

For a reading, the counter returns the number of sizes and, for each line of the reading: its line number, its
source lines if it has them, its text, its kind, and for every size:

- the colour: `green`, `red`, `grey`, or none;
- the count after the line, when it is known;
- for red and grey: a code for the reason and the numbers that go into it, and the message in plain words built from
  them;
- for a line that settles two carried counts: which was kept and the line of the red it settles;
- `not worked in this size`, where that is so.

The messages on this page are the ones the page shows. They are built in one place from the code and the numbers.

## 9. A worked example

The back of a cardigan in seven sizes, as first published. Lines 5 to 8 shape the raglan, and line 9 starts the neck:

```
Sizes: 7
Cast on 66 (72, 80, 86, 92, 98, 106) stitches
Next row: k1, k2tog, k to last 3 sts, ssk, k1 (64 (70, 78, 84, 90, 96, 104) sts)
Repeat the last 1 lines 4 more times (56 (62, 70, 76, 82, 88, 96) sts)
Next row x2: bo3 (4, 4, 5, 5, 6, 6), k to end (50 (54, 62, 66, 72, 76, 84) sts)
Next row: k1, k2tog, k to last 3 sts, ssk, k1 (48 (52, 60, 64, 70, 74, 82) sts)
Repeat the last 1 lines 5 (5, 3, 3, 2, 2, 0) more times (38 (42, 54, 58, 66, 70, 72) sts)
Next row x2 (4, 9, 11, 15, 16, 22): k1, k2tog, k to last 3 sts, ssk, k1 (24 (24, 36, 36, 36, 38, 38) sts)
Row 1: k1, k2tog, k to marker, bo10 (10, 12, 12, 12, 14, 14), k to last 3 sts, ssk, k1
Count: 11 sts each side
Set aside 11 stitches
Row 3: k1, k2tog, k to last 3 sts, ssk, k1 (9 sts)
Row 5: k to last 3 sts, ssk, k1 (8 sts)
Row 7: k1, k2tog, k to last 3 sts, ssk, k1 (6 sts)
Row 9: k to last 3 sts, ssk, k1 (5 sts)
Row 11: k1, k2tog, k to last 3 sts, ssk, k1 (3 sts)
```

- Lines 3 to 6 are green in every size.
- Line 7, size 7: the row is repeated 0 more times, so the rows still make 82, and the pattern says 72. **Red.** The
  counter carries 82 and 72. Sizes 1 to 6 are green.
- Line 8, size 7: 22 rows take 82 to 38, and 72 to 28. The pattern says 38. Green, and it settles line 7: the rows go
  on from 82, so the 72 looks like the misprint.
- Line 8, sizes 1 and 2: the rows make 34, the pattern says 24. **Red.** The counter carries 34 and 24. Sizes 3 to 6
  are green.
- Line 9 stretches to a marker and binds off in its middle: only its changes are counted (−1, −10, −1). Size 1 goes
  on with 22 and 12. The row divides the work, so doubt is set.
- Line 10 says 11 each side, 22 in all. In size 1 that equals the counter's own 22: green, and it settles line 8 (the
  24 looks like the misprint, which is what the publisher's correction says). Doubt is cleared.
- Line 11 leaves 11. Lines 12 to 15 are green: 9, 8, 6, 5.
- Line 16 needs at least 6 stitches and there are 5. **Red in every size.** The publisher corrected this row too.
