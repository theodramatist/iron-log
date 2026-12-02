// After the novice run (RULES.md section 18, Q32): top sets with back-off
// sets for the squat, press, bench press, and deadlift, and the three-day
// rotation they run in.

import { pctWeight } from './barbell';
import { addDays } from './dates';
import { progressionWeight, type Inventory } from './plates';
import { liftNoun, normalScheme } from './programAccess';
import { READINGS } from './readings';
import type { EngineState } from './state';
import type { BarbellLiftId, EffortRating, LiftState, LocalDate, MainLiftId, Program, RotationDay } from './types';

export const MAIN_LIFTS: readonly MainLiftId[] = ['squat', 'press', 'bench', 'deadlift'];

export const isMainLift = (lift: BarbellLiftId): lift is MainLiftId => (MAIN_LIFTS as readonly string[]).includes(lift);

/** The press and the bench press move together. */
export function partnerOf(lift: BarbellLiftId): MainLiftId | null {
  return lift === 'press' ? 'bench' : lift === 'bench' ? 'press' : null;
}

export const TOP_SETS_MESSAGE =
  'The novice run is over for the {lift}. It moves to top sets: one heavy set a week, rated the same way, then lighter back-off sets.';
export const TOP_SET_REVIEW_MESSAGE = "The {lift} hasn't passed its old top set six weeks after a reset. It's time to review its plan.";
export const EASY_WEEK_REASON = 'Five weeks in a row without an easy week.';

type Ctx = { program: Program; inv: Inventory };

export function topIncrement(lift: BarbellLiftId): number {
  return isMainLift(lift) ? READINGS.TOP_SET_INCREMENT_LB[lift] : 0;
}

/** A top set's weight in fives terms: a triple's weight divided by 1.06. */
export function fivesEquivalent(ctx: Ctx, lift: BarbellLiftId, weight: number, reps: number): number {
  return reps === 3 ? pctWeight(ctx, weight, 1 / READINGS.TRIPLES_FACTOR, lift) : weight;
}

function syncNext(s: LiftState): void {
  const t = s.top!;
  s.next = { weight: t.weight, sets: 1, reps: t.reps, scheme: 'normal' };
  s.nextBasis = { kind: 'fixed' };
}

function fixed(weight: number): { from: number; steps: number } {
  return { from: weight, steps: 0 };
}

/** Move a lift to top sets: fives at `weight`, with its novice ladder state put away. */
export function enterTopSets(s: LiftState, weight: number, date: LocalDate, program: Program): void {
  const n = normalScheme(program, s.lift);
  s.stage = 'GRADUATED';
  s.top = {
    reps: 5,
    weight,
    basis: fixed(weight),
    ref: weight,
    strikes: 0,
    resets: 0,
    lastFive: weight,
    since: date,
    stalledOn: null,
    review: null,
    lastSingleOn: null,
  };
  s.lcw = weight;
  s.lastCompleted = { weight, sets: n.sets, reps: n.reps };
  s.needsCalibration = false;
  s.jumpNote = null;
  s.round = 0;
  s.holdUntil = null;
  s.foodLeverRound = false;
  s.pendingFoodLever = null;
  s.smallJumpCount = 0;
  s.smallJumpReachedOn = null;
  s.overrideNext = null;
  syncNext(s);
}

/**
 * A lift just moved: its partner moves with it, when it has a weight to start
 * from. Returns the partner if it moved.
 */
export function movePartner(st: EngineState, lift: BarbellLiftId, date: LocalDate): MainLiftId | null {
  const partner = partnerOf(lift);
  if (!partner) return null;
  const p = st.lifts[partner];
  if (p.top || p.lcw === null) return null;
  enterTopSets(p, p.lcw, date, st.program);
  return partner;
}

export function topSetsMessage(program: Program, lift: BarbellLiftId, partner: MainLiftId | null): string {
  const base = TOP_SETS_MESSAGE.replace('{lift}', liftNoun(program, lift));
  return partner ? `${base} The ${liftNoun(program, partner)} moves with it.` : base;
}

/** A manual override of the next top set. */
export function setTopWeight(s: LiftState, weight: number): void {
  if (!s.top) return;
  s.top.weight = weight;
  s.top.basis = fixed(weight);
  syncNext(s);
}

