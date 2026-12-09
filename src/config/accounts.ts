import ENV from "../ENVIRONMENT_VARS";

/**
 * Whether this build has accounts at all. Sign-up and sign-in need the CouchDB
 * data layer (a server); on the static course (a fresh clone, the Android app:
 * config/target.ts) every learner is a device-local guest for good.
 *
 * So the guest preview's "create an account to continue" cap
 * (StudyHubView's GUEST_SESSION_LIMIT) and the funnel prompts apply only when
 * this is true: without accounts there is nothing to sign up for, and the cap
 * would end study for good.
 */
export const HAS_ACCOUNTS: boolean = ENV.DATALAYER_TYPE === "couch";
