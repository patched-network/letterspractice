/** A 3D letter on legs that can floss (FlossDancer, script.ts). */

import * as THREE from 'three';
import { createTimer } from 'animejs';
import { createLegs3D, type FootOffset, type Legs3D } from '../../letterpeople/three/legs';
import type { Actor3D, Stage3D } from '../../letterpeople/three/stage3d';
import { ARMS_UP } from '../../letterpeople/three/reactions';
import { DanceRun, poseAt, REST, type DanceOptions, type DanceResult, type FlossPose } from './dance';
import type { FlossDancer, Mood } from './script';

const LEG_LENGTH = 34;
/** A little longer than usual, so the swing reads and a hand clears the body going round it. */
const ARM_LENGTH = 24;
/** How far the knees give in the middle of each beat. */
const BOUNCE = 3;
const STRIDE = 26;
const STEP_HEIGHT = 7;
/** Longest frame a dance moves on by, ms: a hidden tab picks up where it left off. */
const MAX_FRAME = 50;

const MOODS: Record<Mood, { mouth: { openness: number; mood: number }; brows: 'happy' | 'sad' | 'surprised' | null }> = {
  calm: { mouth: { openness: 0.05, mood: 0.6 }, brows: null },
  focus: { mouth: { openness: 0.05, mood: 0.42 }, brows: null },
  smile: { mouth: { openness: 0.15, mood: 0.95 }, brows: null },
  delight: { mouth: { openness: 0.4, mood: 1 }, brows: 'happy' },
  awe: { mouth: { openness: 0.6, mood: 0.6 }, brows: 'surprised' },
  oops: { mouth: { openness: 0.15, mood: 0.3 }, brows: 'sad' },
};

const ease = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * t);

export class Dancer3D implements FlossDancer {
  private readonly legs: Legs3D;
  private pose: FlossPose = REST;
  private rise = 0;
  /** Ends the body move under way (a dance, a rest, a jump). Starting one ends the last. */
  private endMove: (() => void) | null = null;
  private readonly stopIdle: () => void;

  constructor(
    private readonly stage: Stage3D,
    readonly actor: Actor3D,
    private readonly home: { x: number; z: number },
    private readonly wing: 'left' | 'right',
  ) {
    this.legs = createLegs3D(actor.letter, { length: LEG_LENGTH });
    void actor.letter.arms?.left.setLength(ARM_LENGTH);
    void actor.letter.arms?.right.setLength(ARM_LENGTH);
    this.stopIdle = actor.startIdle();
    this.mood('calm');
  }

  // --- Dancing ---

  dance(options: DanceOptions): Promise<DanceResult> {
    this.endMove?.();
    this.actor.letter.arms?.stopAnimations();
    const run = new DanceRun(this.pose, options);
    return new Promise((resolve) => {
      let last: number | null = null;
      const finish = () => {
        this.endMove = null;
        stop();
        resolve({ mistakes: run.mistakes, tangled: run.tangled });
      };
      const stop = this.stage.addTicker((tSec) => {
        const ms = last === null ? 0 : (tSec - last) * 1000;
        last = tSec;
        run.advance(Math.min(MAX_FRAME, ms));
        this.strike(run.pose, -BOUNCE * Math.sin(Math.PI * run.progress));
        if (run.done) finish();
      });
      this.endMove = finish;
    });
  }

  async rest(ms = 300): Promise<void> {
    this.endMove?.();
    const from = this.pose;
    const rise = this.rise;
    await this.move(ms, (t) => this.strike(poseAt(from, REST, t), rise * (1 - t)));
  }

  private strike(pose: FlossPose, rise: number, left?: FootOffset, right?: FootOffset) {
    this.pose = pose;
    this.rise = rise;
    const arms = this.actor.letter.arms;
    void arms?.left.rotateTo(pose.leftArm);
    void arms?.right.rotateTo(pose.rightArm);
    void arms?.left.setShoulderDepth(pose.leftDepth);
    void arms?.right.setShoulderDepth(pose.rightDepth);
    this.legs.stand(pose.hip, rise, left, right);
  }

  // --- Getting about ---

  private get facing() {
    return this.stage.audienceYaw(this.home.x, this.home.z);
  }

  waitInWings(): void {
    this.actor.moveTo(this.stage.offstageX(this.wing, this.home.z, 60), this.home.z);
  }

