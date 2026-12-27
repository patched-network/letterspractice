<template>
  <v-container fluid class="vignettes-page">
    <v-row class="vignettes-row" no-gutters>
      <!-- Controls Column -->
      <v-col cols="12" md="3" class="controls-col">
        <v-card class="controls-card mb-2" variant="outlined">
          <v-card-title class="py-1 text-subtitle-2">Vignette</v-card-title>
          <v-card-text class="controls-card-content">
            <v-select
              v-model="selectedVignetteName"
              :items="vignetteNames"
              label="Selected Vignette"
              density="compact"
              variant="outlined"
              hide-details
            ></v-select>
            <div v-if="selectedVignetteMetadata" class="text-caption mt-1 text-grey">
              {{ selectedVignetteMetadata.description }}
            </div>
          </v-card-text>
        </v-card>

        <v-card class="controls-card mb-2" variant="outlined">
          <v-card-title class="py-1 text-subtitle-2">Session (Stage)</v-card-title>
          <v-card-text class="controls-card-content">
            <div class="d-flex align-center mb-1">
              <span class="text-h6 font-weight-bold" style="min-width: 50px;">
                {{ stage }}
              </span>
              <span class="text-caption text-grey ml-1">/ {{ maxStage }}</span>
            </div>
            <div v-if="stageInfo" class="mb-1">
              <div class="text-caption font-weight-medium">{{ stageInfo.title }}</div>
              <div v-if="stageInfo.description" class="text-caption text-grey" style="line-height: 1.2;">
                {{ stageInfo.description }}
              </div>
            </div>
            <v-slider
              v-model="stage"
              min="0"
              :max="maxStage"
              step="1"
              hide-details
              color="primary"
              show-ticks="always"
              tick-size="4"
            ></v-slider>
            <v-btn
              block
              size="small"
              color="secondary"
              class="mt-2"
              @click="resetVignette"
            >
              <v-icon icon="mdi-replay" start size="small"></v-icon>
              Replay
            </v-btn>

            <div class="text-caption text-grey mt-1">
              Day {{ day }} of {{ STAGES_TOTAL }} for a learner
            </div>

            <div class="d-flex align-center mt-2">
              <span class="text-caption text-grey mr-1">Phase:</span>
              <v-chip size="x-small" :color="phaseColor" label>
                <v-icon :icon="phaseIcon" start size="x-small"></v-icon>
                {{ phaseLabel }}
              </v-chip>
              <span v-if="phase === 'idle'" class="text-caption text-grey ml-2">
                +{{ idleElapsed }}s
              </span>
            </div>
          </v-card-text>
        </v-card>

        <v-card v-if="selectedVignetteMetadata?.is3D" class="controls-card mb-2" variant="outlined">
          <v-card-title class="py-1 text-subtitle-2">3D</v-card-title>
          <v-card-text class="controls-card-content">
            <v-select
              v-model="environment"
              :items="environments"
              label="Set"
              density="compact"
              variant="outlined"
              hide-details
            ></v-select>
            <v-switch v-model="skipIntro" label="Skip the intro" density="compact" color="primary" hide-details />
            <v-switch
              v-model="freeCamera"
              label="Free camera"
              density="compact"
              color="primary"
              hide-details
            />
            <div class="text-caption text-grey">Drag orbits, right-drag pans, wheel zooms.</div>
            <v-alert v-if="unavailable" type="warning" density="compact" class="mt-2">
              3D can't run here. Learners would see juggling's last stage.
            </v-alert>
          </v-card-text>
        </v-card>

        <v-card class="controls-card mb-2" variant="outlined">
          <v-card-title class="py-1 text-subtitle-2">Frame</v-card-title>
          <v-card-text class="controls-card-content">
            <v-btn-toggle v-model="frame" mandatory density="compact" color="primary">
              <v-btn v-for="f in frames" :key="f.name" :value="f.name" size="small">{{ f.name }}</v-btn>
            </v-btn-toggle>
          </v-card-text>
        </v-card>
      </v-col>

      <!-- Vignette Display Column -->
      <v-col cols="12" md="9" class="d-flex align-center justify-center">
        <div class="vignette-container" :style="frameStyle">
          <component
            v-if="selectedVignetteMetadata"
            :is="selectedVignetteMetadata.component"
            :key="vignetteKey"
            :stage="stage"
            auto-play
            v-bind="selectedVignetteMetadata.is3D ? knobs3D : {}"
            @unavailable="unavailable = true"
            @sequence-started="onSequenceStarted"
            @idle-started="onIdleStarted"
            @stage-info="onStageInfo"
          />
        </div>
      </v-col>
    </v-row>
  </v-container>
