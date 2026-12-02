// The full plan for a lifting session (RULES.md section 16's order of operations).

import { addAssistance, targetRepsFor } from './assist';
import { heavyWarmupWeight, normalAt, pctWeight, resolveFoodLever } from './barbell';
import type { CalibratedLift } from './calibration';
import { insideBreak, lightOrFloorWeekSince, weekTypeOn } from './calendar';
import { conditioningPlan } from './conditioning';
import { addDays, daysBetween, programWeek, weekStart } from './dates';
import { estimatedMax } from './goals';
import type {
  AssistBlockPlan,
  AssistMovementPlan,
  BackoffPlan,
  CalibrationPlan,
  LiftPlan,
  MissedBand,
  PausedLiftPlan,
  SessionPlan,
  SinglePlan,
  WaitingLiftPlan,
} from './planTypes';
import { formatLb, inventoryFrom, platesPerSide, progressionWeight, type Inventory } from './plates';
import {
  BARBELL_LIFTS,
  liftLabel,
  liftNoun,
  normalScheme,
  phaseDef,
  reducedScheme,
  shiftRating,
  tableJump,
} from './programAccess';
import { READINGS } from './readings';
import { applyMissedTraining, applyOwnGap, lastSession } from './replay';
import { lastSessionDay } from './schedule';
import { cloneAssist, cloneLifts, latestBodyweight, type EngineState } from './state';
import { projectedSessionMin, restDefaultSec } from './time';
import { backoffSets, isMainLift, nextRotationDay, topIncrement } from './topsets';
import type {
  AssistLiftId,
  AssistState,
  BarbellLiftId,
  CheckIns,
  EquipmentDown,
  LiftState,
  LocalDate,
  NextPrescription,
  PrescriptionKind,
  RotationDay,
  WeekType,
  Workout,
} from './types';
import { deadliftBlocksCue, warmupSets } from './warmups';

export interface PrescribeOptions {
  checkIns?: CheckIns;
  painAnswers?: Partial<Record<BarbellLiftId, 'gone' | 'stillThere'>>;
  equipmentDown?: EquipmentDown[];
}

const CALIBRATED = new Set<BarbellLiftId>(['bench', 'row', 'powerClean']);

/** Q20: what a lift that still needs calibration shows in a light or floor week. */
export const WAITS_FOR_NORMAL_WEEK = 'Calibrates at its first session of a normal week.';

export function nextWorkout(st: EngineState): Workout {
  const last = lastSession(st);
  if (!last) return st.program.schedule.firstCompletedSession.workout as Workout;
  return last.workout === 'A' ? 'B' : 'A';
}

export function missedBand(daysAway: number | null): MissedBand | null {
  if (daysAway === null) return null;
  if (daysAway <= 5) return 'normal';
  if (daysAway <= 7) return 'repeat';
  if (daysAway <= 21) return 'drop';
  if (daysAway <= 60) return 'dropAskWarmup';
  return 'restartLight';
}

/** The once-a-week deadlift: on for good, from week 3 at the earliest (section 6). */
export function oncePerWeekActive(st: EngineState, s: LiftState, date: LocalDate): boolean {
  return (
    s.smallJumpReachedOn !== null &&
    date > s.smallJumpReachedOn &&
    programWeek(date, st.program.athlete.startDate) >= st.program.deadliftOncePerWeek.earliestProgramWeek &&
    s.stage !== 'GRADUATED'
  );
}

function heavyDeadliftThisWeek(st: EngineState, date: LocalDate): boolean {
  const ws = weekStart(date);
  return st.lifts.deadlift.history.some(
    (h) => h.kind === 'heavy' && (h.result === 'made' || h.result === 'missed') && weekStart(h.date) === ws && h.date <= date,
  );
}

/** What a lift does on a rotation day (section 18). Null outside the rotation. */
export type Role = 'heavy' | 'light' | 'medium';

