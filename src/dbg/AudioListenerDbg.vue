<template>
    <div class="audio-listener">
        <h1>🎧 Audio Listener</h1>
        <p class="subtitle">
            Click any link to play. Tip: in Firefox, press
            <kbd>'</kbd> (quick-find link) and type the label to jump.
        </p>

        <section class="section voice-bar">
            <span class="voice-label">Voice:</span>
            <button
                v-for="v in VOICES"
                :key="v"
                type="button"
                class="voice-btn"
                :class="{ active: v === voice }"
                @click="voice = v"
            >
                {{ voiceName(v) }}
                <span class="meta">{{ counts[v].words }} words · {{ counts[v].arpa }} arpa</span>
            </button>
            <span class="meta">Dashed: this voice doesn't have it (plays in another voice).</span>
        </section>

        <section v-if="blocked.length" class="section policy-notice" role="note">
            <strong>{{ voiceName(voice) }}: production-blocked.</strong>
            <ul>
                <li v-for="line in blocked" :key="line">{{ line }}</li>
            </ul>
            <span class="meta">They play here for auditioning only. Policy: <code>src/audio/voice-policy.ts</code>.</span>
        </section>

        <section class="section">
            <h2>🔤 Phonemes</h2>

            <div class="phoneme-group">
                <h3>Vowels — Monophthongs</h3>
                <div class="btn-row">
                    <a
                        v-for="p in monophthongs"
                        :key="p"
                        href="#"
                        class="ph-btn vowel"
                        :class="{ missing: !voiceHas(voice, 'arpa', p) }"
                        :title="fallbackTitle('arpa', p)"
                        @click.prevent="playPhoneme(p)"
                        >{{ p }}</a
                    >
                </div>
            </div>

            <div class="phoneme-group">
                <h3>Vowels — Diphthongs</h3>
                <div class="btn-row">
                    <a
                        v-for="p in diphthongs"
                        :key="p"
                        href="#"
                        class="ph-btn vowel"
                        :class="{ missing: !voiceHas(voice, 'arpa', p) }"
                        :title="fallbackTitle('arpa', p)"
                        @click.prevent="playPhoneme(p)"
                        >{{ p }}</a
                    >
                </div>
            </div>

            <div class="phoneme-group">
                <h3>Consonants — Stops</h3>
                <div class="btn-row">
                    <a
                        v-for="p in stops"
                        :key="p"
                        href="#"
                        class="ph-btn consonant"
                        :class="{ missing: !voiceHas(voice, 'arpa', p) }"
                        :title="fallbackTitle('arpa', p)"
                        @click.prevent="playPhoneme(p)"
                        >{{ p }}</a
                    >
                </div>
            </div>

            <div class="phoneme-group">
                <h3>Consonants — Fricatives</h3>
                <div class="btn-row">
                    <a
                        v-for="p in fricatives"
                        :key="p"
                        href="#"
                        class="ph-btn consonant"
                        :class="{ missing: !voiceHas(voice, 'arpa', p) }"
                        :title="fallbackTitle('arpa', p)"
                        @click.prevent="playPhoneme(p)"
                        >{{ p }}</a
                    >
                </div>
            </div>

            <div class="phoneme-group">
                <h3>Consonants — Affricates</h3>
                <div class="btn-row">
                    <a
                        v-for="p in affricates"
                        :key="p"
                        href="#"
                        class="ph-btn consonant"
                        :class="{ missing: !voiceHas(voice, 'arpa', p) }"
                        :title="fallbackTitle('arpa', p)"
                        @click.prevent="playPhoneme(p)"
                        >{{ p }}</a
                    >
                </div>
            </div>

            <div class="phoneme-group">
                <h3>Consonants — Nasals</h3>
                <div class="btn-row">
                    <a
                        v-for="p in nasals"
                        :key="p"
                        href="#"
                        class="ph-btn consonant"
                        :class="{ missing: !voiceHas(voice, 'arpa', p) }"
                        :title="fallbackTitle('arpa', p)"
                        @click.prevent="playPhoneme(p)"
                        >{{ p }}</a
                    >
                </div>
            </div>

            <div class="phoneme-group">
                <h3>Consonants — Liquids</h3>
                <div class="btn-row">
                    <a
                        v-for="p in liquids"
                        :key="p"
                        href="#"
                        class="ph-btn consonant"
                        :class="{ missing: !voiceHas(voice, 'arpa', p) }"
                        :title="fallbackTitle('arpa', p)"
                        @click.prevent="playPhoneme(p)"
                        >{{ p }}</a
                    >
                </div>
            </div>

            <div class="phoneme-group">
                <h3>Consonants — Glides</h3>
                <div class="btn-row">
                    <a
                        v-for="p in glides"
                        :key="p"
                        href="#"
                        class="ph-btn consonant"
                        :class="{ missing: !voiceHas(voice, 'arpa', p) }"
                        :title="fallbackTitle('arpa', p)"
                        @click.prevent="playPhoneme(p)"
                        >{{ p }}</a
                    >
                </div>
            </div>

            <div class="phoneme-group">
                <h3>Compound Pseudo-Phonemes</h3>
                <div class="btn-row">
                    <a
                        v-for="p in compounds"
                        :key="p"
                        href="#"
                        class="ph-btn compound"
                        :class="{ missing: !voiceHas(voice, 'arpa', p) }"
                        :title="fallbackTitle('arpa', p)"
                        @click.prevent="playPhoneme(p)"
                        >{{ p }}</a
                    >
                </div>
            </div>
        </section>

        <section class="section">
            <h2>📖 Words</h2>
            <input
                v-model="wordQuery"
                type="text"
                class="word-search"
                placeholder="Fuzzy search words…"
                autocomplete="off"
            />
            <p class="meta">
                {{ filteredWords.length }} / {{ WORD_LIST.length }} words
                <label class="only-voice">
                    <input v-model="onlyVoice" type="checkbox" />
                    only words {{ voiceName(voice) }} has
                </label>
            </p>
            <div v-if="selectedWord" class="inspector-slot">
                <WordTimingInspector :word="selectedWord" :voice="voice" :voice-name="voiceName" />
                <button type="button" class="close-inspector" title="Close" @click="selectedWord = null">✕</button>
            </div>
            <p v-else class="meta">Click a word to inspect its timings: letter-people + waveform.</p>
            <div class="btn-row word-row">
                <a
                    v-for="w in filteredWords"
                    :key="w"
                    href="#"
                    class="word-btn"
                    :class="{ missing: !voiceHas(voice, 'words', w), selected: w === selectedWord }"
                    :title="fallbackTitle('words', w)"
                    @click.prevent="playWord(w)"
                    >{{ w }}</a
                >
            </div>
        </section>

        <div v-if="nowPlaying" class="now-playing">
            ▶ Playing: <strong>{{ nowPlaying }}</strong>
        </div>
    </div>
