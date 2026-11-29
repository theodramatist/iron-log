// The squat's total load (SPEC.md section 5.3, Q31): the bar plus the share of
// bodyweight that rises with it, so the work the legs do shows as bodyweight
// changes. Display only: no rule reads it.

import { bodyweightHistory, daysBetween, READINGS, type EngineInput, type LocalDate } from '../engine';

export function squatTotalLoad(bar: number, bodyweightLb: number): number {
  return Math.round(bar + READINGS.SQUAT_BODYWEIGHT_SHARE * bodyweightLb);
}

/** The latest weigh-in on or before `date`, setup's included, flagged when it's more than 14 days old (as for chins and dips). */
export function bodyweightOn(input: EngineInput, date: LocalDate): { lb: number; date: LocalDate; stale: boolean } | null {
  const last = bodyweightHistory(input)
    .filter((b) => b.date <= date)
    .at(-1);
  return last ? { lb: last.lb, date: last.date, stale: daysBetween(last.date, date) > 14 } : null;
}
