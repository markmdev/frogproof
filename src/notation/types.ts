export type Value = number | '-';

export type PerSize =
  | { kind: 'single'; value: number }
  | { kind: 'sizes'; values: Value[] }
  | { kind: 'dash' };
