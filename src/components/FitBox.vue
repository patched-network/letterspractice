<!--
  FitBox: scales its content to fit maxWidth × maxHeight, down or (to maxScale)
  up, and takes up exactly the scaled size in the layout. For content sized
  once in px, such as the SVG letters. It's a transform, so nothing is rebuilt
  when the space changes.
-->
<template>
  <div class="fit-box" :style="boxStyle">
    <div ref="content" class="fit-box__content" :style="{ transform: `scale(${scale})` }">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';

const props = withDefaults(
  defineProps<{
    maxWidth: number;
    maxHeight: number;
    /** Largest scale used where there's room to grow. Default 1: only shrink. */
    maxScale?: number;
  }>(),
  { maxScale: 1 },
);

const content = ref<HTMLElement | null>(null);
/** The content's own size, before scaling (offset* ignores transforms). */
const natural = reactive({ width: 0, height: 0 });

const scale = computed(() => {
  if (!natural.width || !natural.height) return 1;
  return Math.min(props.maxScale, props.maxWidth / natural.width, props.maxHeight / natural.height);
});

const boxStyle = computed(() =>
  natural.width
    ? { width: `${natural.width * scale.value}px`, height: `${natural.height * scale.value}px` }
    : {},
);

function measure(): void {
  if (!content.value) return;
  natural.width = content.value.offsetWidth;
  natural.height = content.value.offsetHeight;
}

let observer: ResizeObserver | null = null;

onMounted(() => {
  measure();
  if (typeof ResizeObserver === 'undefined' || !content.value) return;
  observer = new ResizeObserver(measure);
  observer.observe(content.value);
});

onBeforeUnmount(() => observer?.disconnect());
</script>

<style scoped>
.fit-box {
  flex: none;
}

.fit-box__content {
  display: flex;
  width: max-content;
  transform-origin: top left;
}
</style>
