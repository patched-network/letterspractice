/** Each juggling skill as a list of moves (routine.ts), from whichever hand is ready. */

import type { SkillId, SkillParams } from '../juggling-sessions/types';
import { airtime, other, type Held, type Move, type Side } from './routine';

export const BALLS: Record<SkillId, 1 | 2 | 3> = {
  handoff: 1,
  tossToSelf: 1,
  tossTo2HandedCatch: 1,
  dropCatch: 1,
  oneHandedTossAndCatch: 1,
  arcPass: 1,
  arcPassEasy: 1,
  syncColumns: 2,
  asyncColumns: 2,
  '2ballExchange': 2,
  '2ballContinuous': 2,
  cascadeFlash: 3,
  cascade: 3,
};

/** A beat to get set before the first throw. */
const READY = 350;
/** Throws in a go at the cascade that "just keeps going". */
const LONG_RUN = 24;

/** The hand to start from: the one with the most in it. */
const readyHand = (held: Held): Side => (held.right.length > held.left.length ? 'right' : 'left');

/**
 * The moves for one go. `held` must have the skill's number of balls; a
 * two-ball skill with both in one hand starts by passing one across.
 */
export function movesFor(skill: SkillId, params: SkillParams, held: Held): Move[] {
  const start = readyHand(held);
  const height = params.height ?? 24;
  const count = Math.max(1, params.count ?? 3);
  const air = airtime(height);
  const moves: Move[] = [];
  let at = READY;

  const evenUp = () => {
    if (held[start].length > 1 && held[other(start)].length === 0) {
      moves.push({ kind: 'pass', at: at + 150, from: start });
      at += 750;
    }
  };

  switch (skill) {
    case 'handoff':
      for (let i = 0, from = start; i < count; i++, from = other(from)) {
        moves.push({ kind: 'pass', at: at + i * 900, from });
      }
      break;

    case 'tossToSelf':
    case 'oneHandedTossAndCatch': {
      const sway = skill === 'tossToSelf' ? 0 : 7 * (params.offset ?? 0.3) * 2;
      let from = start;
      for (let i = 0; i < count; i++) {
        moves.push({ kind: 'toss', at, from, to: from, height, sway });
        at += air + 420;
        // Take turns: hand it over for the last throw
        if (params.alternating && i === count - 2) {
          moves.push({ kind: 'pass', at: at + 250, from });
          from = other(from);
          at += 900;
        }
      }
      break;
    }

    case 'tossTo2HandedCatch':
      for (let i = 0, from = start; i < count; i++, from = other(from)) {
        moves.push({ kind: 'toss', at, from, to: other(from), height, bothCatch: true });
        at += air + 650;
      }
      break;

    case 'dropCatch':
      for (let i = 0, from = start; i < count; i++, from = other(from)) {
        at += 480;
        moves.push({ kind: 'drop', at, from, height });
        at += air / 2 + 550;
      }
      break;

    case 'arcPass':
    case 'arcPassEasy': {
      const dwell = params.dwell ?? 0.38;
      const pause = Math.max(170, (air * dwell) / (1 - dwell));
      for (let i = 0, from = start; i < count; i++, from = other(from)) {
        moves.push({ kind: 'toss', at, from, to: other(from), height });
        at += air + pause;
      }
      break;
    }

    case 'syncColumns':
      evenUp();
      for (let i = 0; i < count; i++) {
        moves.push({ kind: 'toss', at, from: 'left', to: 'left', height });
        moves.push({ kind: 'toss', at, from: 'right', to: 'right', height });
        at += air + 380;
      }
      break;

    case 'asyncColumns': {
      evenUp();
      const period = air + 260;
      for (let i = 0; i < count; i++) {
        moves.push({ kind: 'toss', at, from: start, to: start, height });
        moves.push({ kind: 'toss', at: at + period / 2, from: other(start), to: other(start), height });
        at += period;
      }
      break;
    }

    case '2ballExchange':
    case '2ballContinuous': {
      evenUp();
      const goes = skill === '2ballExchange' ? 1 : count;
      for (let i = 0, from = start; i < goes; i++, from = other(from)) {
        moves.push({ kind: 'toss', at, from, to: other(from), height });
        moves.push({ kind: 'toss', at: at + air * (params.beatTiming ?? 0.55), from: other(from), to: from, height });
        at += air * (1 + (params.beatTiming ?? 0.55)) + 230;
      }
      break;
    }

    case 'cascadeFlash':
    case 'cascade': {
      // Three balls, two hands: in the air 1.8 beats, in the hand 1.2
      const beat = air / 1.8;
      const throws = params.maxBeats || LONG_RUN;
      for (let i = 0, from = start; i < throws; i++, from = other(from)) {
        moves.push({ kind: 'toss', at: at + i * beat, from, to: other(from), height });
      }
      break;
    }
  }
  return moves.sort((a, b) => a.at - b.at);
}
