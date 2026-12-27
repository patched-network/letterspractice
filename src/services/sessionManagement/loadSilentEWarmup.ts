/** Reads the signed-in learner's record for {@link silentEWarmupHints}. */
import type { ReplanHints, UserDBInterface } from '@vue-skuilder/db';
import { toCourseElo } from '@vue-skuilder/common';
import { getLessonProgress, getLetterProgression } from '../userState';
import { SILENT_E_LESSON, silentEPhase, silentEWarmupHints, type SilentELearner } from './silentEWarmup';

export async function loadSilentEWarmup(
  user: UserDBInterface,
  courseId: string,
): Promise<ReplanHints | null> {
  const lessons = await getLessonProgress();
  // Most learners stop here, for the cost of one read.
  if (!lessons?.completedLessons.includes(SILENT_E_LESSON)) return null;

  const [reg, letters] = await Promise.all([user.getCourseRegDoc(courseId), getLetterProgression()]);
  const now = Date.now();
  const learner: SilentELearner = {
    completedLessons: lessons.completedLessons,
    unlockedLetters: letters?.unlockedLetters ?? [],
    tags: toCourseElo(reg.elo).tags,
    seenCards: [],
    dueCards: [],
  };
  if (silentEPhase(learner, now) === 'off') return null;

  const [seenCards, due] = await Promise.all([
    user.getSeenCards(courseId),
    user.getPendingReviews(courseId),
  ]);
  return silentEWarmupHints({ ...learner, seenCards, dueCards: due.map((r) => r.cardId) }, now);
}
