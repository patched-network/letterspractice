import type { CapacitorConfig } from "@capacitor/cli";

/**
 * The Android app: the open build on the static course (`yarn build:app` →
 * dist-app/), bundled into the APK and served from the device. No server, no
 * accounts, nothing for sale: see src/config/target.ts. Built for F-Droid,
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
  server: {
    // https://localhost: a secure context (needed for IndexedDB/PouchDB
    // persistence and audio), same as the web.
    androidScheme: "https",
  },
};

export default config;
