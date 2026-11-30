#!/usr/bin/env tsx
/**
 * Build script: what each recorded voice has, from the audio pack's voices.json.
 *
 *   tsx scripts/build-voices.ts            # write the generated files
 *   tsx scripts/build-voices.ts --check    # exit 1 if they're out of date
 *
 * Reads   public/audio/voices.json (put there by scripts/setup-audio.sh; or
 *         $AUDIO_SOURCE/voices.json, a checkout of the audio repo)
 * Writes  src/audio/voices.generated.ts  per voice: which words, arpa and phonemes it has
 *         src/audio/voice-timings.generated.ts  per voice: each word's speech timings
 *         src/audio/word-list.ts         every word with audio in at least one voice,
 *                                        less EXCLUDED_WORDS
 *
 * The speech timings (where the speech sits in each word file, for the letter
 * animation) are measured in the audio repo (`npm run manifest`), beside the
 * files, once per release. This script only copies them.
 *
 * Without a voices.json (no audio set up) it leaves the committed files alone
 * and exits 0, so the build still works offline.
 */

import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';
import { voiceUse, type VoiceContext } from '../src/audio/voice-policy.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const OUT_VOICES = path.join(ROOT, 'src/audio/voices.generated.ts');
const OUT_TIMINGS = path.join(ROOT, 'src/audio/voice-timings.generated.ts');
const OUT_WORDS = path.join(ROOT, 'src/audio/word-list.ts');

interface Timing { fileDuration: number; speechStart: number; speechEnd: number }
interface Manifest {
  timing?: unknown;
  voices: Record<string, { words: Record<string, Timing>; arpa: string[]; phonemes?: string[] }>;
}

function findManifest(): string | null {
  const candidates = [
    process.env.AUDIO_SOURCE && path.join(process.env.AUDIO_SOURCE, 'voices.json'),
    path.join(ROOT, 'public/audio/voices.json'),
  ].filter((p): p is string => !!p);
  return candidates.find((p) => fs.existsSync(p)) ?? null;
}

/**
 * Recorded, but kept out of WORD_LIST (and so out of cards). The audio stays
 * in the pack and in VOICE_FILES.
 */
const EXCLUDED_WORDS: Record<string, string> = {
  else: 'dropped from cards 2026-06-10 (commercial 30fcd1d)',
  cot: 'dropped from cards 2026-06-10 (commercial 30fcd1d)',
};

const byName = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function voicesSource(m: Manifest, from: string): string {
  const voices = Object.keys(m.voices).sort(byName);
  const lines: string[] = [];
  for (const v of voices) {
    const { words, arpa, phonemes = [] } = m.voices[v];
    lines.push(`  ${JSON.stringify(v)}: {`);
    lines.push(`    words: ${JSON.stringify(Object.keys(words).sort(byName))},`);
    lines.push(`    arpa: ${JSON.stringify([...arpa].sort(byName))},`);
    lines.push(`    phonemes: ${JSON.stringify([...phonemes].sort(byName))},`);
    lines.push('  },');
  }
  return `/**
 * Auto-generated: DO NOT EDIT. Run \`yarn build:voices\` (scripts/build-voices.ts).
 * Source: the audio pack's voices.json (${from}).
 *
 * Per voice: the words, arpa/ and phonemes/ clips it has. Read it through
 * src/audio/voice.ts. The speech timings are in voice-timings.generated.ts,
 * apart, so they stay out of the landing page's entry chunk.
 */

export const VOICE_IDS = ${JSON.stringify(voices)} as const;
export type Voice = (typeof VOICE_IDS)[number];

export interface VoiceFiles {
  words: readonly string[];
  arpa: readonly string[];
  phonemes: readonly string[];
}

export const VOICE_FILES: Record<Voice, VoiceFiles> = {
${lines.join('\n')}
};
`;
}

