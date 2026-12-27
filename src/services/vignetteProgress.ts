/**
 * Which practice vignette stage a learner sees, and when it moves on.
 *
 * A vignette advances at most one stage per local calendar day, however many
 * sessions that day holds. The daily dose (dailyDose.ts) normally allows one;
 * a grown-up can unlock more practice, but that doesn't speed the vignettes
 * up: every session that day shows the same stage.
 *
 * Stages count straight through the vignettes in order (practicing/sequence.ts).
 * After the last one, days alternate between the vignettes' final stages.
 *
 * Pure functions; persistence lives in userState.ts.
 */

import { localDay } from './dailyDose';
import { FINALES, JUGGLING_STAGE_COUNT, STAGES_TOTAL } from '../practicing/sequence';
import type { VignetteProgressState } from './userState.types';

/** Local day the latest session showed a stage. Records from before the field use `updatedAt`. */
function lastDay(state: VignetteProgressState): string {
  return state.lastAdvancedDay ?? localDay(new Date(state.updatedAt));
}

/**
 * Stages reached so far. Records from before the one-a-day rule counted every
 * session, past the end too; only juggling existed then, so they stop there.
 */
export function stagesReached(state: VignetteProgressState | null): number {
  const most = state?.lastAdvancedDay ? STAGES_TOTAL : JUGGLING_STAGE_COUNT;
  return Math.min(Math.max(state?.vignettesShown ?? 0, 0), most);
}

/** The state once a session finishing at `now` has shown its stage (`currentStage` of it). */
export function withStageShown(
  state: VignetteProgressState | null,
  now: Date = new Date(),
): VignetteProgressState {
  const at = now.toISOString();
  const day = localDay(now);
  const before = stagesReached(state);
  const newDay = !state || before === 0 || lastDay(state) !== day;
  const reached = newDay ? Math.min(before + 1, STAGES_TOTAL) : before;
  const encores = before === STAGES_TOTAL ? (state?.encores ?? 0) + (newDay ? 1 : 0) : 0;
  return {
    updatedAt: at,
    vignettesShown: reached,
    lastAdvancedDay: day,
    ...(encores ? { encores } : {}),
    stageFirstShownAt: { [reached - 1]: at, ...state?.stageFirstShownAt },
  };
}

/** The 0-based stage the latest session showed. */
export function currentStage(state: VignetteProgressState): number {
  const reached = stagesReached(state);
  const encores = state.encores ?? 0;
  // (Encores from before a new vignette was added no longer count)
  if (!encores || reached < STAGES_TOTAL) return Math.max(0, reached - 1);
  // The last finale played on the day it was reached, so go on to the first
  return FINALES[(encores - 1) % FINALES.length];
}

/** The 0-based stage a session finishing at `now` shows. */
export function stageFor(state: VignetteProgressState | null, now: Date = new Date()): number {
  return currentStage(withStageShown(state, now));
}
