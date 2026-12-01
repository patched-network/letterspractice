/**
 * Lets a full page load wait for a just-finished study session's record.
 *
 * When a session ends, the framework writes its record as closed while the end
 * screen is already up (SessionController.whenSessionRecordClosed, fw 0.3.10).
 * A full page load in that moment, such as pwa.ts finishing an app update on the
 * next navigation ("Home" from the end screen), would cut the write off and
 * leave the session `open` for good. So the study code registers the pending
 * write here, and pwa.ts waits on it (briefly) before leaving the page.
 *
 * Its own module, with no imports: pwa.ts is in the entry chunk, which must not
 * pull in @vue-skuilder/db.
 */

let pending: Promise<void> | null = null;

/** Hold full page loads until `write` settles (or the cap in whenSafeToUnload). */
export function holdUnloadFor(write: Promise<void>): void {
  const p: Promise<void> = write.catch(() => undefined).finally(() => {
    if (pending === p) pending = null;
  });
  pending = p;
}

/** Resolves when no session write is pending, or after `maxMs` regardless. */
export async function whenSafeToUnload(maxMs = 2000): Promise<void> {
  if (!pending) return;
  await Promise.race([pending, new Promise<void>((r) => setTimeout(r, maxMs))]);
}
