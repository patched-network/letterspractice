/** What 3D vignettes' scripts are written against. No three.js, so scripts run in tests. */

export type Mood = 'calm' | 'focus' | 'smile' | 'delight' | 'awe' | 'oops';

export interface Player {
  mood(mood: Mood): void;
  /** Watch the other player, or (null) the audience. */
  watch(other: Player | null): void;
  /** Turn on the spot, degrees from facing the audience; positive to the viewer's right. */
  turn(degrees: number, ms?: number): Promise<void>;
  /** Out of view, ready to walk on. */
  waitInWings(): void;
  walkOn(ms: number): Promise<void>;
  /** Shake it off after a mishap. */
  shake(): Promise<void>;
}

/** Thrown out of a scene that has been closed. */
export class SceneClosed extends Error {}

export interface Director {
  /** Wait for `work` (or that many ms); throws SceneClosed if the scene closed meanwhile. */
  cue<T>(work: Promise<T> | number): Promise<T | void>;
  random(): number;
}
