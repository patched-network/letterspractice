/**
 * What happens in the 3D juggling vignette: each day's opening scene, then j
 * practising while J juggles, watches and helps. What j can do on which day
 * comes from the skill timeline (juggling-sessions/stages/skill-timeline.ts).
 */

import { frontierMilestone, milestonesActiveAt } from '../juggling-sessions/stages/derive';
import { STAGE_METAS, type SkillMilestone, type StageMeta } from '../juggling-sessions/stages/skill-timeline';
import type { SkillId, SkillParams } from '../juggling-sessions/types';
import type { Director, Player } from '../three/scene';
import { BALLS } from './skills';

export interface Go {
  /** Chance of dropping a ball. */
  drop: number;
  /** 0–1: how ragged it looks. */
  wobble: number;
}

export interface Juggler extends Player {
  /** Have this many balls in hand: pick up, put down, or (none to pick up) find one. */
  prepare(balls: number): Promise<void>;
  /** One go at a skill, with its number of balls already in hand. */
  perform(skill: SkillId, params: SkillParams, go: Go): Promise<{ dropped: boolean }>;
  /** Fetch whatever was dropped. */
  recover(): Promise<void>;
  nod(): Promise<void>;
  /** Hop for joy. */
  cheer(hops?: number): Promise<void>;
}

export interface Cast {
  /** Big J, the old hand. */
  J: Juggler;
  /** Little j, who's learning. */
  j: Juggler;
}

const EXPERT: Go = { drop: 0, wobble: 0.1 };

// --- How good j is today ---

/** Goes at a skill in one sitting take the edge off. */
const warmUp = (goes: number) => 0.6 + 0.4 * Math.exp(-0.25 * goes);

/**
 * How j's next go at a skill will be: `age` days since it was new, `goes`
 * already had today. About 1 in 3 dropped while it's brand-new, then fading
 * day by day to the odd slip.
 */
export function form(milestone: SkillMilestone, age: number, goes: number): Go {
  if (milestone.skill === 'handoff') return { drop: 0, wobble: 0.2 };
  return {
    drop: Math.max(0.03, 0.42 * Math.exp(-0.6 * age) * warmUp(goes)),
    wobble: Math.max(0.2, Math.exp(-0.35 * age) * warmUp(goes)),
  };
}

/** What j practises on a day (1-based): today's skill mostly, and older ones now and then. */
export function repertoire(day: number): { milestone: SkillMilestone; age: number; weight: number }[] {
  const frontier = frontierMilestone(day, STAGE_METAS[day - 1]);
  return milestonesActiveAt(day).map((milestone) => {
    const age = day - milestone.stage;
    const weight = milestone === frontier ? 1 : Math.max(0.04, 0.3 * Math.exp(-0.35 * age));
    return { milestone, age, weight };
  });
}

function choose<T extends { weight: number }>(from: T[], random: () => number): T {
  let roll = random() * from.reduce((sum, x) => sum + x.weight, 0);
  return from.find((x) => (roll -= x.weight) <= 0) ?? from[from.length - 1];
}

/** Short enough to take in. */
const demoParams = (m: SkillMilestone, most = 3): SkillParams => ({
  ...m.params,
  count: Math.min(m.params.count ?? most, most),
  ...(BALLS[m.skill] === 3 ? { maxBeats: Math.min(m.params.maxBeats || 9, 9) } : {}),
});

async function show({ J, j }: Cast, d: Director, m: SkillMilestone, most?: number) {
  j.mood('calm');
  j.watch(J);
  await d.cue(J.prepare(BALLS[m.skill]));
  J.watch(null);
  J.mood('smile');
  await d.cue(J.perform(m.skill, demoParams(m, most), EXPERT));
}

// --- Openings ---

type Scene = (cast: Cast, d: Director, frontier: SkillMilestone) => Promise<void>;
const CASCADE: SkillParams = { height: 42, maxBeats: 9 };

