type Values = Readonly<Record<string, number | string>>;

export function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many;
}

const stitches = (n: number): string => `${n} ${plural(n, 'stitch', 'stitches')}`;

const thereAre = (n: number): string => `there ${plural(n, 'is', 'are')} ${n}`;

function doubtEnding(doubt: number | string): string {
  switch (doubt) {
    case 'chart':
      return ', but a chart came before';
    case 'divided':
      return ', but a divided row came before';
    case 'unreadable':
      return ', but a line that could not be read came before';
    default:
      throw new Error(`unknown doubt: ${doubt}`);
  }
}

function words(code: string, values: Values): string {
  const at = (key: string): number => Number(values[key]);
  switch (code) {
    case 'row-works':
      return `the row works ${stitches(at('works'))}, and ${thereAre(at('have'))}`;
    case 'stops-then-works':
      return `the row stops ${stitches(at('keep'))} before the end and then works ${values.works}`;
    case 'repeat-does-not-divide':
      return `the repeat works ${stitches(at('each'))} at a time, and ${values.left} ${plural(at('left'), 'is', 'are')} left for it`;
    case 'needs-at-least':
      return `the row needs at least ${stitches(at('needs'))}, and ${thereAre(at('have'))}`;
    case 'takes-away':
      return `the row takes away ${stitches(at('takes'))}, and ${thereAre(at('have'))}`;
    case 'count-differs':
      return `the rows make ${values.made}, the pattern says ${values.says}`;
    case 'each-side-differs':
      return `it says ${values.half} each side, ${values.whole} in all, and the rows make ${values.made}`;
    case 'sets-aside-too-many':
      return `it sets aside ${stitches(at('sets'))}, and ${thereAre(at('have'))}`;
    case 'binds-off-wrong':
      return `it binds off ${stitches(at('binds'))}, and the rows before leave ${values.leave}`;
    case 'sizes-mismatch':
      return `${values.found} ${plural(at('found'), 'number', 'numbers')} for ${values.sizes} ${plural(at('sizes'), 'size', 'sizes')}`;
    case 'count-not-known':
      return 'the count before this row is not known';
    case 'chart':
      return 'a chart: the count is carried over it, unchecked';
    case 'unclear':
      return 'this part could not be read as rows to count';
    case 'settled-own':
      return `the rows go on from ${values.made}, so the ${values.printed} printed on line ${values.line} looks like the misprint`;
    case 'settled-printed':
      return `the rows go on from the ${values.printed} printed on line ${values.line}, so a row before line ${values.line} works differently from what is written`;
    case 'not-worked':
      return 'not worked in this size';
    case 'unknown-element':
      return `it cannot follow "${values.text}"`;
    case 'before-stretch-not-fixed':
      return 'the stitches before the part that runs to the end cannot be counted';
    case 'stops-at-marker':
      return 'the row works to a marker, and where the marker sits is not known';
    case 'after-stretch':
      return 'the row goes on after it has worked to the end';
    case 'repeat-not-fixed':
      return 'the stitches inside the repeat cannot be counted';
    case 'stretch-in-group':
      return 'a repeat holds a part that runs to the end';
    case 'rounds-not-known':
      return 'the repeat changes the count each time, and how many times it is worked is not known';
    case 'row-never-read':
      return `row ${values.row} is not written out before this line`;
    case 'range-backwards':
      return `rows ${values.from} to ${values.to} run backwards, so this line was not counted`;
    case 'repeat-reaches':
      return 'it repeats a line that could not be followed';
    case 'not-notation':
      return 'this line could not be read';
    case 'number-not-printed':
      return "the reading has a number the pattern doesn't print, so this line isn't counted";
    default:
      throw new Error(`unknown message code: ${code}`);
  }
}

export function message(code: string, values: Values): string {
  const text = words(code, values);
  return values.doubt === undefined ? text : text + doubtEnding(values.doubt);
}
