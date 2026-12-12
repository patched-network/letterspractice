import { IS_APP } from "./target";

/**
 * The Android app's one network switch: course updates.
 *
 * Off (the default): the app runs on the static course bundled in the APK,
 * as a device-local guest, and sends nothing anywhere.
 *
 * On: from the next launch the app runs on the CouchDB data layer against the
 * course server (vite.config.ts's app defaults), like the website: the live
 * course, and optional sign-in for progress across devices. A learner's
 * answers move the course's card difficulty only when signed in (the server
 * refuses guests' card ELO writes).
 *
 * The data layer is fixed at boot (ENVIRONMENT_VARS.ts), so changing this
 * reloads the app. Both layers keep a guest's progress in the same local
 * database (the framework's accomodateGuest() + getLocalUserDB()), so it
 * carries across the switch.
 */
const KEY = "lp.app.courseUpdates";

/** Course updates are on (app only; always false on the web). */
export function appCourseUpdatesOn(): boolean {
  if (!IS_APP) return false;
  try {
    return localStorage.getItem(KEY) === "on";
  } catch {
    return false;
  }
}

/** Turn course updates on or off, then restart the app on the matching data layer. */
export function setAppCourseUpdates(on: boolean, returnTo = "/sync"): void {
  try {
    if (on) localStorage.setItem(KEY, "on");
    else localStorage.removeItem(KEY);
  } catch {
    // No storage: the reload simply comes back unchanged.
  }
  window.location.replace(returnTo);
}

/**
 * The course server's website, where accounts are created (the app has no
 * sign-up of its own: no website backend, see config/target.ts). Built from
 * the build env rather than ENVIRONMENT_VARS, which imports this file. A link
 * here leaves the app: Capacitor opens off-app URLs in the system browser.
 */
const SITE = `${import.meta.env.VITE_COUCHDB_PROTOCOL === "http" ? "http" : "https"}://${(import.meta.env.VITE_COUCH_BASE_URL ?? "").split("/")[0]}`;
export const APP_SIGNUP_URL = `${SITE}/signup`;
export const APP_RESET_URL = `${SITE}/request-reset`;
