import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { instructions } from '../src/reader/instructions.ts';
import { parseReading } from '../src/notation/parse.ts';
import type { Element } from '../src/notation/types.ts';

// knitting.md breaks some quoted wordings across lines, so both sides are compared with whitespace collapsed.
const collapse = (text: string): string => text.replace(/\s+/g, ' ').trim();
const flat = collapse(instructions);
const missing = (wanted: string[]): string[] => wanted.filter((w) => !flat.includes(collapse(w)));

const knitting = readFileSync(fileURLToPath(new URL('../.kiro/steering/knitting.md', import.meta.url)), 'utf8');
const section = (from: string, to: string): string => {
  const start = knitting.indexOf(from);
  const end = knitting.indexOf(to, start);
  assert.ok(start >= 0 && end > start, `knitting.md has no section from ${from} to ${to}`);
  return knitting.slice(start, end);
};
const backticked = (text: string): string[] => [...text.matchAll(/`([^`]+)`/g)].map((m) => m[1]!);
const quoted = (text: string): string[] => [...text.matchAll(/"([^"]+)"/g)].map((m) => m[1]!);

test('the instructions are one non-empty string', () => {
  assert.equal(typeof instructions, 'string');
  assert.ok(instructions.trim().length > 0);
});

test('the instructions name every kind of line, the stated count, the prefixes and the per-size number', () => {
  assert.deepEqual(missing([
    'Sizes: N', 'Note:', 'Cast on N stitches', 'Pick up N stitches', 'Start with N stitches',
    'Start with A + B + C stitches', 'Start with unknown stitches', 'Stitch pattern over N stitches',
    'Stitch pattern over a multiple of N stitches', 'Stitch pattern over a multiple of N + M stitches', 'Row N:',
    'Rows N-M:', 'Round N:', 'Rounds N-M:', 'Next row:', 'Next round:', 'Next row xN:', 'Next round xN:',
    'Repeat the last N lines M more times', 'Work even:', 'Count: N sts', 'Count: N sts each side',
    'Set aside N stitches', 'Bind off the remaining N stitches', 'Chart:', 'Unclear:',
    '`(N sts)`', '`(A (B, C) sts)`', '`(24 (26, 28) sts)`',
    '`N| `', '`N-M| `', '`Size N only:`', '`Sizes N-M only:`', 'joined by commas or "and"',
    '`A (B, C)`', '`80 (88, 96)`', 'A `-` in place of a number means that this size has no number there',
  ]), []);
});

test('the instructions name every element, group, stretch and row worked again', () => {
  assert.deepEqual(missing([
    '`kN`', '`pN`', '`slN`', '`cNf`', '`cNb`', '`k2tog`', '`p2tog`', '`ssk`', '`ssp`', '`dec`', '`k3tog`', '`p3tog`',
    '`sk2p`', '`sssk`', '`yo`', '`m1`', '`m1l`', '`m1r`', '`m1p`', '`kfb`', '`pfb`', '`boN`', '`holdN`', '`coN`',
    '`(k2, p2) x3`', '`k to end`', '`k to last N sts`', '`k to marker`', '`k to N sts before marker`',
    'a group that stretches', '`(k2, p2) to end`',
    '`repeat row N`', '`repeat rows N-M`', '`repeat round N`', '`repeat rounds N-M`',
  ]), []);
});

test('the instructions carry the rules of Requirements 1.3, 1.8 to 1.12 and 1.15', () => {
  assert.deepEqual(missing([
    'The first line of the reading is `Sizes: N`',
    'You repair nothing',
    'you write the line exactly as the pattern has it',
    'a row that, as written, works too many or too few stitches',
    'a repeat count that looks wrong',
    'a stated count that looks wrong',
    'You never work out a stitch number',
    'Every stitch count, every count stated after a row and every number of stitches in an element is a number the pattern prints',
    'You add no stated count that the pattern does not print',
    'Only five numbers you write are not printed by the pattern as digits, and none of them is a stitch number',
    '"rep from * twice more" is three times in all, `x3`',
    '`Rows 3-6: repeat rows 1-2`',
    'the N of `Sizes: N`, from counting the sizes the pattern names',
    'a size\'s position in the pattern\'s list of sizes, in an only part',
    '"Adult size only" is `Size 2 only:`',
    'the N of `Repeat the last N lines M more times`: the number of the reading\'s own lines that hold the rows the pattern says to repeat',
    'never guessed and never left out',
    'with the pattern\'s own words after the colon',
    'Materials, gauge, measurements, schematics, assembly and finishing are left out',
    'Your answer is the reading and nothing else',
    'Write no text before its first line and no text after its last line',
    'Write no explanation, comment or question between its lines',
    'Use no Markdown: no code fence',
    'Each of its lines, blank lines included, is prefixed with its line number followed by `| `',
    'The source starts every line',
  ]), []);
});

test('the instructions carry the Repeat the last rule of Requirement 1.17', () => {
  assert.deepEqual(missing([
    'N is the number of the reading\'s own lines that hold the rows the pattern says to repeat',
    'It is the pattern\'s printed number whenever each of those rows is one line of the reading',
    'When the reading holds those rows in fewer or more lines, N is the number of lines',
    'M is always the pattern\'s number',
    '"repeat the decrease row every 4th row 5 times more" count back over the reading\'s own lines: `Repeat the last 2 lines 5 more times`',
    'stands for the decrease row and the plain rows after it, as the reading\'s two lines',
    'so N is 2',
  ]), []);
  for (const gone of ['N and M are the numbers the pattern prints', 'Only three numbers']) {
    assert.ok(!flat.includes(gone), `the instructions still say ${gone}`);
  }
});

test('the instructions carry the source rules of Requirements 3.1 to 3.5', () => {
  assert.deepEqual(missing([
    'it has exactly two forms',
    '`N| ` for an instruction read from one line of the pattern',
    '`N-M| ` for an instruction read from lines N to M of the pattern, where M is greater than N',
    'These are the only two forms',
    'an instruction read from lines 12 and 15 is `12-15| `',
    'the line numbers that prefix the pattern\'s lines as you received them, copied as printed there',
    'You do not count or renumber the lines yourself',
    '[source] [only] instruction',
    'source first, then the only part, then the instruction',
    '`12| Sizes 3-5 only:',
    'One line of the pattern may give several lines of the reading',
    'Each of those lines then carries the same source',
  ]), []);
});

