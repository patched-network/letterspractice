import ENV from "../ENVIRONMENT_VARS";
import { IS_APP } from "./target";

/**
 * Whether this run has accounts at all. Sign-up and sign-in need the CouchDB
 * data layer (a server); on the static course (a fresh clone, the Android app
 * with course updates off: config/appSync.ts) every learner is a device-local
 * guest.
 */
export const HAS_ACCOUNTS: boolean = ENV.DATALAYER_TYPE === "couch";

/**
 * Accounts with the website's extras: the guest preview's "create an account
 * to continue" cap (StudyHubView's GUEST_SESSION_LIMIT), the sign-up prompts,
 * and anything emailed (those go through the website's own backend). Not in
 * the Android app, even with course updates on: there sign-in is optional and
 * a guest studies without limit.
 *
 * Without accounts there is nothing to sign up for, and the cap would end
 * study for good.
 */
export const HAS_WEB_ACCOUNTS: boolean = HAS_ACCOUNTS && !IS_APP;
