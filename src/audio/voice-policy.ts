/**
 * What each recorded voice may be used for: the guard between "the pack has
 * the file" (voices.generated.ts) and "the app plays it". A clip outside a
 * voice's policy is treated as absent, so playback falls back to a voice whose
 * policy allows it (src/audio/voice.ts).
 *
 * Plain data with no imports, so build scripts (scripts/build-voices.ts) can
 * read it too.
 *
 * Contexts:
 * - `spelling`: a SpellingQuestion card.
 * - `general`: every other card, intro and lesson.
 *
 * A voice not listed here is off everywhere: a new voice in the pack has to be
 * let in on purpose.
 */

export type VoiceContext = 'spelling' | 'general';

export interface VoiceUse {
  /** The contexts this voice's words may play in. */
  words: readonly VoiceContext[];
  /** May its isolated-sound clips (arpa/, phonemes/) play? */
  arpa: boolean;
  phonemes: boolean;
}

export const VOICE_USE: Readonly<Record<string, VoiceUse>> = {
  c: { words: ['spelling', 'general'], arpa: true, phonemes: true },
  // Rebecca (2026-11): her phoneme takes aren't prod-ready (12 marked for
  // re-record, P clipped), so none of them play. Her words play in spelling
  // cards only. Spelling cards still play isolated sounds (keys, level-0
  // chunks, the phonetic fix): in one of her cards those are Colin's.
  r: { words: ['spelling'], arpa: false, phonemes: false },
};

const OFF: VoiceUse = { words: [], arpa: false, phonemes: false };

export function voiceUse(voice: string): VoiceUse {
  return VOICE_USE[voice] ?? OFF;
}
