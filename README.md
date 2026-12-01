# Frogproof

Frogproof counts a knitting pattern's stitches row by row, in every size, and marks the first row that doesn't add up, before you knit it and have to rip it out ("frog" it).

- **Site:** https://frogproof.dev
- **How well it counts:** https://frogproof.dev/results/

Built with [Kiro](https://kiro.dev) for Kiroween 2026, category Frankenstein: a language model reads each line of a pattern into a small notation, and plain code counts every size.

## How Kiro built it

Kiro wrote the code under `src/`, `worker/`, `site/` and `test/`, through its command line (`kiro-cli`, the V3 agent), from the specs, steering and hook below. We wrote the notation, the steering and the test sets, answered Kiro's questions, and reviewed and deployed each step. What we changed by hand is listed at the end of this section.

| What | Where | What it did |
|---|---|---|
| Spec: the counter | [`.kiro/specs/counter/`](.kiro/specs/counter/) | 23 requirements, a design with 17 correctness properties, 14 tasks. Kiro read [`docs/notation.md`](docs/notation.md), asked eight questions about cases the rules left open, and built the parser, the counter, the messages, `npm run score` and `npm run check`. |
| Spec: the reader | [`.kiro/specs/reader/`](.kiro/specs/reader/) | 9 requirements, 5 tasks: the model's instructions and the streamed reading that turn a pasted pattern into notation, line by line. |
| Spec: the site | [`.kiro/specs/site/`](.kiro/specs/site/) | 11 requirements: the page, the Worker with its Turnstile gate and its budget ledger, the saved checks, the results page. |
| Steering: the craft | [`.kiro/steering/knitting.md`](.kiro/steering/knitting.md) | How knitters write things ("rep from * once" means twice, a repeat to a marker, rows worked even). A test reads this file, so the steering and the reader's instructions can't drift apart. Wordings were added after real patterns went wrong. |
| Steering: product, tech, structure | [`.kiro/steering/`](.kiro/steering/) | What Frogproof is for and won't do, the stack, where each kind of file goes. |
| Steering: the look | [`.kiro/steering/look.md`](.kiro/steering/look.md) | The page's design, with drawings in [`docs/look/`](docs/look/). It loads only for files under `site/`. |
| Hook: score on save | [`.kiro/hooks/score-on-save.json`](.kiro/hooks/score-on-save.json) | When a file of the notation or the counter is saved, Kiro scores the frozen test sets and compares the result with [`docs/score.txt`](docs/score.txt). If a pattern got worse, it fixes or undoes the change first. |
| Property tests | [`test/notation.property.test.ts`](test/notation.property.test.ts), [`test/counter.property.test.ts`](test/counter.property.test.ts), [`test/messages.test.ts`](test/messages.test.ts), [`test/read.test.ts`](test/read.test.ts) | 20 [fast-check](https://fast-check.dev) properties from the specs' correctness properties; Kiro's own record lists 17 property-test tasks, all passed. One found a real bug in the parser while Kiro wrote it. |

**Not used:** no custom agents, no MCP servers, no powers, and not the Kiro IDE or Kiro on the web. Everything ran through Kiro's command line.

**The hook at work.** On 19 November we asked Kiro to try a simpler rule for rows that run to a marker. It saved the file, the hook ran the score, one pattern lost its hit (the Double Basketweave Cowl, small set 11 of 15 instead of 12), and Kiro undid its own change. The session, as recorded: [`docs/kiro-sessions/`](docs/kiro-sessions/).

**Kiro's own record.** The specs' `tasks.meta.json` files list 141 task runs in 11 Kiro sessions, from 18 to 27 November 2026: 75 for the counter, 20 for the reader, 46 for the site.

**The first commit holds no code.** [`cfd61bd`](https://github.com/markmdev/frogproof/commit/cfd61bd) is the notation, the steering and the frozen test sets. The test sets came first, so the counter was never tuned on patterns it would be scored on.

**Done by hand.** The notation in `docs/notation.md`, the steering, the test sets and the four saved checks' data in `site/checks/`. In the last days before the deadline, our designer also changed some code directly: the page's styles and words (the layout of the top of each page and of the paste box among them), one band across an instruction that spans two lines, the reason shown under each miss on the results page (`missOf` in `src/score/score.ts`), and links from the results page to the saved checks. Each is its own commit marked with the designer's name. After the fresh set's one run, adding `sets/fresh/` and wiring `'fresh'` into `src/score/score.ts` and the results page was also done by hand.

## Run it

```sh
npm ci && npm test && npm run score
```

`npm run score` prints the score on the frozen test sets, the same numbers as the results page. The rules for a hit are in [`sets/README.md`](sets/README.md).

## How well it counts

| Set | Result |
|---|---|
| 15 small patterns, each with a correction its designer published | 12 found |
| 9 garments in several sizes from Knitty, 2003 and 2004 | 5 found |
| 15 fresh multi-size garments from Knitty (2005–2009), sealed 18 Nov, run once 1 Dec | 4 found |
| 5 patterns with no known error | 0 with a false red |

The fresh set was collected by a rule written before the counter existed, sealed, and run once, on 1 December; [`sets/FRESH.md`](sets/FRESH.md) has the seal. Of its 11 misses, 3 stayed grey because the counter couldn't follow the misprinted row, 2 turned an earlier row red first, 1 stayed red after the correction too, and in 5 nothing turned red.

## The patterns are their designers'

The test sets hold transcriptions in Frogproof's notation, not the patterns' text, and each links to its designer's own page. The excerpts shown on the site's saved checks stay their designers' work and are not covered by this repository's licence.

## Licence

The code is under the [MIT licence](LICENSE).
