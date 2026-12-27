<template>
  <div class="floss-vignette">
    <div ref="stageEl" class="floss-stage"></div>
    <div class="session-info">{{ FLOSS_STAGES[stageIndex].title }}</div>
  </div>
</template>

<script setup lang="ts">
/**
 * f teaches F the floss, one stage per day (stages.ts, script.ts). 3D only:
 * where it can't run it emits `unavailable` and the host shows something else.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { Stage3D } from '../../letterpeople/three/stage3d';
import type { EnvironmentName } from '../../letterpeople/three/environments';
import { wait } from '../../letterpeople/three/reactions';
import { mark3DFailed } from '../../services/letters3d';
import type { VignetteProps } from '../types';
import { Dancer3D } from './dancer3d';
import { open, practise, SceneClosed, type Director } from './script';
import { FLOSS_STAGE_COUNT, FLOSS_STAGES } from './stages';

const props = withDefaults(
  defineProps<
    VignetteProps & {
      /** Set dressing. Default none: the page shows through. */
      environment?: EnvironmentName;
      /** DBG: go straight to practising. */
      skipIntro?: boolean;
      /** DBG: orbit / pan / zoom the camera by hand (live). */
      freeCamera?: boolean;
    }
  >(),
  { stage: 0, autoPlay: true, environment: undefined, skipIntro: false, freeCamera: false },
);

const emit = defineEmits<{
  (e: 'sequence-started'): void;
  (e: 'idle-started'): void;
  (e: 'stage-info', info: { title: string; description?: string }): void;
  (e: 'unavailable'): void;
}>();

const stageIndex = computed(() => Math.min(Math.max(props.stage, 0), FLOSS_STAGE_COUNT - 1));
const stageEl = ref<HTMLElement | null>(null);

let stage: Stage3D | null = null;
let close: (() => void) | null = null;

const f_HOME = { x: -58, z: 0 };
const F_HOME = { x: 58, z: 0 };

function build(el: HTMLElement) {
  const s = new Stage3D(el, {
    transparent: !props.environment,
    environment: props.environment,
    freeCamera: props.freeCamera,
  });
  s.frame(118, { top: 142, heightFactor: 3, lookFactor: 0.5, elevation: 0.12 });
  const f = s.addActor('f', 'f', { ...f_HOME, color: '#FF7043', scale: 0.82 })!;
  const F = s.addActor('F', 'F', { ...F_HOME, color: '#AB47BC' })!;
  return {
    stage: s,
    cast: { f: new Dancer3D(s, f, f_HOME, 'left'), F: new Dancer3D(s, F, F_HOME, 'right') },
  };
}

async function play() {
  close?.();
  if (!stageEl.value) return;
  let built: ReturnType<typeof build>;
  try {
    built = build(stageEl.value);
  } catch (err) {
    mark3DFailed(err);
    emit('unavailable');
    return;
  }
  const { cast } = built;
  stage = built.stage;
  let closed = false;
  const mine = () => {
    closed = true;
    cast.f.dispose();
    cast.F.dispose();
    built.stage.destroy();
    if (close === mine) {
      close = null;
      stage = null;
    }
  };
  close = mine;

  const director: Director = {
    async cue(work) {
      const result = await (typeof work === 'number' ? wait(work) : work);
      if (closed) throw new SceneClosed();
      return result as never;
    },
    random: Math.random,
  };

  const { title, theme } = FLOSS_STAGES[stageIndex.value];
  emit('sequence-started');
  emit('stage-info', { title, description: theme });
  try {
    if (!props.skipIntro) await open(stageIndex.value, cast, director);
    emit('idle-started');
    await practise(stageIndex.value, cast, director);
  } catch (err) {
    if (!(err instanceof SceneClosed)) console.error('[FlossVignette3D]', err);
  }
}

onMounted(() => {
  if (props.autoPlay) void play();
});
onBeforeUnmount(() => close?.());

watch([stageIndex, () => props.skipIntro, () => props.environment], () => void play());
watch(
  () => props.freeCamera,
  (on) => stage?.setFreeCamera(!!on),
);

defineExpose({ replay: play });
</script>

<style scoped>
.floss-vignette {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 180px;
  overflow: hidden;
}

/* !important: Stage3D sets position: relative inline, which would leave this with no height */
.floss-stage {
  position: absolute !important;
  inset: 0;
}

/* As the juggling vignette's label */
.session-info {
  position: absolute;
  top: 8px;
  left: 12px;
  pointer-events: none;
  color: rgba(var(--v-theme-on-surface), 0.5);
  font-size: 0.7rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}
</style>
