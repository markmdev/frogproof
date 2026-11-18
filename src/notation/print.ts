import type { Body, Element, Line, OnlyEntry, PerSize, Reading, Start, Stop, Unit } from './types.ts';

export function printReading(reading: Reading): string {
  return reading.map(printLine).join('\n');
}

export function printLine(line: Line): string {
  return printSource(line) + printOnly(line) + printInstruction(line);
}

function printSource(line: Line): string {
  if (line.source === undefined) return '';
  const { from, to } = line.source;
  return to === undefined ? `${from}| ` : `${from}-${to}| `;
}

function printOnly(line: Line): string {
  const only = line.only;
  if (only === undefined) return '';
  if (only.length === 1 && typeof only[0] === 'number') return `Size ${only[0]} only: `;
  const entries = only.map(printOnlyEntry);
  return `Sizes ${entries.join(entries.length === 2 ? ' and ' : ', ')} only: `;
}

function printOnlyEntry(entry: OnlyEntry): string {
  return typeof entry === 'number' ? String(entry) : `${entry.from}-${entry.to}`;
}

function printNum(n: PerSize): string {
  if (n.kind === 'single') return String(n.value);
  if (n.kind === 'dash') return '-';
  const [first, ...rest] = n.values;
  return rest.length === 0 ? String(first) : `${first} (${rest.join(', ')})`;
}

function isOne(n: PerSize): boolean {
  return n.kind === 'single' && n.value === 1;
}

function sts(n: PerSize): string {
  return `${printNum(n)} ${isOne(n) ? 'st' : 'sts'}`;
}

function printStated(stated: PerSize | undefined): string {
  return stated === undefined ? '' : ` (${sts(stated)})`;
}

function printInstruction(line: Line): string {
  switch (line.kind) {
    case 'Sizes': return `Sizes: ${line.n}`;
    case 'Note': return `Note: ${line.words}`;
    case 'CastOn': return `Cast on ${printNum(line.n)} stitches`;
    case 'PickUp': return `Pick up ${printStart(line.start)} stitches${printStated(line.stated)}`;
    case 'StartWith': return `Start with ${printStart(line.start)} stitches${printStated(line.stated)}`;
    case 'StitchPattern': return printStitchPattern(line.multiple, line.n, line.plus);
    case 'Row': return `${unitWord(line.unit)} ${line.number}: ${printBody(line.body)}${printStated(line.stated)}`;
    case 'Rows':
      return `${unitWord(line.unit)}s ${line.from}-${line.to}: ${printBody(line.body)}${printStated(line.stated)}`;
    case 'NextRow': return `Next ${line.unit}: ${printBody(line.body)}${printStated(line.stated)}`;
    case 'NextRowX':
      return `Next ${line.unit} x${printNum(line.times)}: ${printBody(line.body)}${printStated(line.stated)}`;
    case 'RepeatLastLines':
      return `Repeat the last ${printNum(line.lines)} lines ${printNum(line.more)} more times${printStated(line.stated)}`;
    case 'WorkEven': return `Work even: ${line.words}`;
    case 'Count': return `Count: ${sts(line.n)}`;
    case 'CountEachSide': return `Count: ${sts(line.n)} each side`;
    case 'SetAside': return `Set aside ${printNum(line.n)} stitches`;
    case 'BindOffRemaining': return `Bind off the remaining ${printNum(line.n)} stitches`;
    case 'Chart': return `Chart: ${line.words}`;
    case 'Unclear': return `Unclear: ${line.words}`;
    case 'NotNotation': return line.text;
  }
}

function unitWord(unit: Unit): string {
  return unit === 'row' ? 'Row' : 'Round';
}

function printStart(start: Start): string {
  return start.kind === 'unknown' ? 'unknown' : start.parts.map(printNum).join(' + ');
}

function printStitchPattern(multiple: boolean, n: PerSize, plus: PerSize | undefined): string {
  if (!multiple) return `Stitch pattern over ${printNum(n)} stitches`;
  const extra = plus === undefined ? '' : ` + ${printNum(plus)}`;
  return `Stitch pattern over a multiple of ${printNum(n)}${extra} stitches`;
}

function printBody(body: Body): string {
  if (body.kind === 'elements') return printElements(body.elements);
  return body.to === undefined
    ? `repeat ${body.unit} ${body.from}`
    : `repeat ${body.unit}s ${body.from}-${body.to}`;
}

function printElements(elements: Element[]): string {
  return elements.map(printElement).join(', ');
}

function printElement(element: Element): string {
  switch (element.kind) {
    case 'stitch': return `${element.name}${printNum(element.n)}`;
    case 'cable': return `c${element.n}${element.cross}`;
    case 'op': return element.name;
    case 'bound': return `${element.name}${printNum(element.n)}`;
    case 'group': return `(${printElements(element.body)}) x${printNum(element.times)}`;
    case 'stretch': return `${element.name} ${printStop(element.stop)}`;
    case 'groupTo': return `(${printElements(element.body)}) ${printStop(element.stop)}`;
    case 'unknown': return element.text;
  }
}

function printStop(stop: Stop): string {
  if (stop.kind === 'end') return 'to end';
  if (stop.kind === 'last') return isOne(stop.n) ? 'to last st' : `to last ${sts(stop.n)}`;
  return stop.before === undefined ? 'to marker' : `to ${sts(stop.before)} before marker`;
}
