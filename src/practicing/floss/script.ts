/**
 * What happens in the floss vignette: each day's opening scene, then F
 * practising for as long as anyone watches. Written against `FlossDancer`,
 * so it runs without three.js (script.test.ts); dancer3d.ts is the real one.
 */

import { EXPERT, type DanceOptions, type DanceResult, type FlossSkill } from './dance';
import { FLOSS_STAGES, type FlossStage } from './stages';

export type Mood = 'calm' | 'focus' | 'smile' | 'delight' | 'awe' | 'oops';

export interface FlossDancer {
  dance(options: DanceOptions): Promise<DanceResult>;
  /** Stop dancing (a running `dance` resolves) and stand easy. */
  rest(ms?: number): Promise<void>;
  mood(mood: Mood): void;
  /** Watch the other dancer, or (null) the audience. */
  watch(other: FlossDancer | null): void;
  /** Turn on the spot, degrees from facing the audience; positive to the viewer's right. */
  turn(degrees: number, ms?: number): Promise<void>;
  /** Out of view, ready to walk on. */
  waitInWings(): void;
  walkOn(ms: number): Promise<void>;
  wave(): Promise<void>;
  nod(): Promise<void>;
  /** Shake it off after a tangle. */
  shake(): Promise<void>;
  /** Jump for joy. */
  cheer(jumps?: number): Promise<void>;
}

export interface Cast {
  /** Little f, who knows how. */
  f: FlossDancer;
  /** Big F, who's learning. */
  F: FlossDancer;
}

/** Thrown out of a scene that has been closed. */
export class SceneClosed extends Error {}

export interface Director {
  /** Wait for `work` (or that many ms); throws SceneClosed if the scene closed meanwhile. */
  cue<T>(work: Promise<T> | number): Promise<T | void>;
  random(): number;
}

type Scene = (cast: Cast, d: Director, stage: FlossStage) => Promise<void>;

/** Slow and clear, for showing how. */
const slowly = (s: Partial<FlossSkill> = {}): FlossSkill => ({ ...EXPERT, beatMs: 750, hip: 5, ...s });
const ARMS_ONLY = slowly({ hip: 0, behind: 'none' });

async function show(cast: Cast, d: Director, skill: FlossSkill, beats: number, turned = 0) {
  const { f, F } = cast;
  F.mood('calm');
  F.watch(f);
  f.watch(F);
  f.mood('smile');
  if (turned) await d.cue(f.turn(turned));
  await d.cue(f.dance({ skill, beats }));
  await d.cue(f.rest());
  if (turned) await d.cue(f.turn(0));
}

/** F has one go, and both of them react to how it went. */
async function have(cast: Cast, d: Director, stage: FlossStage, beats: number) {
  const { f, F } = cast;
  F.watch(null);
  F.mood('focus');
  f.watch(F);
  const { skill, tangleAfter } = stage;
  const mine = F.dance({ skill, beats, tangleAfter });
  if (stage.along) {
    f.watch(null);
    f.mood('smile');
    // At F's pace. F's little timing slips are F's own.
    void f.dance({ skill: { ...EXPERT, beatMs: skill.beatMs }, beats: Infinity });
  }
  const { mistakes, tangled } = (await d.cue(mine)) as DanceResult;
  const settled = F.rest();
  if (stage.along) void f.rest();
  await d.cue(settled);
  f.watch(F);
  if (tangled) {
    F.mood('oops');
    await d.cue(F.shake());
    F.watch(f);
    f.mood('smile');
    await d.cue(f.nod());
  } else if (mistakes === 0) {
    F.mood('smile');
    F.watch(f);
    f.mood('delight');
    await d.cue(500);
  }
}

const together = async (cast: Cast, d: Director, skill: FlossSkill, beats: number) => {
  cast.f.watch(null);
  cast.F.watch(null);
  await d.cue(Promise.all([cast.f.dance({ skill, beats }), cast.F.dance({ skill, beats })]));
  await d.cue(Promise.all([cast.f.rest(), cast.F.rest()]));
};

