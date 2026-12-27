# Practicing Vignettes

Post-session animated sequences where LetterPeople practice skills. Shown on the `SessionEndScreen` alongside the session summary — a pleasant "treat" for the child while the adult optionally reviews results.

## Purpose & Philosophy

Vignettes serve role #3 from the product vision: **Letters EXEMPLIFY skill acquisition.** Each vignette is a multi-session arc where an uppercase letter (mentor) teaches a lowercase letter (learner) a real-world skill, mirroring the child's own learning journey.

- **Usually uppercase teaches lowercase.** This models a caring mentor/student relationship — deliberate practice curated by a demonstrated expert. (Exception: floss vignette inverts this — lowercase `f` teaches uppercase `F`.)
- **Skill acquisition is visible.** The learner starts awkward, improves over sessions. Progress is gradual and non-linear — setbacks happen, recovery happens.
- **Purely visual.** No speech balloons, no text overlays, no narration. The animation speaks for itself.
- **Audio is per-vignette and optional.** Some skills may warrant sound (e.g., `p` for piano), but it is not a general requirement.

## Structure of a Vignette Session

Sessions (one per learner study session) will typically have two phases:

1. **Scripted intro** — A short narrative sequence: mentor demonstrates, learner reacts, brief teaching moment. Runs once, ~5-15 seconds.
2. **Idle practice loop** — The learner enters an open-ended loop, practicing skill components at and near their current frontier. The mentor independently practices or observes. This loop runs indefinitely until the user navigates away.

The idle loop is the main event. It's meant to be a pleasant, mildly interesting thing to watch — not riveting, not demanding attention. The child sees a letter practicing; the adult optionally skims the session report.

The skill pool for a given stage includes the frontier skill (highest weight) plus previously-learned skills for review/variety, with natural random variation.

## Shared Types

`types.ts` defines the vignette contract:

- `VignetteProps` — what every vignette component accepts: `stage` (0-based progression index) and `autoPlay`
- `VignetteInfo` — metadata exported by each vignette component: `name`, `maxStage`, `description`
- `VignetteMetadata` — `VignetteInfo` + the component reference, used by registries/debug views
- `VIGNETTE_FRAME` — the fixed logical authoring frame (800×450)

## Sizing: Fixed Frame + Contain-Fit Scale

Vignette scenes are authored against the fixed `VIGNETTE_FRAME` — all actor
placement, heights, and walk targets are in frame units, and the `Stage` is
created at exactly that size. The host component wraps the stage in a
`.stage-frame` div that is contain-fit scaled (`useContainScale.ts` — a
ResizeObserver computing `min(w/frameW, h/frameH)`, applied as a CSS
`transform: scale(...)`).

Consequences:

- **Design once, render anywhere.** A scene tuned in `/dbg/practicing` looks
  identical (just bigger/smaller) on every screen — no choreography ever
  reads the live container size, and window resizes never rebuild the scene.
- **Letterboxing, not cropping.** When the container's aspect differs from
  the frame's, the scene centers with empty margins; the host's background
  gradient fills them. Portrait-ish containers are width-bound and render
  the scene smaller.
- Do NOT read `clientWidth`/`clientHeight` in scene setup or choreography —
  use `VIGNETTE_FRAME` dimensions.

## Integration

`SessionEndScreen.vue` renders `PracticeVignette.vue` alongside the session summary. Its `stage` counts straight through all the vignettes in the order of `sequence.ts` (juggling's 30, then floss's 12), one new stage per day practised (`services/vignetteProgress.ts`). After the last, days alternate between the vignettes' final stages.

Juggling uses the SVG `Stage` from `src/letterpeople/scene/`; floss uses `Stage3D` (`src/letterpeople/three/`). New vignettes are 3D only, like lessons: a device that can't run 3D sees juggling's last stage instead.

## Debug

`src/dbg/practicing/PracticeVignettesDbg.vue` — stage picker + replay controls. Registered vignettes are listed in that component's `vignettes` array. Route: `/dbg/practicing`; the URL holds the selection (`?v=floss&stage=4&skip=1`). 3D vignettes get a set picker, a free camera and an intro skip.

## Existing Vignettes

### J Juggling (`JJugglingVignette.vue`, `juggling-sessions/`)

J teaches j to juggle across **30 stages** (terminal stage 30 loops forever; stage indexes clamp). Stage configs are **derived, not hand-authored**: `stages/skill-timeline.ts` is the single source of truth (milestone table + per-stage metadata), and `stages/derive.ts` computes pools/jitter/remediation from age-decay formulas. Every previously-learned skill stays in the idle pool with a small floor weight — callback play is structural.

Stage 1's intro uses **direct choreography** (`runSession1Intro` in the component); stages 2+ use segment templates (`stages/intro-templates.ts`) played by `runner.ts`. After the intro, `runIdleLoop()` (`idle-runner.ts`) takes over: attempt-based jitter smoothing, drop remediation, and J **guidance re-demos** (after 2 consecutive drops of a skill, J pauses, slowly re-demos it, j watches, retries).

In-app, the stage comes from the learner's vignette progress (`services/vignetteProgress.ts`: at most one new stage per calendar day, however many sessions), recorded by `advanceVignetteProgress()` in `services/userState`, passed `StudyPracticeView` → `SessionEndScreen` → vignette. See `juggling-sessions/TODO-session-progression.md` for the full design (30-stage skeleton, formulas, skill tree).

### F Flossing (`floss/`, 3D only)

Lowercase `f` (expert) teaches uppercase `F` (learner) the floss over 12 stages. **Inverts** the usual uppercase-teaches-lowercase pattern: f is the cool little sibling who already knows the move.

- `dance.ts`: the dance as numbers. Where the arms and hips are at any moment, and the ways to get it wrong (hips going with the arms, a hand that stays in front, uneven beats, a small swing). No three.js.
- `stages.ts`: what F can do each day. **Tune the learning curve here.**
- `script.ts`: each day's opening scene, then the practice loop. Written against the `FlossDancer` interface, so it's tested without 3D.
- `dancer3d.ts`: a 3D letter on legs that can floss, walk on, nod and jump. **Tune the look of movements here.**
- `FlossVignette3D.vue`: the host. Emits `unavailable` if 3D can't start.

`floss/DESIGN.md` is the original design; the code has moved on in places.

## Planned Vignettes

b - Baseball. Hitting: from t, small tosses-to-self, small tosses from parent (growing larger), progressions in terms of: adding 'step in' during swing, adding 'body turn' during swing
p - piano. side-by-side Ps at a shared keyboard?

## Adding a New Vignette

1. Create a 3D component implementing `VignetteProps`, in its own subdirectory. Split it as floss is: the moves as numbers, the stages as data, the scenes against an interface, and the 3D last.
2. Add its stages to `VIGNETTES` in `sequence.ts`, and the component to `PracticeVignette.vue`.
3. Register it in `PracticeVignettesDbg.vue`.
