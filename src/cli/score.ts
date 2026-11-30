import { formatScore } from '../score/score.ts';
import { scoreSets } from '../score/sets.ts';

try {
  process.stdout.write(`${formatScore(scoreSets('sets'))}\n`);
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
}
