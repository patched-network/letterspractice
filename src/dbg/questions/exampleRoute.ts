/**
 * Examples by route for the question debug views: the last path segment names
 * the card, its parts joined by `_`.
 *
 *   /dbg/questions/missing-letters/box_2     box, blank at 2 (`cat_0_2`: two blanks)
 *   /dbg/questions/spelling/box_0            box at scaffold level 0 (level optional)
 *   /dbg/questions/word-selection/box_fox    target box, then its distractors
 *   /dbg/questions/sight-word-intro/was
 *
 * Short forms: ml, sp, ws, sw (router/debug.ts).
 */
import { ref, watch, type Ref } from "vue";
import { useRoute, useRouter } from "vue-router";

const isWord = (s: string | undefined): s is string => !!s && /^[a-z]+$/.test(s);
const split = (example: string) => example.trim().toLowerCase().split("_");

/** `box_2` → box with letter 2 (0-based) blank. At least one blank, all inside the word. */
export function parseMissingLetters(example: string): { word: string; blanks: number[] } | null {
    const [word, ...rest] = split(example);
    if (!isWord(word) || rest.length === 0) return null;
    if (!rest.every((s) => /^\d+$/.test(s) && Number(s) < word.length)) return null;
    return { word, blanks: [...new Set(rest.map(Number))].sort((a, b) => a - b) };
}

/** `box` or `box_0` → the word, and a scaffold level 0–3 if given. */
export function parseSpelling(example: string): { word: string; level?: 0 | 1 | 2 | 3 } | null {
    const [word, level, ...extra] = split(example);
    if (!isWord(word) || extra.length) return null;
    if (level === undefined) return { word };
    return /^[0-3]$/.test(level) ? { word, level: Number(level) as 0 | 1 | 2 | 3 } : null;
}

/** `box_fox_fix` → target, then one or more distractors. */
export function parseWordSelection(example: string): { target: string; distractors: string[] } | null {
    const [target, ...distractors] = split(example);
    if (!isWord(target) || !distractors.length || !distractors.every(isWord)) return null;
    return { target, distractors };
}

/**
 * Apply the route's example on load, then keep the address bar on the example
 * shown, so it can be copied. Call in setup, after the view's state exists.
 *
 * The address is rewritten through the history API, not the router: App.vue
 * keys pages by path, so a navigation would remount the view and drop its log.
 *
 * @param apply   Set the view's state from the example; false if it doesn't parse.
 * @param current The example now shown, in the same form.
 * @param format  The expected form, for the error message.
 * @returns An error to show when the route's example doesn't parse.
 */
export function useExampleRoute(
    apply: (example: string) => boolean,
    current: () => string,
    format: string,
): Ref<string | undefined> {
    const route = useRoute();
    const router = useRouter();
    const error = ref<string>();

    const example = String(route.params.example ?? "");
    if (example && !apply(example)) {
        error.value = `Can't read the example "${example}" (expected ${format}). Showing the default.`;
    }

    const { name, query } = route;
    watch(current, (next) => {
        error.value = undefined;
        const { href, fullPath } = router.resolve({ name: name!, params: { example: next }, query });
        window.history.replaceState({ ...window.history.state, current: fullPath }, "", href);
    });
    return error;
}
