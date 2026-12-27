import { describe, expect, it } from 'vitest';
import { getLetterGeometry } from '../../letterpeople/letters/registry';
import { SKILL_TIMELINE } from '../juggling-sessions/stages/skill-timeline';
import type { SkillId } from '../juggling-sessions/types';
import { BALL_RADIUS, pickUp, plan, putDown, REACH, type Body, type Held, type Routine } from './routine';
import { BALLS, movesFor } from './skills';

const bodyOf = (char: string, floor: number): Body => {
  const { leftArm, rightArm } = getLetterGeometry(char, {})!.attachments;
  return { shoulder: { left: leftArm!, right: rightArm! }, floor };
};
const BODIES = { j: bodyOf('j', 65), J: bodyOf('J', 100) };
const count = (h: Held) => h.left.length + h.right.length;

/** Every way of holding the balls that a go can start from. */
const starts = (skill: SkillId): Held[] => {
  switch (BALLS[skill]) {
    case 1:
      return [{ left: [0], right: [] }, { left: [], right: [0] }];
    case 2:
      return [{ left: [0], right: [1] }, { left: [0, 1], right: [] }, { left: [], right: [0, 1] }];
    case 3:
      return [{ left: [0, 1], right: [2] }, { left: [2], right: [0, 1] }];
  }
};

/** Plays it through: no missing balls, none under the floor, hands within reach. Returns top speed, units / ms. */
function watch(routine: Routine, body: Body, balls: number, reach = REACH + 0.01) {
  const STEP = 4;
  let last = routine.sample(0);
  let fastest = 0;
  let farthest = 0;
  let lowest = -Infinity;
  let missing = 0;
  for (let t = STEP; t <= routine.duration + 50; t += STEP) {
    const now = routine.sample(t);
    if (now.balls.size !== balls) missing++;
    for (const [id, p] of now.balls) {
      const was = last.balls.get(id) ?? p;
      fastest = Math.max(fastest, Math.hypot(p.x - was.x, p.y - was.y) / STEP);
      lowest = Math.max(lowest, p.y);
    }
    for (const side of ['left', 'right'] as const) {
      const p = now.hands[side];
      const s = body.shoulder[side];
      farthest = Math.max(farthest, Math.hypot(p.x - s.x, p.y - s.y));
      fastest = Math.max(fastest, Math.hypot(p.x - last.hands[side].x, p.y - last.hands[side].y) / STEP);
    }
    last = now;
  }
  expect(missing).toBe(0);
  expect(lowest).toBeLessThanOrEqual(body.floor - BALL_RADIUS + 0.01);
  expect(farthest).toBeLessThanOrEqual(reach);
  return fastest;
}

// A 50-high throw leaves the hand at 0.24 units / ms. A teleport would be far more.
const NO_JUMPS = 0.5;

describe.each(Object.entries(BODIES))('juggling, as %s', (_name, body) => {
  it.each(SKILL_TIMELINE.map((m) => [m.key, m] as const))('%s: clean', (_key, m) => {
    for (const held of starts(m.skill)) {
      const go = plan(body, held, movesFor(m.skill, m.params, held), { wobble: 1 });
      expect(watch(go, body, BALLS[m.skill])).toBeLessThan(NO_JUMPS);
      expect(go.dropped).toEqual([]);
      expect(count(go.held)).toBe(BALLS[m.skill]);
      expect(Math.max(go.held.left.length, go.held.right.length)).toBeLessThanOrEqual(2);
    }
  });

  it.each(SKILL_TIMELINE.filter((m) => m.skill !== 'handoff').map((m) => [m.key, m] as const))(
    '%s: fumbled on any throw, one ball ends up on the floor',
    (_key, m) => {
      for (const held of starts(m.skill)) {
        const moves = movesFor(m.skill, m.params, held);
        moves.forEach((move, fumble) => {
          if (move.kind === 'pass') return;
          // In a long run, every fifth throw will do (both hands, all three balls)
          if (moves.length > 10 && fumble % 5) return;
          const go = plan(body, held, moves, { fumble, wobble: 0.5 });
          expect(watch(go, body, BALLS[m.skill])).toBeLessThan(NO_JUMPS);
          expect(go.dropped).toHaveLength(1);
          expect(count(go.held)).toBe(BALLS[m.skill] - 1);
          // Near enough to reach for
          const [ball] = go.dropped;
          const away = Math.min(...Object.values(body.shoulder).map((s) => Math.abs(s.x - ball.at.x)));
          expect(away).toBeLessThan(65);
          const side = ball.at.x < body.shoulder.left.x ? 'left' : 'right';
          const up = pickUp(body, go.held, { [side]: ball });
          expect(watch(up, body, BALLS[m.skill], 90)).toBeLessThan(NO_JUMPS);
          expect(count(up.held)).toBe(BALLS[m.skill]);
          expect(up.dropped).toEqual([]);
        });
      }
    },
  );

  it('sets a spare down and picks it up again', () => {
    const held: Held = { left: [0, 1], right: [2] };
    const down = putDown(body, held, ['left', 'right']);
    expect(watch(down, body, 3, 90)).toBeLessThan(NO_JUMPS);
    expect(down.held).toEqual({ left: [0], right: [] });
    expect(down.dropped.map((d) => d.id)).toEqual([1, 2]);
    const up = pickUp(body, down.held, { left: down.dropped[0], right: down.dropped[1] });
    expect(up.held).toEqual(held);
  });
});

it("keeps a ball in the air for the whole cascade", () => {
  const held: Held = { left: [0, 1], right: [2] };
  const moves = movesFor('cascade', { height: 40, maxBeats: 12 }, held);
  const go = plan(BODIES.J, held, moves, { wobble: 0 });
  // After the opening throw, some ball is always in the air until the last is caught
  const from = moves[0].at + 5;
  const to = moves.at(-1)!.at;
  for (let t = from; t < to; t += 5) expect(go.sample(t).watch).not.toBeNull();
});
