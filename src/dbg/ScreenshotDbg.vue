<!--
  /dbg/shot/:type: one exercise with fixed content, in the study screen's
  layout with its real keyboard, for store screenshots
  (scripts/store-screenshots.ts). No debug chrome.

  :type   missing-letters | who-said-that | word-selection
  Query (all optional; defaults give a good-looking card):
    word, blanks          missing-letters: the word and its blank indices ("1", "0,2")
    shave=1               missing-letters: thin the keyboard soon (one wave, ~1 s),
                          for the "partial keyboard" look
    target, distractors   word-selection: the word and its comma-separated distractors
    phoneme, letter, distractors
                          who-said-that: the target phoneme (ARPAbet), its letter(s), distractors
    letters               the learner's unlocked letters (keyboard base), e.g. "satpinmd";
                          default: the whole alphabet
    left                  the timer's seconds remaining, of a 3-minute session (default 95)

  The layout mirrors StudyPracticeView's (layout, keyboard band, timer
  corner): keep it in step when that changes. The timer is static.
-->
<template>
    <div class="study-view-layout">
        <div class="study-content-area">
            <div class="study-session-wrapper">
                <component
                    :is="exercise.component"
                    v-if="exercise"
                    :data="exercise.data"
                    :modify-difficulty="0"
                    v-bind="exercise.extra"
                />
                <p v-else class="pa-6">Unknown exercise "{{ type }}". Try missing-letters, who-said-that, word-selection.</p>
            </div>
        </div>

        <div class="keyboard-area">
            <ProgressiveKeyboard
                ref="keyboardRef"
                grow-with-viewport
                :letters="keyboardLetters"
                :enabled-letters="keyboardEnabledLetters"
                :highlighted-letters="keyboardHighlightedLetters"
                :key-colors="keyboardColors"
                :space-text="keyboardContext.advanceText.value"
                :show-full-layout="keyboardContext.showFullLayout.value"
                :play-phoneme-on-press="false"
                :play-phoneme-on-release="false"
                :capture-keyboard="true"
                :lowercase-keycaps="true"
                :disabled="keyboardContext.disabled.value"
                :disable-transition-ms="keyboardContext.disableTransitionMs.value"
                :enable-transition-ms="keyboardContext.enableTransitionMs.value"
                @keypress="keyboardContext.dispatchKeyPress($event)"
                @keyrelease="keyboardContext.dispatchKeyRelease($event)"
                @keytap="keyboardContext.dispatchKeyTap($event)"
                @keyhover="keyboardContext.dispatchKeyHover($event)"
                @keyhoverend="keyboardContext.dispatchKeyHoverEnd($event)"
                @kbd-space="keyboardContext.dispatchAdvance()"
                @kbd-enter="keyboardContext.dispatchEnter()"
                @arrow-left="keyboardContext.dispatchArrowLeft()"
                @arrow-right="keyboardContext.dispatchArrowRight()"
                @backspace="keyboardContext.dispatchBackspace()"
                @invalid-key="keyboardContext.dispatchInvalidKey($event)"
            />
        </div>

        <div class="session-timer">
            <StudySessionTimer :time-remaining="timeLeft" :session-time-limit="3" :allow-add-time="false" />
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, ref, watch, type Component } from "vue";
import { useRoute } from "vue-router";
import { StudySessionTimer } from "@vue-skuilder/common-ui";
import ProgressiveKeyboard from "../components/keyboard/ProgressiveKeyboard.vue";
import { LETTER_GROUPS } from "../components/keyboard/keyboardLayout";
import { createKeyboardContext, provideKeyboardContext } from "../composables/useKeyboardContext";
import MissingLettersView from "../questions/MissingLettersView.vue";
import WhoSaidThatView from "../questions/WhoSaidThatView.vue";
import WordSelectionView from "../questions/WordSelectionView.vue";

const route = useRoute();
const type = computed(() => String(route.params.type ?? ""));
const q = (name: string, fallback: string): string => {
    const v = route.query[name];
    return typeof v === "string" && v !== "" ? v : fallback;
};