const OPENINGS: Record<StageMeta['intro'], Scene> = {
  // First Contact: J is juggling; j wanders in and stares
  bespoke: async (cast, d, frontier) => {
    const { J, j } = cast;
    j.waitInWings();
    await d.cue(J.prepare(3));
    J.mood('smile');
    const showing = J.perform('cascade', { ...CASCADE, maxBeats: 16 }, EXPERT);
    await d.cue(1500);
    j.watch(J);
    await d.cue(j.walkOn(2000));
    j.mood('awe');
    await d.cue(showing);
    J.watch(j);
    J.mood('delight');
    await d.cue(J.nod());
    await show(cast, d, frontier);
    J.watch(j);
    await d.cue(j.prepare(1));
    j.mood('smile');
  },
  demo: async (cast, d, frontier) => {
    const { J, j } = cast;
    J.watch(j);
    j.watch(J);
    J.mood('smile');
    await d.cue(500);
    await show(cast, d, frontier);
    J.watch(j);
    await d.cue(J.nod());
  },
  consolidation: async (cast, d, frontier) => {
    cast.J.watch(cast.j);
    cast.J.mood('smile');
    await d.cue(cast.J.nod());
    await show(cast, d, frontier, 2);
  },
  // The Reveal: the whole cascade, slow and high
  reveal: async ({ J, j }, d) => {
    await d.cue(J.prepare(3));
    j.watch(J);
    j.mood('awe');
    J.mood('delight');
    await d.cue(J.perform('cascade', { height: 50, maxBeats: 15 }, EXPERT));
    J.watch(j);
    await d.cue(J.nod());
    J.watch(null);
    await d.cue(J.perform('cascadeFlash', { height: 45, maxBeats: 3 }, EXPERT));
    await d.cue(500);
  },
  graduation: async ({ J, j }, d) => {
    await d.cue(Promise.all([J.prepare(3), j.prepare(3)]));
    J.mood('delight');
    j.mood('delight');
    const params = { ...CASCADE, maxBeats: 18 };
    await d.cue(Promise.all([J.perform('cascade', params, EXPERT), j.perform('cascade', params, EXPERT)]));
    J.watch(j);
    j.watch(J);
    await d.cue(Promise.all([J.cheer(3), j.cheer(3)]));
  },
};

/** Today's opening scene (`index` is 0-based). */
export const open = (index: number, cast: Cast, d: Director) =>
  OPENINGS[STAGE_METAS[index].intro](cast, d, frontierMilestone(index + 1, STAGE_METAS[index]));

// --- Practice ---

/** Drops in a row before J stops to show how it goes. */
const STUCK = 2;

/** j keeps at it, J alongside, until the scene closes (SceneClosed). */
export async function practise(index: number, cast: Cast, d: Director): Promise<never> {
  const { J, j } = cast;
  const day = index + 1;
  const skills = repertoire(day);
  const frontier = skills.find((s) => s.weight === 1)!;
  const juggles = (STAGE_METAS[index].jMode ?? (day <= 3 ? 'watch' : 'cascade')) === 'cascade';
  /** j is stuck on this: J shows it when he's next free, then clears it. */
  let stuckOn: SkillMilestone | null = null;

  const teach = async (): Promise<never> => {
    for (;;) {
      if (stuckOn) {
        J.watch(j);
        await d.cue(J.nod());
        await show(cast, d, stuckOn, 2);
        J.watch(j);
        stuckOn = null;
      } else if (juggles) {
        await d.cue(J.prepare(3));
        J.watch(null);
        await d.cue(J.perform('cascade', CASCADE, EXPERT));
        J.watch(j);
        await d.cue(700 + d.random() * 1200);
      } else {
        J.watch(j);
        await d.cue(250);
      }
    }
  };

  const learn = async (): Promise<never> => {
    const goes = new Map<string, number>();
    let next = frontier;
    let dropsInARow = 0;
    for (;;) {
      const { milestone, age } = next;
      const had = goes.get(milestone.key) ?? 0;
      goes.set(milestone.key, had + 1);
      await d.cue(j.prepare(BALLS[milestone.skill]));
      j.mood('focus');
      j.watch(null);
      const { dropped } = (await d.cue(
        j.perform(milestone.skill, milestone.params, form(milestone, age, had)),
      )) as { dropped: boolean };

      if (dropped) {
        dropsInARow++;
        j.mood('oops');
        await d.cue(350);
        await d.cue(j.recover());
        if (dropsInARow >= STUCK) {
          dropsInARow = 0;
          j.watch(J);
          j.mood('calm');
          stuckOn = milestone;
          while (stuckOn) await d.cue(150);
        }
        // Have another go at it
      } else {
        dropsInARow = 0;
        j.mood('smile');
        if (!juggles) J.mood('delight');
        await d.cue(450 + d.random() * 500);
        J.mood('smile');
        next = choose(skills, d.random);
      }
    }
  };

  return Promise.all([teach(), learn()]).then(([never]) => never);
}
