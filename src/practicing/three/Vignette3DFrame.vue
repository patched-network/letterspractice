<template>
  <div class="vignette-3d">
    <slot />
    <div class="session-info">{{ title }}</div>
  </div>
</template>

<script setup lang="ts">
/** A 3D vignette's box: the stage (the slot) and today's title. */
defineProps<{ title: string }>();
</script>

<style scoped>
.vignette-3d {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 180px;
  overflow: hidden;
}

.vignette-3d > :slotted(.stage-3d) {
  position: absolute !important;
  inset: 0;
}

/* As the SVG juggling vignette's label */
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
