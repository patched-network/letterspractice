<template>
  <Vignette3DFrame :title="title">
    <div ref="stageEl" class="stage-3d"></div>
  </Vignette3DFrame>
</template>

<script setup lang="ts">
/** f teaches F the floss, one stage per day (stages.ts, script.ts). */
import { useVignette3D, type Vignette3DEmits, type Vignette3DProps } from '../three/useVignette3D';
import Vignette3DFrame from '../three/Vignette3DFrame.vue';
import { Dancer3D } from './dancer3d';
import { open, practise } from './script';
import { FLOSS_STAGES } from './stages';

const props = withDefaults(defineProps<Vignette3DProps>(), { autoPlay: true, environment: undefined });
const emit = defineEmits<Vignette3DEmits>();

const f_HOME = { x: -58, z: 0 };
const F_HOME = { x: 58, z: 0 };

const { stageEl, title, replay } = useVignette3D(props, emit, {
  stages: FLOSS_STAGES,
  open,
  practise,
  cast(stage) {
    stage.frame(118, { top: 142, heightFactor: 3, lookFactor: 0.5, elevation: 0.12 });
    const f = stage.addActor('f', 'f', { ...f_HOME, color: '#FF7043', scale: 0.82 })!;
    const F = stage.addActor('F', 'F', { ...F_HOME, color: '#AB47BC' })!;
    return { f: new Dancer3D(stage, f, f_HOME, 'left'), F: new Dancer3D(stage, F, F_HOME, 'right') };
  },
});

defineExpose({ replay });
</script>
