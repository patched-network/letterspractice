<!--
  WordTimingInspector — check a word's bundled speech timings by eye and ear.

  For one word in one voice: the waveform of the clip that would play, marked
  up with the timing data the app animates from (voice-timings.generated.ts:
  speechStart / speechEnd / fileDuration), the per-chunk slices
  computeSpeakerTimings divides the speech window into, and each chunk's
  animation trigger and mouth-peak. Above it, the word as letter-people,
  animated off the audio clock with exactly those triggers, so a mistimed
  word looks and sounds mistimed.

  Also drawn: an "auto" speech window detected from the waveform itself
  (energy over a threshold), as a cross-check on the measured numbers. It's a
  rough detector; a disagreement says "look here", not "this is wrong".
-->

<template>
    <div class="wti">
        <div class="wti-head">
            <strong class="wti-word">{{ word }}</strong>
            <span class="meta">
                {{ voiceLabel }}
                <template v-if="timing">
                    · file {{ timing.fileDuration }}ms · speech {{ timing.speechStart }}–{{ timing.speechEnd }}ms
                </template>
                <template v-else> · no timings for this word</template>
                <template v-if="detected">
                    · auto {{ detected.start }}–{{ detected.end }}ms
                    <span :class="driftClass">(Δ {{ fmtDelta(detected.start - (timing?.speechStart ?? 0)) }} / {{ fmtDelta(detected.end - (timing?.speechEnd ?? 0)) }})</span>
                </template>
            </span>
            <span class="wti-controls">
                <button type="button" @click="play(0)">▶ Play</button>
                <label>
                    speed
                    <select v-model.number="rate">
                        <option :value="1">1×</option>
                        <option :value="0.5">½×</option>
                        <option :value="0.25">¼×</option>
                    </select>
                </label>
                <button type="button" title="Copy the timing data as text" @click="copyText">⧉ Copy</button>
            </span>
        </div>

        <div class="wti-letters">
            <PhoneticWord
                v-if="phonetics"
                :key="`${word}-${voice}`"
                ref="wordRef"
                :word="word"
                :phonetic-chunks="wordChunks"
                :options="letterOpts"
                :height="150"
                :clickable-letters="false"
            />
            <span v-else class="meta">Not in the phonetic index: no letter animation for this word.</span>
        </div>

        <div ref="waveBox" class="wti-wave" @click="onWaveClick">
            <canvas ref="canvas" />
            <span v-if="loadError" class="wti-error">{{ loadError }}</span>
        </div>

        <div class="wti-legend meta">
            <span><i class="sw sw-speech" /> speech window (bundled)</span>
            <span><i class="sw sw-auto" /> auto-detected</span>
            <span><i class="sw sw-trigger" /> trigger</span>
            <span><i class="sw sw-peak" /> mouth peak (+{{ PEAK_MS }}ms)</span>
            <span>click the waveform to play from there</span>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import PhoneticWord, { type PhoneticChunk as WordChunk } from '@/letterpeople/vue/PhoneticWord.vue';
import { effectiveVoice, resolveAudioUrl, type Voice } from '@/audio/voice';
import { getAudioTiming } from '@/audio/voiceTiming';
import { getWordAudio } from '@/audio/words';
import type { WordKey } from '@/audio/word-list';
import { getPhonetics } from '@/services/phonetics';
import {
    computeSpeakerTimingsFromAudioTiming,
    DEFAULT_SPEAK_PEAK_OFFSET_MS,
    isSpeakingChunk,
    type SpeakerTiming,
} from '@/services/phonetics/speakerTimings';

const props = defineProps<{
    word: WordKey;
    /** The voice the page is auditioning (the word may fall back to another). */
    voice: Voice;
    voiceName: (v: Voice) => string;
}>();

const PEAK_MS = DEFAULT_SPEAK_PEAK_OFFSET_MS;

const wordRef = ref<InstanceType<typeof PhoneticWord> | null>(null);
const canvas = ref<HTMLCanvasElement | null>(null);
const waveBox = ref<HTMLDivElement | null>(null);
const rate = ref(1);
const loadError = ref<string | null>(null);