/** Section 18's rotation: Day 1 squat and bench, Day 2 press and deadlift, Day 3 the medium day. */
function rotationSlots(
  st: EngineState,
  lifts: Record<BarbellLiftId, LiftState>,
  workout: Workout,
  day: RotationDay,
): { slot: number; lift: BarbellLiftId; role: Role }[] {
  const pull = st.settings.pullChoice;
  const out: { lift: BarbellLiftId; role: Role }[] = [];
  out.push({ lift: 'squat', role: day === 1 ? 'heavy' : day === 2 ? 'light' : 'medium' });
  if (lifts.press.top || lifts.bench.top) {
    if (day === 2) out.push({ lift: 'press', role: 'heavy' });
    else {
      out.push({ lift: 'bench', role: day === 1 ? 'heavy' : 'medium' });
      // The press's lighter days come before the pull, so a long day never costs him the press.
      if (lifts.press.top) out.push({ lift: 'press', role: day === 1 ? 'light' : 'medium' });
    }
  } else {
    // Neither has moved: slot 2 keeps alternating, as Workouts A and B did.
    out.push({ lift: workout === 'A' ? 'press' : 'bench', role: 'heavy' });
  }
  out.push({ lift: day === 2 ? 'deadlift' : pull, role: 'heavy' });
  return out.map((x, i) => ({ slot: i + 1, ...x }));
}

export function slotLifts(
  st: EngineState,
  lifts: Record<BarbellLiftId, LiftState>,
  date: LocalDate,
  workout: Workout,
  weekType: WeekType,
  day: RotationDay | null = null,
): { slot: number; lift: BarbellLiftId; role: Role | null }[] {
  if (day !== null) return rotationSlots(st, lifts, workout, day);
  return alternatingSlots(st, lifts, date, workout, weekType).map((x) => ({ ...x, role: null }));
}

function alternatingSlots(
  st: EngineState,
  lifts: Record<BarbellLiftId, LiftState>,
  date: LocalDate,
  workout: Workout,
  weekType: WeekType,
): { slot: number; lift: BarbellLiftId }[] {
  const pull = st.settings.pullChoice;
  if (workout === 'A') {
    const onceOn = weekType !== 'light' && oncePerWeekActive(st, lifts.deadlift, date);
    const third: BarbellLiftId = onceOn && heavyDeadliftThisWeek(st, date) ? pull : 'deadlift';
    return [
      { slot: 1, lift: 'squat' },
      { slot: 2, lift: 'press' },
      { slot: 3, lift: third },
    ];
  }
  const third: BarbellLiftId = programWeek(date, st.program.athlete.startDate) <= 2 ? 'deadlift' : pull;
  return [
    { slot: 1, lift: 'squat' },
    { slot: 2, lift: 'bench' },
    { slot: 3, lift: third },
  ];
}

/** Section 6: the week's second session is light when a third can still follow it, by Friday, or by Saturday once a skip has moved the week. */
export function isLightSquatDay(st: EngineState, s: LiftState, date: LocalDate): boolean {
  if (weekTypeOn(st, date) !== 'normal') return false;
  if (!s.smallJumpReachedOn || date <= s.smallJumpReachedOn || s.stage === 'GRADUATED') return false;
  const ws = weekStart(date);
  const done = st.sessions.filter((r) => weekStart(r.date) === ws && r.date <= date).length;
  if (done !== 1) return false;
  return addDays(date, 2) <= lastSessionDay(st, date) && done + 1 < st.program.schedule.maxLiftingSessionsPerWeek;
}