type Exercise = { component: Component; data: Record<string, string>[]; extra?: Record<string, unknown> };

const exercise = computed((): Exercise | null => {
    switch (type.value) {
        case "missing-letters":
            return {
                component: MissingLettersView,
                data: [{ word: q("word", "ship"), blanks: q("blanks", "0,1") }],
                extra:
                    q("shave", "") === "1"
                        ? { shaveFirstDelayMs: 600, shaveIntervalMs: 600, shaveMaxWaves: 1, shaveDisableTransitionMs: 300 }
                        : { shaveEnabled: false },
            };
        case "who-said-that":
            return {
                component: WhoSaidThatView,
                data: [{ targetPhoneme: q("phoneme", "SH"), correctLetter: q("letter", "sh"), distractors: q("distractors", "ch, th, s") }],
            };
        case "word-selection":
            return {
                component: WordSelectionView,
                data: [{ target: q("target", "fish"), distractors: q("distractors", "dish, fist"), instruction: "" }],
            };
        default:
            return null;
    }
});

// Keyboard: as StudyPracticeView, minus the session-end trophy case.
const keyboardContext = createKeyboardContext();
provideKeyboardContext(keyboardContext);
const keyboardRef = ref<InstanceType<typeof ProgressiveKeyboard> | null>(null);
watch(keyboardRef, (kb) => kb && keyboardContext.connectKeyboard(kb));

const timeLeft = Number(q("left", "95"));

const letters = q("letters", "");
keyboardContext.setBaseLetters(letters ? [...letters, " "] : LETTER_GROUPS.allLettersWithSpace);

const withExtras = (keys: string[], enter: boolean): string[] => {
    const out = [...keys];
    if (keyboardContext.showArrows.value) out.push("arrowleft", "arrowright");
    if (enter && !out.includes("enter")) out.push("enter");
    if (keyboardContext.showAdvance.value && !out.includes("space")) out.push("space");
    return out;
};
const keyboardLetters = computed(() =>
    withExtras(keyboardContext.hasQuestionConfig.value ? [...keyboardContext.activeLetters.value] : [], true),
);
const keyboardEnabledLetters = computed(() =>
    withExtras(keyboardContext.hasQuestionConfig.value ? [...keyboardContext.enabledLetters.value] : [], false),
);
const keyboardHighlightedLetters = computed(() => Array.from(keyboardContext.highlights.value.keys()));
const keyboardColors = computed(() => {
    const colors: Record<string, string> = { ...keyboardContext.keyColors.value };
    for (const [letter, h] of keyboardContext.highlights.value.entries()) if (typeof h === "string") colors[letter] = h;
    if (keyboardContext.advanceColor.value) colors.space = keyboardContext.advanceColor.value;
    return colors;
});
</script>

<style scoped>
/* StudyPracticeView's layout (see the header). */
.study-view-layout {
    display: flex;
    flex-direction: column;
    height: calc(100vh - var(--v-layout-top, 0px));
    overflow: hidden;
    position: relative;
}
.study-content-area {
    flex: 1;
    overflow-x: hidden;
    overflow-y: auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    position: relative;
}
.study-session-wrapper {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-height: 0;
    width: 100%;
}
.keyboard-area {
    flex-shrink: 0;
    background: rgb(var(--v-theme-surface));
    border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
    padding: 8px 16px 16px;
    display: flex;
    justify-content: center;
    align-items: center;
    box-shadow: 0 -4px 12px rgba(0, 0, 0, 0.1);
    position: relative;
}
.session-timer {
    position: absolute;
    left: 16px;
    bottom: 16px;
    z-index: 1;
}
@media (max-width: 600px) {
    .keyboard-area {
        padding: 4px 2px 8px;
    }
    .session-timer {
        top: 8px;
        right: 8px;
        left: auto;
        bottom: auto;
        transform: scale(0.7);
        transform-origin: top right;
    }
}
@media (min-width: 960px) {
    .keyboard-area {
        padding: 12px 24px 20px;
    }
    .session-timer {
        left: 24px;
        bottom: 20px;
    }
}
</style>