const letterOpts = {
    // Light fill and a thick stroke, so the (dark) mouth reads clearly.
    letterOptions: { color: '#FFD54F', lineWidth: 22, showEyes: true, showMouth: true, showArms: false },
    spacing: 8,
};

// ---------------------------------------------------------------------------
// Data: what the app would use for this word
// ---------------------------------------------------------------------------

const playsIn = computed(() => effectiveVoice('words', props.word, props.voice, 'audition'));
const voiceLabel = computed(() => {
    const v = playsIn.value;
    if (!v) return 'no voice has it';
    return v === props.voice
        ? props.voiceName(v)
        : `${props.voiceName(v)} (${props.voiceName(props.voice)} has no ${props.word})`;
});
const url = computed(() => resolveAudioUrl(getWordAudio(props.word), props.voice, 'audition'));
const timing = computed(() => getAudioTiming(props.word, props.voice, 'audition'));
const phonetics = computed(() => getPhonetics(props.word));
/** The index types effects as plain strings; PhoneticWord wants LetterEffect (as PhoneticWordDebug). */
const wordChunks = computed(() => (phonetics.value?.chunks ?? []) as WordChunk[]);

/** The triggers the app schedules (same function, same inputs). */
const triggers = computed((): SpeakerTiming[] =>
    phonetics.value && timing.value
        ? computeSpeakerTimingsFromAudioTiming(phonetics.value.chunks, timing.value)
        : [],
);

/** The equal slices of the speech window, one per speaking chunk. */
const slices = computed(() => {
    const t = timing.value;
    const p = phonetics.value;
    if (!t || !p) return [];
    const speaking = p.chunks.filter(isSpeakingChunk);
    const n = speaking.length;
    const w = (t.speechEnd - t.speechStart) / (n || 1);
    return speaking.map((c, i) => {
        const letters = Object.keys(c.letters)
            .map(Number)
            .sort((a, b) => a - b)
            .map((ix) => props.word[ix] ?? '?')
            .join('');
        // First trigger fired for this chunk's letters (after min-gap/clamp).
        const firstIx = Number(Object.keys(c.letters)[0]);
        const trig = triggers.value.find((tr) => tr.index === firstIx && (tr.effect ?? 'speak') === 'speak');
        return {
            start: t.speechStart + i * w,
            end: t.speechStart + (i + 1) * w,
            label: `${letters} /${c.phoneme}/`,
            trigger: trig?.time ?? null,
        };
    });
});

// ---------------------------------------------------------------------------
// Audio: decode for drawing, play through an element for the clock
// ---------------------------------------------------------------------------

let peaks: { min: Float32Array; max: Float32Array } | null = null;
let samples: Float32Array | null = null;
let sampleRate = 44100;
let durationMs = 0;
const detected = ref<{ start: number; end: number } | null>(null);
let audioCtx: AudioContext | null = null;
let loadToken = 0;

async function load(): Promise<void> {
    const token = ++loadToken;
    loadError.value = null;
    samples = null;
    peaks = null;
    detected.value = null;
    draw();
    try {
        const res = await fetch(url.value);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const buf = await res.arrayBuffer();
        audioCtx ??= new AudioContext();
        const decoded = await audioCtx.decodeAudioData(buf);
        if (token !== loadToken) return;
        samples = decoded.getChannelData(0);
        sampleRate = decoded.sampleRate;
        durationMs = decoded.duration * 1000;
        detected.value = detectSpeech(samples, sampleRate);
        computePeaks();
        draw();
    } catch (e) {
        if (token !== loadToken) return;
        loadError.value = `Couldn't load ${url.value}: ${e}`;
    }
}