test('the instructions hold no colour rule: none of green, red, grey, doubt', () => {
  for (const word of [/\bgreen\b/i, /\bred\b/i, /\bgrey\b/i, /\bdoubt\b/i]) {
    assert.ok(!word.test(instructions), `the instructions contain ${word}`);
  }
});

test('the instructions hold every wording and notation of the abbreviations table of knitting.md', () => {
  const rows = section('## Abbreviations', '\n## ').split('\n').filter((l) => l.startsWith('| ')).slice(1);
  assert.ok(rows.length > 0);
  const wanted: string[] = [];
  for (const row of rows) {
    const [says, notation] = row.split('|').slice(1, 3) as [string, string];
    wanted.push(...says.replaceAll('"', '').split(/[;,]/).map((w) => w.trim()).filter((w) => w !== ''));
    wanted.push(...backticked(notation));
  }
  assert.deepEqual(missing(wanted), []);
});

test('the instructions hold every wording and notation of the paragraphs Sizes, Repeats, Rows, Stated counts and Pieces', () => {
  const paragraphs = section('**Sizes.**', '**What the notation cannot say**');
  for (const name of ['**Repeats.**', '**Rows.**', '**Stated counts.**', '**Pieces.**']) {
    assert.ok(paragraphs.includes(name), `knitting.md has no paragraph ${name}`);
  }
  const wanted = [...quoted(paragraphs), ...backticked(paragraphs)];
  assert.ok(wanted.length > 0);
  assert.deepEqual(missing(wanted), []);
});

test('the instructions hold every case of "What the notation cannot say" in knitting.md', () => {
  const cannot = section('**What the notation cannot say**', '\n## ');
  assert.deepEqual(missing([...quoted(cannot), ...backticked(cannot)]), []);
});

type Example = { pattern: string[]; reading: string[] };

const markers = ['<example-pattern>', '</example-pattern>', '<example-reading>', '</example-reading>'];

const examples = (): Example[] => {
  const lines = instructions.split('\n');
  for (const [i, line] of lines.entries()) {
    for (const m of markers) {
      assert.ok(line === m || !line.includes(m), `instructions line ${i + 1} holds ${m} beside other text`);
    }
  }
  const found: Example[] = [];
  let i = 0;
  while (i < lines.length) {
    if (!markers.includes(lines[i]!)) {
      i++;
      continue;
    }
    const take = (open: string, close: string): string[] => {
      assert.equal(lines[i], open, `instructions line ${i + 1}: ${open} expected, ${lines[i]} found`);
      const end = lines.indexOf(close, i + 1);
      assert.ok(end > i, `instructions line ${i + 1}: ${open} has no ${close}`);
      const inside = lines.slice(i + 1, end);
      const stray = inside.findIndex((l) => markers.includes(l));
      assert.equal(stray, -1, `instructions line ${i + 2 + stray}: a marker inside ${open}`);
      i = end + 1;
      return inside;
    };
    const pattern = take('<example-pattern>', '</example-pattern>');
    while (i < lines.length && !markers.includes(lines[i]!)) i++;
    const reading = take('<example-reading>', '</example-reading>');
    found.push({ pattern, reading });
  }
  return found;
};

