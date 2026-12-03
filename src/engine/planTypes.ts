// What the engine returns to the UI (SPEC.md section 3).

import type {
  AssistLiftId,
  AssistMode,
  BarbellLiftId,
  ConditioningSessionEvent,
  LiftId,
  LiftingSessionEvent,
  LocalDate,
  PrescriptionKind,
  RotationDay,
  Stage,
  SuggestionKind,
  WeekType,
  Workout,
} from './types';

export interface WarmupSet {
  weight: number;
  reps: number;
  plates: number[];
}

export interface CalibrationPlan {
  repsPerSet: number;
  startWeight: number;
  stepFast: number;
  stepSlowing: number;
  buttons: string[];
  /** Total work sets once the ramp ends (the slowed set counts as the first). */
  workSets: number;
}

/** The back-off sets after a top set (section 18). */
export interface BackoffPlan {
  weight: number;
  sets: number;
  reps: number;
  plates: number[];
  restSec: number;
  /** Of the top set's weight, so the card can follow a changed top set. */
  fraction: number;
}

/** A heavy single he can do in place of today's top set (section 18). */
export interface SinglePlan {
  weight: number;
  plates: number[];
  warmups: WarmupSet[];
  /** A check is due: 84 days since the lift moved to top sets, or since its last single. */
  due: boolean;
  dueOn: LocalDate;
}

export interface LiftPlan {
  slot: number;
  lift: BarbellLiftId;
  label: string;
  kind: PrescriptionKind;
  weight: number;
  sets: number;
  reps: number;
  plates: number[];
  warmups: WarmupSet[];
  stage: Stage;
  round: number;
  /** Shown when the stage isn't NORMAL, as in "Bridge: 5×3 at 250". */
  stageLabel: string | null;
  restSec: number;
  /** Bridge short sets: their rest never drops under the floor (section 14). */
  shortSets: boolean;
  cues: string[];
  notes: string[];
  /** 22-to-60-day return: the work weight if "Did that warm-up feel heavy?" is yes. */
  layoffHeavyWeight: number | null;
  calibration: CalibrationPlan | null;
  /** Back-off sets after a top set, or null. */
  backoff: BackoffPlan | null;
  /** The heavy single on offer in place of a top set, or null. */
  single: SinglePlan | null;
  /** Section 14's fourth cut skips this lift on a long day, so the press stays. */
  skipOnLongDay: boolean;
}

export interface PausedLiftPlan {
  slot: number;
  lift: BarbellLiftId;
  label: string;
  message: string;
  /** Ask "Is the <lift> pain gone?" before the session. */
  question: string;
}

/** A lift that still needs calibration, sitting out a light or floor week (Q20). */
export interface WaitingLiftPlan {
  slot: number;
  lift: BarbellLiftId;
  label: string;
  message: string;
}

export interface AssistMovementPlan {
  lift: AssistLiftId;
  label: string;
  kind: 'heavy' | 'lightWeek';
  mode: AssistMode;
  assistance: number;
  addedLoad: number;
  targetReps: number[];
  /** Bodyweight minus assistance, or plus belt weight. */
  effectiveLoad: number | null;
  bodyweightLb: number | null;
  bodyweightDate: LocalDate | null;
  /** The latest weigh-in is more than 14 days old. */
  bodyweightStale: boolean;
  negatives: number;
  cues: string[];
  calibration: { start: number; step: number; closeStep: number; instructions: string } | null;
}

export interface SubstitutionPlan {
  exercise: string;
  sets: number;
  reps: number | null;
  repsToSpare: number;
  replaces: AssistLiftId;
}

export interface AssistBlockPlan {
  rounds: number;
  restSec: number;
  chin: AssistMovementPlan | null;
  dip: AssistMovementPlan | null;
  substitutions: SubstitutionPlan[] | null;
}

export type MissedBand = 'normal' | 'repeat' | 'drop' | 'dropAskWarmup' | 'restartLight';

export interface PendingQuestion {
  kind: 'foodLever';
  lift: BarbellLiftId;
  question: string;
}

