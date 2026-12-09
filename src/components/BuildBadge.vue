<template>
  <!-- Test builds only (BUILD_LABEL set: scripts/build-test-apk.sh), so a tester can
       tell which build is running. Tap to tuck it away for this launch. -->
  <div v-if="label && !hidden" class="build-badge" @click="hidden = true">
    {{ label }} · {{ commit }} · {{ built }}
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";

const label = __BUILD_LABEL__;
const commit = __APP_VERSION__.slice(0, 12);
const built = __BUILD_TIME__.slice(5, 16).replace("T", " ");
const hidden = ref(false);
</script>

<style scoped>
.build-badge {
  position: fixed;
  top: 0;
  left: 50%;
  transform: translateX(-50%);
  z-index: 10000;
  padding: 2px 10px;
  border-radius: 0 0 8px 8px;
  background: #b00020;
  color: #fff;
  font: 700 13px/1.4 system-ui, sans-serif;
  letter-spacing: 0.02em;
  white-space: nowrap;
}
</style>
