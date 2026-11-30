# Product

Paste a knitting pattern and it counts the stitches row by row, in every size, and shows the row where the numbers
stop adding up.

## Who it is for

- A knitter who paid for a pattern, is 40 rows into a sleeve, and wants to know whether the pattern or the knitting
  is wrong before ripping anything out.
- A designer before a pattern goes on sale: a count error found by a buyer means an errata page and refunds.

## How it works

- **A model reads, code counts.** A language model transcribes each line of the pattern into the plain notation of
  `docs/notation.md` and is told never to repair anything. Plain code counts every size from that notation. No model
  ever does the arithmetic.
- **Three colours.** Green: the count adds up. Red: it does not, with both numbers ("the rows make 82, the pattern
  says 72"). Grey: the counter cannot follow here (a chart, stitches on a holder) and says so.
- **One error, one red line.** After a printed count disagrees, the counter carries its own count and the printed one
  until a later line shows which was the misprint.
- **The reading is shown beside the pattern's words,** because a wrong reading is the only way a good row turns red.

## Rules that hold everywhere

- The counter never guesses and never repairs. When it cannot follow, the line is grey with the reason.
- A false red is worse than a grey. A pattern with no error must come out with no red line.
- Every number shown to a person is a number the pattern printed or a count the code made. No rounding, no estimates.
- Patterns are their designers' copyrighted work. No whole pattern is added to this repository. `sets/` holds
  transcriptions in the notation, each with the address of the designer's own page. A saved check in `site/checks/`
  holds only the lines of one piece that its check needs, with the address of the designer's own page.
- A pattern pasted on the live page is never kept: not in the database, not in a log.
- Messages are for knitters: plain words, no jargon from the code ("the row works 16 stitches, and there are 15").
