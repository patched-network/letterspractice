/**
 * Where the speech sits in each word file (for the letter animation), per voice.
 *
 * Apart from ./voice because of bundle size: voice.ts is in the entry chunk (the
 * landing page plays audio through resolveAudioUrl), while only lesson-time code
 * needs the timings. Importing them here keeps voice-timings.generated.ts in the
 * chunks that use it.
 */

import { VOICE_TIMINGS } from './voice-timings.generated';
import { currentContext, currentVoice, effectiveVoice, type PlayContext, type Voice } from './voice';

export interface AudioTimingMs {
  /** Total duration of the audio file in milliseconds */
  fileDuration: number;
  /** Milliseconds from file start to speech onset */
  speechStart: number;
  /** Milliseconds from file start to speech end */
  speechEnd: number;
}

/** Where the speech sits in `word`'s file, in the voice that will play it. */
export function getAudioTiming(
  word: string,
  voice: Voice = currentVoice(),
  ctx: PlayContext = currentContext(),
): AudioTimingMs | undefined {
  const v = effectiveVoice('words', word, voice, ctx);
  const t = v && VOICE_TIMINGS[v][word];
  return t ? { fileDuration: t[0], speechStart: t[1], speechEnd: t[2] } : undefined;
}