</template>

<script setup lang="ts">
import { ref, computed, watch, onBeforeUnmount } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import JJugglingVignette, { VIGNETTE_INFO as J_INFO } from '../../practicing/JJugglingVignette.vue';
import FlossVignette3D from '../../practicing/floss/FlossVignette3D.vue';
import JugglingVignette3D from '../../practicing/juggling/JugglingVignette3D.vue';
import { STAGES_TOTAL, VIGNETTES, type VignetteId } from '../../practicing/sequence';
import type { VignetteMetadata } from '../../practicing/types';
import { ENVIRONMENTS, type EnvironmentName } from '../../letterpeople/three/environments';

// The URL holds what's on show: /dbg/practicing?v=floss&stage=4&skip=1
const route = useRoute();
const router = useRouter();
const stage = ref(Number(route.query.stage) || 0);
const vignetteKey = ref(0);

// ── Phase tracking (intro → idle) ────────────────────────────────────────
// Vignettes emit `sequence-started` (intro begins) and `idle-started` (the
// scripted intro has ended, open-ended practice loop begins). Surfaced here
// so it's obvious when the scripted choreography hands off to the idle loop.
const phase = ref<'starting' | 'intro' | 'idle'>('starting');
const idleStartedAt = ref(0);
const idleElapsed = ref(0);
let idleTimer: ReturnType<typeof setInterval> | null = null;

// Per-stage metadata emitted by the vignette (title + optional one-line theme).
const stageInfo = ref<{ title: string; description?: string } | null>(null);
function onStageInfo(info: { title: string; description?: string }) {
  stageInfo.value = info;
}

function stopIdleTimer() {
  if (idleTimer) { clearInterval(idleTimer); idleTimer = null; }
}

function onSequenceStarted() {
  phase.value = 'intro';
  idleElapsed.value = 0;
  stopIdleTimer();
}

function onIdleStarted() {
  phase.value = 'idle';
  idleStartedAt.value = Date.now();
  idleElapsed.value = 0;
  stopIdleTimer();
  idleTimer = setInterval(() => {
    idleElapsed.value = Math.round((Date.now() - idleStartedAt.value) / 1000);
  }, 250);
}

const phaseLabel = computed(() =>
  phase.value === 'idle' ? 'Idle loop'
  : phase.value === 'intro' ? 'Scripted intro'
  : 'Starting…',
);
const phaseColor = computed(() =>
  phase.value === 'idle' ? 'success'
  : phase.value === 'intro' ? 'info'
  : 'grey',
);
const phaseIcon = computed(() =>
  phase.value === 'idle' ? 'mdi-autorenew'
  : phase.value === 'intro' ? 'mdi-script-text-play'
  : 'mdi-timer-sand',
);

onBeforeUnmount(stopIdleTimer);

const vignettes: (VignetteMetadata & { id: VignetteId; key?: string; is3D?: boolean })[] = [
  {
    name: 'JugglingVignette3D',
    id: 'juggling',
    maxStage: VIGNETTES.find((v) => v.id === 'juggling')!.stages.length - 1,
    description: 'J teaches j to juggle (3D).',
    component: JugglingVignette3D,
    is3D: true,
  },
  {
    name: 'FlossVignette3D',
    id: 'floss',
    maxStage: VIGNETTES.find((v) => v.id === 'floss')!.stages.length - 1,
    description: 'f teaches F the floss (3D only).',
    component: FlossVignette3D,
    is3D: true,
  },
  { ...J_INFO, key: 'juggling-svg', id: 'juggling', component: JJugglingVignette },
];
const keyOf = (v: { key?: string; id: string }) => v.key ?? v.id;

