/**
 * Key-click sounds for the on-screen keyboard.
 *
 * A physical keyboard already clicks under the finger; a touchscreen gives
 * nothing back. These recorded clicks stand in for that, so they play for
 * on-screen presses only, never for physical keys.
 *
 * Sounds come from `button-sounds` (Josh Comeau, MIT): each sound file holds
 * several recordings of a press and of a release, and every click picks one at
 * random, so repeated taps don't sound mechanical. The library's default is a
 * third-party CDN; we serve the files ourselves from `public/ui-sounds/`
 * (licence beside them). Only the selected sound is fetched.
 *
 * Phoneme audio starts with no lead-in silence, so a click on the same event
 * would land on a consonant's opening burst (b/p, k/g). The keyboard therefore
 * skips the click on whichever event plays the phoneme (see
 * ProgressiveKeyboard's handleKeyPress / handleKeyRelease).
 */
import { reactive, watch } from "vue";
import { load, press, release, setPath } from "button-sounds";

/** Candidates shipped in public/ui-sounds/, shortest first. */
export const KEY_SOUNDS = [
    "halo-soft",
    "hi75-medium",
    "hi75-soft",
    "uhk-soft",
] as const;
export type KeySound = (typeof KEY_SOUNDS)[number];

export const keySoundSettings = reactive({
    /** null = off */
    sound: "halo-soft" as KeySound | null,
    /**
     * 0..1. The recordings are already ~16 dB under the voice audio
     * (loudest-50 ms RMS: clicks −26..−30 dBFS at 1.0, speech −10..−11), so
     * 0.7 (−3 dB) keeps them a background sound that's still audible on a
     * phone speaker.
     */
    volume: 0.7,
});

let pathSet = false;
function ensurePath() {
    if (pathSet) return;
    pathSet = true;
    setPath(`${import.meta.env.BASE_URL}ui-sounds/`);
}

function loadSelected(): void {
    if (!keySoundSettings.sound) return;
    ensurePath();
    load(keySoundSettings.sound);
}

/**
 * Fetch the selected sound ahead of the first tap, once the browser is idle:
 * the landing page mounts a keyboard, and its first load shouldn't wait on
 * Howler and a ~150 KB mp3. (A tap before then still clicks, just late.)
 */
export function preloadKeySound(): void {
    const idle =
        typeof requestIdleCallback === "function"
            ? (cb: () => void) => requestIdleCallback(cb, { timeout: 3000 })
            : (cb: () => void) => setTimeout(cb, 1500);
    idle(loadSelected);
}

watch(
    () => keySoundSettings.sound,
    () => loadSelected(),
);

export function keyClickPress(): void {
    const { sound, volume } = keySoundSettings;
    if (!sound) return;
    ensurePath();
    press(sound, { volume });
}

export function keyClickRelease(): void {
    const { sound, volume } = keySoundSettings;
    if (!sound) return;
    ensurePath();
    release(sound, { volume });
}
