/**
 * The clip URLs the deployed app requests, for the check-*-prod scripts.
 *
 * Every canonical URL (`/audio/words/cat.mp3`, `/audio/arpa/SH.mp3`) goes
 * through resolveAudioUrl, as in the app, once per voice and card context:
 * the result is exactly the set of files the app can ask for under the voice
 * policy (src/audio/voice-policy.ts). A canonical URL that no voice may play
 * comes back unchanged; that's reported as unplayable, not checked.
 */

import { resolveAudioUrl, VOICES, type PlayContext } from '../src/audio/voice.js';

const CONTEXTS: PlayContext[] = ['spelling', 'general'];

export function prodUrls(canonical: string[]): { urls: string[]; unplayable: string[] } {
  const urls = new Set<string>();
  const unplayable: string[] = [];
  for (const c of canonical) {
    const resolved = VOICES.flatMap((v) => CONTEXTS.map((ctx) => resolveAudioUrl(c, v, ctx))).filter(
      (u) => u !== c,
    );
    if (!resolved.length) unplayable.push(c);
    for (const u of resolved) urls.add(u);
  }
  return { urls: [...urls].sort(), unplayable };
}

/** HEAD each URL under `base`; the failures, one line each. */
export async function headCheck(base: string, urls: string[], concurrency = 20): Promise<string[]> {
  const failures: string[] = [];
  for (let i = 0; i < urls.length; i += concurrency) {
    const batch = urls.slice(i, i + concurrency);
    const results = await Promise.all(batch.map((u) => checkOne(base, u)));
    failures.push(...(results.filter(Boolean) as string[]));
    process.stdout.write(`\r  ${Math.min(i + concurrency, urls.length)}/${urls.length}`);
  }
  console.log('');
  return failures;
}

async function checkOne(base: string, path: string): Promise<string | null> {
  try {
    const res = await fetch(`${base}${path}`, { method: 'HEAD' });
    if (!res.ok) return `${path}: HTTP ${res.status}`;
    // Caddy's SPA fallback (`try_files {path} ... /index.html`) returns 200 + text/html
    // for missing files. Status alone is unreliable — verify the response is actually audio.
    const contentType = res.headers.get('content-type') ?? '';
    if (!contentType.startsWith('audio/')) {
      return `${path}: served as ${contentType || 'unknown'} (SPA fallback — file missing)`;
    }
    return null;
  } catch (e) {
    return `${path}: ${(e as Error).message}`;
  }
}

export function baseUrl(script: string): string {
  if (!process.argv[2]) {
    console.error(`Usage: tsx scripts/${script} <base-url>   (e.g. https://example.com)`);
    process.exit(2);
  }
  return process.argv[2].replace(/\/$/, '');
}

export function report(what: string, total: number, failures: string[], unplayable: string[]): void {
  if (unplayable.length) {
    console.error(`\n${unplayable.length} ${what} no voice may play (voice-policy.ts):\n${unplayable.join('\n')}`);
  }
  if (failures.length) {
    console.error(`\n${failures.length} missing or unreachable:\n${failures.join('\n')}`);
  }
  if (failures.length || unplayable.length) process.exit(1);
  console.log(`All ${total} ${what} audio files present.`);
}
