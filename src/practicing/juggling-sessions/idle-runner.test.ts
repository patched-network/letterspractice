/**
 * Runs the real juggling code on fake timers with stand-in letters: the
 * physics and sequencing, not the drawing.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getLetterGeometry } from '../../letterpeople/letters/registry';
import type { LetterInstance } from '../../letterpeople/types';
import { arcPass } from '../../letterpeople/transforms/juggling/phrases/arcPass';
import { cascadePhrase } from '../../letterpeople/transforms/juggling/phrases/cascadePhrase';
import { twoBallContinuous } from '../../letterpeople/transforms/juggling/phrases/twoBallContinuous';
import {
  addBall,
  createPhysicsContext,
  isSimulationActive,
  startPhysicsLoop,
  type PhysicsCallbacks,
} from '../../letterpeople/transforms/juggling/phrases/physics-core';
import { runIdleLoop } from './idle-runner';
import type { RunnerActors } from './runner';
import { loadStageConfig } from './stages';
import { STAGE_COUNT } from './stages/skill-timeline';

const FRAME = 1000 / 60;

/** A letter with real shoulder positions and nothing to draw. */
function standIn(char: string, height: number): LetterInstance {
  const { leftArm, rightArm } = getLetterGeometry(char, {})!.attachments;
  const anything: unknown = new Proxy(() => {}, {
    get: (_t, key) => (key === 'then' ? undefined : anything),
    apply: () => Promise.resolve(),
  });
  const arm = (shoulder: { x: number; y: number }) => ({
    getShoulderPosition: () => ({ ...shoulder }),
    getCurrentLength: () => 17,
    setHandPosition: () => Promise.resolve(),
  });
  return {
    contentGroup: { getBBox: () => ({ x: 0, y: 0, width: 60, height }), appendChild() {} },
    getCenter: () => ({ x: 0, y: 0 }),
    arms: {
      left: arm(leftArm!),
      right: arm(rightArm!),
      show: () => Promise.resolve(),
      relax: () => Promise.resolve(),
      stopAnimations() {},
    },
    eyes: anything,
    mouth: anything,
  } as unknown as LetterInstance;
}

function juggler(callbacks: PhysicsCallbacks = {}) {
  const letter = standIn('j', 135);
  const context = createPhysicsContext(letter, callbacks);
  return { letter, context, loop: startPhysicsLoop(context) };
}

/** Repeatable randomness (mulberry32). */
function seedRandom(seed: number) {
  let a = seed;
  vi.spyOn(Math, 'random').mockImplementation(() => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  });
}

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'],
  });
  vi.stubGlobal('requestAnimationFrame', (fn: (t: number) => void) =>
    setTimeout(() => fn(performance.now()), FRAME),
  );
  vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
  vi.stubGlobal('document', {
    createElementNS: () => ({ style: {}, setAttribute() {}, getAttribute: () => '4', remove() {} }),
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('juggling phrases', () => {
  it.each(['left', 'right'] as const)('two-ball continuous starts from the %s hand', async (from) => {
    let throws = 0;
    const { letter, context, loop } = juggler({ onBallReleased: () => throws++ });
    const first = addBall(context, from);
    const second = addBall(context, from === 'left' ? 'right' : 'left');
    await twoBallContinuous(letter, {
      from,
      count: 4,
      existingContext: context,
      existingLoop: loop,
      existingBalls: [first, second],
    });
    await vi.advanceTimersByTimeAsync(8000);
    expect(throws).toBe(8);
  });

  it('gives up promptly when the ball lands on the floor', async () => {
    seedRandom(1);
    let checked = 0;
    for (let i = 0; i < 20; i++) {
      let landed = 0;
      let ended = 0;
      const { letter, context, loop } = juggler({ onBallGrounded: () => (landed = performance.now()) });
      const ball = addBall(context, 'left');
      const pass = await arcPass(letter, {
        count: 3,
        jitter: 1,
        existingContext: context,
        existingLoop: loop,
        existingBall: ball,
      });
      void pass.completed.then(() => (ended = performance.now()));
      await vi.advanceTimersByTimeAsync(10000);
      loop.stop();
      if (!landed) continue;
      checked++;
      expect(ended - landed).toBeLessThan(200);
    }
    expect(checked).toBeGreaterThan(5);
  });

  it('ends a cascade after a drop, with nothing left in the air', async () => {
    seedRandom(2);
    for (let i = 0; i < 10; i++) {
      let ended = false;
      const { letter, context, loop } = juggler();
      const balls = (['left', 'right', 'left'] as const).map((hand) => addBall(context, hand));
      const cascade = await cascadePhrase(letter, {
        maxBeats: 0,
        throwJitter: 1,
        catchJitter: 1,
        existingContext: context,
        existingLoop: loop,
        existingBalls: balls,
      });
      void cascade.completed.then(() => (ended = true));
      await vi.advanceTimersByTimeAsync(30000);
      loop.stop();
      expect(ended).toBe(true);
      expect(balls.some((b) => b.status === 'grounded')).toBe(true);
      expect(balls.every((b) => b.status !== 'in-flight')).toBe(true);
    }
  });
});

describe('idle practice loop', () => {
  /** Longest j may stand still: a breather, or watching J demo a skill again. */
  const LONGEST_STILL_MS = 12000;

  it.each(Array.from({ length: STAGE_COUNT }, (_, i) => i + 1))('stage %i keeps moving', async (id) => {
    seedRandom(id);
    const { letter, context, loop } = juggler();
    const ball = addBall(context, 'left');
    let aborted = false;
    const running = runIdleLoop(
      loadStageConfig(id - 1)!,
      { bigJ: { instance: standIn('J', 100) }, littleJ: { instance: letter } } as unknown as RunnerActors,
      { isAborted: () => aborted, showCaption() {} },
      { context, loop, ball },
    );

    const total = 60000;
    let still = 0;
    let longest = 0;
    let stalled = 0;
    for (let t = 0; t < total; t += 100) {
      await vi.advanceTimersByTimeAsync(100);
      if (isSimulationActive(context)) {
        still = 0;
      } else {
        still += 100;
        longest = Math.max(longest, still);
        if (still > 3000) stalled += 100;
      }
    }
    expect(longest).toBeLessThan(LONGEST_STILL_MS);
    expect(stalled / total).toBeLessThan(0.2);

    aborted = true;
    loop.stop();
    await vi.advanceTimersByTimeAsync(30000);
    await running;
  });
});
