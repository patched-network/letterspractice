/** A 3D letter on legs that can floss (FlossDancer, script.ts). */

import * as THREE from 'three';
import { createLegs3D, type FootOffset, type Legs3D } from '../../letterpeople/three/legs';
import type { Actor3D, Stage3D } from '../../letterpeople/three/stage3d';
import { ARMS_UP } from '../../letterpeople/three/reactions';
import { DanceRun, poseAt, REST, type DanceOptions, type DanceResult, type FlossPose } from './dance';
import { ease, Player3D } from '../three/player3d';
import type { FlossDancer } from './script';

const LEG_LENGTH = 34;
/** A little longer than usual, so the swing reads and a hand clears the body going round it. */
const ARM_LENGTH = 24;
/** How far the knees give in the middle of each beat. */
const BOUNCE = 3;
const STRIDE = 26;
const STEP_HEIGHT = 7;
/** Longest frame a dance moves on by, ms: a hidden tab picks up where it left off. */
const MAX_FRAME = 50;

export class Dancer3D extends Player3D implements FlossDancer {
  private readonly legs: Legs3D;
  private pose: FlossPose = REST;
  private rise = 0;

  constructor(stage: Stage3D, actor: Actor3D, home: { x: number; z: number }, wing: 'left' | 'right') {
    super(stage, actor, home, wing, LEG_LENGTH + 85);
    this.legs = createLegs3D(actor.letter, { length: LEG_LENGTH });
    void actor.letter.arms?.left.setLength(ARM_LENGTH);
    void actor.letter.arms?.right.setLength(ARM_LENGTH);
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

  // --- Reacting ---

  async wave(): Promise<void> {
    await this.actor.letter.arms?.wave({ arm: this.wing, duration: 450, count: 2 });
  }

  async nod(): Promise<void> {
    await this.move(700, (t) => this.strike(this.pose, -5 * Math.sin(2 * Math.PI * t) ** 2));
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
}
