import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { APP_CSP, appIndexHtml, courseServerOrigin } from "./vite-plugin-app-target";

const csp = (content: string) => `<meta http-equiv="Content-Security-Policy" content="${content}" />`;

describe("appIndexHtml", () => {
    it("drops web-only blocks and replaces the CSP", () => {
        const html = [
            "<head>",
            csp("default-src 'self'; connect-src 'self' https://x.example"),
            "</head><body>",
            "    <!-- web-only -->",
            '    <script async src="https://counter.example/count.js"></script>',
            "    <!-- /web-only -->",
            "</body>",
        ].join("\n");
        const out = appIndexHtml(html);
        expect(out).not.toContain("counter.example");
        expect(out).not.toContain("x.example");
        expect(out).toContain(`content="${APP_CSP}"`);
    });

    it("lets the app reach the course server, and nothing else", () => {
        const out = appIndexHtml(`${csp("x")}<!-- web-only --><!-- /web-only -->`, "https://course.example");
        expect(out).toContain("connect-src 'self' https://course.example;");
        expect(out).toContain("default-src 'self';");
    });

    it("refuses a page without web-only markers", () => {
        expect(() => appIndexHtml(csp("default-src 'self'"))).toThrow(/web-only/);
    });

    it("refuses unbalanced markers", () => {
        expect(() => appIndexHtml(`${csp("x")}<!-- web-only -->a<!-- /web-only --><!-- web-only -->`)).toThrow(/unbalanced/);
    });

    it("refuses an off-device script left outside the markers", () => {
        const html = `${csp("x")}<!-- web-only --><!-- /web-only --><script src="https://cdn.example/a.js"></script>`;
        expect(() => appIndexHtml(html)).toThrow(/still loads/);
    });

    it("accepts the real index.html, leaving no analytics", () => {
        const out = appIndexHtml(readFileSync(join(__dirname, "..", "index.html"), "utf8"));
        expect(out).not.toMatch(/goatcounter|zgo\.at|accounts\.google/);
        expect(out).not.toContain('"twa"'); // the Play Store marker script
    });
});

describe("courseServerOrigin", () => {
    it("is the CouchDB base URL's origin, https unless told otherwise", () => {
        expect(courseServerOrigin({ VITE_COUCH_BASE_URL: "letterspractice.com/couch/" })).toBe("https://letterspractice.com");
        expect(courseServerOrigin({ VITE_COUCH_BASE_URL: "10.0.0.2:5984/", VITE_COUCHDB_PROTOCOL: "http" })).toBe("http://10.0.0.2:5984");
        expect(courseServerOrigin({})).toBeUndefined();
    });
});
