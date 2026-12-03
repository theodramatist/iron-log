// Readings of RULES.md where it was ambiguous (CLAUDE.md, ground rule 1).
// The owner decided Q1 through Q21 on 2026-11-03, asked for Q22 and Q23 on
// 2026-11-04, Q24 on 2026-11-09, Q26 and Q27 on 2026-11-14, Q28 through Q30 on 2026-11-16, Q31 on 2026-11-29, and Q32 on 2026-12-02. Each decision is an [app rule]
// in the RULES.md section named, and its number matches QUESTIONS.md. New
// questions get a constant here and an entry there.

export const READINGS = {
  /** Q1 (section 5, T29): a failure after the food lever's extra round still checks the maintenance-break hold first. */
  HOLD_CHECK_AFTER_FOOD_LEVER_ROUND: true,

  /** Q2 (section 6): only made sessions that took a progression step change the light-day and once-a-week count. */
  LIGHT_DAY_COUNT_ONLY_PROGRESSION_STEPS: true,

  /** Q3 (section 14): rest defaults for power cleans and rows, in seconds. */
  REST_CRISP_SEC: 150,
  REST_NOT_CRISP_SEC: 210,

  /** Q4 (section 3): work sets logged at different weights count as the lowest attempted weight. */
  MIXED_WORK_WEIGHTS_USE_LOWEST: true,

  /** Q5 (section 8): sessions under 20 minutes still add their minutes to the weekly bar. */
  SHORT_SESSIONS_COUNT_TOWARD_WEEKLY_BAR: true,

  /** Q6 (section 9): a calibration day's work sets (bench, rows, cleans) and rounds (dips) progress like any heavy session. */
  CALIBRATION_DAY_PROGRESSES: true,

  /** Q7 (section 10): a floor week covers its whole calendar week, Monday through Sunday. */
  FLOOR_WEEK_IS_CALENDAR_WEEK: true,

  /** Q8 (section 8, T95): only Thursday's session has intervals. A week with no Thursday session has none. */
  INTERVALS_ON_THURSDAY_ONLY: true,

  /** Q9 (section 5): one food-lever answer applies to every lift waiting on the question. */
  FOOD_LEVER_ANSWER_APPLIES_TO_ALL_PENDING: true,

  /** Q10 (section 5): a food-lever question still unanswered when the next lifting session is logged counts as No. */
  UNANSWERED_FOOD_LEVER_IS_NO: true,

  /** Q11 (section 4): a made lift with no effort rating takes the smallest table row (cleans and rows: the 2.5-lb jump). */
  MISSING_RATING_IS_GRIND: true,

  /** Q12 (section 7): without 5-lb assistance steps, "made with room" takes off the machine's stack step. */
  NO_FIVE_LB_STEPS_USE_STACK_STEP: true,

  /** Q13 (section 11, T96): after more than 60 days, chins recalibrate starting this much above their old setting, belt off first. */
  CHIN_RECALIBRATION_EXTRA_LB: 30,

  /** Q14 (sections 11 and 17): an 8-to-60-day layoff keeps a graduated lift graduated and drops only its prefill. */
  GRADUATED_SURVIVES_SHORT_LAYOFF: true,

  /** Q15 (sections 0, 11, 12; T67 and T70): a pain-stopped session is the lift's last heavy session for the return rule. */
  PAIN_STOP_COUNTS_AS_LAST_HEAVY: true,

  /** Q16 (section 11): a fresh novice run after 60 days also clears hasBeenNotCrisp for cleans and rows. */
  FRESH_RUN_CLEARS_NOT_CRISP: true,

  /** Q17 (sections 3 and 17): the restart weight the Lifts screen suggests for a graduated lift, as a fraction of its last weight. */
  RESTART_SUGGESTED_FRACTION: 0.9,

  /** Q19 (sections 5 and 13): the early-stall note lasts as long as its stall, and clears once the food lever turns on. */
  EARLY_STALL_NOTE_ENDS_WITH_STALL: true,

  /** Q20 (sections 9 and 10): a bench, row, or clean that still needs calibration sits out a light or floor week. */
  CALIBRATION_WAITS_FOR_NORMAL_WEEK: true,

  /** Q21 (sections 10 and 12): a pain return inside a light or floor week takes that week's sets at the return weight. */
  PAIN_RETURN_TAKES_WEEK_SETS: true,

  /** Q22 (sections 1, 6, and 8; T97 to T104): "No time today" moves a skipped lifting session, and the rest of its week, a day later, through Sunday. */
  NO_TIME_SKIP_MOVES_WEEK: true,

  /** Q23 (section 14): the rest timer can take how many reps were left on the set just logged, and a short set starts the missed rest. */
  REST_FROM_SET_JUST_DONE: true,

  /** Q24 (section 8, T105 to T107): extra easy minutes count toward the weekly bar, never as a planned session. Q27 widens what they count toward. */
  EXTRA_MINUTES_COUNT_ONLY_TOWARD_BAR: true,

  /** Q26 (section 1, T108): the day after lifting is missed with nothing logged, it can move to that day, and the rest of the week with it. */
  MISSED_LIFTING_MOVES_TO_NEXT_DAY: true,

  /** Q27 (section 8, T106): an extra ride of 20 minutes or more counts as one of the week's two conditioning sessions for conditioning weeks and the layoff rule. */
  EXTRA_MINUTES_COUNT_TOWARD_CONDITIONING_WEEKS: true,

  /** Q28 (SPEC sections 5.3 and 5.6, T110): days between waist checks. The first is due at the first lifting session. */
  WAIST_CHECK_EVERY_DAYS: 14,

  /** Q29 (SPEC sections 5.3 and 5.6, T111): days between weigh-ins, asked for with the waist check. Setup's weight is the first. */
  WEIGH_IN_EVERY_DAYS: 14,

  /** Q30 (section 7, T112): a chin or dip setting he changes is the session's setting, so every mode goes on from what he used. */
  ASSIST_FROM_LOGGED_SETTING: true,

  /**
   * Q31 (SPEC section 5.3, T113): the share of bodyweight that rises with the bar in a squat, for the total-load
   * line. Feet and shins are about 12% of body mass and the thighs rise only partway (Winter's segment table).
   */
  SQUAT_BODYWEIGHT_SHARE: 0.85,

  // Q32 (section 18, T114 to T123): after the novice run.
  /** The squat, press, bench press, and deadlift move to top sets when section 5 graduates them. */
  TOP_SETS_AFTER_NOVICE: true,
  /** One step of top-set progression, in pounds. */
  TOP_SET_INCREMENT_LB: { squat: 5, deadlift: 5, bench: 2.5, press: 1 },
  /** Back-off sets: this fraction of the top set, and this many, with one more on triples, after a reset, or in a maintenance break. */
  TOP_SET_BACKOFF_FRACTION: 0.9,
  TOP_SET_BACKOFF_SETS: { squat: 2, bench: 2, press: 2, deadlift: 1 },
  TOP_SET_BACKOFF_REST_SEC: 150,
  /** A stall on fives moves to triples at this multiple of the stalled weight. */
  TRIPLES_FACTOR: 1.06,
  /** A stall on triples resets to this fraction of the last five made. */
  TOP_SET_RESET_FRACTION: 0.9,
  /** After a reset, days allowed to pass the old top set before the review note. */
  TOP_SET_REVIEW_DAYS: 42,
  /** The lighter days, as fractions of the last top set (the squat's light day uses program.json's 80%). */
  PRESS_LIGHT_FRACTION: 0.85,
  PRESS_MEDIUM_FRACTION: 0.9,
  SQUAT_MEDIUM: { sets: 3, reps: 3 },
  /** The owner's research report gave the paused bench by feel (2 to 3 reps left). 85% is this plan's number. */
  BENCH_VOLUME: { fraction: 0.85, sets: 3, reps: 6 },
  /** A light week, and a floor week's lighter days, for a lift on top sets: 2×5 at this fraction of lcw. */
  TOP_SET_EASY_FRACTION: 0.8,
  /** Suggest a light week after this many calendar weeks in a row with lifting and no light or floor week. */
  EASY_WEEK_AFTER_WEEKS: 5,
  /** A heavy single: this fraction of the estimated max, offered as due this many days after the move or the last single. */
  HEAVY_SINGLE_FRACTION: 0.93,
  MAX_CHECK_EVERY_DAYS: 84,
  /** Single-rep goals in pounds: about a year out, and the long-term marks. Display only. */
  PLATE_GOALS: {
    year: { press: 135, bench: 225, squat: 315, deadlift: 405 },
    stretch: { press: 225, bench: 315, squat: 405, deadlift: 495 },
  },

  /** Q18 (section 14): time projection estimates, in seconds. */
  BIKE_WARMUP_SEC: 300,
  WARMUP_SET_SEC: 75,
  WORK_SET_SEC: 45,
  LIFT_CHANGE_SEC: 120,
  ASSIST_SET_SEC: 40,
  SPIN_SEC: 600,
  CHINS_BETWEEN_PRESS_MIN_REST_SEC: 180,
} as const;