/** The heavy prescription from the lift's stage, then the after-light-week repeat and the short night. */
function heavyNext(
  st: EngineState,
  s: LiftState,
  date: LocalDate,
  opts: PrescribeOptions,
  inv: Inventory,
): NextPrescription & { fromJump: boolean } {
  const program = st.program;
  const n = normalScheme(program, s.lift);
  if (s.overrideNext) {
    return {
      weight: s.overrideNext.weight,
      sets: s.overrideNext.sets ?? n.sets,
      reps: s.overrideNext.reps ?? n.reps,
      scheme: 'normal',
      fromJump: false,
    };
  }
  let next = s.next ?? normalAt(program, s.lift, s.lcw ?? st.settings.barLb);
  if (s.stage === 'HOLD' && s.holdUntil !== null && date >= s.holdUntil) next = normalAt(program, s.lift, next.weight);
  if (
    s.stage === 'NORMAL' &&
    s.lcw !== null &&
    s.nextBasis.kind !== 'fixed' &&
    s.lastHeavyDate !== null &&
    lightOrFloorWeekSince(st, s.lastHeavyDate, date)
  ) {
    return { ...normalAt(program, s.lift, s.lcw), fromJump: false };
  }
  if (opts.checkIns?.lastNightUnder6 && s.stage === 'NORMAL') {
    const b = s.nextBasis;
    let w: number | null = null;
    if (b.kind === 'table') {
      let jump = tableJump(program, s.lift, shiftRating(program, b.rating));
      if (s.hasMissed) jump = Math.min(jump, program.maxJumpAfterAnyMissLb[s.lift]);
      w = progressionWeight(b.lcw, jump, inv).weight;
    } else if (b.kind === 'cleanRow') {
      w = progressionWeight(b.lcw, program.shortNightRowShift.cleanRowJumpLb, inv).weight;
    }
    if (w !== null && w < next.weight) next = { ...next, weight: w };
  }
  return { ...next, fromJump: s.nextBasis.kind !== 'fixed' };
}

function stageLabel(s: LiftState, weight: number, sets: number, reps: number): string | null {
  const scheme = `${sets}×${reps} at ${formatLb(weight)}`;
  switch (s.stage) {
    case 'REPEAT':
      return `Repeat: ${scheme}`;
    case 'BRIDGE_SHORT':
    case 'BRIDGE_NORMAL':
      return `Bridge: ${scheme}`;
    case 'HOLD':
      return `Hold: ${scheme} until the maintenance break`;
    case 'GRADUATED':
      return 'Novice run over: log what you do';
    default:
      return null;
  }
}

/** Today's top set: the weight due, less a step after a short night, or a repeat after an easy week (section 18). */
function topSetWeight(st: EngineState, s: LiftState, date: LocalDate, opts: PrescribeOptions, inv: Inventory): number {
  const t = s.top!;
  if (t.basis.steps === 0) return t.weight;
  if (s.lastHeavyDate !== null && lightOrFloorWeekSince(st, s.lastHeavyDate, date)) return t.basis.from;
  if (opts.checkIns?.lastNightUnder6) {
    const steps = t.basis.steps - 1;
    return steps === 0 ? t.basis.from : progressionWeight(t.basis.from, steps * topIncrement(s.lift), inv).weight;
  }
  return t.weight;
}