function timingsSource(m: Manifest, from: string): string {
  const voices = Object.keys(m.voices).sort(byName);
  const lines: string[] = [];
  for (const v of voices) {
    const { words } = m.voices[v];
    lines.push(`  ${JSON.stringify(v)}: {`);
    for (const w of Object.keys(words).sort(byName)) {
      const t = words[w];
      lines.push(`    ${JSON.stringify(w)}: [${t.fileDuration}, ${t.speechStart}, ${t.speechEnd}],`);
    }
    lines.push('  },');
  }
  return `/**
 * Auto-generated: DO NOT EDIT. Run \`yarn build:voices\` (scripts/build-voices.ts).
 * Source: the audio pack's voices.json (${from}).
 *
 * Per voice, per word: [fileDuration, speechStart, speechEnd] in ms (where the
 * speech sits in the file). Read it through src/audio/voiceTiming.ts. Kept apart
 * from voices.generated.ts so only lesson-time code pulls it in: the entry chunk
 * (landing page) needs which voice has a clip, not where its speech sits.
 */

import type { Voice } from './voices.generated';

export const VOICE_TIMINGS: Record<Voice, Record<string, readonly [number, number, number]>> = {
${lines.join('\n')}
};
`;
}

function wordListSource(m: Manifest): string {
  // A word counts in a context when some voice has it and voice-policy.ts lets
  // that voice's words play there.
  const inContext = new Map<string, Set<VoiceContext>>();
  for (const [v, d] of Object.entries(m.voices)) {
    for (const w of Object.keys(d.words)) {
      const set = inContext.get(w) ?? new Set<VoiceContext>();
      for (const c of voiceUse(v).words) set.add(c);
      inContext.set(w, set);
    }
  }
  const words = [...inContext.keys()]
    .filter((w) => !(w in EXCLUDED_WORDS) && inContext.get(w)!.size > 0)
    .sort(byName);
  const spellingOnly = words.filter((w) => !inContext.get(w)!.has('general'));
  const quote = (w: string) => `  ${JSON.stringify(w).replace(/"/g, "'")},`;
  return `/**
 * Every word with recorded audio that some voice may play somewhere (per
 * src/audio/voice-policy.ts), less the few excluded in scripts/build-voices.ts
 * (EXCLUDED_WORDS).
 *
 * Auto-generated: DO NOT EDIT. Run \`yarn build:voices\` (scripts/build-voices.ts),
 * from the audio pack's voices.json. Which voice has which word: src/audio/voice.ts.
 *
 * This list drives:
 * - Type-safe word audio access (src/audio/words.ts)
 * - Build-time phonetic index generation (scripts/build-phonetic-index.ts)
 * - Which words cards can use (the audio pre-filter; SPELLING_ONLY_WORDS below)
 */

export const WORD_LIST = [
${words.map(quote).join('\n')}
] as const;

export type WordKey = typeof WORD_LIST[number];

/**
 * The part of WORD_LIST that may play only in spelling cards: no voice whose
 * words play in general contexts has them. Card generation keeps them out of
 * every other card type.
 */
export const SPELLING_ONLY_WORDS: readonly WordKey[] = [
${spellingOnly.map(quote).join('\n')}
];
`;
}

function main() {
  const check = process.argv.includes('--check');
  const file = findManifest();
  if (!file) {
    console.warn('⚠️  build-voices: no voices.json (run scripts/setup-audio.sh); keeping the committed files');
    return;
  }
  const m = JSON.parse(fs.readFileSync(file, 'utf-8')) as Manifest;
  const from = path.relative(ROOT, file).startsWith('..') ? 'AUDIO_SOURCE' : 'public/audio/voices.json';
  const outputs: [string, string][] = [
    [OUT_VOICES, voicesSource(m, from)],
    [OUT_TIMINGS, timingsSource(m, from)],
    [OUT_WORDS, wordListSource(m)],
  ];
  let stale = 0;
  for (const [out, src] of outputs) {
    const old = fs.existsSync(out) ? fs.readFileSync(out, 'utf-8') : '';
    if (old === src) continue;
    stale++;
    if (check) console.error(`✗ ${path.relative(ROOT, out)} is out of date`);
    else {
      fs.writeFileSync(out, src, 'utf-8');
      console.log(`✅ wrote ${path.relative(ROOT, out)}`);
    }
  }
  for (const [v, d] of Object.entries(m.voices)) {
    console.log(`   ${v}: ${Object.keys(d.words).length} words, ${d.arpa.length} arpa, ${(d.phonemes ?? []).length} phonemes`);
  }
  if (check && stale) process.exit(1);
}

main();
