// The squat's total load (SPEC.md section 5.3, Q31): the bar plus the share of
// bodyweight that rises with it. Display only.
import { describe, expect, it } from 'vitest';
import { bodyweightOn, squatTotalLoad } from '../src/ui/totalLoad';
import { buildLog } from './helpers/log';

describe('Squat total load', () => {
  it('T113 the bar plus 85% of bodyweight', () => {
    expect(squatTotalLoad(182.5, 265.4)).toBe(408);
    expect(squatTotalLoad(250, 240)).toBe(454);
  });

  it('T113 the latest weigh-in on or before the day, dated when it is old', () => {
    const log = buildLog().bodyweight('2026-11-04', 268.8).bodyweight('2026-11-25', 265.4);
    expect(bodyweightOn(log.input('2026-11-28'), '2026-11-28')).toEqual({ lb: 265.4, date: '2026-11-25', stale: false });
    expect(bodyweightOn(log.input('2026-11-28'), '2026-11-20')).toEqual({ lb: 268.8, date: '2026-11-04', stale: true });
    // Setup's weight counts as the first weigh-in, and with none at all there's no total to show.
    expect(bodyweightOn(buildLog().input('2026-11-03'), '2026-11-03')).toMatchObject({ lb: 270, date: '2026-11-03' });
    expect(bodyweightOn(buildLog({ setup: false }).input('2026-11-03'), '2026-11-03')).toBeNull();
  });

  it('T113 changes no prescription', () => {
    const plain = buildLog().lift('2026-11-04');
    const weighed = buildLog().bodyweight('2026-11-04', 265.4).lift('2026-11-04');
    expect(weighed.liftPlan('2026-11-06', 'squat')).toEqual(plain.liftPlan('2026-11-06', 'squat'));
  });
});