function buildLiftPlan(
  st: EngineState,
  s: LiftState,
  slot: number,
  date: LocalDate,
  weekType: WeekType,
  opts: PrescribeOptions,
  returning: boolean,
  role: Role | null = null,
): LiftPlan {
  const program = st.program;
  const settings = st.settings;
  const inv = inventoryFrom(settings);
  const ctx = { program, inv };
  const lift = s.lift;
  const n = normalScheme(program, lift);
  const base = s.lcw ?? s.next?.weight ?? settings.barLb;
  const notes: string[] = [];
  const cues: string[] = [];
  let kind: PrescriptionKind;
  let weight: number;
  let sets = n.sets;
  let reps = n.reps;
  let scheme: 'normal' | 'short' = 'normal';
  let calibration: CalibrationPlan | null = null;
  let backoff: BackoffPlan | null = null;
  let single: SinglePlan | null = null;
  let stageNote: string | null = null;
  let restFrom: LiftState['lastEffort'] = s.lastEffort;
  const top = isMainLift(lift) ? s.top : null;
  const heavyDay = role === null || role === 'heavy';

  if (returning) {
    kind = 'painReturn';
    weight = pctWeight(ctx, base, program.safety.painReturnFraction, lift);
    if (weekType !== 'normal' && READINGS.PAIN_RETURN_TAKES_WEEK_SETS) {
      // Q21: inside a light or floor week, the return takes that week's sets.
      const r = reducedScheme(program, lift, weekType === 'floor' ? 'floorWeek' : 'lightWeek');
      sets = r.sets;
      reps = r.reps;
    }
    notes.push(`Return session at ${Math.round(program.safety.painReturnFraction * 100)}%.`);
  } else if (s.needsCalibration && CALIBRATED.has(lift)) {
    const c = program.calibration[lift as CalibratedLift];
    kind = 'calibration';
    weight = settings.barLb;
    reps = c.repsPerSet;
    calibration = {
      repsPerSet: c.repsPerSet,
      startWeight: settings.barLb,
      stepFast: c.stepLbFast,
      stepSlowing: c.stepLbSlowing,
      buttons: [...c.buttons],
      workSets: n.sets,
    };
  } else if (top && weekType === 'floor') {
    // Section 18: the top set alone on its heavy day, and 2×5 at 80% on the others.
    kind = 'floor';
    weight = heavyDay ? base : pctWeight(ctx, base, READINGS.TOP_SET_EASY_FRACTION, lift);
    sets = heavyDay ? 1 : 2;
    reps = 5;
  } else if (top && weekType === 'light') {
    kind = 'lightWeek';
    weight = pctWeight(ctx, base, READINGS.TOP_SET_EASY_FRACTION, lift);
    sets = lift === 'deadlift' ? 1 : 2;
    reps = 5;
  } else if (top && heavyDay) {
    kind = 'top';
    weight = topSetWeight(st, s, date, opts, inv);
    sets = 1;
    reps = top.reps;
    if (s.jumpNote && weight === top.weight && top.basis.steps > 0) notes.push(s.jumpNote);
    notes.push(`Top set of ${reps}: aim to finish with a rep or two left.`);
    if (top.reps === 3) stageNote = 'Triples after a stall on fives';
    const fraction = READINGS.TOP_SET_BACKOFF_FRACTION;
    const bw = pctWeight(ctx, weight, fraction, lift);
    backoff = {
      weight: bw,
      sets: backoffSets(s, insideBreak(program, date) !== null),
      reps: top.reps,
      plates: platesPerSide(bw, inv) ?? [],
      restSec: READINGS.TOP_SET_BACKOFF_REST_SEC,
      fraction,
    };
    const est = estimatedMax(s.history);
    if (est) {
      const sw = pctWeight(ctx, est.estimate, READINGS.HEAVY_SINGLE_FRACTION, lift);
      const dueOn = addDays(top.lastSingleOn ?? top.since, READINGS.MAX_CHECK_EVERY_DAYS);
      single = {
        weight: sw,
        plates: platesPerSide(sw, inv) ?? [],
        warmups: warmupSets(lift, sw, settings.barLb, program).map((w) => ({ ...w, plates: platesPerSide(w.weight, inv) ?? [] })),
        due: date >= dueOn,
        dueOn,
      };
    }
  } else if (top && lift === 'squat' && role === 'light') {
    const ld = program.lightSquatDay;
    kind = 'lightDay';
    weight = pctWeight(ctx, top.ref, ld.fractionOfMostRecentHeavySquat, 'squat');
    sets = ld.sets;
    reps = ld.reps;
    restFrom = 'rir3to4';
  } else if (top) {
    // The lighter days: no rating and no progression.
    kind = 'medium';
    restFrom = 'rir3to4';
    if (lift === 'squat') {
      weight = top.ref;
      sets = READINGS.SQUAT_MEDIUM.sets;
      reps = READINGS.SQUAT_MEDIUM.reps;
      notes.push('Medium day: triples at your last top-set weight. They should feel easy.');
    } else if (lift === 'bench') {
      const v = READINGS.BENCH_VOLUME;
      weight = pctWeight(ctx, top.ref, v.fraction, lift);
      sets = v.sets;
      reps = v.reps;
      notes.push(`Lighter day: ${Math.round(v.fraction * 100)}% of your last top set.`);
      cues.push('Pause each rep on the chest for a one-count.');
    } else {
      const f = role === 'light' ? READINGS.PRESS_LIGHT_FRACTION : READINGS.PRESS_MEDIUM_FRACTION;
      weight = pctWeight(ctx, top.ref, f, lift);
      notes.push(`Lighter day: ${Math.round(f * 100)}% of your last top set. It should feel easy.`);
    }
  } else if (weekType === 'floor') {
    const r = reducedScheme(program, lift, 'floorWeek');
    kind = 'floor';
    weight = base;
    sets = r.sets;
    reps = r.reps;
  } else if (weekType === 'light') {
    const r = reducedScheme(program, lift, 'lightWeek');
    kind = 'lightWeek';
    weight = pctWeight(ctx, base, program.deload.lightWeek.fractionOfLcw, lift);
    sets = r.sets;
    reps = r.reps;
  } else if (s.stage === 'GRADUATED') {
    // The prefill: the last completed weight and sets, or a layoff's drop from them.
    const prefill = s.next ?? s.lastCompleted ?? { weight: base, sets: n.sets, reps: n.reps };
    kind = 'graduated';
    weight = prefill.weight;
    sets = prefill.sets;
    reps = prefill.reps;
  } else if (lift === 'squat' && (role === null ? isLightSquatDay(st, s, date) : role === 'light' && lightSquatOn(s, date))) {
    const ld = program.lightSquatDay;
    kind = 'lightDay';
    weight = pctWeight(ctx, s.lastHeavyWeight ?? base, ld.fractionOfMostRecentHeavySquat, 'squat');
    sets = ld.sets;
    reps = ld.reps;
  } else {
    kind = 'heavy';
    const next = heavyNext(st, s, date, opts, inv);
    weight = next.weight;
    sets = next.sets;
    reps = next.reps;
    scheme = next.scheme;
    if (s.jumpNote && next.fromJump) notes.push(s.jumpNote);
  }

  if (lift === 'deadlift' && kind !== 'calibration') {
    const cue = deadliftBlocksCue(weight, program);
    if (cue) cues.push(cue);
  }

  const warmups =
    kind === 'calibration'
      ? []
      : warmupSets(lift, weight, settings.barLb, program).map((w) => ({ ...w, plates: platesPerSide(w.weight, inv) ?? [] }));

  return {
    slot,
    lift,
    label: liftLabel(program, lift),
    kind,
    weight,
    sets,
    reps,
    plates: platesPerSide(weight, inv) ?? [],
    warmups,
    stage: s.stage,
    round: s.round,
    stageLabel: kind === 'top' ? stageNote : kind === 'heavy' || kind === 'graduated' ? stageLabel(s, weight, sets, reps) : null,
    restSec: restDefaultSec(restFrom ?? null, { shortSets: scheme === 'short' }, program),
    shortSets: scheme === 'short',
    cues,
    notes,
    layoffHeavyWeight: kind === 'heavy' || kind === 'top' ? heavyWarmupWeight(s, ctx) : null,
    calibration,
    backoff,
    single,
    skipOnLongDay: false,
  };
}

