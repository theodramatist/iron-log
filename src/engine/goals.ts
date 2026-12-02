// Estimated max and the plate goals (RULES.md section 18, Q32). The plate
// goals are single reps and training is in fives, so the estimate comes from
// hard sets: weight × (1 + (reps + reps left) / 30). Display only, apart from
// setting a heavy single's weight.

import { READINGS } from './readings';
import { MAIN_LIFTS } from './topsets';
import type { EffortRating, LiftHistoryEntry, LocalDate, MainLiftId } from './types';

const REPS_LEFT: Partial<Record<EffortRating, number>> = { grind: 0, rir1to2: 1, rir3to4: 3, light: 5 };
const HEAVY_KINDS = new Set(['heavy', 'calibration', 'top']);

export interface StrengthEstimate {
  lift: MainLiftId;
  /** Whole pounds, or null before the lift has a rated heavy set. */
  estimate: number | null;
  /** The set the estimate came from. */
  from: { date: LocalDate; weight: number; reps: number; effort: EffortRating } | null;
  /** True while no set rated a grind or 1–2 left exists yet, so an easier set stands in. */
  rough: boolean;
  /** The one-year single, and the long-term mark. */
  goal: number;
  stretch: number;
}

function value(h: LiftHistoryEntry): number {
  return h.weight * (1 + (h.reps + (REPS_LEFT[h.effort!] ?? 0)) / 30);
}

/** The best of the last three hard sets, singles included, or the latest rated heavy set when there are none. */
export function estimatedMax(history: readonly LiftHistoryEntry[]): { estimate: number; from: LiftHistoryEntry; rough: boolean } | null {
  const rated = history.filter(
    (h) =>
      h.result === 'made' &&
      h.effort !== null &&
      h.effort in REPS_LEFT &&
      (h.kind === 'single' ? h.reps === 1 : HEAVY_KINDS.has(h.kind) && h.reps >= 3 && h.reps <= 5),
  );
  const hard = rated.filter((h) => h.kind === 'single' || h.effort === 'grind' || h.effort === 'rir1to2');
  const pool = hard.length > 0 ? hard.slice(-3) : rated.slice(-1);
  let best: LiftHistoryEntry | null = null;
  for (const h of pool) if (best === null || value(h) > value(best)) best = h;
  return best ? { estimate: Math.round(value(best)), from: best, rough: hard.length === 0 } : null;
}

export function estimatesFor(histories: Record<MainLiftId, readonly LiftHistoryEntry[]>): Record<MainLiftId, StrengthEstimate> {
  return Object.fromEntries(
    MAIN_LIFTS.map((lift) => {
      const e = estimatedMax(histories[lift]);
      const out: StrengthEstimate = {
        lift,
        estimate: e?.estimate ?? null,
        from: e ? { date: e.from.date, weight: e.from.weight, reps: e.from.reps, effort: e.from.effort! } : null,
        rough: e?.rough ?? false,
        goal: READINGS.PLATE_GOALS.year[lift],
        stretch: READINGS.PLATE_GOALS.stretch[lift],
      };
      return [lift, out];
    }),
  ) as Record<MainLiftId, StrengthEstimate>;
}
