import { describe, expect, it } from 'vitest';
import { CYCLE, DanceRun, EXPERT, planBeat, poseAt, REST } from './dance';
import { FLOSS_STAGES } from './stages';

/** Repeatable randomness. */
const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const cycle = Array.from({ length: CYCLE }, (_, i) => i);

describe('the floss', () => {
  it('swings the hips against the arms on every beat', () => {
    for (const i of cycle) {
      const { to } = planBeat(i, EXPERT);
      const armsLeft = to.leftArm > REST.leftArm;
      expect(to.hip > 0).toBe(armsLeft);
      expect(armsLeft).toBe(i % 2 === 0);
    }
  });

  it('sends the right hand behind on the first beat and the left on the fourth', () => {
    const beats = cycle.map((i) => planBeat(i, EXPERT).to);
    expect(beats.map((b) => b.rightDepth)).toEqual([0, 1, 1, 1, 1, 1]);
    expect(beats.map((b) => b.leftDepth)).toEqual([1, 1, 1, 0, 1, 1]);
  });

  it('changes faces only while the hand is clear of the body', () => {
    // Clear of the body: on its own side, past straight down
    const clear = { left: (a: number) => a > 90, right: (a: number) => a < 90 };
    for (const i of cycle) {
      const from = planBeat(i, EXPERT).to;
      const to = planBeat(i + 1, EXPERT).to;
      for (let t = 0; t <= 1; t += 0.02) {
        const p = poseAt(from, to, t);
        if (p.leftDepth > 0.4 && p.leftDepth < 0.6) expect(clear.left(p.leftArm)).toBe(true);
        if (p.rightDepth > 0.4 && p.rightDepth < 0.6) expect(clear.right(p.rightArm)).toBe(true);
      }
    }
  });

  it('keeps two dancers in time on uneven frames', () => {
    const a = new DanceRun(REST, { skill: EXPERT, beats: 24 });
    const b = new DanceRun(REST, { skill: EXPERT, beats: 24 });
    const random = seeded(3);
    let ms = 0;
    while (!a.done) {
      const frame = 5 + random() * 45;
      a.advance(frame);
      ms += frame;
      b.advance(frame / 2);
      b.advance(frame / 2);
      expect(b.pose.hip).toBeCloseTo(a.pose.hip, 6);
    }
    expect(b.done).toBe(true);
    expect(ms).toBeGreaterThanOrEqual(24 * EXPERT.beatMs);
    expect(ms).toBeLessThan(24 * EXPERT.beatMs + 50);
  });

  it('stops in a tangle after enough mistakes', () => {
    const run = new DanceRun(REST, { skill: { ...EXPERT, wrongHip: 1 }, beats: 10, tangleAfter: 2 });
    run.advance(10000);
    expect(run).toMatchObject({ done: true, tangled: true, mistakes: 2 });
  });
});

describe("F's progress", () => {
  it('gets quicker every day, and ends as an expert', () => {
    const speeds = FLOSS_STAGES.map((s) => s.skill.beatMs);
    speeds.slice(1).forEach((ms, i) => expect(ms).toBeLessThanOrEqual(speeds[i]));
    expect(FLOSS_STAGES.at(-1)!.skill).toEqual(EXPERT);
  });

  it('makes fewer mistakes from the day each part is learned', () => {
    const slips = (from: number, key: 'wrongHip' | 'missBehind') =>
      FLOSS_STAGES.slice(from).map((s) => s.skill[key]);
    // Speed Day (index 9) is allowed a wobble in the hips
    for (const list of [slips(2, 'wrongHip').filter((_, i) => i !== 7), slips(4, 'missBehind')]) {
      list.slice(1).forEach((p, i) => expect(p).toBeLessThanOrEqual(list[i]));
    }
  });
});
