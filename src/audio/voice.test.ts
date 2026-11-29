import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./voices.generated', () => ({
  VOICE_IDS: ['c', 'r'],
  VOICE_FILES: {
    c: { words: { cat: [800, 150, 600], both: [700, 140, 500] }, arpa: ['AE', 'SH'], phonemes: ['cons_b'] },
    r: { words: { fun: [900, 200, 700], both: [750, 200, 560] }, arpa: ['AE'], phonemes: [] },
  },
}));

// Shaped like the real policy: r's words in spelling cards only, none of its sounds.
vi.mock('./voice-policy', () => {
  const USE: Record<string, unknown> = {
    c: { words: ['spelling', 'general'], arpa: true, phonemes: true },
    r: { words: ['spelling'], arpa: false, phonemes: false },
  };
  return { voiceUse: (v: string) => USE[v] ?? { words: [], arpa: false, phonemes: false } };
});

import {
  resolveAudioUrl,
  resolveAudioUrls,
  pickVoice,
  getAudioTiming,
  setCurrentVoice,
  useCardVoice,
  currentVoice,
  effectiveVoice,
  currentContext,
  voiceUsable,
} from './voice';

beforeEach(() => setCurrentVoice('c', 'general'));

describe('resolveAudioUrl, guard off (audition)', () => {
  it.each([
    // url, voice, expected
    ['/audio/words/both.mp3', 'r', '/audio/voices/r/words/both.mp3'],
    ['/audio/words/both.mp3', 'c', '/audio/voices/c/words/both.mp3'],
    ['/audio/words/cat.mp3', 'r', '/audio/voices/c/words/cat.mp3'], // r lacks cat: falls back
    ['/audio/words/fun.mp3', 'c', '/audio/voices/r/words/fun.mp3'], // c lacks fun
    ['/audio/arpa/SH.mp3', 'r', '/audio/voices/c/arpa/SH.mp3'],
    ['/audio/arpa/AE.mp3', 'r', '/audio/voices/r/arpa/AE.mp3'],
    ['/audio/phonemes/cons_b.mp3', 'r', '/audio/voices/c/phonemes/cons_b.mp3'],
    ['/audio/words/nobody.mp3', 'r', '/audio/words/nobody.mp3'], // no voice has it
    ['/audio/voices/r/words/fun.mp3', 'c', '/audio/voices/r/words/fun.mp3'], // already voiced
    ['blob:http://x/abc', 'r', 'blob:http://x/abc'],
    ['/img/cat.png', 'r', '/img/cat.png'],
  ] as const)('%s in %s → %s', (url, voice, expected) => {
    expect(resolveAudioUrl(url, voice, 'audition')).toBe(expected);
  });

  it('maps lists element by element', () => {
    expect(resolveAudioUrls(['/audio/arpa/AE.mp3', '/audio/arpa/SH.mp3'], 'r', 'audition')).toEqual([
      '/audio/voices/r/arpa/AE.mp3',
      '/audio/voices/c/arpa/SH.mp3',
    ]);
  });
});

describe('resolveAudioUrl, guarded', () => {
  it.each([
    // url, voice, context, expected
    ['/audio/words/both.mp3', 'r', 'spelling', '/audio/voices/r/words/both.mp3'],
    ['/audio/words/fun.mp3', 'c', 'spelling', '/audio/voices/r/words/fun.mp3'], // c lacks fun; r may, here
    ['/audio/words/both.mp3', 'r', 'general', '/audio/voices/c/words/both.mp3'], // r's words: spelling only
    ['/audio/words/fun.mp3', 'c', 'general', '/audio/words/fun.mp3'], // only r has it: nobody may play it
    ['/audio/arpa/AE.mp3', 'r', 'spelling', '/audio/voices/c/arpa/AE.mp3'], // r's sounds never play
    ['/audio/arpa/AE.mp3', 'r', 'general', '/audio/voices/c/arpa/AE.mp3'],
  ] as const)('%s in %s (%s) → %s', (url, voice, ctx, expected) => {
    expect(resolveAudioUrl(url, voice, ctx)).toBe(expected);
  });

  it('defaults to the current voice and context', () => {
    setCurrentVoice('r', 'spelling');
    expect(resolveAudioUrl('/audio/words/both.mp3')).toBe('/audio/voices/r/words/both.mp3');
    expect(resolveAudioUrl('/audio/arpa/AE.mp3')).toBe('/audio/voices/c/arpa/AE.mp3');
    setCurrentVoice('r', 'general');
    expect(resolveAudioUrl('/audio/words/both.mp3')).toBe('/audio/voices/c/words/both.mp3');
  });

  it('voiceUsable is voiceHas plus the policy', () => {
    expect(voiceUsable('r', 'arpa', 'AE', 'spelling')).toBe(false);
    expect(voiceUsable('r', 'arpa', 'AE', 'audition')).toBe(true);
    expect(voiceUsable('r', 'words', 'fun', 'spelling')).toBe(true);
    expect(voiceUsable('r', 'words', 'fun', 'general')).toBe(false);
  });
});

describe('pickVoice', () => {
  const sweep = (word: string | undefined, ctx: 'spelling' | 'general' | 'audition') =>
    new Set([0, 0.25, 0.5, 0.75, 0.999999].map((x) => pickVoice(word, () => x, ctx)));

  it('spelling: never picks a voice without the word', () => {
    expect(sweep('cat', 'spelling')).toEqual(new Set(['c']));
    expect(sweep('fun', 'spelling')).toEqual(new Set(['r']));
  });
  it('spelling: picks among every voice that has it', () => {
    expect(sweep('both', 'spelling')).toEqual(new Set(['c', 'r']));
    expect(sweep('nobody', 'spelling')).toEqual(new Set(['c', 'r']));
  });
  it('general: never picks a voice the policy keeps out', () => {
    expect(sweep('both', 'general')).toEqual(new Set(['c']));
    expect(sweep('fun', 'general')).toEqual(new Set(['c']));
    expect(sweep(undefined, 'general')).toEqual(new Set(['c']));
  });
  it('audition: every voice', () => {
    expect(sweep(undefined, 'audition')).toEqual(new Set(['c', 'r']));
  });
  it('useCardVoice makes the pick and the context current; general by default', () => {
    expect(useCardVoice('fun', 'spelling')).toBe('r');
    expect(currentVoice()).toBe('r');
    expect(currentContext()).toBe('spelling');
    expect(useCardVoice('both')).toBe('c');
    expect(currentContext()).toBe('general');
  });
});

describe('getAudioTiming', () => {
  it('reads the voice that will play the word', () => {
    expect(getAudioTiming('both', 'r', 'spelling')).toEqual({ fileDuration: 750, speechStart: 200, speechEnd: 560 });
    expect(getAudioTiming('both', 'c')).toEqual({ fileDuration: 700, speechStart: 140, speechEnd: 500 });
    // r lacks cat, so cat plays (and is timed) in c
    expect(effectiveVoice('words', 'cat', 'r')).toBe('c');
    // in a general card, r's both plays (and is timed) in c
    expect(getAudioTiming('both', 'r', 'general')).toEqual({ fileDuration: 700, speechStart: 140, speechEnd: 500 });
    expect(getAudioTiming('cat', 'r')).toEqual({ fileDuration: 800, speechStart: 150, speechEnd: 600 });
  });
  it('is undefined for a word no voice has', () => {
    expect(getAudioTiming('nobody', 'c')).toBeUndefined();
  });
});
