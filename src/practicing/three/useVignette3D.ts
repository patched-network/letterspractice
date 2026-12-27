/** The running of a 3D vignette: build the stage, play the opening, practise, clear up. */

import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { EnvironmentName } from '../../letterpeople/three/environments';
import { wait } from '../../letterpeople/three/reactions';
import { Stage3D } from '../../letterpeople/three/stage3d';
import { mark3DFailed } from '../../services/letters3d';
import type { VignetteProps } from '../types';
import { SceneClosed, type Director } from './scene';

export interface Vignette3DProps extends VignetteProps {
  /** Set dressing. Default none: the page shows through. */
  environment?: EnvironmentName;
  /** DBG: go straight to practising. */
  skipIntro?: boolean;
  /** DBG: orbit / pan / zoom the camera by hand (live). */
  freeCamera?: boolean;
}

export interface Vignette3DEmits {
  (e: 'sequence-started'): void;
  (e: 'idle-started'): void;
  (e: 'stage-info', info: { title: string; description?: string }): void;
  /** 3D can't start here: show something else. */
  (e: 'unavailable'): void;
}

export interface Vignette3D<Cast> {
  stages: { title: string; theme: string }[];
  /** Put the players on stage. */
  cast(stage: Stage3D, index: number): { [K in keyof Cast]: Cast[K] & { dispose(): void } };
  open(index: number, cast: Cast, d: Director): Promise<void>;
  /** Never returns: ends by SceneClosed. */
  practise(index: number, cast: Cast, d: Director): Promise<never>;
}

export function useVignette3D<Cast extends object>(
  props: Vignette3DProps,
  emit: Vignette3DEmits,
  vignette: Vignette3D<Cast>,
) {
  const stageEl = ref<HTMLElement | null>(null);
  const index = computed(() => Math.min(Math.max(props.stage, 0), vignette.stages.length - 1));
  const title = computed(() => vignette.stages[index.value].title);

  let stage: Stage3D | null = null;
  let close: (() => void) | null = null;

  async function play() {
    close?.();
    if (!stageEl.value) return;
    let mine: Stage3D;
    try {
      mine = new Stage3D(stageEl.value, {
        transparent: !props.environment,
        environment: props.environment,
        freeCamera: props.freeCamera,
      });
    } catch (err) {
      mark3DFailed(err);
      emit('unavailable');
      return;
    }
    stage = mine;
    const today = index.value;
    const cast = vignette.cast(mine, today);
    let closed = false;
    close = () => {
      closed = true;
      close = null;
      stage = null;
      Object.values<{ dispose(): void }>(cast).forEach((player) => player.dispose());
      mine.destroy();
    };
    const director: Director = {
      async cue(work) {
        const result = await (typeof work === 'number' ? wait(work) : work);
        if (closed) throw new SceneClosed();
        return result as never;
      },
      random: Math.random,
    };

    emit('sequence-started');
    emit('stage-info', { title: vignette.stages[today].title, description: vignette.stages[today].theme });
    try {
      if (!props.skipIntro) await vignette.open(today, cast, director);
      emit('idle-started');
      await vignette.practise(today, cast, director);
    } catch (err) {
      if (!(err instanceof SceneClosed)) console.error('[vignette]', err);
    }
  }

  onMounted(() => {
    if (props.autoPlay !== false) void play();
  });
  onBeforeUnmount(() => close?.());
  watch([index, () => props.skipIntro, () => props.environment], () => void play());
  watch(
    () => props.freeCamera,
    (on) => stage?.setFreeCamera(!!on),
  );

  return { stageEl, title, replay: play };
}