</template>

<script setup lang="ts">
import {
    VOICES,
    currentVoice,
    effectiveVoice,
    resolveAudioUrl,
    voiceHas,
    type Voice,
} from '../audio/voice';
import { VOICE_FILES } from '../audio/voices.generated';
import { voiceUse } from '../audio/voice-policy';
import { computed, ref } from "vue";
import {
    MONOPHTHONGS,
    DIPHTHONGS,
    STOPS,
    FRICATIVES,
    AFFRICATES,
    NASALS,
    LIQUIDS,
    GLIDES,
} from "@/services/phonetics/arpabet";
import {
    COMPOUND_PHONEMES,
    getPhonemeAudioUrl,
    type PhonemeAudioKey,
} from "@/services/phonetics/phonemeCache";
import { WORD_LIST, type WordKey } from "@/audio/word-list";
import { getWordAudio } from "@/audio/words";
import WordTimingInspector from "./audio/WordTimingInspector.vue";

const monophthongs = MONOPHTHONGS;
const diphthongs = DIPHTHONGS;
const stops = STOPS;
const fricatives = FRICATIVES;
const affricates = AFFRICATES;
const nasals = NASALS;
const liquids = LIQUIDS;
const glides = GLIDES;
const compounds = COMPOUND_PHONEMES;

const wordQuery = ref("");
const onlyVoice = ref(false);

