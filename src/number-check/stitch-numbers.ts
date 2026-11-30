import type { Body, Element, Line, PerSize, Start, Stop } from '../notation/types.ts';

export type StitchNumbers = { stated: number[]; worked: number[] };

const none: StitchNumbers = { stated: [], worked: [] };

function numbers(n: PerSize | undefined): number[] {
  if (n === undefined || n.kind === 'dash') return [];
  if (n.kind === 'single') return [n.value];
  return n.values.filter((value): value is number => value !== '-');
}

function stopNumbers(stop: Stop, countsLast: boolean): number[] {
  if (stop.kind === 'last') return countsLast ? numbers(stop.n) : [];
  if (stop.kind === 'marker') return numbers(stop.before);
  return [];
}

function elementNumbers(element: Element, isLast: boolean): number[] {
  switch (element.kind) {
    case 'stitch':
    case 'bound': return numbers(element.n);
    case 'group': return elementsNumbers(element.body);
    case 'stretch': return stopNumbers(element.stop, true);
    case 'groupTo': return [...elementsNumbers(element.body), ...stopNumbers(element.stop, isLast)];
    case 'cable':
    case 'op':
    case 'unknown': return [];
  }
}

function elementsNumbers(elements: Element[]): number[] {
  return elements.flatMap((element, i) => elementNumbers(element, i === elements.length - 1));
}

function bodyNumbers(body: Body): number[] {
  return body.kind === 'elements' ? elementsNumbers(body.elements) : [];
}

function startNumbers(start: Start): number[] {
  return start.kind === 'sum' ? start.parts.flatMap(numbers) : [];
}

function withStated(stated: PerSize | undefined, worked: number[]): StitchNumbers {
  return { stated: numbers(stated), worked };
}

export function stitchNumbers(line: Line): StitchNumbers {
  switch (line.kind) {
    case 'Row':
    case 'Rows':
    case 'NextRow':
    case 'NextRowX': return withStated(line.stated, bodyNumbers(line.body));
    case 'RepeatLastLines': return withStated(line.stated, []);
    case 'PickUp':
    case 'StartWith': return withStated(line.stated, startNumbers(line.start));
    case 'Count':
    case 'CountEachSide': return { stated: numbers(line.n), worked: [] };
    case 'CastOn':
    case 'SetAside':
    case 'BindOffRemaining': return { stated: [], worked: numbers(line.n) };
    case 'Sizes':
    case 'Note':
    case 'StitchPattern':
    case 'WorkEven':
    case 'Chart':
    case 'Unclear':
    case 'NotNotation': return none;
  }
}
