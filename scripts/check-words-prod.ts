#!/usr/bin/env tsx
/**
 * Verify that every word in WORD_LIST has its audio on the server, in every
 * voice the app may play it in (scripts/prod-audio-urls.ts). HEAD requests
 * only; no file content is downloaded.
 *
 * Usage:
 *   tsx scripts/check-words-prod.ts <base-url>
 *
 * The base URL (the deployment to check, e.g. https://example.com) is required.
 */

import { WORD_LIST } from '../src/audio/word-list.js';
import { baseUrl, headCheck, prodUrls, report } from './prod-audio-urls.js';

const BASE = baseUrl('check-words-prod.ts');

async function main() {
  const { urls, unplayable } = prodUrls(WORD_LIST.map((w) => `/audio/words/${w}.mp3`));
  console.log(`Checking ${urls.length} word audio files (${WORD_LIST.length} words) against ${BASE}...`);
  report('word', urls.length, await headCheck(BASE, urls), unplayable);
}

main();
