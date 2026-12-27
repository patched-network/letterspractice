<template>
  <Vignette3DFrame :title="title">
    <div ref="stageEl" class="stage-3d"></div>
  </Vignette3DFrame>
</template>

<script setup lang="ts">
/** J teaches j to juggle, one stage per day (script.ts; the skills by day are in juggling-sessions/stages). */
import { STAGE_METAS } from '../juggling-sessions/stages/skill-timeline';
import { useVignette3D, type Vignette3DEmits, type Vignette3DProps } from '../three/useVignette3D';
import Vignette3DFrame from '../three/Vignette3DFrame.vue';
import { Juggler3D } from './juggler3d';
import { open, practise } from './script';

const props = withDefaults(defineProps<Vignette3DProps>(), { autoPlay: true, environment: undefined });
const emit = defineEmits<Vignette3DEmits>();

const J_HOME = { x: -62, z: 0 };
const j_HOME = { x: 62, z: 0 };

const { stageEl, title, replay } = useVignette3D(props, emit, {
  stages: STAGE_METAS,
  open,
  practise,
  cast(stage) {
    stage.frame(125, { top: 125, heightFactor: 3.1, lookFactor: 0.4, elevation: 0.12 });
    const J = stage.addActor('J', 'J', { ...J_HOME, color: '#5C6BC0' })!;
    const j = stage.addActor('j', 'j', { ...j_HOME, color: '#66BB6A', scale: 0.8 })!;
    return {
      J: new Juggler3D(stage, J, J_HOME, 'left', 90),
      j: new Juggler3D(stage, j, j_HOME, 'right', 87),
    };
  },
});

defineExpose({ replay });
</script>
