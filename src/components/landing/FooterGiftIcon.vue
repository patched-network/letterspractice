<template>
    <!-- A small gift box whose ribbon draws down and whose bow ties itself the
         first time it scrolls into view; the bow wiggles again on link hover
         (.footer-link:hover, LandingFooter.vue). Reduced motion: drawn tied. -->
    <svg
        ref="root"
        class="gift-icon"
        :class="{ 'is-tied': tied }"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
    >
        <rect class="box" x="4" y="11" width="16" height="10" rx="1.5" />
        <rect class="box" x="3" y="7.5" width="18" height="3.5" rx="1" />
        <path class="ribbon" d="M12 7.5V21" pathLength="1" />
        <!-- .settle carries the entry wiggle, .bow the hover one, so neither
             restarts the other. -->
        <g class="settle">
            <g class="bow">
                <path class="loop loop--l" d="M12 7.5C10 3.5 6 4 7.5 6.5C8.3 7.6 10.5 7.6 12 7.5Z" />
                <path class="loop loop--r" d="M12 7.5C14 3.5 18 4 16.5 6.5C15.7 7.6 13.5 7.6 12 7.5Z" />
                <circle class="knot" cx="12" cy="7.5" r="1.3" />
            </g>
        </g>
    </svg>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";

const root = ref<SVGSVGElement | null>(null);
const tied = ref(false);
let observer: IntersectionObserver | null = null;

onMounted(() => {
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (still || typeof IntersectionObserver === "undefined" || !root.value) {
        tied.value = true;
        return;
    }
    // Once, when the whole icon is on screen: a beat the reader actually sees.
    observer = new IntersectionObserver(
        ([entry]) => {
            if (!entry.isIntersecting) return;
            tied.value = true;
            observer?.disconnect();
            observer = null;
        },
        { threshold: 1 },
    );
    observer.observe(root.value);
});

onBeforeUnmount(() => observer?.disconnect());
</script>

<style scoped>
.gift-icon {
    flex: none;
    overflow: visible;
}

.box {
    stroke: currentColor;
    stroke-width: 1.6;
}

.ribbon {
    stroke: rgb(var(--v-theme-primary));
    stroke-width: 2.2;
    stroke-dasharray: 1;
    stroke-dashoffset: 1;
}

.loop,
.knot {
    fill: rgb(var(--v-theme-primary));
    stroke: rgb(var(--v-theme-primary));
    stroke-width: 0.6;
    stroke-linejoin: round;
}

/* Everything in the bow scales and turns about the knot. */
.settle,
.bow,
.loop,
.knot {
    transform-box: view-box;
    transform-origin: 12px 7.5px;
}

.loop,
.knot {
    transform: scale(0);
}

/* Tying: ribbon draws down the box, the loops pop out from the knot (each
   from its own side), the knot cinches, then the bow settles with a wiggle.
   About 1.3 s in all. */
.is-tied .ribbon {
    stroke-dashoffset: 0;
    transition: stroke-dashoffset 0.4s ease-out;
}

.is-tied .loop--l {
    animation: loop-l 0.5s 0.35s cubic-bezier(0.34, 1.56, 0.64, 1) both;
}

.is-tied .loop--r {
    animation: loop-r 0.5s 0.45s cubic-bezier(0.34, 1.56, 0.64, 1) both;
}

.is-tied .knot {
    animation: knot 0.3s 0.8s ease-out both;
}

.is-tied .settle {
    animation: wiggle 0.45s 1s ease-in-out;
}

@keyframes loop-l {
    from {
        transform: rotate(40deg) scale(0);
    }
    to {
        transform: rotate(0) scale(1);
    }
}

@keyframes loop-r {
    from {
        transform: rotate(-40deg) scale(0);
    }
    to {
        transform: rotate(0) scale(1);
    }
}

@keyframes knot {
    0% {
        transform: scale(0);
    }
    60% {
        transform: scale(1.35);
    }
    100% {
        transform: scale(1);
    }
}

@keyframes wiggle {
    0%,
    100% {
        transform: rotate(0);
    }
    30% {
        transform: rotate(-12deg);
    }
    65% {
        transform: rotate(8deg);
    }
}

@media (prefers-reduced-motion: reduce) {
    .ribbon {
        stroke-dashoffset: 0;
    }
    .loop,
    .knot {
        transform: none;
    }
    .is-tied .ribbon,
    .is-tied .loop,
    .is-tied .knot,
    .is-tied .settle {
        transition: none;
        animation: none;
    }
}
</style>
