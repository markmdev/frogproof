import type { LineKind, Source } from '../notation/types.ts';
import type { Reason } from './reasons.ts';

export type Colour = 'green' | 'red' | 'grey';

export type Settlement = { kept: 'own' | 'printed'; made: number; printed: number; line: number };

export type SizeResult =
  | { worked: false }
  | { worked: true; colour: Colour | null; count: number | null; reason?: Reason; settles?: Settlement };

export type LineResult = { line: number; source?: Source; text: string; kind: LineKind; sizes: SizeResult[] };

export type Result = { sizes: number; lines: LineResult[] };
