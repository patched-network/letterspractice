/**
 * silentEWarmup — opening hints for a learner who keeps misspelling silent-e
 * words: start the session with a few short/long word pairs (cap or cape?) and
 * hold back most silent-e spelling.
 *
 * ## Why
 *
 * A missed silent-e spelling is slow (type, repair, re-show) and practises the
 * thing she can't do. The pipeline doesn't bring the easier pair cards in by
 * itself: they sit far below the learner's global rating, and compete as new
 * material against a review backlog. `requireCards` skips the ranking, so this
 * needs nothing from it. See agent/error-response (a.1–a.4).
 *
 * ## Phases ({@link silentEPhase})
 *
 *   - `pairs`: recent silent-e spellings show repeated misses, and the pairs
 *     aren't secure. {@link PAIRS_PER_SESSION} pairs first, at most one
 *     silent-e spelling.
 *   - `returning`: pairs secure in both directions, spelling still weak. No
 *     pairs; silent-e spelling comes back two at a time.
 *   - `off`: spelling isn't weak, or the silent-e lesson isn't passed.
 *
 * Stateless: everything is read from the per-tag evidence buffers
 * (`EloRank.recent`) at session start. Right answers on pairs can't switch it
 * off by themselves counting as spelling, or the reverse: each is read apart.
 *
 * ## Choosing pairs
 *
 *   - Half long, half short targets, shuffled, so "always pick the e" fails.
 *     Different vowels first; never both halves of one pair.
 *   - Only unseen or due cards. A card with a review still ahead would be
 *     served as new and get a second review.
 *   - Only words whose letters the learner has met: required cards bypass the
 *     lesson and hierarchy gates.
 */
import type { ReplanHints } from '@vue-skuilder/db';
import type { TagPresentation } from '@vue-skuilder/common';
import { PHONETIC_INDEX } from '../phonetics';
import { spellingCardId } from '../tags';

// ---------------------------------------------------------------------------
// Policy constants
// ---------------------------------------------------------------------------

/** Pairs at the start of a `pairs` session. Even: half long, half short. */
export const PAIRS_PER_SESSION = 4;

/** Silent-e spelling cards allowed per session, by phase. */
export const SPELLINGS_PER_SESSION = { pairs: 1, returning: 2 } as const;

/** Weak: this many misses among the last {@link SPELLING_WINDOW} spellings. */
export const WEAK_MISSES = 3;
export const SPELLING_WINDOW = 10;

/** Secure: this many right of the last {@link PAIR_WINDOW}, long and short each. */
export const PAIR_WINDOW = 6;
export const PAIR_SECURE_RIGHT = 5;

/** Evidence older than this says nothing about now. */
export const EVIDENCE_DAYS = 30;

/** The same card again within this is a re-show, not a fresh answer. */
const RESHOW_MS = 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export const SILENT_E_LESSON = 'split-digraphs';

/** Graded on silent-e spellings only (SpellingQuestion's concept verdicts). */
const SILENT_E_TAG = 'concept:match:split_digraph';

// ---------------------------------------------------------------------------
// Content
// ---------------------------------------------------------------------------

type Vowel = 'a' | 'e' | 'i' | 'o' | 'u';

/**
 * [short, long] words with a pair card each way (generate-cards.ts,
 * generateSplitDigraphContrastCards). The test checks this against the
 * generated catalogue. cop/cope is left out: *cop* is on the list of words to
 * drop for toddlers.
 */
export const SILENT_E_PAIRS: readonly (readonly [short: string, long: string])[] = [
  ['cap', 'cape'], ['fad', 'fade'], ['hat', 'hate'], ['mad', 'made'], ['tap', 'tape'],
  ['pet', 'pete'],
  ['bit', 'bite'], ['fin', 'fine'], ['kit', 'kite'], ['pin', 'pine'], ['quit', 'quite'],
  ['rid', 'ride'], ['win', 'wine'],
  ['hop', 'hope'], ['mop', 'mope'], ['not', 'note'], ['rob', 'robe'], ['rod', 'rode'],
  ['dud', 'dude'], ['tub', 'tube'],
];

const LONG_ID: Record<Vowel, string> = { a: 'a_e-EY', e: 'e_e-IY', i: 'i_e-AY', o: 'o_e-OW', u: 'u_e-UW' };
const SHORT_ID: Record<Vowel, string> = { a: 'a-AE', e: 'e-EH', i: 'i-IH', o: 'o-AA', u: 'u-AH' };

function vowelOf(long: string): Vowel {
  return long[long.length - 3] as Vowel;
}

export function pairCardId(target: string, long: string): string {
  const id = (target === long ? LONG_ID : SHORT_ID)[vowelOf(long)];
  return `c-ws-${target}-split-${id}`;
}

const PAIR_CARD = /^c-ws-[a-z]+-split-(.+)$/;

/** Every silent-e spelling card id. Words without a card are harmless. */
export function silentESpellingCardIds(): string[] {
  return Object.values(PHONETIC_INDEX)
    .filter((w) => w.chunks.some((c) => /^[aeiou]_e$/.test(c.label ?? '')))
    .map((w) => spellingCardId(w.word));
}

// ---------------------------------------------------------------------------
// Reading the learner
// ---------------------------------------------------------------------------

/** The slice of a learner's record this policy reads. */
export interface SilentELearner {
  completedLessons: readonly string[];
  unlockedLetters: readonly string[];
  /** Per-tag ratings with their evidence buffers (`CourseElo.tags`). */
  tags: Readonly<Record<string, { recent?: readonly TagPresentation[] }>>;
  seenCards: readonly string[];
  /** Cards whose review is due now. */
  dueCards: readonly string[];
}

