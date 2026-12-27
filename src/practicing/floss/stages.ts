/**
 * F's twelve days of learning the floss from f: what F can do each day, and
 * what f does about it. The opening scene for each is in script.ts.
 */

import { EXPERT, type FlossSkill } from './dance';

export interface FlossStage {
  title: string;
  theme: string;
  /** How F dances today. */
  skill: FlossSkill;
  /** Beats per go at it, fewest to most. */
  beats: [number, number];
  /** Rest between goes, ms. */
  restMs: number;
  /** Mistakes in one go before F gets in a tangle and stops. */
  tangleAfter: number;
  /** f shows the move every so many goes (0: never needs to). */
  demoEvery: number;
  /** f dances along with F's goes. */
  along: boolean;
}

const skill = (s: Partial<FlossSkill>): FlossSkill => ({ ...EXPERT, ...s });

export const FLOSS_STAGES: FlossStage[] = [
  {
    title: 'First Contact',
    theme: 'F sees f floss, and has a go: arms only',
    skill: skill({ beatMs: 1000, hip: 0, reach: 0.5, behind: 'none', drift: 0.2 }),
    beats: [2, 3], restMs: 900, tangleAfter: Infinity, demoEvery: 2, along: false,
  },
  {
    title: 'Getting the Arms Right',
    theme: 'a bigger, steadier swing',
    skill: skill({ beatMs: 800, hip: 0, reach: 0.7, behind: 'none', drift: 0.15 }),
    beats: [3, 5], restMs: 800, tangleAfter: Infinity, demoEvery: 3, along: false,
  },
  {
    title: 'Adding the Hips',
    theme: 'the hips join in, often the wrong way',
    skill: skill({ beatMs: 750, hip: 4, reach: 0.7, behind: 'none', wrongHip: 0.35, drift: 0.12 }),
    beats: [4, 6], restMs: 800, tangleAfter: 2, demoEvery: 2, along: false,
  },
  {
    title: 'Arms and Hips Together',
    theme: 'arms one way, hips the other, mostly',
    skill: skill({ beatMs: 650, hip: 5, reach: 0.8, behind: 'none', wrongHip: 0.15, drift: 0.08 }),
    beats: [5, 8], restMs: 700, tangleAfter: 2, demoEvery: 3, along: false,
  },
  {
    title: 'Right Hand Behind',
    theme: 'the first hand goes round the back',
    skill: skill({ beatMs: 650, hip: 5, reach: 0.85, behind: 'right', wrongHip: 0.05, missBehind: 0.4, drift: 0.07 }),
    beats: [6, 9], restMs: 700, tangleAfter: 2, demoEvery: 2, along: false,
  },
  {
    title: 'Both Hands Behind',
    theme: 'the whole move, in slow motion',
    skill: skill({ beatMs: 600, hip: 6, reach: 0.9, wrongHip: 0.04, missBehind: 0.3, drift: 0.06 }),
    beats: [6, 12], restMs: 650, tangleAfter: 2, demoEvery: 3, along: false,
  },
  {
    title: 'Cleaning Up',
    theme: 'fewer slips; f dances along',
    skill: skill({ beatMs: 560, hip: 6, reach: 0.95, wrongHip: 0.02, missBehind: 0.15, drift: 0.04 }),
    beats: [9, 15], restMs: 600, tangleAfter: 3, demoEvery: 0, along: true,
  },
  {
    title: 'Building Speed',
    theme: 'the same dance, quicker',
    skill: skill({ beatMs: 500, hip: 6, wrongHip: 0.02, missBehind: 0.1, drift: 0.03 }),
    beats: [12, 18], restMs: 600, tangleAfter: 3, demoEvery: 0, along: true,
  },
  {
    title: 'Almost There',
    theme: 'only the odd slip',
    skill: skill({ beatMs: 450, wrongHip: 0.01, missBehind: 0.06, drift: 0.02 }),
    beats: [12, 24], restMs: 600, tangleAfter: 3, demoEvery: 0, along: true,
  },
  {
    title: 'Speed Day',
    theme: 'f goes fast; F hangs on',
    skill: skill({ beatMs: 390, wrongHip: 0.02, missBehind: 0.06, drift: 0.02 }),
    beats: [18, 24], restMs: 700, tangleAfter: 3, demoEvery: 4, along: false,
  },
  {
    title: 'F Goes First',
    theme: 'F starts it, and f joins in',
    skill: skill({ beatMs: 370, missBehind: 0.02 }),
    beats: [18, 30], restMs: 700, tangleAfter: Infinity, demoEvery: 0, along: true,
  },
  {
    title: 'Graduation',
    theme: 'side by side, perfectly in time',
    skill: EXPERT,
    beats: [24, 36], restMs: 800, tangleAfter: Infinity, demoEvery: 0, along: true,
  },
];

export const FLOSS_STAGE_COUNT = FLOSS_STAGES.length;