export interface SessionPlan {
  date: LocalDate;
  workout: Workout;
  /** The day of section 18's rotation, or null while sessions still alternate A and B. */
  rotationDay: RotationDay | null;
  weekType: WeekType;
  programWeek: number;
  daysAway: number | null;
  missedBand: MissedBand | null;
  lifts: LiftPlan[];
  paused: PausedLiftPlan[];
  /** Lifts waiting for a normal week to calibrate (Q20). */
  waiting: WaitingLiftPlan[];
  assist: AssistBlockPlan | null;
  beforeLifting: string;
  afterLiftingSpin: { minutes: number; optional: boolean } | null;
  checkIns: { start: { id: string; text: string }[]; end: { id: string; text: string }[] };
  askFlatFromIntervals: boolean;
  pendingQuestions: PendingQuestion[];
  notes: string[];
  foodLines: string[];
  needsConsecutiveConfirm: boolean;
  sameDayWarning: boolean;
}

export interface ConditioningPlan {
  date: LocalDate;
  conditioningWeek: number;
  phase: number;
  /** The phase's range. */
  range: [number, number];
  /** Lowest choice on the stepper: 20 minutes when short on time. */
  minMinutes: number;
  targetMinutes: number;
  intervals: number;
  maxIntervals: number;
  /** Why there are no intervals today, when the phase would have them. */
  noIntervalsReason: string | null;
  layout: { easyBeforeSec: number; intervalBlockSec: number; easyAfterSec: number } | null;
  machines: { easy: 'air bike' | 'treadmill walk'; intervals: 'SkiErg' | 'air bike' | null };
  /** The screening note must be acknowledged before this interval session starts. */
  screeningGate: boolean;
  layoffDrop: 'none' | 'phase' | 'restart';
}

export type DayKind = 'lifting' | 'conditioning' | 'off' | 'sick';
export type DayStatus = 'planned' | 'done' | 'missed' | 'off' | 'skipped';

export interface Banner {
  kind: SuggestionKind;
  message: string;
  lift?: LiftId;
}

/** "Do yesterday's workout today" (section 1, Q26): what moving yesterday's missed lifting session would do. */
export interface YesterdayMove {
  /** Yesterday: a lifting day missed with nothing logged. */
  missed: DayPlan;
  /** The sessions from today through Sunday once it moves, today's lifting first. */
  after: DayPlan[];
}

export interface DayPlan {
  date: LocalDate;
  weekday: number;
  weekType: WeekType;
  programWeek: number;
  kind: DayKind;
  status: DayStatus;
  /** What "Swap today" would start instead, or null when no swap is available. */
  swapTo: 'lifting' | 'conditioning' | null;
  /** On a skipped day, the skip, so it can be undone (section 1). */
  skipId: string | null;
  /** Why it was skipped: "No time today" (`time`), or moved to the next day after it was missed (`moved`, Q26). */
  skipReason: 'time' | 'moved' | null;
  needsConsecutiveConfirm: boolean;
  workout: Workout | null;
  /** The day of section 18's rotation, when it's running. The screens show it in place of the workout letter. */
  rotationDay: RotationDay | null;
  /** "Squat 3×5 · 115" lines. */
  summary: string[];
  /** A later planned lifting day in a week summary: its letter follows alternation, and its weights wait on the sessions before it. */
  projected: boolean;
  conditioning: ConditioningPlan | null;
  loggedLifting: LiftingSessionEvent[];
  loggedConditioning: ConditioningSessionEvent[];
  /** Extra easy minutes logged that day (section 8): shown, and added to the weekly bar, but never the day's session. */
  extraConditioning: ConditioningSessionEvent[];
  message: string | null;
  notes: string[];
  foodLines: string[];
  calendarNote: string | null;
  banners: Banner[];
}

export interface WeekSummary {
  weekStart: LocalDate;
  weekType: WeekType;
  days: DayPlan[];
  liftingDone: number;
  conditioningDone: number;
  conditioningMinutes: number;
  conditioningTargetMinutes: number;
  calendarNotes: { date: LocalDate; label: string }[];
}
