# The frozen test sets

Three sets of real patterns, read once by Claude Opus 5.5 into the notation of `docs/notation.md` on 17 and 18
November 2026 and frozen, and a fourth, `fresh/`, sealed on 18 November and read and scored once on 1 December
(see [`FRESH.md`](FRESH.md)). The counter is scored on them after every change. Nothing here is ever edited.

Patterns are their designers' work. This folder holds no pattern text: each reading is a transcription in the
notation, and a line the counter does not read (`Note`, `Unclear`, `Work even`, `Chart`) keeps only its first six
words. `expected.json` gives the address of the designer's own page.

| Set | What is in it | The number |
|---|---|---|
| `small/` | 15 small patterns (hats, cowls, toys) that each have a published correction | hits, of 15 |
| `garments/` | 9 garments in several sizes from Knitty's issues of 2003 and 2004, each corrected later. Chosen by a rule written down before any of them was read: every pattern of those issues whose correction changes a count in the written directions. | hits, of 9 |
| `fresh/` | 15 garments in several sizes from Knitty's issues of 2005 to 2009, chosen by the same rule, sealed before the counter was built and run once. | hits, of 15 |
| `clean/` | 5 patterns that thousands of people have knitted, with no known error | patterns with a red line, of 5 |

## What is in a pattern's folder

- `original.txt`: the reading of the pattern as first published, with its error.
- `corrected.txt`: the reading of the pattern after the designer's correction.
- `reading.txt` (in `clean/`): the reading of the pattern as it is today.
- `expected.json`: `title`, `by`, `source`, `sizes`, and for `small/`, `garments/` and `fresh/` the `correction` in words and
  `hits`, the places where the correction shows.

Each entry of `hits` has:

- `part`: the first and last line of the piece of `original.txt` that holds the corrected place;
- `lines`: the lines of `original.txt` where a red line finds the error. For an error in a row, that row. For an
  error in a cast-on or in a number of repeats, every line from there to the first line that states a count or
  cannot be worked;
- `sizes`: the sizes the correction changes, or `"all"`;
- `corrected`: the same places in `corrected.txt`.

## How a score is counted

**A hit.** A pattern is a hit when, for at least one entry of `hits` and at least one of that entry's sizes:

1. in `original.txt`, the first red line inside `part`, in that size, is one of `lines`; and
2. in `corrected.txt`, none of the `corrected` lines is red in that size.

The first rule means an earlier false alarm in the same piece is not rescued by a later red line. The second means a
line that stays red after the correction did not find the correction.

**A false alarm.** A pattern of `clean/` counts when any line of `reading.txt` is red in any size.

These rules were written from the tests' hand-kept lists (which predate the readings) so that a program can apply
them. Applied to the script the one-day tests used, they give what those tests reported: 12 of 15, 5 of 9, 0 of 5.

`npm run score` prints, for each set, every pattern with hit or miss (or red or no red) and the four numbers.
