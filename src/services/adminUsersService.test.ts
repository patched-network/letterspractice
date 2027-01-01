import { describe, expect, it } from 'vitest';
import { guestSessionId, summarizeBeforeSignup } from './adminUsersService';

describe('practice before signup', () => {
  it('reads the session id only from a guest-run session', () => {
    expect(guestSessionId('SESSION::course::sk-guest-1a-2b::s1')).toBe('s1');
    expect(guestSessionId('SESSION::course::alice::s2')).toBeNull();
    expect(guestSessionId('cardH-course-sk-guest-1')).toBeNull();
  });

  it('counts sessions, days and answers from guest sessions alone', () => {
    const ids = ['SESSION::c::sk-guest-1::s1', 'SESSION::c::sk-guest-1::s2', 'SESSION::c::alice::s3'];
    const cards = [
      {
        _id: 'cardH-c-1',
        records: [
          { timeStamp: '2026-10-01T10:00:00Z', sessionId: 's1' },
          { timeStamp: '2026-10-05T10:00:00Z', sessionId: 's3' },
        ],
      },
      { _id: 'cardH-c-2', records: [{ timeStamp: '2026-10-01T10:01:00Z', sessionId: 's1' }, { timeStamp: '2026-09-01T10:00:00Z' }] },
      { _id: 'cardH-c-3' },
    ];
    // s2 was opened but never answered in.
    expect(summarizeBeforeSignup(ids, cards)).toEqual({ sessions: 2, days: 1, reviews: 2 });
  });
});