/** In the rotation, a novice squat's Day 2 is light once section 6 has switched the light day on. */
function lightSquatOn(s: LiftState, date: LocalDate): boolean {
  return s.smallJumpReachedOn !== null && date > s.smallJumpReachedOn && s.stage !== 'GRADUATED';
}

/**
 * program.json words the calibration for dips on day one. After a long layoff
 * both movements start at a set number (section 11), and chins have no
 * upper-arms-parallel depth cue.
 */
export function calibrationText(dipText: string, lift: AssistLiftId, start: number, recalibrating: boolean): string {
  if (lift === 'dip' && !recalibrating) return dipText;
  const steps = dipText.slice(dipText.indexOf('. ') + 2);
  const body = lift === 'chin' ? steps.replace(/, stopping at upper arms parallel\.$/, '.') : steps;
  return `Start at ${formatLb(start)} lb of help. ${body}`;
}

function buildAssistMovement(
  st: EngineState,
  assist: Record<AssistLiftId, AssistState>,
  lift: AssistLiftId,
  date: LocalDate,
  workout: Workout,
  weekType: WeekType,
): AssistMovementPlan {
  const program = st.program;
  const ap = program.assistance;
  const a = assist[lift];
  const kind = weekType === 'light' ? 'lightWeek' : 'heavy';
  const sets = kind === 'lightWeek' ? ap.lightWeekRounds : ap.sets;
  let view: AssistState = a;
  let calibration: AssistMovementPlan['calibration'] = null;
  if (a.needsCalibration) {
    const chin = assist.chin;
    const chinNow = chin.mode === 'LOAD' || chin.mode === 'REPS_BUILD' ? chin.assistance : 0;
    const start = a.calibrationStart ?? (lift === 'dip' ? chinNow : a.assistance);
    calibration = { start, step: 10, closeStep: 5, instructions: calibrationText(ap.calibration.dip, lift, start, a.calibrationStart !== null) };
    view = { ...a, assistance: start, mode: 'LOAD', addedLoad: 0 };
  } else if (kind === 'lightWeek') {
    view = addAssistance(a, ap.lightWeekExtraLb);
  }
  const bw = latestBodyweight(st, date);
  const neg = ap.negatives;
  const chinDay = st.settings.splitChinsDips || workout === neg.onWorkout;
  const negatives =
    lift === 'chin' &&
    kind === 'heavy' &&
    !a.needsCalibration &&
    view.assistance > neg.whenAssistanceAboveLb &&
    view.assistance <= neg.whenAssistanceAtMostLb &&
    chinDay
      ? neg.reps
      : 0;
  const cues = [`Lower each rep over about ${ap.eccentricSeconds} seconds.`];
  if (lift === 'dip') {
    const pw = programWeek(date, program.athlete.startDate);
    cues.push(pw <= ap.dipDepthCue.throughProgramWeek ? ap.dipDepthCue.early : ap.dipDepthCue.later);
  }
  return {
    lift,
    label: program.lifts[lift].label,
    kind,
    mode: view.mode,
    assistance: view.assistance,
    addedLoad: view.addedLoad,
    targetReps: targetRepsFor(view, sets),
    effectiveLoad: bw ? bw.lb - view.assistance + view.addedLoad : null,
    bodyweightLb: bw?.lb ?? null,
    bodyweightDate: bw?.date ?? null,
    bodyweightStale: bw ? daysBetween(bw.date, date) > 14 : false,
    negatives,
    cues,
    calibration,
  };
}

