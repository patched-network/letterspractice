/**
 * Which practice vignette stage a learner sees, and when it moves on.
 *
 * A vignette advances at most one stage per local calendar day, however many
 * sessions that day holds. The daily dose (dailyDose.ts) normally allows one;
 * a grown-up can unlock more practice, but that doesn't speed the vignettes
 * up: every session that day shows the same stage.
 *
 * Pure functions; persistence lives in userState.ts.
 */

import { localDay } from './dailyDose';
import type { VignetteProgressState } from './userState.types';

/** Local day the stage last moved. Records from before the field use `updatedAt`. */
function lastAdvancedDay(state: VignetteProgressState): string {
  return state.lastAdvancedDay ?? localDay(new Date(state.updatedAt));
}

/** Stages reached so far, within the sequence (old counts could run past the end). */
export function stagesReached(state: VignetteProgressState | null, stageCount: number): number {
  return Math.min(Math.max(state?.vignettesShown ?? 0, 0), stageCount);
}

/** The 0-based stage a session finishing at `now` shows. */
export function stageFor(
  state: VignetteProgressState | null,
  stageCount: number,
  now: Date = new Date(),
): number {
  const reached = stagesReached(state, stageCount);
  if (!state || reached === 0) return 0;
  if (lastAdvancedDay(state) === localDay(now)) return reached - 1;
  return Math.min(reached, stageCount - 1);
}

/** The state after showing `stageFor(state, stageCount, now)`. */
export function withStageShown(
  state: VignetteProgressState | null,
  stageCount: number,
  now: Date = new Date(),
): VignetteProgressState {
  const stage = stageFor(state, stageCount, now);
  const at = now.toISOString();
  return {
    updatedAt: at,
    vignettesShown: stage + 1,
    lastAdvancedDay: localDay(now),
    stageFirstShownAt: { [stage]: at, ...state?.stageFirstShownAt },
  };
}
