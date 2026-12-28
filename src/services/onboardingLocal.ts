/**
 * The one onboarding fact the router needs at boot, apart from the store
 * (stores/onboarding.ts), which would bring userState.ts and everything under
 * it into the entry script.
 */
export const ONBOARDING_STORAGE_KEY = "letterspractice-onboarding";

/**
 * This device has finished onboarding (localStorage only, so it's synchronous).
 * The Android app opens to /study once it has, /onboarding until then
 * (router/index.ts).
 */
export function onboardingCompletedLocally(): boolean {
  try {
    return JSON.parse(localStorage.getItem(ONBOARDING_STORAGE_KEY) ?? "null")?.completed === true;
  } catch {
    return false;
  }
}
