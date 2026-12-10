<!--
  /dbg/app-screens: the Android app's screens at phone and tablet sizes, side
  by side, for judging layout. Each screen is the real route in an iframe, so
  it's the whole app at that size, header included.

  Run it on the app's dev server, where IS_APP is true (config/target.ts is a
  build-time constant; the web dev server would show the web's versions):

      yarn dev:app        (BUILD_MODE=app vite --mode app)

  The frames share this origin's storage, so they all show one state: the
  course-updates setting (config/appSync.ts) and whoever is signed in. That
  is deliberate: this view is for layout, not for sync behaviour. /study runs
  a real session in its frame and records progress for the local learner.

  Every frame is a full app instance; pick fewer screens or sizes if the
  machine struggles.
-->
<template>
  <div class="app-screens">
    <header class="controls">
      <h1>App screens</h1>
      <p v-if="!IS_APP" class="warn">
        This is the web dev server: the frames show the web's versions. Run
        <code>yarn dev:app</code> for the app's.
      </p>
      <div class="row">
        <span class="label">Screens</span>
        <label v-for="s in SCREENS" :key="s.path">
          <input v-model="pickedScreens" type="checkbox" :value="s.path" /> {{ s.label }}
        </label>
      </div>
      <div class="row">
        <span class="label">Sizes</span>
        <label v-for="z in SIZES" :key="z.id">
          <input v-model="pickedSizes" type="checkbox" :value="z.id" /> {{ z.label }}
        </label>
      </div>
      <div class="row">
        <span class="label">Zoom</span>
        <label v-for="s in ZOOMS" :key="s">
          <input v-model="zoom" type="radio" :value="s" /> {{ Math.round(s * 100) }}%
        </label>
        <button type="button" @click="reloadKey++">Reload frames</button>
      </div>
    </header>

    <section v-for="z in shownSizes" :key="z.id" class="size-row">
      <h2>{{ z.label }} <span class="dim">{{ z.w }}×{{ z.h }}</span></h2>
      <div class="frames">
        <figure v-for="s in shownScreens" :key="s.path">
          <figcaption>
            <a :href="s.path" target="_blank">{{ s.label }}</a>
          </figcaption>
          <div class="frame-box" :style="{ width: `${z.w * zoom}px`, height: `${z.h * zoom}px` }">
            <iframe
              :key="`${reloadKey}-${z.id}-${s.path}`"
              :src="s.path"
              :title="`${s.label} at ${z.label}`"
              :width="z.w"
              :height="z.h"
              loading="lazy"
              :style="{ transform: `scale(${zoom})` }"
            />
          </div>
        </figure>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { IS_APP } from "../config/target";

const SCREENS = [
  { path: "/onboarding/age", label: "Onboarding" },
  { path: "/study", label: "Study" },
  { path: "/progress", label: "Progress" },
  { path: "/lessons", label: "Lessons" },
  { path: "/sync", label: "Course updates" },
  { path: "/login", label: "Sign in" },
];

// CSS pixels (what the WebView lays out in), portrait.
const SIZES = [
  { id: "s6", label: "Galaxy S6 edge", w: 360, h: 640 },
  { id: "phone", label: "Newer phone", w: 412, h: 915 },
  { id: "tablet7", label: '7" tablet', w: 600, h: 960 },
];

const ZOOMS = [1, 0.75, 0.5];

// Picks survive reloads (the app's live reload, or this page's).
const STORE = "lp.dbg.appScreens";
const saved = (() => {
  try {
    return JSON.parse(localStorage.getItem(STORE) || "{}");
  } catch {
    return {};
  }
})();
const pickedScreens = ref<string[]>(saved.screens ?? ["/sync", "/login", "/progress"]);
const pickedSizes = ref<string[]>(saved.sizes ?? ["s6"]);
const zoom = ref<number>(saved.zoom ?? 1);
const reloadKey = ref(0);

watch([pickedScreens, pickedSizes, zoom], () => {
  localStorage.setItem(
    STORE,
    JSON.stringify({ screens: pickedScreens.value, sizes: pickedSizes.value, zoom: zoom.value }),
  );
});

const shownScreens = computed(() => SCREENS.filter((s) => pickedScreens.value.includes(s.path)));
const shownSizes = computed(() => SIZES.filter((z) => pickedSizes.value.includes(z.id)));
</script>

<style scoped>
.app-screens {
  padding: 16px;
  font-family: system-ui, sans-serif;
}
.controls {
  position: sticky;
  top: 0;
  z-index: 1;
  background: rgb(var(--v-theme-background, 255, 255, 255));
  padding-bottom: 8px;
  border-bottom: 1px solid #ccc;
  margin-bottom: 16px;
}
h1 {
  font-size: 1.25rem;
  margin: 0 0 8px;
}
h2 {
  font-size: 1rem;
  margin: 0 0 8px;
}
.row {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  align-items: center;
  margin: 4px 0;
}
.label {
  font-weight: 600;
  min-width: 4.5em;
}
.warn {
  color: #b00020;
}
.dim {
  color: #888;
  font-weight: normal;
}
.size-row {
  margin-bottom: 24px;
}
.frames {
  display: flex;
  flex-wrap: wrap;
  gap: 20px;
  align-items: flex-start;
}
figure {
  margin: 0;
}
figcaption {
  font-size: 0.85rem;
  margin-bottom: 4px;
}
.frame-box {
  overflow: hidden;
  border: 1px solid #999;
  border-radius: 6px;
}
iframe {
  border: 0;
  display: block;
  transform-origin: top left;
}
</style>
