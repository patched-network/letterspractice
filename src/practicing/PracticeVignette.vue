<template>
  <FlossVignette3D v-if="showFloss" :stage="at.stage" @unavailable="flossFailed = true" />
  <JJugglingVignette v-else :stage="jugglingStage" />
</template>

<script lang="ts">
import { defineAsyncComponent, h } from 'vue';
import { mark3DFailed, use3DLetters } from '../services/letters3d';
import { locateStage } from './sequence';

const loadFloss = () => import('./floss/FlossVignette3D.vue');

/** Fetch what `stage` needs ahead of the end screen. */
export function preloadVignette(stage: number): void {
  if (locateStage(stage).id === 'floss' && use3DLetters()) loadFloss().catch(() => {});
}

/** The chunk wouldn't load: ask for the stand-in, as a stage that can't start does. */
const FailedToLoad = {
  emits: ['unavailable'],
  mounted(this: { $emit(event: string): void }) {
    this.$emit('unavailable');
  },
  render: () => h('div'),
};

const FlossVignette3D = defineAsyncComponent(() =>
  loadFloss().then(
    (m) => m.default,
    (err) => {
      mark3DFailed(err);
      return FailedToLoad as never;
    },
  ),
);
</script>

<script setup lang="ts">
/**
 * The end screen's practice vignette: whichever one the learner is up to
 * (sequence.ts). Floss is 3D only; a device that can't run it shows juggling's
 * final stage in its place, and progress carries on underneath.
 */
import { computed, ref } from 'vue';
import JJugglingVignette from './JJugglingVignette.vue';
import { JUGGLING_STAGE_COUNT } from './sequence';

const props = defineProps<{
  /** 0-based, counted straight through the vignettes. */
  stage: number;
}>();

const flossFailed = ref(false);
const at = computed(() => locateStage(props.stage));
const showFloss = computed(() => at.value.id === 'floss' && !flossFailed.value && use3DLetters());
const jugglingStage = computed(() =>
  at.value.id === 'juggling' ? at.value.stage : JUGGLING_STAGE_COUNT - 1,
);
</script>
