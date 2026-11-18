export type Doubt = 'chart' | 'divided' | 'unreadable';

type NoValues = Record<string, never>;

export type ReasonValues = {
  'row-works': { works: number; have: number };
  'stops-then-works': { keep: number; works: number };
  'repeat-does-not-divide': { each: number; left: number };
  'needs-at-least': { needs: number; have: number };
  'takes-away': { takes: number; have: number };
  'count-differs': { made: number; says: number };
  'each-side-differs': { half: number; whole: number; made: number };
  'sets-aside-too-many': { sets: number; have: number };
  'binds-off-wrong': { binds: number; leave: number };
  'sizes-mismatch': { found: number; sizes: number };
  'count-not-known': NoValues;
  'chart': NoValues;
  'unclear': NoValues;
  'settled-own': { made: number; printed: number; line: number };
  'settled-printed': { printed: number; line: number };
  'not-worked': NoValues;
  'unknown-element': { text: string };
  'before-stretch-not-fixed': NoValues;
  'stops-at-marker': NoValues;
  'after-stretch': NoValues;
  'repeat-not-fixed': NoValues;
  'stretch-in-group': NoValues;
  'rounds-not-known': NoValues;
  'row-never-read': { row: number };
  'range-backwards': { from: number; to: number };
  'repeat-reaches': NoValues;
  'not-notation': NoValues;
};

export type ReasonCode = keyof ReasonValues;

export type Reason = {
  [C in ReasonCode]: { code: C; values: ReasonValues[C]; doubt?: Doubt };
}[ReasonCode];
