// Store screenshots for the Android app's F-Droid listing (fastlane), at phone
// and 7" tablet sizes.
//
// Drives headless Chromium against the app's dev server (`yarn dev:app`, so
// the app's header and routes): exercises from /dbg/shot/<type> (one exercise
// with fixed content in the study screen, src/dbg/ScreenshotDbg.vue), lessons
// from their previews (/curriculum/lesson/<id>), and the printable sheet.
//
// Repeatable: Math.random is seeded and the page runs on Playwright's fake
// clock (timers, animation frames, Date), advanced by hand, so "N ms in" is
// the same frame every run. CSS transitions still run on real time; each shot
// waits a moment of real time before capture for them to finish.
//
// Usage:
//   yarn dev:app                                   # in another terminal
//   npx tsx scripts/store-screenshots.ts           # every shot, both sizes
//   npx tsx scripts/store-screenshots.ts ml wst    # just these shots
//   LP_SHOT_SERVER=http://localhost:5180 npx tsx scripts/store-screenshots.ts
//   LP_OUT_DIR=tmp/shots npx tsx scripts/store-screenshots.ts   # try without touching fastlane/
//
// Output: fastlane/metadata/android/en-US/images/{phoneScreenshots,sevenInchScreenshots}/
// <n>_<id>.png, n giving the listing's order. Commit them.

import { mkdir, readdir, unlink } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium, type Page } from "playwright";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SERVER = process.env.LP_SHOT_SERVER ?? "http://localhost:5173";
const OUT = process.env.LP_OUT_DIR
  ? path.resolve(process.env.LP_OUT_DIR)
  : path.join(ROOT, "fastlane/metadata/android/en-US/images");

/** A screenshot: the page, what to wait for, and how far into it (fake-clock ms) to capture. */
interface Shot {
  id: string;
  path: string;
  /** Present once the page has drawn what we want. */
  ready: string;
  /** Fake-clock time to run after `ready`, e.g. for an animation to reach a pose. */
  atMs: number;
  /**
   * Then, in order: press each key (Playwright key name, e.g. "Space",
   * "ArrowRight", "s") and run the fake clock `ms` after it. The app's
   * keyboard captures the physical keyboard, so this is the learner's input.
   */
  keys?: { key: string; ms: number }[];
}

// The listing's order. Edit freely: the ids are only file names.
const SHOTS: Shot[] = [
  // `left`: the session timer's seconds remaining, varied so the shots read as one session going by.
  // ml: the learner has typed the first letter (s) into the blanks.
  { id: "ml", path: "/dbg/shot/missing-letters?word=ship&blanks=0,1&shave=1&left=158", ready: ".keyboard-area", atMs: 4000,
    keys: [{ key: "s", ms: 1500 }] },
  // wst: one suspect selected (arrow key: the first enabled one), not yet answered.
  { id: "wst", path: "/dbg/shot/who-said-that?left=112", ready: ".keyboard-area", atMs: 3000,
    keys: [{ key: "ArrowRight", ms: 1500 }] },
  { id: "ws", path: "/dbg/shot/word-selection?left=64", ready: ".keyboard-area", atMs: 3000 },
  // Lesson 1 (hello-world) as a dialogue, two beats: step 0 "Do you know us?",
  // then step 2 "Our job is to make sounds." (Space advances; helloWorldSteps.ts).
  // Lessons are 3D (three.js); `canvas` is their stage.
  { id: "lesson-know-us", path: "/curriculum/lesson/hello-world", ready: "canvas", atMs: 6000 },
  { id: "lesson-make-sounds", path: "/curriculum/lesson/hello-world", ready: "canvas", atMs: 6000,
    keys: [{ key: "Space", ms: 5000 }, { key: "Space", ms: 6000 }] },
  { id: "fridge-sheet", path: "/fridge-sheet", ready: "svg", atMs: 1500 },
];

// CSS px and device pixel ratio: a 1080x1920 phone, a 1200x1920 7" tablet.
const SIZES = [
  { dir: "phoneScreenshots", width: 360, height: 640, scale: 3 },
  { dir: "sevenInchScreenshots", width: 600, height: 960, scale: 2 },
];

const FIXED_TIME = new Date("2026-12-01T10:00:00Z");
const STEP_MS = 100;
const READY_LIMIT_MS = 30_000;
const SETTLE_REAL_MS = 600;

// Before any page script: let the lessons run in 3D. Headless Chromium has only
// software WebGL (SwiftShader), which the app's check (services/letters3d.ts)
// turns down through failIfMajorPerformanceCaveat, falling back to the legacy
// SVG lessons. Drop that flag: fine for stills.
const ALLOW_SOFTWARE_WEBGL = `(() => {
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, attrs) {
    if (attrs && typeof attrs === "object" && "failIfMajorPerformanceCaveat" in attrs) {
      attrs = { ...attrs, failIfMajorPerformanceCaveat: false };
    }
    return get.call(this, type, attrs);
  };
})();`;

// Before any page script: a seeded Math.random (mulberry32).
const SEED_RANDOM = `(() => {
  let a = 0x5eed1e5;
  Math.random = () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})();`;

/** Runs the fake clock in steps until `selector` is visible. */
async function runUntil(page: Page, selector: string): Promise<void> {
  for (let t = 0; t < READY_LIMIT_MS; t += STEP_MS) {
    if (await page.locator(selector).first().isVisible().catch(() => false)) return;
    await page.clock.runFor(STEP_MS);
    await page.waitForTimeout(20); // real time, for network and module loads
  }
  throw new Error(`${page.url()}: no visible ${selector} after ${READY_LIMIT_MS} ms`);
}

async function main(): Promise<void> {
  const wanted = process.argv.slice(2);
  const unknown = wanted.filter((id) => !SHOTS.some((s) => s.id === id));
  if (unknown.length) throw new Error(`unknown shot(s): ${unknown.join(", ")}; known: ${SHOTS.map((s) => s.id).join(", ")}`);
  const shots = wanted.length ? SHOTS.filter((s) => wanted.includes(s.id)) : SHOTS;

  // SwiftShader WebGL: recent Chromium wants the opt-in.
  const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
  try {
    for (const size of SIZES) {
      const dir = path.join(OUT, size.dir);
      await mkdir(dir, { recursive: true });
      // A full run replaces the set, so a removed or reordered shot leaves no stale file.
      if (!wanted.length) for (const f of await readdir(dir)) if (f.endsWith(".png")) await unlink(path.join(dir, f));

      for (const shot of shots) {
        const n = SHOTS.indexOf(shot) + 1;
        const context = await browser.newContext({
          viewport: { width: size.width, height: size.height },
          deviceScaleFactor: size.scale,
          isMobile: true,
          hasTouch: true,
          reducedMotion: "no-preference",
        });
        const page = await context.newPage();
        await page.addInitScript(SEED_RANDOM);
        await page.addInitScript(ALLOW_SOFTWARE_WEBGL);
        await page.clock.install({ time: FIXED_TIME });
        await page.goto(`${SERVER}${shot.path}`, { waitUntil: "load" });
        await runUntil(page, shot.ready);
        await page.clock.runFor(shot.atMs);
        for (const { key, ms } of shot.keys ?? []) {
          await page.keyboard.press(key);
          await page.clock.runFor(ms);
        }
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(SETTLE_REAL_MS);
        const file = path.join(dir, `${n}_${shot.id}.png`);
        await page.screenshot({ path: file });
        console.log(`${size.dir}/${n}_${shot.id}.png`);
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
