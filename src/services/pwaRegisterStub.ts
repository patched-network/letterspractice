/**
 * Stands in for vite-plugin-pwa's `virtual:pwa-register` in the Android app
 * build, which has no service worker: the bundle is on the device and updates
 * come through the app store (vite.config.ts aliases it; services/pwa.ts never
 * calls it there, see initPwa).
 */
export function registerSW(): (reloadPage?: boolean) => Promise<void> {
  return async () => {};
}
