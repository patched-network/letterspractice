/**
 * The installed Android app's build (`BUILD_MODE=app`, `yarn build:app`): the
 * open build on the static course, bundled into the APK by Capacitor
 * (capacitor.config.ts). It makes no network requests unless the learner turns
 * on course updates (src/config/appSync.ts), and then only to the course
 * server; that is what keeps it free of F-Droid's anti-feature labels.
 *
 * This plugin enforces that on index.html:
 *  - removes every `<!-- web-only -->` … `<!-- /web-only -->` block (analytics,
 *    the old Play Store marker): the web build keeps them as they are;
 *  - replaces the Content-Security-Policy with appCsp(), which allows nothing
 *    but the app's own files and the course server (connect-src; the app's
 *    requests are native via CapacitorHttp, so this is a backstop). Anything
 *    that slips through the source-level
 *    gating (src/config/target.ts) is then blocked by the WebView rather than
 *    sent;
 *  - fails the build if a deployment overlay is present: the app is the open
 *    build, nothing for sale.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";

/**
 * The app's own origin (Capacitor serves the bundle at https://localhost), and
 * for connect-src the course server, if any (`https://host`).
 */
export function appCsp(courseServer?: string): string {
    return APP_CSP.replace("connect-src 'self'", courseServer ? `connect-src 'self' ${courseServer}` : "connect-src 'self'");
}

/** appCsp() without a course server. */
export const APP_CSP = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
    "connect-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    "img-src 'self' data: blob:",
    "media-src 'self' blob:",
    "frame-src 'none'",
].join("; ");

const WEB_ONLY = /[ \t]*<!-- web-only -->[\s\S]*?<!-- \/web-only -->[ \t]*\n?/g;

/** index.html as the app ships it. Throws if the markers or the CSP tag are missing. */
export function appIndexHtml(html: string, courseServer?: string): string {
    const blocks = html.match(WEB_ONLY)?.length ?? 0;
    if (!blocks) throw new Error("app-target: index.html has no <!-- web-only --> block (the analytics must be in one)");
    let out = html.replace(WEB_ONLY, "");
    if (/<!-- \/?web-only -->/.test(out)) throw new Error("app-target: unbalanced <!-- web-only --> markers in index.html");

    let found = false;
    out = out.replace(/(http-equiv="Content-Security-Policy"\s+content=")[^"]*(")/, (_m, open: string, close: string) => {
        found = true;
        return `${open}${appCsp(courseServer)}${close}`;
    });
    if (!found) throw new Error("app-target: no CSP meta tag in index.html");

    // Belt and braces: nothing off-device may remain in the page itself.
    const offDevice = out.match(/\b(src|href)="https?:\/\/[^"]*"/);
    if (offDevice) throw new Error(`app-target: index.html still loads ${offDevice[0]}`);
    return out;
}

/** `https://host` of the CouchDB the app syncs with, from the build env; undefined if unset. */
export function courseServerOrigin(env: Record<string, string | undefined>): string | undefined {
    const base = env.VITE_COUCH_BASE_URL || env.VITE_COUCHDB_SERVER;
    if (!base) return undefined;
    const protocol = env.VITE_COUCHDB_PROTOCOL === "http" ? "http" : "https";
    return new URL(`${protocol}://${base}`).origin;
}

export function appTarget(): Plugin {
    let courseServer: string | undefined;
    return {
        name: "app-target",
        configResolved(config) {
            courseServer = courseServerOrigin(config.env);
            if (existsSync(join(config.root, "src/deployment/overlay"))) {
                throw new Error("app-target: src/deployment/overlay/ is present; the app is the open build. Remove it, or build the webapp.");
            }
            if (config.env.VITE_DATA_LAYER !== "static") {
                throw new Error(`app-target: the app needs the static data layer, got VITE_DATA_LAYER=${config.env.VITE_DATA_LAYER ?? "(unset)"}`);
            }
        },
        transformIndexHtml: {
            // After deployment-csp and site-url-tags, so their additions are replaced too.
            order: "post",
            // The dev server only (ctx.server): let the app frame itself, for
            // /dbg/app-screens. Builds keep frame-src 'none'.
            handler: (html, ctx) => {
                const out = appIndexHtml(html, courseServer);
                return ctx.server ? out.replace("frame-src 'none'", "frame-src 'self'") : out;
            },
        },
    };
}