/** The voice this page plays in (not the app's current voice: no card is running here). */
const voice = ref<Voice>(currentVoice());
const VOICE_NAMES: Record<string, string> = { c: "Colin", r: "Rebecca" };
const voiceName = (v: Voice) => VOICE_NAMES[v] ?? v;
const counts = Object.fromEntries(
    VOICES.map((v) => [v, { words: VOICE_FILES[v].words.length, arpa: VOICE_FILES[v].arpa.length }]),
) as Record<Voice, { words: number; arpa: number }>;

/** What voice-policy.ts keeps the chosen voice's clips out of, one line each. */
const blocked = computed(() => {
    const use = voiceUse(voice.value);
    const name = voiceName(voice.value);
    const lines: string[] = [];
    if (!use.arpa) lines.push(`${name}'s phonemes (arpa/) never play in cards: they fall back to another voice.`);
    if (!use.phonemes && VOICE_FILES[voice.value].phonemes.length) lines.push(`${name}'s phonemes/ clips never play in cards.`);
    if (!use.words.length) lines.push(`${name}'s words never play in cards.`);
    else if (!use.words.includes('general')) lines.push(`${name}'s words play in ${use.words.join(', ')} cards only.`);
    return lines;
});

function fallbackTitle(kind: "words" | "arpa", name: string): string | undefined {
    if (voiceHas(voice.value, kind, name)) return undefined;
    const v = effectiveVoice(kind, name, voice.value, 'audition');
    return v ? `${voiceName(voice.value)} has no ${name}: plays in ${voiceName(v)}` : `no voice has ${name}`;
}
const nowPlaying = ref<string | null>(null);

/**
 * Simple subsequence fuzzy match: every char of `query` appears in `target`
 * in order (not necessarily contiguous). Empty query matches everything.
 */
function fuzzyMatch(target: string, query: string): boolean {
    if (!query) return true;
    const q = query.toLowerCase();
    const t = target.toLowerCase();
    let qi = 0;
    for (let ti = 0; ti < t.length && qi < q.length; ti++) {
        if (t[ti] === q[qi]) qi++;
    }
    return qi === q.length;
}

const filteredWords = computed(() =>
    WORD_LIST.filter(
        (w) => fuzzyMatch(w, wordQuery.value) && (!onlyVoice.value || voiceHas(voice.value, "words", w)),
    )
);

let currentAudio: HTMLAudioElement | null = null;

function playUrl(url: string, label: string) {
    if (currentAudio) {
        currentAudio.pause();
        currentAudio.currentTime = 0;
    }
    // audition: plays what the pack has, including clips voice-policy.ts keeps out of cards
    const audio = new Audio(resolveAudioUrl(url, voice.value, 'audition'));
    currentAudio = audio;
    nowPlaying.value = label;
    audio.play().catch((err) => {
        console.warn(`Failed to play ${label} (${url}):`, err);
    });
    audio.addEventListener("ended", () => {
        if (nowPlaying.value === label) nowPlaying.value = null;
    });
}

function playPhoneme(p: PhonemeAudioKey) {
    playUrl(getPhonemeAudioUrl(p), p);
}

/** The word in the timing inspector, which plays it (with the letters) on select. */
const selectedWord = ref<WordKey | null>(null);

function playWord(w: WordKey) {
    if (currentAudio) currentAudio.pause();
    if (w === selectedWord.value) {
        // Re-click: the inspector is already on it; just replay.
        selectedWord.value = null;
        void Promise.resolve().then(() => (selectedWord.value = w));
        return;
    }
    selectedWord.value = w;
}
</script>

<style scoped>
.inspector-slot {
    position: sticky;
    top: 0;
    z-index: 2;
    margin: 8px 0 12px;
    padding-right: 26px;
    background: #fff;
}

.close-inspector {
    position: absolute;
    top: 6px;
    right: 0;
    border: none;
    background: transparent;
    cursor: pointer;
    color: #78909c;
}

.word-btn.selected {
    outline: 2px solid #1565c0;
}

.audio-listener {
    padding: 12px 16px;
    max-width: 1100px;
    margin: 0 auto;
    font-family: "Segoe UI", system-ui, sans-serif;
    color: #2c3e50;
}