const hasUnknown = (elements: Element[]): boolean =>
  elements.some((e) => e.kind === 'unknown' || ((e.kind === 'group' || e.kind === 'groupTo') && hasUnknown(e.body)));

test('every example reading sits after its excerpt between the markers, and there is at least one', () => {
  const found = examples();
  assert.ok(found.length > 0, 'the instructions hold no example reading');
  for (const [b, { pattern }] of found.entries()) {
    assert.ok(pattern.length > 0, `example ${b + 1}: the excerpt is empty`);
    for (const [i, line] of pattern.entries()) {
      assert.ok(line.startsWith(`${i + 1}| `), `example ${b + 1}, excerpt line ${i + 1}: ${JSON.stringify(line)}`);
    }
  }
});

test('every example reading parses whole, starts with Sizes, and every line has a source inside its excerpt', () => {
  for (const [b, { pattern, reading }] of examples().entries()) {
    const texts = reading.filter((l) => l.trim() !== '');
    const parsed = parseReading(reading.join('\n'));
    assert.equal(parsed.length, texts.length, `example ${b + 1}: line count`);
    assert.equal(parsed[0]?.kind, 'Sizes', `example ${b + 1}: the first line is not Sizes`);
    for (const [i, line] of parsed.entries()) {
      const where = `example ${b + 1}, line ${i + 1} (${texts[i]})`;
      assert.notEqual(line.kind, 'NotNotation', `${where}: not in the notation`);
      if ('body' in line && line.body.kind === 'elements') {
        assert.ok(!hasUnknown(line.body.elements), `${where}: an unknown element`);
      }
      assert.ok(line.source, `${where}: no source`);
      for (const n of [line.source.from, line.source.to ?? line.source.from]) {
        assert.ok(n >= 1 && n <= pattern.length, `${where}: source ${n} is not a line of the excerpt`);
      }
    }
  }
});

test('across the examples there is a range source, a line with both prefixes, and a source shared by two lines', () => {
  const parsed = examples().flatMap(({ reading }) => parseReading(reading.join('\n')));
  assert.ok(parsed.some((l) => l.source?.to !== undefined), 'no N-M| source');
  assert.ok(parsed.some((l) => l.source && l.only), 'no line with both a source and an only prefix');
  const sources = parsed.map((l) => JSON.stringify(l.source));
  assert.ok(new Set(sources).size < sources.length, 'no two lines with the same source');
});

test('an example reading repeats a row line and a Work even line as the last 2 lines, the case of Requirement 1.17', () => {
  const found = examples().some(({ reading }) => {
    const parsed = parseReading(reading.join('\n'));
    return parsed.some((l, i) => i >= 2 && l.kind === 'RepeatLastLines'
      && JSON.stringify([l.lines, l.more]) === JSON.stringify([{ kind: 'single', value: 2 }, { kind: 'single', value: 4 }])
      && parsed[i - 1]!.kind === 'WorkEven' && parsed[i - 2]!.kind === 'NextRow')
      && reading.includes('5| Repeat the last 2 lines 4 more times (40 (48) sts)')
      && reading.includes('4| Work even: Work 3 rows even.');
  });
  assert.ok(found, 'no example reading with a decrease row and a Work even line repeated as the last 2 lines');
});

test('no example reading copies 3 consecutive lines of a file under sets/', () => {
  const dir = fileURLToPath(new URL('../sets/', import.meta.url));
  const runs = new Set<string>();
  for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const lines = readFileSync(`${entry.parentPath}/${entry.name}`, 'utf8')
      .split('\n').map((l) => l.trim()).filter((l) => l !== '');
    for (let i = 0; i + 3 <= lines.length; i++) runs.add(lines.slice(i, i + 3).join('\n'));
  }
  assert.ok(runs.size > 0);
  for (const [b, { reading }] of examples().entries()) {
    const lines = reading.map((l) => l.replace(/^\s*\d+(?:-\d+)?\|/, '').trim()).filter((l) => l !== '');
    for (let i = 0; i + 3 <= lines.length; i++) {
      assert.ok(!runs.has(lines.slice(i, i + 3).join('\n')), `example ${b + 1}, lines ${i + 1}-${i + 3} are in sets/`);
    }
  }
});
