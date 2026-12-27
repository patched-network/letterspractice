/**
 * The floss as numbers: where the arms and hips are at any moment, and the
 * ways a learner gets it wrong. No drawing, no three.js.
 *
 * Six beats make a cycle. Every beat both arms swing to one side and the hips
 * go to the other. On two of the six, the trailing hand passes behind the
 * body, and comes back in front on the next:
 *
 *   beat 0  arms left,  RIGHT hand goes behind
 *   beat 1  arms right, it comes back
 *   beat 2  arms left
 *   beat 3  arms right, LEFT hand goes behind
 *   beat 4  arms left,  it comes back
 *   beat 5  arms right
 *
 * Angles are the letters' arm angles: 0 = right, 90 = down, 180 = left.
 */

export const CYCLE = 6;

export interface FlossPose {
  leftArm: number;
  rightArm: number;
  /** Hip sway, degrees: positive swings the base right. */
  hip: number;
  /** Which face each arm is on: 1 the front, 0 the back. */
  leftDepth: number;
  rightDepth: number;
}

export const REST: FlossPose = { leftArm: 150, rightArm: 30, hip: 0, leftDepth: 1, rightDepth: 1 };

/** How well a letter flosses. */
export interface FlossSkill {
  beatMs: number;
  /** Hip sway, degrees. 0: the hips haven't joined in yet. */
  hip: number;
  /** Arm swing, 0–1 of the full reach. */
  reach: number;
  /** Which hands go behind the body. */
  behind: 'none' | 'right' | 'both';
  /** Chance per beat that the hips go the same way as the arms. */
  wrongHip: number;
  /** Chance that a hand due to go behind stays in front. */
  missBehind: number;
  /** Beats run up to this fraction long or short. */
  drift: number;
}

export const EXPERT: FlossSkill = {
  beatMs: 350,
  hip: 7,
  reach: 1,
  behind: 'both',
  wrongHip: 0,
  missBehind: 0,
  drift: 0,
};

export interface Beat {
  ms: number;
  to: FlossPose;
  mistake: 'hip' | 'behind' | null;
}

// Full reach, from the tuning in letterpeople/animations/floss.ts
const LEFT_ARM = { swungLeft: 200, swungRight: 60 };
const RIGHT_ARM = { swungLeft: 120, swungRight: -20 };

const reachTo = (arm: { swungLeft: number; swungRight: number }, left: boolean, reach: number) => {
  const middle = (arm.swungLeft + arm.swungRight) / 2;
  return middle + ((left ? arm.swungLeft : arm.swungRight) - middle) * reach;
};

/** Beat `index` of the dance, as this dancer manages it. */
export function planBeat(index: number, skill: FlossSkill, random: () => number = Math.random): Beat {
  const phase = ((index % CYCLE) + CYCLE) % CYCLE;
  const left = phase % 2 === 0;
  const rightDue = phase === 0 && skill.behind !== 'none';
  const leftDue = phase === 3 && skill.behind === 'both';
  const missed = (rightDue || leftDue) && random() < skill.missBehind;
  const wrong = skill.hip > 0 && random() < skill.wrongHip;
  const hip = (left ? 1 : -1) * skill.hip * (wrong ? -1 : 1);
  return {
    ms: skill.beatMs * (1 + (random() * 2 - 1) * skill.drift),
    to: {
      leftArm: reachTo(LEFT_ARM, left, skill.reach),
      rightArm: reachTo(RIGHT_ARM, left, skill.reach),
      hip,
      leftDepth: leftDue && !missed ? 0 : 1,
      rightDepth: rightDue && !missed ? 0 : 1,
    },
    mistake: wrong ? 'hip' : missed ? 'behind' : null,
  };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const swing = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * t);
const between = (t: number, from: number, to: number) => Math.min(1, Math.max(0, (t - from) / (to - from)));

/**
 * A hand changes faces while it's out past the letter's side, so the arm
 * goes round the body and not through it: early in the beat going behind,
 * late in the beat coming back.
 */
const faceAt = (from: number, to: number, t: number) =>
  lerp(from, to, swing(to < from ? between(t, 0, 0.35) : between(t, 0.5, 0.9)));

/** The pose `t` (0–1) of the way through a beat. */
export function poseAt(from: FlossPose, to: FlossPose, t: number): FlossPose {
  const s = swing(Math.min(1, Math.max(0, t)));
  return {
    leftArm: lerp(from.leftArm, to.leftArm, s),
    rightArm: lerp(from.rightArm, to.rightArm, s),
    hip: lerp(from.hip, to.hip, s),
    leftDepth: faceAt(from.leftDepth, to.leftDepth, t),
    rightDepth: faceAt(from.rightDepth, to.rightDepth, t),
  };
}

export interface DanceOptions {
  skill: FlossSkill;
  /** Infinity: until told to stop. */
  beats: number;
  /** Beat to come in on (default 0). */
  startBeat?: number;
  /** Break off after this many mistakes. Default: dance on. */
  tangleAfter?: number;
}

export interface DanceResult {
  mistakes: number;
  tangled: boolean;
}

/** A dance in progress: feed it time, read off the pose. */
export class DanceRun {
  pose: FlossPose;
  /** How far through the current beat, 0–1. */
  progress = 0;
  mistakes = 0;
  tangled = false;
  done = false;
  private from: FlossPose;
  private beat: Beat;
  private danced = 0;
  private elapsed = 0;

  constructor(
    start: FlossPose,
    private readonly options: DanceOptions,
    private readonly random: () => number = Math.random,
  ) {
    this.pose = this.from = start;
    this.beat = this.plan();
    if (options.beats <= 0) this.done = true;
  }

  private plan() {
    const { skill, startBeat = 0 } = this.options;
    return planBeat(startBeat + this.danced, skill, this.random);
  }

  /** Time left over at the end of a beat carries into the next, so two dancers can't drift apart. */
  advance(ms: number): void {
    this.elapsed += ms;
    while (!this.done && this.elapsed >= this.beat.ms) {
      this.elapsed -= this.beat.ms;
      this.from = this.beat.to;
      this.danced++;
      if (this.beat.mistake) this.mistakes++;
      this.tangled = this.mistakes >= (this.options.tangleAfter ?? Infinity);
      if (this.tangled || this.danced >= this.options.beats) this.done = true;
      else this.beat = this.plan();
    }
    this.progress = this.done ? 0 : this.elapsed / this.beat.ms;
    this.pose = this.done ? this.from : poseAt(this.from, this.beat.to, this.progress);
  }
}
