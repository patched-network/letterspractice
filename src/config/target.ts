/**
 * Which product this build is: the website (`webapp`, the default) or the
 * installed Android app (`yarn build:app`; vite.config.ts sets VITE_TARGET).
 *
 * The app is the open build on the static course, bundled into the APK
 * (capacitor.config.ts). It must make no network requests, so anything that
 * talks to a server, links off-site or only makes sense on the web (sign-in,
 * email signup, marketing pages, analytics) is gated on `IS_APP`. It's a
 * build-time constant, so the web-only branches are dropped from the app's
 * bundle. Its index.html is checked separately
 * (scripts/vite-plugin-app-target.ts), and its CSP blocks whatever is left.
 */
export const IS_APP: boolean = import.meta.env.VITE_TARGET === "app";