const selectedVignetteName = ref((vignettes.find((v) => keyOf(v) === route.query.v) ?? vignettes[0]).name);

// ── 3D knobs ─────────────────────────────────────────────────────────────
const environment = ref<EnvironmentName | 'none'>('none');
const environments = [{ value: 'none', title: 'None (as the end screen)' }, ...ENVIRONMENTS];
const skipIntro = ref(route.query.skip === '1');
const freeCamera = ref(false);
const unavailable = ref(false);
const knobs3D = computed(() => ({
  environment: environment.value === 'none' ? undefined : environment.value,
  skipIntro: skipIntro.value,
  freeCamera: freeCamera.value,
}));

// ── Frame: the shapes the end screen gives a vignette ────────────────────
const frames = [
  { name: '16:9', ratio: '16 / 9', width: '800px' },
  { name: 'Square', ratio: '1', width: '480px' },
  { name: 'Phone', ratio: '390 / 300', width: '390px' },
];
const frame = ref('16:9');
const frameStyle = computed(() => {
  const f = frames.find((x) => x.name === frame.value)!;
  return { aspectRatio: f.ratio, maxWidth: f.width };
});

const selectedVignetteMetadata = computed(() => {
  return vignettes.find(v => v.name === selectedVignetteName.value) || null;
});

const maxStage = computed(() => {
  return selectedVignetteMetadata.value?.maxStage || 0;
});

const vignetteNames = computed(() => vignettes.map(v => v.name));

/** The day of practice a learner reaches this stage. */
const day = computed(() => {
  const before = VIGNETTES.slice(0, VIGNETTES.findIndex((v) => v.id === selectedVignetteMetadata.value?.id));
  return before.reduce((n, v) => n + v.stages.length, 0) + stage.value + 1;
});

watch([selectedVignetteName, stage, skipIntro], () => {
  void router.replace({
    query: {
      v: selectedVignetteMetadata.value && keyOf(selectedVignetteMetadata.value),
      stage: String(stage.value),
      ...(skipIntro.value ? { skip: '1' } : {}),
    },
  });
});

// Reset stage if it exceeds new vignette's maxStage
watch(selectedVignetteMetadata, (newMeta) => {
  if (newMeta && stage.value > newMeta.maxStage) {
    stage.value = newMeta.maxStage;
  }
  resetVignette();
});

// Reset vignette when stage changes to re-run animation
watch(stage, () => {
  resetVignette();
});

function resetVignette() {
  phase.value = 'starting';
  idleElapsed.value = 0;
  stopIdleTimer();
  stageInfo.value = null;
  unavailable.value = false;
  vignetteKey.value++;
}
</script>

<style scoped>
.vignettes-page {
  padding: 4px;
  height: 100vh;
}

.vignettes-row {
  height: 100%;
}

.controls-col {
  overflow-y: auto;
  max-height: 100vh;
  padding: 4px;
}

.controls-card {
  border-radius: 8px;
}

.controls-card-content {
  padding: 8px 12px !important;
}

.vignette-container {
  position: relative;
  width: 100%;
  /* Shape and max width from the Frame control. 16:9 matches VIGNETTE_FRAME
     (800×450): the SVG scenes render at exactly 1:1 there. */
  border: 2px dashed rgba(100, 149, 237, 0.3);
  border-radius: 12px;
  overflow: hidden;
  background: linear-gradient(
    180deg,
    rgba(240, 248, 255, 0.4) 0%,
    rgba(220, 235, 250, 0.6) 100%
  );
}
</style>