/** Speech window by energy: 10ms RMS frames over 10% of the loudest frame (-20 dB). */
function detectSpeech(data: Float32Array, sr: number): { start: number; end: number } | null {
    const frame = Math.max(1, Math.round(sr * 0.01));
    const rms: number[] = [];
    for (let i = 0; i < data.length; i += frame) {
        let sum = 0;
        const end = Math.min(data.length, i + frame);
        for (let j = i; j < end; j++) sum += data[j] * data[j];
        rms.push(Math.sqrt(sum / (end - i)));
    }
    const max = Math.max(...rms);
    if (!(max > 0)) return null;
    const thr = max * 0.1;
    const first = rms.findIndex((r) => r >= thr);
    let last = rms.length - 1;
    while (last > 0 && rms[last] < thr) last--;
    return { start: first * 10, end: (last + 1) * 10 };
}

function computePeaks(): void {
    const c = canvas.value;
    if (!samples || !c) return;
    const cols = c.width;
    const min = new Float32Array(cols);
    const max = new Float32Array(cols);
    const per = samples.length / cols;
    for (let x = 0; x < cols; x++) {
        let lo = 1;
        let hi = -1;
        const s = Math.floor(x * per);
        const e = Math.min(samples.length, Math.floor((x + 1) * per));
        for (let i = s; i < e; i++) {
            const v = samples[i];
            if (v < lo) lo = v;
            if (v > hi) hi = v;
        }
        min[x] = lo > hi ? 0 : lo;
        max[x] = lo > hi ? 0 : hi;
    }
    peaks = { min, max };
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------

const playheadMs = ref<number | null>(null);
const HEIGHT = 180;

/** The x axis spans the decoded file, or the bundled duration before it loads. */
function spanMs(): number {
    return durationMs || timing.value?.fileDuration || 1000;
}

function resize(): void {
    const c = canvas.value;
    const box = waveBox.value;
    if (!c || !box) return;
    const dpr = window.devicePixelRatio || 1;
    const w = box.clientWidth;
    c.style.width = `${w}px`;
    c.style.height = `${HEIGHT}px`;
    c.width = Math.round(w * dpr);
    c.height = Math.round(HEIGHT * dpr);
    computePeaks();
    draw();
}

function cssVar(name: string, fallback: string): string {
    const v = waveBox.value ? getComputedStyle(waveBox.value).getPropertyValue(name).trim() : '';
    return v || fallback;
}

function draw(): void {
    const c = canvas.value;
    if (!c) return;
    const g = c.getContext('2d');
    if (!g) return;
    const dpr = window.devicePixelRatio || 1;
    const W = c.width;
    const H = c.height;
    const span = spanMs();
    const xOf = (ms: number) => (ms / span) * W;
    const labelBand = 18 * dpr; // chunk labels along the top
    const axisBand = 14 * dpr; // time ticks along the bottom
    const waveTop = labelBand;
    const waveH = H - labelBand - axisBand;
    const mid = waveTop + waveH / 2;

    const col = {
        bg: cssVar('--wti-bg', '#fff'),
        wave: cssVar('--wti-wave', '#455a64'),
        dim: cssVar('--wti-dim', 'rgba(0,0,0,0.07)'),
        speech: cssVar('--wti-speech', '#2e7d32'),
        auto: cssVar('--wti-auto', '#8e24aa'),
        trigger: cssVar('--wti-trigger', '#ef6c00'),
        peak: cssVar('--wti-peak', '#1565c0'),
        text: cssVar('--wti-text', '#37474f'),
        slice: cssVar('--wti-slice', 'rgba(21,101,192,0.06)'),
        head: cssVar('--wti-head', '#d32f2f'),
    };

    g.fillStyle = col.bg;
    g.fillRect(0, 0, W, H);
    g.font = `${11 * dpr}px system-ui, sans-serif`;
    g.textBaseline = 'middle';

    const t = timing.value;

    // Chunk slices (alternate tint) and their labels.
    slices.value.forEach((s, i) => {
        if (i % 2 === 0) {
            g.fillStyle = col.slice;
            g.fillRect(xOf(s.start), waveTop, xOf(s.end) - xOf(s.start), waveH);
        }
        g.fillStyle = col.text;
        g.textAlign = 'center';
        g.fillText(s.label, (xOf(s.start) + xOf(s.end)) / 2, labelBand / 2);
    });

    // Outside the bundled speech window: dimmed.
    if (t) {
        g.fillStyle = col.dim;
        g.fillRect(0, waveTop, xOf(t.speechStart), waveH);
        g.fillRect(xOf(t.speechEnd), waveTop, W - xOf(t.speechEnd), waveH);
    }

    // Waveform.
    if (peaks) {
        g.fillStyle = col.wave;
        const amp = waveH / 2;
        for (let x = 0; x < peaks.min.length; x++) {
            const y1 = mid - peaks.max[x] * amp;
            const y2 = mid - peaks.min[x] * amp;
            g.fillRect(x, y1, 1, Math.max(1, y2 - y1));
        }
    } else {
        g.strokeStyle = col.dim;
        g.beginPath();
        g.moveTo(0, mid);
        g.lineTo(W, mid);
        g.stroke();
    }

    const vline = (ms: number, color: string, width: number, dash: number[] = [], top = waveTop, bottom = waveTop + waveH) => {
        g.save();
        g.strokeStyle = color;
        g.lineWidth = width * dpr;
        g.setLineDash(dash.map((d) => d * dpr));
        g.beginPath();
        g.moveTo(xOf(ms) + 0.5, top);
        g.lineTo(xOf(ms) + 0.5, bottom);
        g.stroke();
        g.restore();
    };

    // Auto-detected window: short ticks top and bottom, so it doesn't hide the bundled lines.
    if (detected.value) {
        for (const ms of [detected.value.start, detected.value.end]) {
            vline(ms, col.auto, 2, [], waveTop, waveTop + waveH * 0.18);
            vline(ms, col.auto, 2, [], waveTop + waveH * 0.82, waveTop + waveH);
        }
    }

    // Bundled speech window.
    if (t) {
        vline(t.speechStart, col.speech, 2);
        vline(t.speechEnd, col.speech, 2);
        vline(t.fileDuration, col.text, 1, [2, 3]);
    }

    // Per-chunk trigger (dashed) and mouth peak (solid).
    for (const s of slices.value) {
        if (s.trigger === null) continue;
        vline(s.trigger, col.trigger, 1.5, [4, 3]);
        vline(s.trigger + PEAK_MS, col.peak, 1.5);
    }

    // Time axis: a tick every 100ms, labelled every 500.
    g.fillStyle = col.text;
    g.textAlign = 'center';
    for (let ms = 0; ms <= span; ms += 100) {
        const x = xOf(ms);
        const major = ms % 500 === 0;
        g.fillRect(x, H - axisBand, 1, major ? 5 * dpr : 3 * dpr);
        if (major) g.fillText(`${ms}`, Math.min(Math.max(x, 12 * dpr), W - 14 * dpr), H - axisBand / 2 + 2 * dpr);
    }

    if (playheadMs.value !== null) vline(playheadMs.value, col.head, 1.5, [], 0, H);
}

// ---------------------------------------------------------------------------
// Playback: letters fire off audio.currentTime, so they track the sound
// exactly, at any speed.
// ---------------------------------------------------------------------------

let audio: HTMLAudioElement | null = null;
let raf = 0;

function stop(): void {
    cancelAnimationFrame(raf);
    raf = 0;
    if (audio) {
        audio.pause();
        audio = null;
    }
    playheadMs.value = null;
    draw();
}

function play(fromMs: number): void {
    stop();
    const a = new Audio(url.value);
    audio = a;
    a.playbackRate = rate.value;
    a.preservesPitch = false;
    a.currentTime = fromMs / 1000;
    const pending = triggers.value.filter((tr) => tr.time >= fromMs);
    const tick = () => {
        if (audio !== a) return;
        const now = a.currentTime * 1000;
        while (pending.length && pending[0].time <= now) {
            const tr = pending.shift()!;
            const letter = wordRef.value?.getLetterInstance(tr.index);
            if (letter) void wordRef.value?.applyEffect(letter, tr.effect ?? 'speak');
        }
        playheadMs.value = now;
        draw();
        if (!a.ended && !a.paused) raf = requestAnimationFrame(tick);
        else if (a.ended) {
            playheadMs.value = null;
            draw();
        }
    };
    a.addEventListener('playing', () => {
        raf = requestAnimationFrame(tick);
    });
    a.play().catch((e) => {
        loadError.value = `Couldn't play: ${e}`;
    });
}

function onWaveClick(e: MouseEvent): void {
    const box = waveBox.value;
    if (!box) return;
    const r = box.getBoundingClientRect();
    play(((e.clientX - r.left) / r.width) * spanMs());
}

// ---------------------------------------------------------------------------
// Copy
// ---------------------------------------------------------------------------

function fmtDelta(ms: number): string {
    return `${ms >= 0 ? '+' : ''}${Math.round(ms)}ms`;
}
const driftClass = computed(() => {
    const d = detected.value;
    const t = timing.value;
    if (!d || !t) return '';
    const worst = Math.max(Math.abs(d.start - t.speechStart), Math.abs(d.end - t.speechEnd));
    return worst > 80 ? 'drift-bad' : worst > 40 ? 'drift-warn' : '';
});

function copyText(): void {
    const t = timing.value;
    const lines = [
        `word: ${props.word}  voice: ${voiceLabel.value}`,
        `url: ${url.value}`,
        t ? `bundled: file ${t.fileDuration}ms, speech ${t.speechStart}-${t.speechEnd}ms` : 'bundled: none',
        detected.value ? `auto (-20 dB): speech ${detected.value.start}-${detected.value.end}ms` : '',
        ...slices.value.map(
            (s) => `  ${s.label}: slice ${Math.round(s.start)}-${Math.round(s.end)}ms, trigger ${s.trigger ?? '-'}ms, peak ${s.trigger === null ? '-' : s.trigger + PEAK_MS}ms`,
        ),
    ].filter(Boolean);
    void navigator.clipboard.writeText(lines.join('\n'));
}

// ---------------------------------------------------------------------------

let ro: ResizeObserver | null = null;

onMounted(() => {
    ro = new ResizeObserver(() => resize());
    if (waveBox.value) ro.observe(waveBox.value);
    resize();
    void load().then(() => nextTick(() => play(0)));
});

watch(
    () => [props.word, playsIn.value],
    () => {
        stop();
        void load().then(() => nextTick(() => play(0)));
    },
);
watch(rate, (r) => {
    if (audio) audio.playbackRate = r;
});

onBeforeUnmount(() => {
    stop();
    ro?.disconnect();
    void audioCtx?.close();
});

defineExpose({ play, stop });
</script>

<style scoped>
.wti {
    --wti-bg: #fff;
    border: 1px solid #cfd8dc;
    border-radius: 8px;
    padding: 10px 12px;
    background: #fafcfd;
}

.wti-head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 8px 14px;
}

