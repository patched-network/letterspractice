import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { TagPresentation } from '@vue-skuilder/common';
import {
  choosePairs,
  pairCardId,
  recentSpellings,
  SILENT_E_PAIRS,
  silentEPhase,
  silentESpellingCardIds,
  silentEWarmupHints,
  type SilentELearner,
} from './silentEWarmup';

const NOW = Date.parse('2026-12-27T12:00:00Z');
const HOUR = 3_600_000;

const entry = (card: string, right: boolean, hoursAgo: number): TagPresentation =>
  ({ at: new Date(NOW - hoursAgo * HOUR).toISOString(), ok: right, perf: right ? 0.8 : 0, card }) as TagPresentation;

const LETTERS = [...'abcdefghijklmnoprstuvwz', 'qu', 'a_e', 'e_e', 'i_e', 'o_e', 'u_e'];
const missedSpellings = ['wake', 'eve', 'case'].map((w, i) => entry(`c-spelling-${w}`, false, 24 * (i + 1)));

function learner(over: Partial<SilentELearner> = {}, spellings = missedSpellings): SilentELearner {
  return {
    completedLessons: ['split-digraphs'],
    unlockedLetters: LETTERS,
    tags: { 'concept:match:split_digraph': { recent: spellings } },
    seenCards: [],
    dueCards: [],
    ...over,
  };
}

/** Pair answers, `right` of `n` right, on the long or short side. */
function pairAnswers(side: 'long' | 'short', right: number, n = 6): SilentELearner['tags'] {
  const tag = side === 'long' ? 'gpc:exercise:a_e-EY' : 'gpc:exercise:a-AE';
  const card = side === 'long' ? 'c-ws-cape-split-a_e-EY' : 'c-ws-cap-split-a-AE';
  return { [tag]: { recent: Array.from({ length: n }, (_, i) => entry(card, i < right, 100 - i)) } };
}

describe('content', () => {
  const generated = (
    JSON.parse(
      readFileSync('content/phoneticAnalytics/outputs-v2/generated-cards.json', 'utf8'),
    ) as { cards: { _id: string; tags: string[] }[] }
  ).cards;

  it('has a card each way for every pair, and leaves out only cop/cope', () => {
    const ours = SILENT_E_PAIRS.flatMap(([s, l]) => [pairCardId(s, l), pairCardId(l, l)]);
    const theirs = generated.map((c) => c._id).filter((id) => /^c-ws-[a-z]+-split-/.test(id));
    expect([...ours, 'c-ws-cop-split-o-AA', 'c-ws-cope-split-o_e-OW'].sort()).toEqual(theirs.sort());
  });

  it('covers every silent-e spelling card, and no other', () => {
    const ours = new Set(silentESpellingCardIds());
    const spelling = generated.filter((c) => c._id.startsWith('c-spelling-'));
    const isSilentE = (c: { tags: string[] }) => c.tags.includes('concept:match:split_digraph');
    expect(spelling.filter(isSilentE).filter((c) => !ours.has(c._id))).toEqual([]);
    expect(spelling.filter((c) => !isSilentE(c) && ours.has(c._id))).toEqual([]);
  });
});

