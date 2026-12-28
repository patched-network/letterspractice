/**
 * The lesson previews' page metadata: content/pages.ts's counterpart for
 * /curriculum/lesson/<id>. Its own module because it needs the curriculum,
 * the lesson catalogue and the sim, which the landing page's entry script
 * shouldn't carry: services/pageMeta.ts loads it only for a lesson preview.
 *
 * Pure (no import.meta.glob), so build scripts can import it under Node.
 */
import { DEFAULT_AGE, lessonsForAge } from "../components/curriculum/curriculumData";
import { OG_CARD_HEIGHT, OG_CARD_WIDTH, lessonOgAlt, lessonOgImagePath } from "../components/curriculum/ogCard";
import { lessonShortPaths } from "../services/lessonShortLinks";
import { SITE_NAME, plainCopy, titled, type PageImage, type PageMeta } from "./pages";
import { truncate } from "./roadmap/updatesCore";

/**
 * A live lesson's reader preview, /curriculum/lesson/<id>. People share these
 * (often as /c/l/<id or number> short links), so each gets its own title,
 * description and preview card (components/curriculum/ogCard.ts). Not indexed:
 * the page is the interactive lesson, with little text for a search engine to
 * read; /curriculum is the page to find.
 */
export interface LessonPage extends PageMeta {
    lessonId: string;
    path: string;
    /** Its short links: same page, so preview bots get it without the router's redirect */
    aliases: string[];
    /** "Lesson 2: Letter Teammates", the heading of the page's static copy */
    heading: string;
    image: PageImage;
}

export const LESSON_PAGES: readonly LessonPage[] = lessonsForAge(DEFAULT_AGE).map((lesson) => {
    const heading = `Lesson ${lesson.number}: ${lesson.title}`;
    return {
        lessonId: lesson.id,
        path: `/curriculum/lesson/${lesson.id}`,
        aliases: lessonShortPaths(lesson.id),
        heading,
        title: titled(heading),
        description: truncate(`${plainCopy(lesson.description)} A short read-aloud phonics lesson from ${SITE_NAME}.`, 160),
        image: {
            path: lessonOgImagePath(lesson.id),
            width: OG_CARD_WIDTH,
            height: OG_CARD_HEIGHT,
            alt: lessonOgAlt(lesson),
        },
    };
});

export const lessonPageById: ReadonlyMap<string, LessonPage> = new Map(LESSON_PAGES.map((p) => [p.lessonId, p]));
