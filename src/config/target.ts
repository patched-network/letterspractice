/**
 * Which product this build is: the website (`webapp`, the default) or the
 * installed Android app (`yarn build:app`; vite.config.ts sets VITE_TARGET).
 *
 * The app is the open build on the static course, bundled into the APK
 * (capacitor.config.ts). It makes no network requests unless the learner turns
 * on course updates (config/appSync.ts), and then only to the course server,
 * so anything that talks to another server, links off-site or only makes sense
 * on the web (email signup, marketing pages, analytics, the website's backend)
 * is gated on `IS_APP`. It's a
 * build-time constant, so the web-only branches are dropped from the app's
 * bundle. Its index.html is checked separately
 * (scripts/vite-plugin-app-target.ts), and its CSP blocks whatever is left.
 */
export const IS_APP: boolean = import.meta.env.VITE_TARGET === "app";
