/** What every 3D letter in a vignette can do: take its place, look, turn, react. */

import * as THREE from 'three';
import { createTimer } from 'animejs';
import type { Actor3D, Stage3D } from '../../letterpeople/three/stage3d';
import type { Mood, Player } from './scene';

const MOODS: Record<Mood, { mouth: { openness: number; mood: number }; brows: 'happy' | 'sad' | 'surprised' | null }> = {
  calm: { mouth: { openness: 0.05, mood: 0.6 }, brows: null },
  focus: { mouth: { openness: 0.05, mood: 0.42 }, brows: null },
  smile: { mouth: { openness: 0.15, mood: 0.95 }, brows: null },
  delight: { mouth: { openness: 0.4, mood: 1 }, brows: 'happy' },
  awe: { mouth: { openness: 0.6, mood: 0.6 }, brows: 'surprised' },
  oops: { mouth: { openness: 0.15, mood: 0.3 }, brows: 'sad' },
};

export const ease = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * t);

export abstract class Player3D implements Player {
  /** Ends the body move under way. Starting one ends the last. */
  protected endMove: (() => void) | null = null;
  private readonly stopIdle: () => void;

  constructor(
    protected readonly stage: Stage3D,
    readonly actor: Actor3D,
    protected readonly home: { x: number; z: number },
    protected readonly wing: 'left' | 'right',
    /** Eye level, in the letter's own height. */
    private readonly eyeLevel: number,
  ) {
    this.stopIdle = actor.startIdle();
    this.mood('calm');
  }

  protected get facing() {
    return this.stage.audienceYaw(this.home.x, this.home.z);
  }

  mood(mood: Mood): void {
    const { mouth, brows } = this.actor.letter;
    const look = MOODS[mood];
    void mouth?.updateShape(look.mouth, { duration: 250 });
    if (look.brows) void brows?.express(look.brows, { duration: 250 });
    else void brows?.relax({ duration: 250 });
  }

  watch(other: Player | null): void {
    this.actor.lookAtPoint(other instanceof Player3D ? other.head() : null);
  }

  private head() {
    return new THREE.Vector3(this.home.x, this.eyeLevel * this.actor.scale, this.home.z);
  }

  waitInWings(): void {
    this.actor.moveTo(this.stage.offstageX(this.wing, this.home.z, 60), this.home.z);
  }

  abstract walkOn(ms: number): Promise<void>;

  async turn(degrees: number, ms = 350): Promise<void> {
    const { walker } = this.actor;
    const from = walker.getYaw();
    const to = this.facing + THREE.MathUtils.degToRad(degrees);
    const { x, z } = walker.getPosition();
    await this.over(ms, (t) => walker.setPosition(x, z, from + (to - from) * ease(t)));
  }

  async shake(): Promise<void> {
    await this.actor.letter.pose({ rotateY: [0, -16, 16, -10, 10, 0], duration: 700, ease: 'inOutSine' }, 'bottom');
  }

  /** A body move of `ms`: takes over from whatever the body was doing. */
  protected move(ms: number, frame: (t: number) => void): Promise<void> {
    this.endMove?.();
    return this.over(ms, frame, (end) => (this.endMove = end));
  }

  /**
   * Run `frame` with t going 0…1 over `ms`, on anime's clock. `onEnd` is
   * handed a way to end it early, then null once it's over.
   */
  protected over(ms: number, frame: (t: number) => void, onEnd?: (end: (() => void) | null) => void): Promise<void> {
    return new Promise((resolve) => {
      const finish = () => {
        onEnd?.(null);
        resolve();
      };
      const timer = createTimer({
        duration: Math.max(1, ms),
        onUpdate: (self) => frame(Math.min(1, self.progress)),
        onComplete: () => {
          frame(1);
          finish();
        },
      });
      onEnd?.(() => {
        timer.pause();
        finish();
      });
    });
  }

  dispose(): void {
    this.endMove?.();
    this.stopIdle();
  }
}
