<template>
    <div class="kerning-dbg">
        <h2>Kerning: before / after</h2>
        <div class="controls">
            <label class="words">Words <input v-model.lazy="text" type="text" /></label>
            <label>Height <input v-model.number="height" type="range" min="36" max="180" /> {{ height }}px</label>
            <label>Spacing <input v-model.number="spacing" type="range" min="0" max="10" /> {{ spacing }}px</label>
            <label><input v-model="faces" type="checkbox" /> faces + arms</label>
            <label><input v-model="boxes" type="checkbox" /> hitboxes</label>
        </div>
        <div class="controls">
            <strong>Tuned column:</strong>
            <label>Max kern <input v-model.number="maxKern" type="range" min="0" max="28" /> {{ maxKern }}</label>
            <label>Target gap <input v-model.number="targetGap" type="range" min="8" max="28" /> {{ targetGap }}</label>
            <span>(letter units; the app uses 26 and 28)</span>
        </div>

        <div class="grid" :class="{ boxes }">
            <template v-for="column in columns" :key="column.title">
                <h3>{{ column.title }}</h3>
            </template>
            <template v-for="(word, i) in words" :key="`${i}-${word}`">
                <div v-for="column in columns" :key="column.title" class="cell">
                    <!-- Word reads its size once, so a new height needs a new instance -->
                    <WordDisplay
                        :key="height"
                        :text="word"
                        :height="height"
                        :options="column.options"
                    />
                </div>
            </template>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { WordDisplay } from "../letterpeople/vue";
import type { WordOptions } from "../letterpeople/Word";

const text = ref("fat fed fox off left jet job kite stick tent vet quit three rat rid corn click To AV Letters Practice");
const height = ref(90);
const spacing = ref(2);
const faces = ref(false);
const boxes = ref(false);
const maxKern = ref(26);
const targetGap = ref(28);

const words = computed(() => text.value.split(/\s+/).filter(Boolean));

const columns = computed(() => {
    const options = (kerning: WordOptions["kerning"]): WordOptions => ({
        spacing: spacing.value,
        kerning,
        skipInvalidChars: true,
        letterOptions: {
            color: "#7cb8e8",
            lineWidth: 20,
            borderWidth: 4,
            showEyes: faces.value,
            showMouth: faces.value,
            showArms: faces.value,
        },
    });
    return [
        { title: "Before", options: options(false) },
        { title: "After (as built)", options: options(true) },
        {
            title: `Tuned (max ${maxKern.value}, gap ${targetGap.value})`,
            options: options({ maxKern: maxKern.value, targetGap: targetGap.value }),
        },
    ];
});
</script>

<style scoped>
.kerning-dbg {
    padding: 20px;
}

.controls {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 20px;
    align-items: center;
    margin-bottom: 12px;
}

.words {
    flex: 1 1 100%;
}

.words input {
    width: min(100%, 720px);
    padding: 4px 8px;
    border: 1px solid #bbb;
    border-radius: 4px;
}

.grid {
    display: grid;
    grid-template-columns: repeat(3, max-content);
    column-gap: 24px;
    overflow-x: auto;
}

.cell {
    border-top: 1px solid #ddd;
}

.boxes :deep(.letterpeople-letter-wrapper) {
    outline: 1px solid rgb(220 0 80 / 60%);
}
</style>
