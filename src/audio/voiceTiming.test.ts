import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./voice-timings.generated', () => ({
  VOICE_TIMINGS: {
    c: { cat: [800, 150, 600], both: [700, 140, 500] },
    r: { fun: [900, 200, 700], both: [750, 200, 560] },
  },
}));

vi.mock('./voices.generated', () => ({
  VOICE_IDS: ['c', 'r'],
  VOICE_FILES: {
    c: { words: ['cat', 'both'], arpa: ['AE', 'SH'], phonemes: ['cons_b'] },
    r: { words: ['fun', 'both'], arpa: ['AE'], phonemes: [] },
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

import { effectiveVoice, setCurrentVoice } from './voice';
import { getAudioTiming } from './voiceTiming';

beforeEach(() => setCurrentVoice('c', 'general'));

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
