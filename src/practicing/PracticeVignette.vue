<template>
  <component :is="VIGNETTES_3D[at.id]" v-if="in3D" :key="at.id" :stage="at.stage" @unavailable="in3D = false" />
  <JJugglingVignette v-else :stage="svgStage" />
</template>

<script lang="ts">
import { defineAsyncComponent, h, type Component } from 'vue';
import { mark3DFailed, use3DLetters } from '../services/letters3d';
import { locateStage, type VignetteId } from './sequence';

const LOADERS: Record<VignetteId, () => Promise<{ default: Component }>> = {
  juggling: () => import('./juggling/JugglingVignette3D.vue'),
  floss: () => import('./floss/FlossVignette3D.vue'),
};

/** Fetch what `stage` needs ahead of the end screen. */
export function preloadVignette(stage: number): void {
  if (use3DLetters()) LOADERS[locateStage(stage).id]().catch(() => {});
}

/** The chunk wouldn't load: ask for the SVG stand-in, as a stage that can't start does. */
const FailedToLoad = {
  emits: ['unavailable'],
  mounted(this: { $emit(event: string): void }) {
    this.$emit('unavailable');
  },
  render: () => h('div'),
};

const load3D = (id: VignetteId): Component =>
  defineAsyncComponent(() =>
    LOADERS[id]().then(
      (m) => m.default,
      (err) => {
        mark3DFailed(err);
        return FailedToLoad as never;
      },
    ),
  );
const VIGNETTES_3D: Record<VignetteId, Component> = { juggling: load3D('juggling'), floss: load3D('floss') };
</script>

<script setup lang="ts">
/**
 * The end screen's practice vignette: whichever one the learner is up to
 * (sequence.ts), in 3D. A device that can't run 3D gets the older SVG juggling,
 * holding at its final stage once the learner is past it; progress carries on
 * underneath.
 */
import { computed, ref } from 'vue';
import JJugglingVignette from './JJugglingVignette.vue';
import { JUGGLING_STAGE_COUNT } from './sequence';

const props = defineProps<{
  /** 0-based, counted straight through the vignettes. */
  stage: number;
}>();

const in3D = ref(use3DLetters());
const at = computed(() => locateStage(props.stage));
const svgStage = computed(() =>
  at.value.id === 'juggling' ? at.value.stage : JUGGLING_STAGE_COUNT - 1,
);
</script>
