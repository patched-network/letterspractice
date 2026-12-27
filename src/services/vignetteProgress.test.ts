import { describe, expect, it } from 'vitest';
import type { VignetteProgressState } from './userState.types';
import { FINALES, JUGGLING_STAGE_COUNT, STAGES_TOTAL } from '../practicing/sequence';
import { stageFor, stagesReached, withStageShown } from './vignetteProgress';

// Local-time constructors, so the calendar day doesn't depend on the test box's TZ.
const day = (d: number, h = 9) => new Date(2026, 9, d, h, 0);
const legacy = (vignettesShown: number, at: Date): VignetteProgressState => ({
  updatedAt: at.toISOString(),
  vignettesShown,
});

describe('vignette progress', () => {
  it('starts at the first stage', () => {
    expect(stageFor(null, day(1))).toBe(0);
    expect(withStageShown(null, day(1)).vignettesShown).toBe(1);
  });

  it('holds the stage for every further session that day', () => {
    let s = withStageShown(null, day(1, 8));
    for (const hour of [9, 13, 20]) {
      expect(stageFor(s, day(1, hour))).toBe(0);
      s = withStageShown(s, day(1, hour));
    }
    expect(s.vignettesShown).toBe(1);
    expect(stageFor(s, day(2))).toBe(1);
  });

  it('moves one stage however many days were missed', () => {
    const s = withStageShown(null, day(1));
    expect(stageFor(s, day(20))).toBe(1);
  });

  it('agrees with itself before and after recording', () => {
    let s = legacy(4, day(1));
    for (const now of [day(1, 12), day(2), day(2, 18), day(5)]) {
      const shown = stageFor(s, now);
      s = withStageShown(s, now);
      expect(stageFor(s, now)).toBe(shown);
    }
  });

  it('takes the day of an older record from updatedAt', () => {
    expect(stageFor(legacy(5, day(3, 8)), day(3, 19))).toBe(4);
    expect(stageFor(legacy(5, day(3, 8)), day(4))).toBe(5);
  });

  it('reads an old count that ran past juggling as the end of juggling', () => {
    const over = legacy(37, day(1));
    expect(stagesReached(over)).toBe(JUGGLING_STAGE_COUNT);
    expect(stageFor(over, day(1, 12))).toBe(JUGGLING_STAGE_COUNT - 1);
    // ...and the next day starts the next vignette from its beginning
    expect(stageFor(over, day(2))).toBe(JUGGLING_STAGE_COUNT);
  });

  it('plays every stage once, then alternates the finales by day', () => {
    let s: VignetteProgressState | null = null;
    const shown: number[] = [];
    for (let d = 1; d <= STAGES_TOTAL + 5; d++) {
      const morning = stageFor(s, day(d, 9));
      s = withStageShown(s, day(d, 9));
      s = withStageShown(s, day(d, 17)); // an unlocked second session
      expect(stageFor(s, day(d, 20))).toBe(morning);
      shown.push(morning);
    }
    expect(shown.slice(0, STAGES_TOTAL)).toEqual(Array.from({ length: STAGES_TOTAL }, (_, i) => i));
    const [juggling, floss] = FINALES;
    expect(shown.slice(STAGES_TOTAL)).toEqual([juggling, floss, juggling, floss, juggling]);
  });

  it("keeps each stage's first date", () => {
    const first = withStageShown(null, day(1, 8));
    const again = withStageShown(first, day(1, 19));
    expect(again.stageFirstShownAt).toEqual({ 0: day(1, 8).toISOString() });
    const next = withStageShown(again, day(2));
    expect(Object.keys(next.stageFirstShownAt ?? {})).toEqual(['0', '1']);
  });
});