function stall(s: LiftState, W: number, ctx: Ctx & { date: LocalDate }): void {
  const t = s.top!;
  t.stalledOn = ctx.date;
  t.strikes = 0;
  if (t.reps === 5) {
    const up = pctWeight(ctx, W, READINGS.TRIPLES_FACTOR, s.lift);
    t.reps = 3;
    t.weight = up > W ? up : progressionWeight(W, topIncrement(s.lift), ctx.inv).weight;
  } else {
    const from = t.lastFive;
    t.reps = 5;
    t.weight = pctWeight(ctx, from, READINGS.TOP_SET_RESET_FRACTION, s.lift);
    t.resets += 1;
    t.review = { above: from, by: addDays(ctx.date, READINGS.TOP_SET_REVIEW_DAYS) };
    s.lcw = t.weight;
  }
  t.basis = fixed(t.weight);
}

/** The result of a top set at `W` (section 18's progression). */
export function applyTopResult(
  s: LiftState,
  outcome: 'made' | 'missed',
  W: number,
  effort: EffortRating | null,
  ctx: Ctx & { date: LocalDate },
): void {
  const t = s.top!;
  const reps = t.reps;
  s.lastHeavyDate = ctx.date;
  s.lastHeavyWeight = W;
  s.lastEffort = outcome === 'missed' ? 'missed' : effort;
  s.overrideNext = null;
  s.jumpNote = null;
  t.ref = fivesEquivalent(ctx, s.lift, W, reps);

  let steps = 0;
  if (outcome === 'made') {
    if (reps === 5) {
      const n = normalScheme(ctx.program, s.lift);
      t.lastFive = W;
      s.lcw = W;
      s.lastCompleted = { weight: W, sets: n.sets, reps: n.reps };
      if (t.review && W > t.review.above) t.review = null;
    } else {
      s.lcw = t.ref;
    }
    steps = effort === 'light' || effort === 'rir3to4' ? 2 : effort === 'rir1to2' ? 1 : 0;
  }
  if (steps > 0) {
    const { weight, note } = progressionWeight(W, steps * topIncrement(s.lift), ctx.inv);
    t.weight = weight;
    t.basis = { from: W, steps };
    t.strikes = 0;
    s.jumpNote = note;
  } else {
    t.weight = W;
    t.basis = fixed(W);
    t.strikes += 1;
    if (t.strikes >= 2) stall(s, W, ctx);
  }
  syncNext(s);
}

/** A top set that was due an increase repeats the last top set's weight (after an easy week, or 6 or 7 days away). */
export function repeatTopSet(s: LiftState): void {
  const t = s.top;
  if (!t || t.basis.steps === 0) return;
  t.weight = t.basis.from;
  t.basis = fixed(t.weight);
  syncNext(s);
}

/** After a layoff drop on `lcw`: back to fives there, with strikes cleared. */
export function dropTopSet(s: LiftState): void {
  const t = s.top;
  if (!t || s.lcw === null) return;
  t.reps = 5;
  t.weight = s.lcw;
  t.basis = fixed(s.lcw);
  t.ref = s.lcw;
  t.strikes = 0;
  t.lastFive = Math.min(t.lastFive, s.lcw);
  syncNext(s);
}

/** How many back-off sets follow today's top set. */
export function backoffSets(s: LiftState, inBreak: boolean): number {
  const t = s.top;
  if (!t || !isMainLift(s.lift)) return 0;
  const extra = t.reps === 3 || t.resets >= 1 || inBreak ? 1 : 0;
  return READINGS.TOP_SET_BACKOFF_SETS[s.lift] + extra;
}

// ------------------------------------------------------------ the rotation

export function rotationOn(lifts: Record<BarbellLiftId, LiftState>): boolean {
  return MAIN_LIFTS.some((l) => lifts[l].top !== null);
}

/** The next session's day: the day after the last completed session's, starting at Day 1. */
export function nextRotationDay(st: EngineState, lifts: Record<BarbellLiftId, LiftState>): RotationDay | null {
  if (!rotationOn(lifts)) return null;
  const last = st.sessions[st.sessions.length - 1]?.rotationDay ?? null;
  return last === null ? 1 : (((last % 3) + 1) as RotationDay);
}

export function dayAfter(day: RotationDay): RotationDay {
  return ((day % 3) + 1) as RotationDay;
}

/** The earliest date a lift now on top sets moved there. */
export function topSetsSince(st: EngineState): LocalDate | null {
  let since: LocalDate | null = null;
  for (const l of MAIN_LIFTS) {
    const t = st.lifts[l].top;
    if (t && (since === null || t.since < since)) since = t.since;
  }
  return since;
}
