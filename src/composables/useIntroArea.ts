import { onBeforeUnmount, onMounted, reactive, type Ref } from "vue";
import { findFitBoundary, measureAvailableHeight } from "./useScaleToFit";

/** Below this a letter is illegible anyway; keeps a bad measurement from collapsing the view. */
const MIN_SIZE = 80;

/**
 * The px an intro view's content can fill inside `root`'s padding: the study
 * area above the keyboard (see useScaleToFit's findFitBoundary). Follows
 * rotation and the keyboard coming or going.
 *
 * useScaleToFit itself doesn't suit the intros: it scales one block that stays
 * mounted, and theirs come and go through slide transitions. They pass this
 * area on instead, to a FitBox or to a 3D stage's height.
 */
export function useIntroArea(root: Ref<HTMLElement | null>): { width: number; height: number } {
    const area = reactive({ width: Infinity, height: Infinity });
    let observer: ResizeObserver | null = null;

    function measure(): void {
        const el = root.value;
        if (!el) return;
        // Padding on the root and on anything between it and the boundary,
        // which measureAvailableHeight doesn't take off
        const boundary = findFitBoundary(el);
        let padY = 0;
        for (let node: HTMLElement | null = el; node; node = node.parentElement) {
            const style = getComputedStyle(node);
            padY += parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
            if (node === boundary || !boundary) break;
        }
        const { paddingLeft, paddingRight } = getComputedStyle(el);
        const padX = parseFloat(paddingLeft) + parseFloat(paddingRight);
        area.width = Math.max(MIN_SIZE, el.clientWidth - padX);
        area.height = Math.max(MIN_SIZE, measureAvailableHeight(el) - padY);
    }

    onMounted(() => {
        measure();
        const boundary = root.value && findFitBoundary(root.value);
        if (boundary && typeof ResizeObserver !== "undefined") {
            observer = new ResizeObserver(measure);
            observer.observe(boundary);
        } else {
            window.addEventListener("resize", measure);
        }
    });

    onBeforeUnmount(() => {
        observer?.disconnect();
        window.removeEventListener("resize", measure);
    });

    return area;
}
