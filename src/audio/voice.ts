/**
 * Recorded voices: which voice says what, and where its files are.
 *
 * The audio pack has one directory per voice (`/audio/voices/<v>/{words,arpa,phonemes}/`),
 * and src/audio/voices.generated.ts (from the pack's voices.json) lists what each
 * one has. Everything else in the app keeps using the canonical, voice-free URLs
 * (`/audio/words/cat.mp3`, `/audio/arpa/SH.mp3`): card data, lesson steps, chord
 * definitions. They become a voice's file only at the point of playback, through
 * `resolveAudioUrl`.
 *
 * Voice per card: a card view calls `useCardVoice(mainWord)` in setup. That picks
 * a voice at random among those that have the word and makes it current, so every
 * clip in the card (the word, its phonemes, keyboard sounds, sayNo) is in that
 * voice. A clip the voice doesn't have falls back to another voice on its own;
 * the card keeps its voice. Lessons pick once per run.
 *
 * The guard (voice-policy.ts): a card also sets a context (`spelling` or
 * `general`), and a clip the voice's policy rules out in that context counts
 * as absent, both for picking the card's voice and for the per-clip fallback.
 * `voiceHas` is the raw "is it in the pack"; everything that decides what
 * plays goes through `voiceUsable`. The `audition` context (the admin Audio
 * Listener) lifts the guard.
 */

import { shallowRef } from 'vue';
import { VOICE_FILES, VOICE_IDS, type Voice } from './voices.generated';
import { voiceUse, type VoiceContext } from './voice-policy';

export type { Voice, VoiceContext };
/** A card context, or `audition`: everything in the pack, guard off. */
export type PlayContext = VoiceContext | 'audition';
export const VOICES: readonly Voice[] = VOICE_IDS;

export interface AudioTimingMs {
  /** Total duration of the audio file in milliseconds */
  fileDuration: number;
  /** Milliseconds from file start to speech onset */
  speechStart: number;
  /** Milliseconds from file start to speech end */
  speechEnd: number;
}

type Kind = 'words' | 'arpa' | 'phonemes';

const sets: Record<Voice, Record<Kind, Set<string>>> = Object.fromEntries(
  VOICES.map((v) => [
    v,
    {
      words: new Set(Object.keys(VOICE_FILES[v].words)),
      arpa: new Set(VOICE_FILES[v].arpa),
      phonemes: new Set(VOICE_FILES[v].phonemes),
    },
  ]),
) as Record<Voice, Record<Kind, Set<string>>>;

/** Does `voice` have a recording of `name` (a word, an ARPAbet key, a phonemes/ clip)? */
export function voiceHas(voice: Voice, kind: Kind, name: string): boolean {
  return sets[voice]?.[kind].has(name) ?? false;
}

/** May `voice` be heard at all in `context` (its words, at least)? */
export function voiceAllowed(voice: Voice, context: PlayContext = currentContext()): boolean {
  return context === 'audition' || voiceUse(voice).words.includes(context);
}

/** Does `voice` have `name`, and does its policy let it play in `context`? */
export function voiceUsable(voice: Voice, kind: Kind, name: string, context: PlayContext = currentContext()): boolean {
  if (!voiceHas(voice, kind, name)) return false;
  if (context === 'audition') return true;
  const use = voiceUse(voice);
  return kind === 'words' ? use.words.includes(context) : use[kind];
}

/** The voices that may play `name` in `context`, in VOICES order. */
export function voicesWith(kind: Kind, name: string, context: PlayContext = currentContext()): Voice[] {
  return VOICES.filter((v) => voiceUsable(v, kind, name, context));
}

/**
 * The voice that actually plays `name` when `voice` is asked for: `voice` itself
 * if it may play the clip, else the first voice that may, else undefined.
 */
export function effectiveVoice(
  kind: Kind,
  name: string,
  voice: Voice = currentVoice(),
  context: PlayContext = currentContext(),
): Voice | undefined {
  if (voiceUsable(voice, kind, name, context)) return voice;
  return voicesWith(kind, name, context)[0];
}

/**
 * Random among the voices that may play `word` in `context`; when none may, or
 * no word is given, among the voices allowed in `context` at all.
 */
export function pickVoice(
  word?: string,
  random: () => number = Math.random,
  context: PlayContext = 'general',
): Voice {
  const pool = word ? voicesWith('words', word, context) : [];
  const allowed = VOICES.filter((v) => voiceAllowed(v, context));
  const from = pool.length ? pool : allowed.length ? allowed : VOICES;
  return from[Math.min(from.length - 1, Math.floor(random() * from.length))];
}

// ---------------------------------------------------------------------------
// The current voice
// ---------------------------------------------------------------------------

const current = shallowRef<Voice>(VOICES[0]);
const context = shallowRef<PlayContext>('general');

/** The voice the current card (or lesson run) plays in. Reactive. */
export function currentVoice(): Voice {
  return current.value;
}

/** The context the current card (or lesson run) plays in. Reactive. */
export function currentContext(): PlayContext {
  return context.value;
}

export function setCurrentVoice(voice: Voice, ctx: PlayContext = context.value): void {
  current.value = voice;
  context.value = ctx;
}

/**
 * Pick this card's voice (see pickVoice) and make it and `ctx` current. Call
 * once, in the card view's setup, before anything plays or prefetches.
 */
export function useCardVoice(word?: string, ctx: VoiceContext = 'general'): Voice {
  const voice = pickVoice(word, Math.random, ctx);
  setCurrentVoice(voice, ctx);
  return voice;
}

// ---------------------------------------------------------------------------
// URLs and timings
// ---------------------------------------------------------------------------

const CANONICAL = /^\/audio\/(words|arpa|phonemes)\/([^/]+)\.mp3$/;

/**
 * Map a canonical clip URL to `voice`'s file, or another voice's when `voice`
 * lacks it. Anything else (blob: URLs, already-voiced paths, a clip no voice
 * has) comes back unchanged.
 *
 *   resolveAudioUrl('/audio/words/cat.mp3', 'r')  // '/audio/voices/r/words/cat.mp3'
 */
export function resolveAudioUrl(url: string, voice: Voice = currentVoice(), ctx: PlayContext = currentContext()): string {
  const m = CANONICAL.exec(url);
  if (!m) return url;
  const kind = m[1] as Kind;
  const name = decodeURIComponent(m[2]);
  const v = effectiveVoice(kind, name, voice, ctx);
  return v ? `/audio/voices/${v}/${kind}/${m[2]}.mp3` : url;
}

/** resolveAudioUrl over a URL or a list of alternatives. */
export function resolveAudioUrls<T extends string | string[]>(
  urls: T,
  voice: Voice = currentVoice(),
  ctx: PlayContext = currentContext(),
): T {
  return (Array.isArray(urls) ? urls.map((u) => resolveAudioUrl(u, voice, ctx)) : resolveAudioUrl(urls, voice, ctx)) as T;
}

/** Where the speech sits in `word`'s file, in the voice that will play it. */
export function getAudioTiming(
  word: string,
  voice: Voice = currentVoice(),
  ctx: PlayContext = currentContext(),
): AudioTimingMs | undefined {
  const v = effectiveVoice('words', word, voice, ctx);
  const t = v && VOICE_FILES[v].words[word];
  return t ? { fileDuration: t[0], speechStart: t[1], speechEnd: t[2] } : undefined;
}
