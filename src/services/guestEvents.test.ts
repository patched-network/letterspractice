import { beforeEach, describe, expect, it, vi } from 'vitest';

const track = vi.hoisted(() => vi.fn());
vi.mock('./landingEvents', () => ({ track }));

import {
  guestEvent,
  trackGuest,
  trackGuestStudyFinish,
  trackGuestStudyHub,
  trackGuestStudyStart,
  trackSignupCreated,
} from './guestEvents';

const sent = () => track.mock.calls.map(([name]) => name);

describe('guest events', () => {
  beforeEach(() => {
    track.mockClear();
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
  });

  it('sends nothing for a signed-in user', () => {
    trackGuest('alice', guestEvent.peekStart);
    trackGuestStudyStart('alice');
    trackGuestStudyFinish('alice');
    trackGuest(undefined, guestEvent.capHit);
    expect(sent()).toEqual([]);
  });

  it('numbers a start by finished sessions, so an abandoned one is not a return', () => {
    trackGuestStudyStart('sk-guest-a');
    trackGuestStudyStart('sk-guest-a');
    trackGuestStudyFinish('sk-guest-a');
    trackGuestStudyStart('sk-guest-a');
    expect(sent()).toEqual([
      'guest:study-start:1',
      'guest:study-start:1',
      'guest:study-finish',
      'guest:study-start:2',
    ]);
  });

  it('starts a new guest at one', () => {
    trackGuestStudyFinish('sk-guest-a');
    track.mockClear();
    trackGuestStudyStart('sk-guest-b');
    expect(sent()).toEqual(['guest:study-start:1']);
  });

  it('pools long-running guests', () => {
    expect(guestEvent.studyStart(2)).toBe('guest:study-start:2');
    expect(guestEvent.studyStart(3)).toBe('guest:study-start:3+');
    expect(guestEvent.studyStart(40)).toBe('guest:study-start:3+');
  });

  it('still counts when storage is blocked', () => {
    vi.stubGlobal('localStorage', undefined);
    trackGuestStudyFinish('sk-guest-a');
    trackGuestStudyStart('sk-guest-a');
    trackSignupCreated();
    expect(sent()).toEqual(['guest:study-finish', 'guest:study-start:1', 'signup:created:no-trial']);
  });

  it('says whether a guest at the hub had tried the sample', () => {
    trackGuestStudyHub('sk-guest-a');
    // The sample has its own guest; the browser is what links them.
    trackGuest('sk-guest-peek', guestEvent.peekStart);
    trackGuestStudyHub('sk-guest-a');
    trackGuestStudyHub('alice');
    expect(sent()).toEqual(['guest:study-hub:no-peek', 'guest:peek-start', 'guest:study-hub:after-peek']);
  });

  it('credits a signup to the furthest thing tried', () => {
    const created = (...steps: Array<() => void>) => {
      steps.forEach((s) => s());
      trackSignupCreated();
      return sent().at(-1);
    };
    const open = () => trackGuest('sk-guest-p', guestEvent.peekStart);
    const finish = () => trackGuest('sk-guest-p', guestEvent.peekFinish);
    const study = () => trackGuestStudyStart('sk-guest-a');

    // Each signup also clears the slate for the next.
    expect(created()).toBe('signup:created:no-trial');
    expect(created(open)).toBe('signup:created:after-peek');
    expect(created(open, finish)).toBe('signup:created:after-peek-finished');
    expect(created(open, finish, open)).toBe('signup:created:after-peek-finished');
    expect(created(open, study)).toBe('signup:created:after-study');
    expect(created()).toBe('signup:created:no-trial');
  });

  it("doesn't credit a signed-in user's sample to the next signup", () => {
    trackGuest('alice', guestEvent.peekStart);
    trackSignupCreated();
    expect(sent()).toEqual(['signup:created:no-trial']);
  });
});