.wti-word {
    font-size: 1.3rem;
}

.wti-controls {
    margin-left: auto;
    display: flex;
    gap: 8px;
    align-items: center;
}

.wti-controls button,
.wti-controls select {
    border: 1px solid #b0bec5;
    border-radius: 6px;
    background: #fff;
    padding: 2px 10px;
    cursor: pointer;
    font: inherit;
}

.wti-letters {
    display: flex;
    justify-content: center;
    align-items: center;
    min-height: 160px;
    margin: 6px 0;
}

.wti-wave {
    position: relative;
    cursor: pointer;
    border-radius: 6px;
    overflow: hidden;
}

.wti-wave canvas {
    display: block;
}

.wti-error {
    position: absolute;
    inset: auto 8px 8px 8px;
    color: #c62828;
    font-size: 0.85rem;
}

.wti-legend {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 14px;
    margin-top: 6px;
}

.sw {
    display: inline-block;
    width: 14px;
    height: 3px;
    vertical-align: middle;
    margin-right: 4px;
}
.sw-speech { background: #2e7d32; }
.sw-auto { background: #8e24aa; }
.sw-trigger { background: repeating-linear-gradient(90deg, #ef6c00 0 4px, transparent 4px 7px); }
.sw-peak { background: #1565c0; }

.meta {
    color: #78909c;
    font-size: 0.85rem;
}

.drift-warn { color: #ef6c00; }
.drift-bad { color: #c62828; font-weight: 600; }
</style>
