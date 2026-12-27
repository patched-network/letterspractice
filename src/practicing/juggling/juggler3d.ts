/** A 3D letter that juggles (Juggler, script.ts), by playing planned routines (routine.ts). */

import * as THREE from 'three';
import { animate } from 'animejs';
import { SHADOW_UNDER_LETTER } from '../../letterpeople/three/locomotion';
import type { Actor3D, Stage3D } from '../../letterpeople/three/stage3d';
import type { SkillId, SkillParams } from '../juggling-sessions/types';
import { Player3D } from '../three/player3d';
import {
  BALL_RADIUS,
  pickUp,
  plan,
  putDown,
  restOf,
  type Body,
  type Frame,
  type GroundBall,
  type Held,
  type Routine,
  type Side,
} from './routine';
import type { Go, Juggler } from './script';
import { movesFor } from './skills';

const COLORS = ['#3B82F6', '#EF4444', '#10B981'];
/** Arms stretch this far to fetch a ball off the floor. */
const LONG_REACH = 100;
/** Longest frame a routine moves on by, ms: a hidden tab picks up where it left off. */
const MAX_FRAME = 50;
/** Balls sit just proud of the hands. */
const BALL_Z = 5;

const geometry = () => new THREE.SphereGeometry(BALL_RADIUS, 20, 14);

export class Juggler3D extends Player3D implements Juggler {
  private readonly body: Body;
  private readonly balls: THREE.Mesh[] = [];
  private held: Held = { left: [], right: [] };
  private floor: GroundBall[] = [];
  private dropped: GroundBall[] = [];
  private watching: 'audience' | 'player' = 'audience';
  private gone = false;

  constructor(stage: Stage3D, actor: Actor3D, home: { x: number; z: number }, wing: 'left' | 'right', eyeLevel: number) {
    super(stage, actor, home, wing, eyeLevel);
    const { content, geometry: glyph } = actor.letter;
    content.updateWorldMatrix(true, false);
    this.body = {
      shoulder: { left: glyph.attachments.leftArm!, right: glyph.attachments.rightArm! },
      floor: content.worldToLocal(new THREE.Vector3(home.x, 0, home.z)).y,
    };
    this.pose({ hands: { left: restOf(this.body, 'left'), right: restOf(this.body, 'right') }, balls: new Map(), watch: null });
  }

  // --- Juggling ---

  async perform(skill: SkillId, params: SkillParams, go: Go): Promise<{ dropped: boolean }> {
    const moves = movesFor(skill, params, this.held);
    const throws = moves.flatMap((m, i) => (m.kind === 'pass' ? [] : [i]));
    // Rarely on the very first throw: it goes wrong as it goes along
    const fumble =
      Math.random() < go.drop && throws.length ? throws[Math.floor(Math.sqrt(Math.random()) * throws.length)] : undefined;
    const routine = plan(this.body, this.held, moves, { fumble, wobble: go.wobble });
    await this.play(routine);
    this.dropped = routine.dropped;
    return { dropped: routine.dropped.length > 0 };
  }

  async recover(): Promise<void> {
    const lost = this.dropped.map((b) => b.id);
    this.dropped = [];
    while (!this.gone && this.floor.some((b) => lost.includes(b.id))) await this.fetch((b) => lost.includes(b.id));
  }

  async prepare(count: number): Promise<void> {
    const inHand = () => this.held.left.length + this.held.right.length;
    while (inHand() > count) {
      const byLoad = (['left', 'right'] as Side[]).sort((a, b) => this.held[b].length - this.held[a].length);
      const sides = byLoad.filter((s) => this.held[s].length).slice(0, inHand() - count);
      await this.play(putDown(this.body, this.held, sides, this.floor));
      if (this.gone) return;
    }
    while (inHand() < count) {
      if (this.floor.length) await this.fetch(() => true, count - inHand());
      else await this.find();
      if (this.gone) return;
    }
  }

  /** Pick up to `most` balls off the floor, one per hand. */
  private async fetch(wanted: (b: GroundBall) => boolean, most = 2): Promise<void> {
    const middle = (this.body.shoulder.left.x + this.body.shoulder.right.x) / 2;
    const reach: Partial<Record<Side, GroundBall>> = {};
    let n = 0;
    for (const ball of this.floor.filter(wanted)) {
      const side: Side = ball.at.x < middle ? 'left' : 'right';
      if (reach[side] || n >= most) continue;
      reach[side] = ball;
      n++;
    }
    await this.play(pickUp(this.body, this.held, reach));
  }

