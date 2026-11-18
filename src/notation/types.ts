export type Value = number | '-';

export type PerSize =
  | { kind: 'single'; value: number }
  | { kind: 'sizes'; values: Value[] }
  | { kind: 'dash' };

export type Source = { from: number; to?: number };
export type OnlyEntry = number | { from: number; to: number };
export type Prefixes = { source?: Source; only?: OnlyEntry[] };

export type Unit = 'row' | 'round';

export type Stop =
  | { kind: 'end' }
  | { kind: 'last'; n: PerSize }
  | { kind: 'marker'; before?: PerSize };

export type OpName =
  | 'k2tog' | 'p2tog' | 'ssk' | 'ssp' | 'dec' | 'k3tog' | 'p3tog' | 'sk2p' | 'sssk'
  | 'yo' | 'm1' | 'm1l' | 'm1r' | 'm1p' | 'kfb' | 'pfb';

export type Element =
  | { kind: 'stitch'; name: 'k' | 'p' | 'sl'; n: PerSize }
  | { kind: 'cable'; n: number; cross: 'f' | 'b' }
  | { kind: 'op'; name: OpName }
  | { kind: 'bound'; name: 'bo' | 'co' | 'hold'; n: PerSize }
  | { kind: 'group'; body: Element[]; times: PerSize }
  | { kind: 'stretch'; name: 'k' | 'p'; stop: Stop }
  | { kind: 'groupTo'; body: Element[]; stop: Stop }
  | { kind: 'unknown'; text: string };

export type Body =
  | { kind: 'elements'; elements: Element[] }
  | { kind: 'rowRef'; unit: Unit; from: number; to?: number };

export type Start = { kind: 'sum'; parts: PerSize[] } | { kind: 'unknown' };

export type Line = Prefixes & (
  | { kind: 'Sizes'; n: number }
  | { kind: 'Note'; words: string }
  | { kind: 'CastOn'; n: PerSize }
  | { kind: 'PickUp'; start: Start; stated?: PerSize }
  | { kind: 'StartWith'; start: Start; stated?: PerSize }
  | { kind: 'StitchPattern'; multiple: boolean; n: PerSize; plus?: PerSize }
  | { kind: 'Row'; unit: Unit; number: number; body: Body; stated?: PerSize }
  | { kind: 'Rows'; unit: Unit; from: number; to: number; body: Body; stated?: PerSize }
  | { kind: 'NextRow'; unit: Unit; body: Body; stated?: PerSize }
  | { kind: 'NextRowX'; unit: Unit; times: PerSize; body: Body; stated?: PerSize }
  | { kind: 'RepeatLastLines'; lines: PerSize; more: PerSize; stated?: PerSize }
  | { kind: 'WorkEven'; words: string }
  | { kind: 'Count'; n: PerSize }
  | { kind: 'CountEachSide'; n: PerSize }
  | { kind: 'SetAside'; n: PerSize }
  | { kind: 'BindOffRemaining'; n: PerSize }
  | { kind: 'Chart'; words: string }
  | { kind: 'Unclear'; words: string }
  | { kind: 'NotNotation'; text: string }
);

export type LineKind = Line['kind'];
export type Reading = Line[];
