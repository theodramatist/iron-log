// RULES.md section 18: after the novice run (Q32). Top sets, the three-day
// rotation, stalls, easy weeks, and the estimated max.
import { describe, expect, it } from 'vitest';
import { strengthEstimates, timeGuard, type SessionPlan } from '../src/engine';
import { PROGRAM, buildLog, made, madeAt, missed, single, type Log } from './helpers/log';

const ids = (p: SessionPlan) => p.lifts.map((l) => l.lift);
const lift = (p: SessionPlan, id: string) => {
  const lp = p.lifts.find((l) => l.lift === id);
  if (!lp) throw new Error(`${id} isn't in the plan`);
  return lp;
};

/** Press 100, bench 150, squat 200, deadlift 300, with the press and bench moved on Tuesday 2026-11-03. */
function upperMoved(o: Parameters<typeof buildLog>[0] = {}): Log {
  return buildLog(o)
    .override('2026-11-03', 'squat', 'lcw', 200)
    .override('2026-11-03', 'press', 'lcw', 100)
    .override('2026-11-03', 'bench', 'lcw', 150)
    .override('2026-11-03', 'deadlift', 'lcw', 300)
    .override('2026-11-03', 'press', 'topSets', 100);
}

/** One rotation: Day 1 on `d1` with `bench`, then empty Days 2 and 3 two and five days later. */
function rotation(log: Log, d1: string, results: Parameters<Log['lift']>[1], d2: string, d3: string): Log {
  return log.lift(d1, results).lift(d2).lift(d3);
}