const OPENINGS: Scene[] = [
  // First Contact: f is having a great time alone; F wanders in and stares
  async (cast, d, stage) => {
    const { f, F } = cast;
    F.waitInWings();
    f.mood('delight');
    void f.dance({ skill: EXPERT, beats: Infinity });
    await d.cue(1800);
    F.watch(f);
    await d.cue(F.walkOn(2000));
    F.mood('awe');
    await d.cue(1600);
    f.watch(F);
    await d.cue(f.rest());
    f.mood('smile');
    await d.cue(f.wave());
    await show(cast, d, ARMS_ONLY, 4);
    await have(cast, d, stage, 3);
  },
  // Getting the Arms Right: copy me
  async (cast, d, stage) => {
    await d.cue(cast.f.wave());
    await show(cast, d, ARMS_ONLY, 4);
    cast.F.mood('focus');
    await together(cast, d, { ...ARMS_ONLY, beatMs: stage.skill.beatMs, reach: 0.8 }, 6);
    cast.F.mood('smile');
  },
  // Adding the Hips: now with hips. F's go everywhere
  async (cast, d, stage) => {
    await show(cast, d, slowly({ reach: 0, behind: 'none' }), 4); // hips alone
    await show(cast, d, slowly({ behind: 'none' }), 6);
    await have(cast, d, { ...stage, skill: { ...stage.skill, wrongHip: 0.7 } }, 6);
  },
  // Arms and Hips Together: in step, slowly
  async (cast, d) => {
    await show(cast, d, slowly({ behind: 'none', beatMs: 650 }), 6);
    cast.F.mood('focus');
    await together(cast, d, slowly({ behind: 'none' }), 6);
    cast.F.mood('smile');
  },
  // Right Hand Behind: f turns so the hand can be seen going round
  async (cast, d, stage) => {
    await show(cast, d, slowly({ behind: 'right', beatMs: 850 }), 8, -40);
    await have(cast, d, stage, 6);
  },
  // Both Hands Behind
  async (cast, d, stage) => {
    await show(cast, d, slowly({ beatMs: 800 }), 6, -40);
    await show(cast, d, slowly({ beatMs: 650 }), 6);
    await have(cast, d, stage, 6);
  },
  // Cleaning Up: f at a proper pace, then both
  async (cast, d, stage) => {
    await show(cast, d, slowly({ beatMs: 450, hip: 7 }), 12);
    await have(cast, d, stage, 12);
  },
  // Building Speed: f shows off, F goggles, f eases down to F's pace
  async (cast, d, stage) => {
    cast.F.watch(cast.f);
    cast.F.mood('awe');
    cast.f.mood('delight');
    await d.cue(cast.f.dance({ skill: { ...EXPERT, beatMs: 280 }, beats: 12 }));
    await d.cue(cast.f.rest());
    cast.f.watch(cast.F);
    cast.f.mood('smile');
    await d.cue(cast.f.nod());
    await have(cast, d, stage, 12);
  },
  // Almost There: straight into it together
  async (cast, d, stage) => {
    await d.cue(Promise.all([cast.f.nod(), cast.F.nod()]));
    await have(cast, d, stage, 18);
  },
  // Speed Day: too fast! Both of them think it's funny
  async (cast, d, stage) => {
    const { f, F } = cast;
    F.watch(f);
    f.mood('delight');
    void f.dance({ skill: { ...EXPERT, beatMs: 290 }, beats: Infinity });
    await d.cue(2000);
    F.mood('focus');
    F.watch(null);
    const rushed = { ...stage.skill, beatMs: 300, wrongHip: 0.25, missBehind: 0.3, drift: 0.15 };
    await d.cue(F.dance({ skill: rushed, beats: 18, tangleAfter: 3 }));
    await d.cue(Promise.all([F.rest(), f.rest()]));
    F.watch(f);
    f.watch(F);
    F.mood('delight');
    await d.cue(Promise.all([F.cheer(2), f.cheer(2)]));
  },
  // F Goes First: F is already at it when f turns up
  async (cast, d, stage) => {
    const { f, F } = cast;
    f.waitInWings();
    F.mood('smile');
    void F.dance({ skill: stage.skill, beats: Infinity });
    await d.cue(2500);
    f.watch(F);
    f.mood('awe');
    await d.cue(f.walkOn(1800));
    f.mood('delight');
    await d.cue(f.cheer(1));
    await d.cue(F.rest());
    F.watch(f);
    await together(cast, d, { ...EXPERT, beatMs: stage.skill.beatMs }, 12);
  },
  // Graduation
  async (cast, d) => {
    const { f, F } = cast;
    f.mood('delight');
    F.mood('delight');
    await together(cast, d, EXPERT, 24);
    f.watch(F);
    F.watch(f);
    await d.cue(Promise.all([f.cheer(3), F.cheer(3)]));
  },
];

/** Today's opening scene. */
export const open = (index: number, cast: Cast, d: Director) => OPENINGS[index](cast, d, FLOSS_STAGES[index]);

/** F keeps at it, with f's help, until the scene closes (SceneClosed). */
export async function practise(index: number, cast: Cast, d: Director): Promise<never> {
  const stage = FLOSS_STAGES[index];
  const [fewest, most] = stage.beats;
  for (let go = 1; ; go++) {
    cast.F.watch(cast.f);
    await d.cue(stage.restMs * (0.8 + d.random() * 0.6));
    if (stage.demoEvery && go % stage.demoEvery === 0) {
      const { hip, behind, beatMs } = stage.skill;
      await show(cast, d, slowly({ hip, behind, beatMs: beatMs * 0.95 }), 6, behind === 'right' ? -40 : 0);
    }
    await have(cast, d, stage, fewest + Math.floor(d.random() * (most - fewest + 1)));
    if (index === FLOSS_STAGES.length - 1 && go % 3 === 0) {
      await d.cue(Promise.all([cast.f.cheer(2), cast.F.cheer(2)]));
    }
  }
}
