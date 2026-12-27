import { describe, expect, it } from 'vitest';
import { FINALES, locateStage, STAGES_TOTAL } from './sequence';

describe('vignette sequence', () => {
  it('runs juggling, then floss', () => {
    expect(STAGES_TOTAL).toBe(42);
    expect(locateStage(0)).toEqual({ id: 'juggling', stage: 0 });
    expect(locateStage(29)).toEqual({ id: 'juggling', stage: 29 });
    expect(locateStage(30)).toEqual({ id: 'floss', stage: 0 });
    expect(locateStage(41)).toEqual({ id: 'floss', stage: 11 });
    expect(FINALES).toEqual([29, 41]);
  });

  it('holds out-of-range stages to the ends', () => {
    expect(locateStage(-1)).toEqual({ id: 'juggling', stage: 0 });
    expect(locateStage(99)).toEqual({ id: 'floss', stage: 11 });
  });
});
