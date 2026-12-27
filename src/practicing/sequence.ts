/**
 * The practice vignettes in the order a learner meets them, one stage per day
 * practised (services/vignetteProgress.ts). Data only: no components, no
 * three.js.
 */

import { STAGE_METAS } from './juggling-sessions/stages/skill-timeline';
import { FLOSS_STAGES } from './floss/stages';

export type VignetteId = 'juggling' | 'floss';

export interface VignetteEntry {
  id: VignetteId;
  title: string;
  stages: { title: string; theme: string }[];
}

export const VIGNETTES: VignetteEntry[] = [
  { id: 'juggling', title: 'Juggling', stages: STAGE_METAS },
  { id: 'floss', title: 'Floss', stages: FLOSS_STAGES },
];

export const JUGGLING_STAGE_COUNT = STAGE_METAS.length;
export const STAGES_TOTAL = VIGNETTES.reduce((n, v) => n + v.stages.length, 0);

/** Each vignette's last stage, counted straight through. */
export const FINALES: number[] = VIGNETTES.map(
  (_, i) => VIGNETTES.slice(0, i + 1).reduce((n, v) => n + v.stages.length, 0) - 1,
);

/** Which vignette, and which of its stages, a stage counted straight through is. */
export function locateStage(index: number): { id: VignetteId; stage: number } {
  let stage = Math.min(Math.max(index, 0), STAGES_TOTAL - 1);
  for (const v of VIGNETTES) {
    if (stage < v.stages.length) return { id: v.id, stage };
    stage -= v.stages.length;
  }
  throw new Error('unreachable');
}