  async walkOn(ms: number): Promise<void> {
    const { walker } = this.actor;
    const from = walker.getPosition();
    const dx = this.home.x - from.x;
    // Whole strides, stretched to fit, in the letter's own units: planted feet don't slide
    const distance = Math.abs(dx) / this.actor.scale;
    const strides = Math.max(1, Math.round(distance / (2 * STRIDE)));
    const stride = distance / (2 * strides);
    // Part-way toward the way it's going, still showing its face
    const heading = Math.sign(dx) * THREE.MathUtils.degToRad(50);
    await this.move(ms, (t) => {
      const along = ease(t);
      const turned = Math.min(1, (1 - t) * 5);
      const yaw = this.facing + (heading - this.facing) * ease(turned);
      walker.setPosition(from.x + dx * along, this.home.z, yaw);
      const settle = Math.min(1, t * 8, (1 - t) * 8);
      const step = (phase: number): FootOffset => {
        const p = ((phase % 1) + 1) % 1;
        const planted = p < 0.5;
        // Planted: carried back under the body. Then lifted and swung forward.
        const reach = settle * stride * (planted ? 0.5 - p * 2 : (p - 0.5) * 2 - 0.5) * Math.sign(dx);
        return {
          x: reach * Math.cos(yaw),
          y: planted ? 0 : settle * STEP_HEIGHT * Math.sin((p - 0.5) * 2 * Math.PI),
          z: reach * Math.sin(yaw),
        };
      };
      const phase = along * strides;
      this.strike(REST, settle * 1.5 * Math.cos(phase * 4 * Math.PI), step(phase), step(phase + 0.5));
    });
  }

  async turn(degrees: number, ms = 350): Promise<void> {
    const { walker } = this.actor;
    const from = walker.getYaw();
    const to = this.facing + THREE.MathUtils.degToRad(degrees);
    const { x, z } = walker.getPosition();
    await this.over(ms, (t) => walker.setPosition(x, z, from + (to - from) * ease(t)));
  }

  // --- Reacting ---

  mood(mood: Mood): void {
    const { mouth, brows } = this.actor.letter;
    const look = MOODS[mood];
    void mouth?.updateShape(look.mouth, { duration: 250 });
    if (look.brows) void brows?.express(look.brows, { duration: 250 });
    else void brows?.relax({ duration: 250 });
  }

  watch(other: FlossDancer | null): void {
    this.actor.lookAtPoint(other instanceof Dancer3D ? other.head() : null);
  }

  /** Eye level, at its place on stage. */
  private head() {
    return new THREE.Vector3(this.home.x, (LEG_LENGTH + 85) * this.actor.scale, this.home.z);
  }

  async wave(): Promise<void> {
    await this.actor.letter.arms?.wave({ arm: this.wing, duration: 450, count: 2 });
  }

  async nod(): Promise<void> {
    await this.move(700, (t) => this.strike(this.pose, -5 * Math.sin(2 * Math.PI * t) ** 2));
  }

  async shake(): Promise<void> {
    await this.actor.letter.pose({ rotateY: [0, -16, 16, -10, 10, 0], duration: 700, ease: 'inOutSine' }, 'bottom');
  }

  async cheer(jumps = 2): Promise<void> {
    const up: FlossPose = { ...REST, leftArm: ARMS_UP[0], rightArm: ARMS_UP[1] };
    const from = this.pose;
    await this.move(jumps * 450, (t) => {
      const jump = Math.sin(((t * jumps) % 1) * Math.PI) * 16 * (t < 1 ? 1 : 0);
      const off: FootOffset = { x: 0, y: jump, z: 0 };
      this.strike(poseAt(from, up, t * jumps * 3), jump, off, off);
    });
    await this.rest(250);
  }

  /** A body move of `ms`: takes over from whatever the body was doing. */
  private move(ms: number, frame: (t: number) => void): Promise<void> {
    this.endMove?.();
    return this.over(ms, frame, (end) => (this.endMove = end));
  }

  /**
   * Run `frame` with t going 0…1 over `ms`, on anime's clock. `onEnd` is
   * handed a way to end it early, then null once it's over.
   */
  private over(ms: number, frame: (t: number) => void, onEnd?: (end: (() => void) | null) => void): Promise<void> {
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