h1 {
    margin: 0 0 4px;
    font-size: 1.4em;
}

.subtitle {
    margin: 0 0 16px;
    color: #607080;
    font-size: 0.85em;
}

kbd {
    background: #eef;
    border: 1px solid #ccd;
    border-radius: 3px;
    padding: 0 4px;
    font-family: monospace;
    font-size: 0.85em;
}

.section {
    margin-bottom: 20px;
    padding: 12px;
    background: #fafbfc;
    border: 1px solid #e1e6eb;
    border-radius: 6px;
}

.section h2 {
    margin: 0 0 8px;
    font-size: 1.05em;
    border-bottom: 1px solid #3498db;
    padding-bottom: 3px;
}

.phoneme-group {
    margin-bottom: 10px;
}

.phoneme-group h3 {
    margin: 6px 0 4px;
    font-size: 0.8em;
    color: #607080;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
}

.btn-row {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
}

.ph-btn,
.word-btn {
    display: inline-block;
    padding: 6px 10px;
    border-radius: 4px;
    text-decoration: none;
    font-family: monospace;
    font-size: 0.95em;
    font-weight: 600;
    border: 1px solid transparent;
    cursor: pointer;
    user-select: none;
    transition: transform 0.08s ease, background-color 0.15s ease;
}

.voice-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
}

.voice-label {
    font-weight: 600;
}

.voice-btn {
    padding: 6px 12px;
    border-radius: 4px;
    border: 1px solid #ccd;
    background: #fff;
    font-weight: 600;
    cursor: pointer;
}

.voice-btn.active {
    background: #2c3e50;
    border-color: #2c3e50;
    color: #fff;
}

.voice-btn.active .meta {
    color: #ccd;
}

.policy-notice {
    padding: 10px 14px;
    border-left: 4px solid #e67e22;
    background: #fdf2e6;
    border-radius: 4px;
}

.policy-notice ul {
    margin: 4px 0;
    padding-left: 20px;
}

.only-voice {
    margin-left: 12px;
}

.ph-btn.missing,
.word-btn.missing {
    border-style: dashed;
    opacity: 0.55;
}

.ph-btn:hover,
.word-btn:hover {
    transform: translateY(-1px);
}

.ph-btn:active,
.word-btn:active {
    transform: translateY(0);
}

.ph-btn.vowel {
    background: #fff4e6;
    border-color: #f0c987;
    color: #8a5a00;
}
.ph-btn.vowel:hover {
    background: #ffe7c2;
}

.ph-btn.consonant {
    background: #e6f0ff;
    border-color: #88b3f0;
    color: #1a4a99;
}
.ph-btn.consonant:hover {
    background: #cce0ff;
}

.ph-btn.compound {
    background: #f0e6ff;
    border-color: #b388f0;
    color: #4a1a99;
}
.ph-btn.compound:hover {
    background: #e0ccff;
}

.word-btn {
    background: #ffffff;
    border-color: #d0d6dc;
    color: #2c3e50;
    font-family: "Segoe UI", system-ui, sans-serif;
    font-weight: 500;
}
.word-btn:hover {
    background: #f0f8ff;
    border-color: #3498db;
    color: #2980b9;
}

.word-search {
    width: 100%;
    max-width: 400px;
    padding: 8px 10px;
    font-size: 1em;
    border: 1px solid #cfd6dc;
    border-radius: 4px;
    outline: none;
}
.word-search:focus {
    border-color: #3498db;
    box-shadow: 0 0 0 2px rgba(52, 152, 219, 0.2);
}

.meta {
    margin: 6px 0;
    font-size: 0.75em;
    color: #607080;
}

.word-row {
    height: 50vh;
    overflow-y: auto;
    align-content: flex-start;
    padding: 4px;
    background: #fff;
    border: 1px solid #e1e6eb;
    border-radius: 4px;
}

.now-playing {
    position: fixed;
    bottom: 12px;
    right: 12px;
    background: #2c3e50;
    color: #fff;
    padding: 8px 14px;
    border-radius: 20px;
    font-size: 0.9em;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
    pointer-events: none;
}
</style>