describe('§18 After the novice run', () => {
  it('T114 Moving to top sets', () => {
    const log = upperMoved();
    expect(log.state('press')).toMatchObject({ stage: 'GRADUATED', top: { reps: 5, weight: 100, ref: 100, lastFive: 100 } });
    expect(log.state('bench')).toMatchObject({ stage: 'GRADUATED', top: { reps: 5, weight: 150, strikes: 0, resets: 0 } });
    expect(log.state('squat')).toMatchObject({ stage: 'NORMAL', top: null });

    const d1 = log.plan('2026-11-04');
    expect(d1.rotationDay).toBe(1);
    expect(ids(d1)).toEqual(['squat', 'bench', 'press', 'row']);
    expect(lift(d1, 'squat')).toMatchObject({ kind: 'heavy', weight: 200, sets: 3, reps: 5, backoff: null });
    expect(lift(d1, 'bench')).toMatchObject({ kind: 'top', weight: 150, sets: 1, reps: 5, backoff: { weight: 135, sets: 2, reps: 5 } });
    expect(lift(d1, 'press')).toMatchObject({ kind: 'medium', weight: 85, sets: 3, reps: 5, backoff: null });
    expect(log.day('2026-11-04', '2026-11-04')).toMatchObject({ rotationDay: 1 });
    expect(log.day('2026-11-04', '2026-11-04').summary.slice(0, 3)).toEqual([
      'Squat 3×5 · 200',
      'Bench press 1×5 · 150, then 2×5 · 135',
      'Press 3×5 · 85 · lighter day',
    ]);

    log.lift('2026-11-04', { squat: made('rir1to2'), bench: made('rir1to2'), press: made() });
    expect(log.sessionOn('2026-11-04')).toMatchObject({ rotationDay: 1, workout: 'B' });
    const d2 = log.plan('2026-11-06');
    expect(d2.rotationDay).toBe(2);
    expect(ids(d2)).toEqual(['squat', 'press', 'deadlift']);
    expect(lift(d2, 'squat')).toMatchObject({ kind: 'heavy', weight: 205 });
    expect(lift(d2, 'press')).toMatchObject({ kind: 'top', weight: 100, sets: 1, reps: 5, backoff: { weight: 90, sets: 2, reps: 5 } });
    expect(lift(d2, 'deadlift')).toMatchObject({ kind: 'heavy', weight: 300, sets: 1, reps: 5 });

    log.lift('2026-11-06', { squat: made('rir1to2'), press: made('rir1to2'), deadlift: made('rir1to2') });
    expect(log.sessionOn('2026-11-06')).toMatchObject({ rotationDay: 2, workout: 'A' });
    const d3 = log.plan('2026-11-09');
    expect(d3.rotationDay).toBe(3);
    expect(ids(d3)).toEqual(['squat', 'bench', 'press', 'row']);
    expect(lift(d3, 'bench')).toMatchObject({ kind: 'medium', weight: 127.5, sets: 3, reps: 6 });
    expect(lift(d3, 'bench').cues.join(' ')).toContain('Pause each rep on the chest');
    expect(lift(d3, 'press')).toMatchObject({ kind: 'medium', weight: 90, sets: 3, reps: 5 });

    log.lift('2026-11-09', { bench: missed(), press: made() });
    const again = log.plan('2026-11-11');
    expect(again.rotationDay).toBe(1);
    // The lighter days changed nothing: the bench is due the step its top set earned.
    expect(lift(again, 'bench')).toMatchObject({ kind: 'top', weight: 152.5 });
    expect(log.state('press')?.top).toMatchObject({ weight: 101, ref: 100 });
  });

  it('T114 a press that finishes its novice ladder takes the bench with it', () => {
    const log = buildLog()
      .lift('2027-01-04')
      .override('2027-01-04', 'bench', 'lcw', 150)
      .lift('2027-01-08', { press: madeAt(100, 'rir3to4') })
      .lift('2027-01-11')
      .lift('2027-01-15', { press: missedAt105() })
      .lift('2027-01-18')
      .lift('2027-01-22', { press: missedAt105() })
      .lift('2027-01-25')
      .lift('2027-01-29', { press: missed() }) // reset to 92.5
      .lift('2027-02-01')
      .lift('2027-02-05', { press: made('rir1to2') })
      .lift('2027-02-08')
      .lift('2027-02-12', { press: missed() })
      .lift('2027-02-15');
    expect(log.plan('2027-02-19').rotationDay).toBeNull();
    log.lift('2027-02-19', { press: missed() }); // a stall at 95, at or below 105
    expect(log.state('press')).toMatchObject({ stage: 'GRADUATED', top: { reps: 5, weight: 92.5 } });
    expect(log.state('bench')).toMatchObject({ stage: 'GRADUATED', top: { reps: 5, weight: 150 } });
    const note = log.suggestions().filter((s) => s.kind === 'graduation');
    expect(note.map((s) => s.lift)).toEqual(['press']);
    expect(note[0]?.message).toBe(
      'The novice run is over for the press. It moves to top sets: one heavy set a week, rated the same way, then lighter back-off sets. The bench press moves with it.',
    );
    expect(log.plan('2027-02-22').rotationDay).toBe(1);
  });

  it('T115 Top-set progression', () => {
    const after = (bench: Parameters<typeof made>[0] | 'missed') =>
      upperMoved()
        .lift('2026-11-04', { bench: bench === 'missed' ? missed() : made(bench) })
        .state('bench')?.top;
    expect(after('rir3to4')).toMatchObject({ weight: 155, strikes: 0, lastFive: 150 });
    expect(after('light')).toMatchObject({ weight: 155, strikes: 0 });
    expect(after('rir1to2')).toMatchObject({ weight: 152.5, strikes: 0 });
    expect(after('grind')).toMatchObject({ weight: 150, strikes: 1 });
    expect(after('missed')).toMatchObject({ weight: 150, strikes: 1 });

    const all = upperMoved()
      .override('2026-11-03', 'squat', 'topSets', 200)
      .override('2026-11-03', 'deadlift', 'topSets', 300)
      .lift('2026-11-04', { squat: made('rir3to4') });
    expect(all.state('squat')?.top?.weight).toBe(210);
    const d2 = all.plan('2026-11-06');
    expect(lift(d2, 'deadlift')).toMatchObject({ kind: 'top', weight: 300, sets: 1, reps: 5, backoff: { weight: 270, sets: 1, reps: 5 } });
    all.lift('2026-11-06', { press: made('rir1to2'), deadlift: made('rir1to2') });
    expect(all.state('press')?.top?.weight).toBe(101);
    expect(all.state('deadlift')?.top?.weight).toBe(305);

    // Short night: one step less than planned, down to a repeat.
    const two = rotation(upperMoved(), '2026-11-04', { bench: made('rir3to4') }, '2026-11-06', '2026-11-09');
    expect(lift(two.plan('2026-11-11'), 'bench').weight).toBe(155);
    expect(lift(two.plan('2026-11-11', { checkIns: { lastNightUnder6: true } }), 'bench').weight).toBe(152.5);
    const one = rotation(upperMoved(), '2026-11-04', { bench: made('rir1to2') }, '2026-11-06', '2026-11-09');
    expect(lift(one.plan('2026-11-11', { checkIns: { lastNightUnder6: true } }), 'bench').weight).toBe(150);
  });

  it('T116 A stall, triples, then a reset', () => {
    const log = rotation(upperMoved(), '2026-11-04', { bench: made('grind') }, '2026-11-06', '2026-11-09');
    expect(log.state('bench')?.top).toMatchObject({ reps: 5, weight: 150, strikes: 1 });
    rotation(log, '2026-11-11', { bench: made('grind') }, '2026-11-13', '2026-11-16');
    expect(log.state('bench')?.top).toMatchObject({ reps: 3, weight: 157.5, strikes: 0, resets: 0, lastFive: 150 });
    expect(lift(log.plan('2026-11-18'), 'bench')).toMatchObject({ kind: 'top', weight: 157.5, sets: 1, reps: 3, backoff: { weight: 140, sets: 3, reps: 3 } });

    rotation(log, '2026-11-18', { bench: made('rir1to2') }, '2026-11-20', '2026-11-23');
    expect(log.state('bench')).toMatchObject({ lcw: 147.5, top: { reps: 3, weight: 160, ref: 147.5 } });
    rotation(log, '2026-11-25', { bench: missed() }, '2026-11-27', '2026-11-30');
    log.lift('2026-12-02', { bench: missed() });
    expect(log.state('bench')).toMatchObject({ lcw: 135, top: { reps: 5, weight: 135, strikes: 0, resets: 1 } });
    log.lift('2026-12-04').lift('2026-12-07');
    expect(lift(log.plan('2026-12-09'), 'bench')).toMatchObject({ weight: 135, sets: 1, reps: 5, backoff: { weight: 120, sets: 3, reps: 5 } });

    const review = () => log.suggestions().filter((s) => s.kind === 'topSetReview');
    expect(review()).toEqual([]);
    log.lift('2027-01-14'); // 43 days after the reset, with no five above 150
    expect(review().map((s) => [s.lift, s.message])).toEqual([
      ['bench', "The bench press hasn't passed its old top set six weeks after a reset. It's time to review its plan."],
    ]);
  });

  it("T117 The rotation's order", () => {
    const squatOnly = () => buildLog().override('2026-11-03', 'squat', 'lcw', 200).override('2026-11-03', 'squat', 'topSets', 200);
    const log = squatOnly();
    expect(buildLog().plan('2026-11-04').rotationDay).toBeNull();

    const d1 = log.plan('2026-11-04');
    expect([d1.rotationDay, d1.workout, ids(d1)]).toEqual([1, 'B', ['squat', 'bench', 'row']]);
    expect(lift(d1, 'squat')).toMatchObject({ kind: 'top', weight: 200, sets: 1, reps: 5, backoff: { weight: 180, sets: 2, reps: 5 } });
    log.lift('2026-11-04', { squat: made('grind') });

    const d2 = log.plan('2026-11-06');
    expect([d2.rotationDay, d2.workout, ids(d2)]).toEqual([2, 'A', ['squat', 'press', 'deadlift']]);
    expect(lift(d2, 'squat')).toMatchObject({ kind: 'lightDay', weight: 160, sets: 2, reps: 5 });
    log.lift('2026-11-06');

    const d3 = log.plan('2026-11-09');
    expect([d3.rotationDay, d3.workout, ids(d3)]).toEqual([3, 'B', ['squat', 'bench', 'row']]);
    expect(lift(d3, 'squat')).toMatchObject({ kind: 'medium', weight: 200, sets: 3, reps: 3 });

    // The week summary: the next day's number, then the days after it.
    const week = log.week('2026-11-09', '2026-11-09').days.filter((d) => d.kind === 'lifting');
    expect(week.map((d) => [d.date, d.rotationDay, d.projected])).toEqual([
      ['2026-11-09', 3, false],
      ['2026-11-11', 1, true],
      ['2026-11-13', 2, true],
    ]);

    // A missed day never breaks the order.
    const gap = squatOnly().lift('2026-11-04').lift('2026-11-09');
    expect(gap.sessionOn('2026-11-09').rotationDay).toBe(2);
    expect(gap.plan('2026-11-11').rotationDay).toBe(3);
  });

  it('T118 Light and floor weeks on top sets', () => {
    const base = () => rotation(upperMoved(), '2026-11-04', { bench: made('rir1to2') }, '2026-11-06', '2026-11-09');
    expect(base().state('bench')?.top?.weight).toBe(152.5);

    const light = base().declare('2026-11-10', 'light');
    const l1 = light.plan('2026-11-11');
    expect([l1.rotationDay, l1.weekType]).toEqual([1, 'light']);
    expect(lift(l1, 'bench')).toMatchObject({ kind: 'lightWeek', weight: 120, sets: 2, reps: 5, backoff: null });
    expect(lift(l1, 'press')).toMatchObject({ kind: 'lightWeek', weight: 80, sets: 2, reps: 5 });
    light.lift('2026-11-11').lift('2026-11-13').lift('2026-11-16');
    expect(lift(light.plan('2026-11-18'), 'bench')).toMatchObject({ kind: 'top', weight: 150 });

    const floor = base().floorWeek('2026-11-09', 'added', '2026-11-09');
    const f1 = floor.plan('2026-11-11');
    expect([f1.rotationDay, f1.weekType, f1.assist]).toEqual([1, 'floor', null]);
    expect(lift(f1, 'bench')).toMatchObject({ kind: 'floor', weight: 150, sets: 1, reps: 5, backoff: null });
    expect(lift(f1, 'press')).toMatchObject({ kind: 'floor', weight: 80, sets: 2, reps: 5 });
    floor.lift('2026-11-11').lift('2026-11-13').lift('2026-11-16');
    expect(floor.sessionOn('2026-11-13').rotationDay).toBe(2);
    expect(lift(floor.plan('2026-11-18'), 'bench')).toMatchObject({ kind: 'top', weight: 150 });
  });

  it('T119 Time away on top sets', () => {
    const base = () =>
      rotation(upperMoved({ setup: { ageBracket: 'under40' } }), '2026-11-04', { bench: made('rir1to2') }, '2026-11-06', '2026-11-09');
    expect(lift(base().plan('2026-11-11'), 'bench').weight).toBe(152.5);
    expect(lift(base().plan('2026-11-16'), 'bench')).toMatchObject({ kind: 'top', weight: 150 });

    const ten = base();
    expect(lift(ten.plan('2026-11-19'), 'bench')).toMatchObject({ kind: 'top', weight: 142.5, sets: 1, reps: 5 });
    ten.lift('2026-11-19');
    expect(ten.state('bench')).toMatchObject({ stage: 'GRADUATED', lcw: 142.5, top: { reps: 5, weight: 142.5, strikes: 0 } });

    const long = base();
    const back = long.plan('2027-01-23');
    expect([back.daysAway, back.rotationDay, back.workout]).toEqual([75, null, 'A']);
    expect(lift(back, 'press')).toMatchObject({ kind: 'heavy', weight: 60, sets: 3, reps: 5 });
    long.lift('2027-01-23');
    expect(long.state('bench')).toMatchObject({ stage: 'NORMAL', lcw: 90, top: null });
    expect(long.state('press')).toMatchObject({ stage: 'NORMAL', top: null });
  });

  it('T120 An easy week at least every sixth', () => {
    const light = (log: Log) => log.suggestions().filter((s) => s.kind === 'lightWeek');
    const log = buildLog().override('2026-11-03', 'squat', 'lcw', 200).override('2026-11-03', 'squat', 'topSets', 200);
    for (const d of ['2026-11-04', '2026-11-11', '2026-11-18', '2026-11-25']) log.lift(d);
    expect(light(log)).toEqual([]);
    log.lift('2026-12-02');
    expect(light(log).map((s) => s.reasons)).toEqual([['Five weeks in a row without an easy week.']]);

    // "Not now" quiets it for the rest of that week.
    log.dismiss('2026-12-02', 'lightWeek').lift('2026-12-04');
    expect(light(log)).toEqual([]);
    log.lift('2026-12-07');
    expect(light(log)).toHaveLength(1);

    // A light week starts the count again.
    log.declare('2026-12-08', 'light').lift('2026-12-09').lift('2026-12-14');
    expect(light(log)).toEqual([]);

    // No lift on top sets, no suggestion.
    const novice = buildLog();
    for (const d of ['2026-11-04', '2026-11-11', '2026-11-18', '2026-11-25', '2026-12-02']) novice.lift(d);
    expect(light(novice)).toEqual([]);

    // It waits while a maintenance break is running (2026-12-21 to 2027-01-03, with the Christmas floor week taken off).
    const brk = buildLog()
      .override('2026-11-03', 'squat', 'lcw', 200)
      .floorWeek('2026-11-03', 'removed', '2026-12-21')
      .override('2026-11-24', 'squat', 'topSets', 200);
    for (const d of ['2026-11-04', '2026-11-11', '2026-11-18', '2026-11-25', '2026-12-02', '2026-12-09', '2026-12-16']) brk.lift(d);
    expect(light(brk)).toEqual([]);
    brk.lift('2026-12-23').lift('2026-12-30');
    expect(light(brk)).toEqual([]);
    brk.lift('2027-01-06');
    expect(light(brk)).toHaveLength(1);
  });

  it('T121 Estimated max, heavy singles, and plate goals', () => {
    const log = buildLog()
      .lift('2026-11-04', { squat: madeAt(175, 'grind') })
      .lift('2026-11-06', { squat: madeAt(177.5, 'rir3to4') })
      .lift('2026-11-09', { squat: madeAt(182.5, 'rir1to2') });
    const est = () => strengthEstimates(log.input('2026-11-11')).squat;
    expect(est()).toMatchObject({ estimate: 219, from: { date: '2026-11-09', weight: 182.5, reps: 5 }, goal: 315, stretch: 405 });
    expect(strengthEstimates(log.input('2026-11-11')).bench).toMatchObject({ estimate: null, goal: 225, stretch: 315 });
    expect(strengthEstimates(log.input('2026-11-11')).press).toMatchObject({ goal: 135, stretch: 225 });
    expect(strengthEstimates(log.input('2026-11-11')).deadlift).toMatchObject({ goal: 405, stretch: 495 });

    // With nothing rated 1–2 left or a grind yet, the latest rated heavy set stands in.
    const easy = buildLog().lift('2026-11-04', { squat: madeAt(150, 'rir3to4') });
    expect(strengthEstimates(easy.input('2026-11-05')).squat.estimate).toBe(Math.round(150 * (1 + 8 / 30)));

    log.override('2026-11-10', 'squat', 'topSets', 182.5);
    const top = lift(log.plan('2026-11-11'), 'squat');
    expect(top).toMatchObject({ kind: 'top', weight: 182.5, single: { weight: 202.5, due: false, dueOn: '2027-02-02' } });

    log.lift('2026-11-11', { squat: single('rir1to2') });
    const entry = log.state('squat')?.history.at(-1);
    expect(entry).toMatchObject({ kind: 'single', weight: 202.5, sets: 1, reps: 1, result: 'made' });
    expect(log.state('squat')?.top).toMatchObject({ weight: 182.5, strikes: 0, lastSingleOn: '2026-11-11' });
    // 202.5 × (1 + 2 ÷ 30) is 216: counted, and still under 219.
    expect(strengthEstimates(log.input('2026-11-12')).squat.estimate).toBe(219);
    log.lift('2026-11-13').lift('2026-11-16');
    expect(lift(log.plan('2026-11-18'), 'squat')).toMatchObject({ kind: 'top', weight: 182.5, single: { dueOn: '2027-02-03' } });
  });

  it('T122 A long day keeps the press', () => {
    const log = upperMoved({ settings: { pullChoice: 'powerClean' } }).override('2026-11-03', 'powerClean', 'lcw', 105);
    const plan = log.plan('2026-11-04');
    expect(ids(plan)).toEqual(['squat', 'bench', 'press', 'powerClean']);
    expect(plan.lifts.map((l) => l.skipOnLongDay)).toEqual([false, false, false, true]);
    const fresh = { bikeDone: false, warmupsDone: {}, workSetsDone: {}, assistSetsDone: 0, spinDone: false };
    const late = 40 * 60;
    const guard = timeGuard(plan, fresh, late, 3, PROGRAM);
    expect(guard.nextCut).toBe(4);
    expect(guard.nextCutText).toBe("Skip today's power clean. The press stays.");
    expect(guard.projectedAfterNextCutMin!).toBeLessThan(guard.projectedMin);
    // With the press and its sets left to do either way.
    const pressDone = { ...fresh, workSetsDone: { press: 3 } };
    const saved = guard.projectedMin - guard.projectedAfterNextCutMin!;
    const without = timeGuard(plan, pressDone, late, 3, PROGRAM);
    expect(without.projectedMin - without.projectedAfterNextCutMin!).toBeCloseTo(saved);
    // Day 2 has nothing to skip.
    log.lift('2026-11-04');
    expect(timeGuard(log.plan('2026-11-06'), fresh, 70 * 60, 3, PROGRAM).nextCut).toBeNull();
  });

  it('T123 Restarting a moved lift', () => {
    const log = upperMoved().lift('2026-11-04', { bench: made('rir1to2') });
    log.override('2026-11-05', 'press', 'restart', 90, { reason: 'Restarting the press' });
    expect(log.state('press')).toMatchObject({ stage: 'NORMAL', lcw: 90, top: null });
    expect(log.state('bench')).toMatchObject({ stage: 'NORMAL', lcw: 135, top: null, next: { weight: 135, sets: 3, reps: 5 } });
    const next = log.plan('2026-11-06');
    expect([next.rotationDay, next.workout]).toEqual([null, 'A']);
    expect(lift(next, 'press')).toMatchObject({ kind: 'heavy', weight: 90, sets: 3, reps: 5 });
  });
});

function missedAt105() {
  return missed(undefined, 105);
}
