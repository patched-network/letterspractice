import type { CapacitorConfig } from "@capacitor/cli";

/**
 * The Android app: the open build on the static course (`yarn build:app` →
 * dist-app/), bundled into the APK and served from the device. Course updates
 * and sign-in are opt-in (src/config/appSync.ts); nothing for sale: see
 * src/config/target.ts. Built for F-Droid,
 * which builds it from this repo (android/ is the Gradle project; `cap sync`
 * copies the web build in, and that copy is gitignored).
 */
const config: CapacitorConfig = {
  appId: "com.letterspractice.app",
  appName: "LettersPractice",
  webDir: "dist-app",
  android: {
    // Release builds don't let the WebView be inspected from a desktop.
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    // The app's fetch/XHR go through Android's HTTP stack, not the WebView's:
    // the course server needs no CORS for https://localhost, any self-hosted
    // server works, and android/.../network_security_config.xml applies.
    CapacitorHttp: { enabled: true },
    // The CouchDB session cookie lives in the native store. Page JS can't see
    // it (document.cookie is empty): ask the server (GET _session) instead.
    CapacitorCookies: { enabled: true },
  },
  server: {
    // https://localhost: a secure context (needed for IndexedDB/PouchDB
    // persistence and audio), same as the web.
    androidScheme: "https",
  },
};

export default config;