describe('silentEPhase', () => {
  it('starts on repeated spelling misses, only after the lesson', () => {
    expect(silentEPhase(learner(), NOW)).toBe('pairs');
    expect(silentEPhase(learner({}, missedSpellings.slice(1)), NOW)).toBe('off');
    expect(silentEPhase(learner({ completedLessons: [] }), NOW)).toBe('off');
    expect(silentEPhase(learner({ tags: {} }), NOW)).toBe('off');
  });

  it('ignores old misses', () => {
    const old = missedSpellings.map((e) => ({ ...e, at: '2026-11-01T00:00:00Z' }));
    expect(silentEPhase(learner({}, old), NOW)).toBe('off');
  });

  it('ignores re-shows, right or wrong, and other question types', () => {
    const l = learner({}, [
      entry('c-spelling-wake', false, 48),
      entry('c-spelling-wake', true, 47.9),
      entry('c-spelling-eve', false, 24),
      entry('c-spelling-eve', false, 23.9),
      entry('c-ml-make-1,3', false, 10),
      entry('c-spelling-wake', true, 5),
    ]);
    expect(recentSpellings(l, NOW)).toEqual([false, false, true]);
    expect(silentEPhase(l, NOW)).toBe('off');
  });

  it('needs both directions secure before spelling returns', () => {
    const base = learner().tags;
    const withPairs = (long: number, short: number) =>
      learner({ tags: { ...base, ...pairAnswers('long', long), ...pairAnswers('short', short) } });
    expect(silentEPhase(withPairs(6, 4), NOW)).toBe('pairs');
    expect(silentEPhase(withPairs(3, 6), NOW)).toBe('pairs');
    expect(silentEPhase(withPairs(5, 5), NOW)).toBe('returning');
    // Too few answers to say.
    const few = { ...base, ...pairAnswers('long', 4, 4), ...pairAnswers('short', 4, 4) };
    expect(silentEPhase(learner({ tags: few }), NOW)).toBe('pairs');
  });
});

describe('choosePairs', () => {
  const longWords = new Set(SILENT_E_PAIRS.map(([, l]) => l));
  const word = (id: string) => id.split('-')[2];

  it('mixes two long and two short targets, from four pairs and four vowels', () => {
    for (let i = 0; i < 200; i++) {
      const words = choosePairs(learner()).map(word);
      expect(words).toHaveLength(4);
      expect(words.filter((w) => longWords.has(w))).toHaveLength(2);
      expect(new Set(words.map((w) => w.replace(/e$/, ''))).size).toBe(4);
      expect(new Set(words.map((w) => w.match(/(?:qu|[^aeiou])([aeiou])/)![1])).size).toBe(4);
    }
  });

  it('never requires a seen card whose review is still ahead', () => {
    const all = SILENT_E_PAIRS.flatMap(([s, l]) => [pairCardId(s, l), pairCardId(l, l)]);
    const due = ['c-ws-hop-split-o-AA', 'c-ws-kite-split-i_e-AY'];
    expect(choosePairs(learner({ seenCards: all, dueCards: due })).sort()).toEqual(due);
    expect(choosePairs(learner({ seenCards: all }))).toEqual([]);
  });

  it('uses only met letters, and vowels whose silent e was introduced', () => {
    const l = learner({ unlockedLetters: [...'captmd', 'a_e', 'i', 'k', 't', 'q', 'u', 'i_e'] });
    for (let i = 0; i < 50; i++) {
      for (const w of choosePairs(l).map(word)) {
        expect(['cap', 'cape', 'mad', 'made', 'tap', 'tape', 'kit', 'kite']).toContain(w);
      }
    }
  });
});

describe('silentEWarmupHints', () => {
  const due = ['c-spelling-wake', 'c-spelling-eve', 'c-spelling-case', 'c-spelling-hog'];

  it('requires pairs and lets one due silent-e spelling through', () => {
    const hints = silentEWarmupHints(learner({ dueCards: due, seenCards: due }), NOW)!;
    expect(hints._label).toBe('silent-e:pairs');
    expect(hints.requireCards).toHaveLength(4);
    expect(due.filter((id) => !hints.excludeCards!.includes(id))).toHaveLength(2); // hog + one
    expect(hints.excludeCards).not.toContain('c-spelling-hog');
    expect(hints.excludeCards).toContain('c-spelling-cake');
  });

  it('lets two through, with no pairs, once the pairs are secure', () => {
    const tags = { ...learner().tags, ...pairAnswers('long', 6), ...pairAnswers('short', 6) };
    const hints = silentEWarmupHints(learner({ tags, dueCards: due }), NOW)!;
    expect(hints._label).toBe('silent-e:returning');
    expect(hints.requireCards).toBeUndefined();
    expect(due.filter((id) => !hints.excludeCards!.includes(id))).toHaveLength(3);
  });

  it('is null for a learner who is fine', () => {
    expect(silentEWarmupHints(learner({}, []), NOW)).toBeNull();
  });
});
