/**
 * Usage events for people without an account, up to the moment they create
 * one: the sample (/peek), studying as a guest, and signup. A guest's progress
 * never leaves the browser, so these counts are the only sign of them. Sent
 * like the landing events (landingEvents.ts): to the deployment's analytics if
 * it has any. Read back by the deployment's insights admin view.
 *
 * The analytics can't link one visitor's events, so where a step depends on an
 * earlier one, this browser works it out from what it remembers (Journey,
 * below) and sends only the conclusion, in the event's name. No id is sent.
 * Keep those categories few: each one splits small counts.
 *
 * Nothing is sent for signed-in users. /showHN (a demo) isn't counted.
 *
 * The names are an API, as in landingEvents.ts: add names; don't rename them.
 */
import { track } from './landingEvents';

/** `study-start:<n>`: first, second, and every later session together. */
export const GUEST_SESSION_BUCKETS = ['1', '2', '3+'] as const;

/** What a new account's owner had tried in this browser, by how far they got. */
export const SIGNUP_ORIGINS = ['after-study', 'after-peek-finished', 'after-peek', 'no-trial'] as const;
export type SignupOrigin = (typeof SIGNUP_ORIGINS)[number];

/** `exists`: has an account already. `refused`: Google sign-in isn't allowed for it. */
export const SIGNUP_FAILURES = ['exists', 'refused', 'error'] as const;
export type SignupFailure = (typeof SIGNUP_FAILURES)[number];

export const guestEvent = {
  /** /peek opened (intro lesson, or straight to practice on a return visit). */
  peekStart: 'guest:peek-start',
  /** Went on to practice from the end of /peek's intro lesson. Return visits skip the lesson. */
  peekLessonDone: 'guest:peek-lesson-done',
  /** First response to a card in /peek's practice. */
  peekFirstAnswer: 'guest:peek-first-answer',
  /** /peek's practice session ran to its end, with at least one card. */
  peekFinish: 'guest:peek-finish',
  /** From /peek's end screen (or its prompt to move on) to /study. */
  peekToStudy: 'guest:peek-to-study',
  /** From /peek's end screen to signup. */
  peekToSignup: 'guest:peek-to-signup',
  /** The /study hub opened. A first visit does a lesson before any practice. */
  studyHub: (triedPeek: boolean) => `guest:study-hub:${triedPeek ? 'after-peek' : 'no-peek'}`,
  /**
   * Practice opened by a guest who has finished n-1 practice sessions in this
   * browser. An abandoned session doesn't advance n, so 2 and up means they
   * finished one and came back.
   */
  studyStart: (n: number) =>
    `guest:study-start:${GUEST_SESSION_BUCKETS[Math.min(Math.max(1, n), GUEST_SESSION_BUCKETS.length) - 1]}`,
  /** A practice session ran to its end, with at least one card. */
  studyFinish: 'guest:study-finish',
  /** The hub asked for an account instead of offering study (GUEST_SESSION_LIMIT). */
  capHit: 'guest:cap-hit',
} as const;

export const signupEvent = {
  /** Began filling in the signup form, or picked a Google account on it. */
  start: 'signup:start',
  /** An attempt on the signup page that was sent and failed. */
  fail: (why: SignupFailure) => `signup:fail:${why}`,
  /** An account was created, by password or Google (the login page's Google button included). */
  created: (origin: SignupOrigin) => `signup:created:${origin}`,
} as const;

export const isGuest = (username: string | undefined): username is string =>
  !!username?.startsWith('sk-guest-');

/** Record a guest event; does nothing for a signed-in user. */
export function trackGuest(username: string | undefined, name: string): void {
  if (!isGuest(username)) return;
  if (name === guestEvent.peekStart) remember({ peek: readJourney().peek ?? 'opened' });
  if (name === guestEvent.peekFinish) remember({ peek: 'finished' });
  track(name);
}

// ---------------------------------------------------------------------------
// Journey: what guests have tried in this browser since it last made an
// account. Never sent.
// ---------------------------------------------------------------------------

interface Journey {
  peek?: 'opened' | 'finished';
  /** Opened practice as a guest. */
  studied?: boolean;
}

const JOURNEY_KEY = 'lp-guest-journey';

function readJourney(): Journey {
  try {
    const saved = JSON.parse(localStorage.getItem(JOURNEY_KEY) ?? 'null');
    return saved && typeof saved === 'object' ? saved : {};
  } catch {
    return {};
  }
}

function remember(step: Journey): void {
  try {
    localStorage.setItem(JOURNEY_KEY, JSON.stringify({ ...readJourney(), ...step }));
  } catch {
    // storage blocked: later steps report as if this one didn't happen
  }
}

function signupOrigin(j: Journey): SignupOrigin {
  if (j.studied) return 'after-study';
  if (j.peek === 'finished') return 'after-peek-finished';
  return j.peek ? 'after-peek' : 'no-trial';
}

export function trackGuestStudyHub(username: string | undefined): void {
  trackGuest(username, guestEvent.studyHub(!!readJourney().peek));
}

/** Call once per account created, as soon as it exists. */
export function trackSignupCreated(): void {
  track(signupEvent.created(signupOrigin(readJourney())));
  try {
    // The next account made in this browser starts its own story.
    localStorage.removeItem(JOURNEY_KEY);
  } catch {
    // storage blocked: there was nothing saved either
  }
}

// ---------------------------------------------------------------------------
// Finished practice sessions, for study-start's n. Browser-local, and kept
// with the guest it counts: a logout makes a new guest, who starts at zero.
// (sessionTracker's studySessionCount isn't this: it counts hub loads.)
// ---------------------------------------------------------------------------

const FINISHED_KEY = 'lp-guest-finished-sessions';

function finishedSessions(username: string): number {
  try {
    const saved = JSON.parse(localStorage.getItem(FINISHED_KEY) ?? 'null');
    return saved?.user === username && Number.isInteger(saved.count) ? saved.count : 0;
  } catch {
    return 0;
  }
}

export function trackGuestStudyStart(username: string | undefined): void {
  if (!isGuest(username)) return;
  remember({ studied: true });
  track(guestEvent.studyStart(finishedSessions(username) + 1));
}

export function trackGuestStudyFinish(username: string | undefined): void {
  if (!isGuest(username)) return;
  track(guestEvent.studyFinish);
  try {
    localStorage.setItem(FINISHED_KEY, JSON.stringify({ user: username, count: finishedSessions(username) + 1 }));
  } catch {
    // storage blocked: n stays at 1
  }
}
