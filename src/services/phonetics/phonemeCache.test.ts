import { describe, expect, it } from 'vitest';
import { PHONETIC_INDEX, type PhoneticChunk } from '../phonetics.generated';
import { chunkAudioKey } from './phonemeCache';

/** The recording each of the word's chunks resolves to. */
const keys = (word: string) => {
  const { chunks } = PHONETIC_INDEX[word];
  return chunks.map((c) => chunkAudioKey(c, chunks));
};

describe('chunkAudioKey', () => {
  it('voices x whole, from either half', () => expect(keys('box')).toEqual(['B', 'AA', 'K_S', 'K_S']));
  it('voices qu whole, from either half', () =>
    expect(keys('queen')).toEqual(['K_W', 'K_W', 'IY', 'N']));
  it('leaves k and s on separate letters alone', () => {
    const chunks: PhoneticChunk[] = [
      { letters: { 0: 'speak' }, phoneme: 'K', label: 'k' },
      { letters: { 1: 'speak' }, phoneme: 'S', label: 's' },
    ];
    expect(chunks.map((c) => chunkAudioKey(c, chunks))).toEqual(['K', 'S']);
  });
  it('keeps its own phoneme where no compound is recorded', () =>
    expect(keys('school').slice(0, 2)).toEqual(['S', 'K']));
});
