#!/usr/bin/env tsx
/**
 * Verify all phoneme audio files are reachable on the server, in every voice
 * the app may play them in (scripts/prod-audio-urls.ts).
 * Checks 39 ARPAbet phonemes + 2 compound pseudo-phonemes (K_W, K_S).
 * Uses HEAD requests — no file content is downloaded.
 *
 * Usage:
 *   tsx scripts/check-phonemes-prod.ts <base-url>
 *
 * The base URL (the deployment to check, e.g. https://example.com) is required.
 */

import { VOWELS, CONSONANTS } from '../src/services/phonetics/arpabet.js';
import { COMPOUND_PHONEMES } from '../src/services/phonetics/phonemeCache.js';
import { baseUrl, headCheck, prodUrls, report } from './prod-audio-urls.js';

const BASE = baseUrl('check-phonemes-prod.ts');

const ALL_PHONEMES = [...VOWELS, ...CONSONANTS, ...COMPOUND_PHONEMES];

async function main() {
  const { urls, unplayable } = prodUrls(ALL_PHONEMES.map((p) => `/audio/arpa/${p}.mp3`));
  console.log(`Checking ${urls.length} phoneme audio files (${ALL_PHONEMES.length} phonemes) against ${BASE}...`);
  report('phoneme', urls.length, await headCheck(BASE, urls), unplayable);
}

main();