export type SilentEPhase = 'pairs' | 'returning' | 'off';

function fresh(entries: readonly TagPresentation[], now: number): TagPresentation[] {
  return entries
    .filter((e) => now - Date.parse(e.at) <= EVIDENCE_DAYS * DAY_MS)
    .sort((a, b) => a.at.localeCompare(b.at));
}

/** Recent silent-e spellings, oldest first: true = right. Re-shows dropped. */
export function recentSpellings(learner: SilentELearner, now: number): boolean[] {
  const lastAt = new Map<string, number>();
  const out: boolean[] = [];
  for (const e of fresh(learner.tags[SILENT_E_TAG]?.recent ?? [], now)) {
    if (!e.card.startsWith('c-spelling-')) continue;
    const at = Date.parse(e.at);
    const before = lastAt.get(e.card);
    lastAt.set(e.card, at);
    if (before !== undefined && at - before < RESHOW_MS) continue;
    out.push(e.perf > 0);
  }
  return out.slice(-SPELLING_WINDOW);
}

/** Recent pair answers by the length of the target word, oldest first. */
export function recentPairs(learner: SilentELearner, now: number): { long: boolean[]; short: boolean[] } {
  const entries = Object.entries(learner.tags)
    .filter(([tag]) => tag.startsWith('gpc:exercise:'))
    .flatMap(([, rank]) => rank.recent ?? [])
    .filter((e) => PAIR_CARD.test(e.card));
  const long: boolean[] = [];
  const short: boolean[] = [];
  for (const e of fresh(entries, now)) {
    const isLong = PAIR_CARD.exec(e.card)![1].includes('_e-');
    (isLong ? long : short).push(e.perf > 0);
  }
  return { long: long.slice(-PAIR_WINDOW), short: short.slice(-PAIR_WINDOW) };
}

export function silentEPhase(learner: SilentELearner, now: number): SilentEPhase {
  if (!learner.completedLessons.includes(SILENT_E_LESSON)) return 'off';
  const misses = recentSpellings(learner, now).filter((ok) => !ok).length;
  if (misses < WEAK_MISSES) return 'off';
  const { long, short } = recentPairs(learner, now);
  const secure = [long, short].every((xs) => xs.filter(Boolean).length >= PAIR_SECURE_RIGHT);
  return secure ? 'returning' : 'pairs';
}

// ---------------------------------------------------------------------------
// Choosing cards
// ---------------------------------------------------------------------------

function shuffle<T>(xs: readonly T[], random: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** All the letters of the pair met, and the long vowel's silent-e intro too. */
function pairMet(long: string, unlocked: ReadonlySet<string>): boolean {
  if (!unlocked.has(`${vowelOf(long)}_e`)) return false;
  return [...long.replace('qu', '').slice(0, -1)].every((l) => unlocked.has(l))
    && (!long.includes('qu') || unlocked.has('qu'));
}

export function choosePairs(learner: SilentELearner, random: () => number = Math.random): string[] {
  const unlocked = new Set(learner.unlockedLetters);
  const seen = new Set(learner.seenCards);
  const due = new Set(learner.dueCards);
  const pairs = shuffle(SILENT_E_PAIRS.filter(([, long]) => pairMet(long, unlocked)), random);

  const usedPairs = new Set<string>();
  const vowelUses = new Map<Vowel, number>();
  const picks: string[] = [];

  const pick = (side: 'long' | 'short'): void => {
    const options = pairs
      .filter(([, long]) => !usedPairs.has(long))
      .map(([short, long]) => ({ long, id: pairCardId(side === 'long' ? long : short, long) }))
      .filter(({ id }) => !seen.has(id) || due.has(id))
      // Least-used vowel first, then unseen before due; shuffled within.
      .sort(
        (a, b) =>
          (vowelUses.get(vowelOf(a.long)) ?? 0) - (vowelUses.get(vowelOf(b.long)) ?? 0) ||
          Number(seen.has(a.id)) - Number(seen.has(b.id)),
      );
    const best = options[0];
    if (!best) return;
    usedPairs.add(best.long);
    const v = vowelOf(best.long);
    vowelUses.set(v, (vowelUses.get(v) ?? 0) + 1);
    picks.push(best.id);
  };

  for (let i = 0; i < PAIRS_PER_SESSION / 2; i++) {
    pick('long');
    pick('short');
  }
  return shuffle(picks, random);
}

/** Session-durable opening hints, or null when the learner doesn't need them. */
export function silentEWarmupHints(
  learner: SilentELearner,
  now: number,
  random: () => number = Math.random,
): ReplanHints | null {
  const phase = silentEPhase(learner, now);
  if (phase === 'off') return null;

  // The spellings let through are due reviews: they compete on rank as usual.
  // New silent-e spellings wait.
  const spellings = silentESpellingCardIds();
  const due = new Set(learner.dueCards);
  const allowed = new Set(
    shuffle(spellings.filter((id) => due.has(id)), random).slice(0, SPELLINGS_PER_SESSION[phase]),
  );
  const pairs = phase === 'pairs' ? choosePairs(learner, random) : [];
  return {
    _label: `silent-e:${phase}`,
    ...(pairs.length ? { requireCards: pairs } : {}),
    excludeCards: spellings.filter((id) => !allowed.has(id)),
  };
}