export function buildSessionPlan(st: EngineState, date: LocalDate, opts: PrescribeOptions = {}): SessionPlan {
  const program = st.program;
  const settings = st.settings;
  const inv = inventoryFrom(settings);
  const weekType = weekTypeOn(st, date);
  const pw = programWeek(date, program.athlete.startDate);
  const prev = lastSession(st);
  const daysAway = prev ? daysBetween(prev.date, date) : null;

  // Steps 1 to 3: week type, missed training, check-ins and pain.
  const lifts = cloneLifts(st.lifts);
  const assist = cloneAssist(st.assist);
  applyMissedTraining(st, lifts, assist, daysAway);
  for (const lift of BARBELL_LIFTS) {
    const s = lifts[lift];
    if (READINGS.UNANSWERED_FOOD_LEVER_IS_NO && s.pendingFoodLever && s.pendingFoodLever.date < date) {
      resolveFoodLever(s, false, { program, inv });
    }
  }
  for (const lift of opts.checkIns?.jointPain ?? []) lifts[lift] = { ...lifts[lift], pain: 'paused' };

  // Steps 4 to 6: prescriptions, slot changes, rounding, plates, and warm-ups.
  // Section 18: once a main lift is on top sets, the three-day rotation sets the slots. The stored
  // letter keeps alternating until the press and bench press have moved, then follows the day.
  const rotationDay = nextRotationDay(st, lifts);
  const upperMoved = lifts.press.top !== null || lifts.bench.top !== null;
  const workout: Workout = rotationDay !== null && upperMoved ? (rotationDay === 2 ? 'A' : 'B') : nextWorkout(st);
  const planned: LiftPlan[] = [];
  const paused: PausedLiftPlan[] = [];
  const waiting: WaitingLiftPlan[] = [];
  for (const { slot, lift, role } of slotLifts(st, lifts, date, workout, weekType, rotationDay)) {
    const s = lifts[lift];
    if (READINGS.CALIBRATION_WAITS_FOR_NORMAL_WEEK && weekType !== 'normal' && s.needsCalibration && CALIBRATED.has(lift)) {
      waiting.push({ slot, lift, label: liftLabel(program, lift), message: WAITS_FOR_NORMAL_WEEK });
      continue;
    }
    const answer = opts.painAnswers?.[lift];
    if (s.pain === 'paused' && answer !== 'gone') {
      paused.push({
        slot,
        lift,
        label: liftLabel(program, lift),
        message: answer === 'stillThere' ? program.safety.pausedLiftStillThere : 'Paused after a pain stop.',
        question: program.safety.pausedLiftQuestion.replace('{lift}', liftNoun(program, lift)),
      });
      continue;
    }
    if (s.pain !== 'none') applyOwnGap(st, s, date);
    planned.push(buildLiftPlan(st, s, slot, date, weekType, opts, s.pain !== 'none', role));
  }
  // Section 14's fourth cut: with a moved press in the session, the pull-choice lift is the one to skip.
  if (rotationDay !== null && lifts.press.top && planned.some((l) => l.lift === 'press')) {
    for (const l of planned) if (l.lift === settings.pullChoice) l.skipOnLongDay = true;
  }

  let assistBlock: AssistBlockPlan | null = null;
  if (weekType !== 'floor') {
    const rounds = weekType === 'light' ? program.assistance.lightWeekRounds : program.assistance.sets;
    const restSec = restDefaultSec(null, { assistBlock: true }, program);
    if (opts.equipmentDown?.includes('assistMachine')) {
      assistBlock = {
        rounds,
        restSec,
        chin: null,
        dip: null,
        substitutions: program.workouts.substitutions.assistMachineDown.map((x) => ({
          exercise: x.exercise,
          sets: x.sets,
          reps: x.reps,
          repsToSpare: x.repsToSpare,
          replaces: x.replaces as AssistLiftId,
        })),
      };
    } else {
      const split = settings.splitChinsDips;
      const days = program.workouts.splitChinsDipsWhenAchy;
      assistBlock = {
        rounds,
        restSec,
        chin: !split || workout === days.chin ? buildAssistMovement(st, assist, 'chin', date, workout, weekType) : null,
        dip: !split || workout === days.dip ? buildAssistMovement(st, assist, 'dip', date, workout, weekType) : null,
        substitutions: null,
      };
    }
  }

  const n = program.nutritionPrompts;
  const foodLines = [n.liftingDay, ...(st.foodLever.on ? [n.foodLeverOnLiftingDay] : [])];
  const notes = program.safety.sorenessNoteProgramWeeks.includes(pw) ? [program.safety.sorenessNote] : [];
  const askFlat = st.flat.askPending;
  const start = program.checkIns.liftingStart.map((c) => ({ ...c }));
  if (askFlat) start.push({ ...program.checkIns.afterIntervals });

  const plan: SessionPlan = {
    date,
    workout,
    rotationDay,
    weekType,
    programWeek: pw,
    daysAway,
    missedBand: missedBand(daysAway),
    lifts: planned,
    paused,
    waiting,
    assist: assistBlock,
    beforeLifting: program.workouts.beforeLifting,
    afterLiftingSpin: null,
    checkIns: { start, end: program.checkIns.liftingEnd.map((c) => ({ ...c })) },
    askFlatFromIntervals: askFlat,
    pendingQuestions: BARBELL_LIFTS.filter((l) => lifts[l].pendingFoodLever).map((l) => ({
      kind: 'foodLever' as const,
      lift: l,
      question: program.stallLadder.foodLever.question,
    })),
    notes,
    foodLines,
    needsConsecutiveConfirm: st.sessions.some((r) => r.date === addDays(date, -1)),
    sameDayWarning: st.sessions.some((r) => r.date === date),
  };

  // Section 2: the optional spin, only if the session still ends inside 80 minutes.
  const phase = phaseDef(program, conditioningPlan(st, date).conditioningWeek);
  if (phase.afterLiftMin > 0 && weekType !== 'floor') {
    const withSpin = { ...plan, afterLiftingSpin: { minutes: phase.afterLiftMin, optional: true } };
    if (projectedSessionMin(withSpin) <= program.schedule.maxSessionMinutes) return withSpin;
  }
  return plan;
}
