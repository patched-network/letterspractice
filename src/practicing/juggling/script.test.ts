import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STAGE_METAS } from '../juggling-sessions/stages/skill-timeline';
import type { SkillId, SkillParams } from '../juggling-sessions/types';
import { SceneClosed, type Director } from '../three/scene';
import type { Held } from './routine';
import { plan } from './routine';
import { form, open, practise, repertoire, type Go, type Juggler } from './script';
import { BALLS, movesFor } from './skills';

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const BODY = { shoulder: { left: { x: 35, y: 30 }, right: { x: 55, y: 30 } }, floor: 65 };

/** Takes as long as the real thing, and checks it's asked for things that make sense. */
class FakeJuggler implements Juggler {
  busy = 0;
  goes: { skill: SkillId; dropped: boolean }[] = [];
  offstage = false;
  private inHand = 0;
  private lost = false;

  private async act<T>(ms: number, result: T): Promise<T> {
    expect(this.busy).toBe(0); // never asked to do two things at once
    this.busy++;
    await sleep(ms);
    this.busy--;
    return result;
  }
  async prepare(balls: number) {
    expect(this.lost).toBe(false);
    if (balls === this.inHand) return;
    await this.act(930, null);
    this.inHand = balls;
  }
  async perform(skill: SkillId, params: SkillParams, go: Go) {
    expect(this.offstage).toBe(false);
    expect(this.lost).toBe(false);
    expect(this.inHand).toBe(BALLS[skill]);
    const held: Held = [
      { left: [0], right: [] },
      { left: [0], right: [1] },
      { left: [0, 1], right: [2] },
    ][this.inHand - 1];
    const moves = movesFor(skill, params, held);
    const dropped = Math.random() < go.drop;
    const ms = plan(BODY, held, moves).duration * (dropped ? 0.7 : 1);
    this.goes.push({ skill, dropped });
    this.lost = dropped;
    return this.act(ms, { dropped });
  }
  async recover() {
    expect(this.lost).toBe(true);
    this.lost = false;
    await this.act(930, null);
  }
  mood() {}
  watch() {}
  turn = (_d: number, ms = 350) => sleep(ms);
  waitInWings() {
    this.offstage = true;
  }
  async walkOn(ms: number) {
    await this.act(ms, null);
    this.offstage = false;
  }
  nod = () => sleep(600);
  shake = () => sleep(700);
  cheer = (hops = 2) => this.act(hops * 450, undefined);
}

function stageHands() {
  let closed = false;
  const director: Director = {
    async cue(work) {
      const result = await (typeof work === 'number' ? sleep(work) : work);
      if (closed) throw new SceneClosed();
      return result as never;
    },
    random: Math.random,
  };
  return { director, close: () => (closed = true) };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const days = STAGE_METAS.map((m, i) => ({ i, day: m.id, title: m.title }));

describe('juggling scenes', () => {
  it.each(days)('day $day, $title: a short opening, then practice that keeps going', async ({ i }) => {
    const cast = { J: new FakeJuggler(), j: new FakeJuggler() };
    const { director, close } = stageHands();
    let ms = 0;
    let opened = false;
    let failed: unknown = null;
    open(i, cast, director).then(
      () => (opened = true),
      (e) => (failed = e),
    );
    while (!opened && !failed && ms < 60000) {
      await vi.advanceTimersByTimeAsync(100);
      ms += 100;
    }
    expect(failed).toBeNull();
    expect(ms).toBeGreaterThan(2000);
    expect(ms).toBeLessThan(25000);

    practise(i, cast, director).catch((e) => (failed = e));
    let still = 0;
    let longest = 0;
    for (let t = 0; t < 180000; t += 100) {
      await vi.advanceTimersByTimeAsync(100);
      still = cast.j.busy ? 0 : still + 100;
      longest = Math.max(longest, still);
    }
    expect(failed).toBeNull();
    // At worst j is waiting for J to finish a run, come over and show how
    expect(longest).toBeLessThan(20000);
    expect(cast.j.goes.length).toBeGreaterThan(8);
    close();
    await vi.advanceTimersByTimeAsync(30000);
    expect(failed).toBeInstanceOf(SceneClosed);
  });
});

describe("j's progress", () => {
  const newSkill = (day: number) => repertoire(day).find((s) => s.weight === 1)!;

  it('drops about one go in three on a brand-new skill, over the first few goes', () => {
    for (const day of [2, 7, 12, 16, 21]) {
      const { milestone, age } = newSkill(day);
      expect(age).toBe(0);
      const goes = [0, 1, 2, 3, 4, 5].map((n) => form(milestone, age, n).drop);
      const average = goes.reduce((a, b) => a + b) / goes.length;
      expect(average).toBeGreaterThan(0.29);
      expect(average).toBeLessThan(0.38);
    }
  });

  it('drops less every day after, down to the odd slip', () => {
    const { milestone } = newSkill(12);
    const byDay = Array.from({ length: 10 }, (_, age) => form(milestone, age, 0));
    byDay.slice(1).forEach((f, i) => {
      expect(f.drop).toBeLessThanOrEqual(byDay[i].drop);
      expect(f.wobble).toBeLessThanOrEqual(byDay[i].wobble);
    });
    expect(byDay.at(-1)!.drop).toBeCloseTo(0.03);
  });

  it('keeps every earlier skill in play', () => {
    const kinds = new Set(repertoire(30).map((s) => BALLS[s.milestone.skill]));
    expect(kinds).toEqual(new Set([1, 2, 3]));
  });
});
