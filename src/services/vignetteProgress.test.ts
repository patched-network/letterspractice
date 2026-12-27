import { describe, expect, it } from 'vitest';
import type { VignetteProgressState } from './userState.types';
import { stageFor, stagesReached, withStageShown } from './vignetteProgress';

const STAGES = 30;
// Local-time constructors, so the calendar day doesn't depend on the test box's TZ.
const day = (d: number, h = 9) => new Date(2026, 9, d, h, 0);
const legacy = (vignettesShown: number, at: Date): VignetteProgressState => ({
  updatedAt: at.toISOString(),
  vignettesShown,
});

describe('vignette progress', () => {
  it('starts at the first stage', () => {
    expect(stageFor(null, STAGES, day(1))).toBe(0);
    expect(withStageShown(null, STAGES, day(1)).vignettesShown).toBe(1);
  });

  it('holds the stage for every further session that day', () => {
    let s = withStageShown(null, STAGES, day(1, 8));
    for (const hour of [9, 13, 20]) {
      expect(stageFor(s, STAGES, day(1, hour))).toBe(0);
      s = withStageShown(s, STAGES, day(1, hour));
    }
    expect(s.vignettesShown).toBe(1);
    expect(stageFor(s, STAGES, day(2))).toBe(1);
  });

  it('moves one stage however many days were missed', () => {
    const s = withStageShown(null, STAGES, day(1));
    expect(stageFor(s, STAGES, day(20))).toBe(1);
  });

  it('agrees with itself before and after recording', () => {
    let s = legacy(4, day(1));
    for (const now of [day(1, 12), day(2), day(2, 18), day(5)]) {
      const shown = stageFor(s, STAGES, now);
      s = withStageShown(s, STAGES, now);
      expect(stageFor(s, STAGES, now)).toBe(shown);
    }
  });

  it('takes the day of an older record from updatedAt', () => {
    expect(stageFor(legacy(5, day(3, 8)), STAGES, day(3, 19))).toBe(4);
    expect(stageFor(legacy(5, day(3, 8)), STAGES, day(4))).toBe(5);
  });

  it('stops counting at the last stage', () => {
    const over = legacy(37, day(1));
    expect(stagesReached(over, STAGES)).toBe(30);
    expect(stageFor(over, STAGES, day(1, 12))).toBe(29);
    const s = withStageShown(over, STAGES, day(2));
    expect(s.vignettesShown).toBe(30);
    expect(stageFor(s, STAGES, day(3))).toBe(29);
  });

  it("keeps each stage's first date", () => {
    const first = withStageShown(null, STAGES, day(1, 8));
    const again = withStageShown(first, STAGES, day(1, 19));
    expect(again.stageFirstShownAt).toEqual({ 0: day(1, 8).toISOString() });
    const next = withStageShown(again, STAGES, day(2));
    expect(Object.keys(next.stageFirstShownAt ?? {})).toEqual(['0', '1']);
  });
});
