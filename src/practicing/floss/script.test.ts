import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DanceRun, REST, type DanceOptions, type DanceResult } from './dance';
import { SceneClosed, type Director } from '../three/scene';
import { open, practise, type FlossDancer } from './script';
import { FLOSS_STAGES } from './stages';

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Takes the time a real dancer would, and logs when it's moving. */
class FakeDancer implements FlossDancer {
  busy = 0;
  dances = 0;
  offstage = false;
  private end: (() => void) | null = null;

  dance(options: DanceOptions): Promise<DanceResult> {
    this.end?.();
    expect(this.offstage).toBe(false);
    this.dances++;
    const run = new DanceRun(REST, options);
    this.busy++;
    return new Promise((resolve) => {
      const timer = setInterval(() => {
        run.advance(20);
        if (run.done) this.end?.();
      }, 20);
      this.end = () => {
        clearInterval(timer);
        this.busy--;
        this.end = null;
        resolve({ mistakes: run.mistakes, tangled: run.tangled });
      };
    });
  }
  private async act(ms: number) {
    this.end?.();
    this.busy++;
    await sleep(ms);
    this.busy--;
  }
  rest = (ms = 300) => this.act(ms);
  mood() {}
  watch() {}
  turn = (_degrees: number, ms = 350) => sleep(ms);
  waitInWings() {
    this.offstage = true;
  }
  async walkOn(ms: number) {
    await this.act(ms);
    this.offstage = false;
  }
  wave = () => sleep(1300);
  nod = () => this.act(700);
  shake = () => sleep(700);
  cheer = (jumps = 2) => this.act(jumps * 450 + 250);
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

const days = FLOSS_STAGES.map((s, i) => ({ i, title: s.title }));

describe('floss scenes', () => {
  it.each(days)('$title: the opening is short, and leaves both on stage and still', async ({ i }) => {
    const cast = { f: new FakeDancer(), F: new FakeDancer() };
    const { director } = stageHands();
    let ms = 0;
    let done = false;
    void open(i, cast, director).then(() => (done = true));
    while (!done && ms < 60000) {
      await vi.advanceTimersByTimeAsync(100);
      ms += 100;
    }
    expect(ms).toBeGreaterThan(4000);
    expect(ms).toBeLessThan(25000);
    await vi.advanceTimersByTimeAsync(400);
    for (const dancer of [cast.f, cast.F]) {
      expect(dancer.offstage).toBe(false);
      expect(dancer.busy).toBe(0);
      expect(dancer.dances).toBeGreaterThan(0);
    }
  });

  it.each(days)('$title: practice keeps going, and ends when the scene closes', async ({ i }) => {
    const cast = { f: new FakeDancer(), F: new FakeDancer() };
    const { director, close } = stageHands();
    let ended: unknown = null;
    practise(i, cast, director).catch((e) => (ended = e));
    let still = 0;
    let longest = 0;
    for (let ms = 0; ms < 120000; ms += 100) {
      await vi.advanceTimersByTimeAsync(100);
      still = cast.f.busy + cast.F.busy ? 0 : still + 100;
      longest = Math.max(longest, still);
    }
    expect(longest).toBeLessThan(4000);
    expect(cast.F.dances).toBeGreaterThan(6);
    expect(ended).toBeNull();
    close();
    await vi.advanceTimersByTimeAsync(30000);
    expect(ended).toBeInstanceOf(SceneClosed);
  });
});