  /** A new ball pops up in the emptier hand. */
  private async find(): Promise<void> {
    const id = this.balls.length;
    const mesh = new THREE.Mesh(
      geometry(),
      new THREE.MeshStandardMaterial({ color: COLORS[id % COLORS.length], roughness: 0.35 }),
    );
    mesh.renderOrder = SHADOW_UNDER_LETTER;
    this.balls.push(mesh);
    this.actor.letter.content.add(mesh);
    const side: Side = this.held.left.length <= this.held.right.length ? 'left' : 'right';
    this.held = { ...this.held, [side]: [...this.held[side], id] };
    this.pose(plan(this.body, this.held, []).sample(0));
    const size = { s: 0.01 };
    mesh.scale.setScalar(size.s);
    await animate(size, {
      s: 1,
      duration: 220,
      ease: 'outBack(1.8)',
      onUpdate: () => {
        mesh.scale.setScalar(size.s);
        this.actor.letter.invalidate();
      },
    }).then(() => undefined);
  }

  private play(routine: Routine): Promise<void> {
    this.endMove?.();
    // Balls on the floor that this routine leaves alone
    const others = this.floor.filter((b) => !routine.sample(0).balls.has(b.id));
    return new Promise((resolve) => {
      let t = 0;
      let last: number | null = null;
      const finish = () => {
        this.endMove = null;
        stop();
        this.held = routine.held;
        this.floor = [...others, ...routine.dropped];
        this.pose(routine.sample(routine.duration));
        if (this.watching === 'audience') this.actor.lookAtPoint(null);
        resolve();
      };
      const stop = this.stage.addTicker((tSec) => {
        t += last === null ? 0 : Math.min(MAX_FRAME, (tSec - last) * 1000);
        last = tSec;
        if (t >= routine.duration) finish();
        else this.pose(routine.sample(t));
      });
      this.endMove = finish;
    });
  }

  private pose(frame: Frame) {
    const { arms, content, frontZ } = this.actor.letter;
    void arms?.left.setHandPosition(frame.hands.left, undefined, LONG_REACH);
    void arms?.right.setHandPosition(frame.hands.right, undefined, LONG_REACH);
    for (const [id, p] of frame.balls) this.balls[id]?.position.set(p.x, p.y, frontZ + BALL_Z);
    // Keep an eye on the ball, unless it's someone else's turn
    if (frame.watch && this.watching === 'audience') {
      this.actor.lookAtPoint(content.localToWorld(new THREE.Vector3(frame.watch.x, frame.watch.y, frontZ + 30)));
    }
  }

  // --- The rest ---

  override watch(other: Parameters<Juggler['watch']>[0]): void {
    this.watching = other ? 'player' : 'audience';
    super.watch(other);
  }

  async walkOn(ms: number): Promise<void> {
    await this.steady(this.actor.walkTo(this.home.x, this.home.z, { gait: 'hop', durationMs: ms }));
  }

  async nod(): Promise<void> {
    await this.actor.letter.pose({ translateY: [0, -5, 0, -5, 0], duration: 600, ease: 'inOutSine' }, 'bottom');
  }

  async cheer(hops = 2): Promise<void> {
    const { walker } = this.actor;
    for (let i = 0; i < hops && !this.gone; i++) {
      await this.steady(
        walker.hopOnto({ ...this.home, floorY: walker.getFloorY() }, { face: walker.getYaw(), clearance: 14, speed: 1.4 }),
      );
    }
  }

  /** Hops swing the arms: keep the hands at rest, on their balls, instead. */
  private async steady(hop: Promise<void>): Promise<void> {
    const still = plan(this.body, this.held, []).sample(0);
    const stop = this.stage.addTicker(() => this.pose(still));
    await hop;
    stop();
    this.actor.letter.arms?.stopAnimations();
    this.pose(still);
  }

  override dispose(): void {
    this.gone = true;
    super.dispose();
  }
}
