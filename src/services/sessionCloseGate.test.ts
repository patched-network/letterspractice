import { describe, it, expect, vi, afterEach } from 'vitest';
import { holdUnloadFor, whenSafeToUnload } from './sessionCloseGate';

afterEach(() => vi.useRealTimers());

describe('sessionCloseGate', () => {
  it('waits for a pending session write, then clears', async () => {
    let finish!: () => void;
    holdUnloadFor(new Promise<void>((r) => (finish = r)));
    let left = false;
    const leaving = whenSafeToUnload(10_000).then(() => (left = true));
    await Promise.resolve();
    expect(left).toBe(false);
    finish();
    await leaving;
    expect(left).toBe(true);
    // Nothing pending now: resolves without waiting.
    await whenSafeToUnload(10_000);
  });

  it('gives up after the cap, and on a failed write', async () => {
    vi.useFakeTimers();
    holdUnloadFor(new Promise<void>(() => {}));
    const leaving = whenSafeToUnload(2000);
    await vi.advanceTimersByTimeAsync(2000);
    await leaving;

    vi.useRealTimers();
    holdUnloadFor(Promise.reject(new Error('db')));
    await whenSafeToUnload(10_000);
  });
});
