/**
 * Byte budgets for the landing page's first load, read from a production
 * build (`build:webapp`, which writes a brotli `.br` beside each file). Fails
 * (exit 1) if a file is over budget; prints every file with its headroom.
 *
 *   npx tsx scripts/perf/budgets.ts [--dist dist] [--csv history.csv] [--no-html]
 *
 * --no-html skips the landing HTML, for a plain `vite build` with no prerender
 * (the PR check, ci-letterspractice.yml, which so needs no browser).
 *
 * --csv appends tonight's sizes to a CSV (one row per UTC day: a rerun replaces
 * that day's row), written even when over budget. Under GitHub Actions the job
 * summary then gets tonight and the week before.
 *
 * Sizes are brotli, what a browser that accepts it is sent. Unlike timings,
 * they don't care how fast the machine is, so they can gate. Run nightly
 * (.github/workflows/nightly-landing.yml) and on every PR. When a change
 * shrinks a file for good, lower its budget here to keep the gain. Over
 * budget? First look for what the entry script shouldn't be importing; raise
 * a budget only on purpose, saying why in the commit.
 */
import { appendFileSync, existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { brotliCompressSync } from "node:zlib";

/**
 * Brotli bytes. Set 2026-11-04 (entry JS 418 KB, CSS 34 KB, HTML 10 KB) plus a few % headroom.
 * Entry script lowered 2026-11-06 with @vue-skuilder 0.2.36 (per-module builds) and the lazy
 * userDebugAPI: 178 KB measured. Entry script and stylesheet lowered 2026-12-27, with the
 * curriculum, userState and the sign-up form's components out of the entry: 165 KB and 28.2 KB.
 */
const BUDGETS = {
  "entry script": 168_000,
  "entry stylesheet": 30_000,
  "landing page HTML": 12_000,
};

const argv = process.argv.slice(2);
const at = argv.indexOf("--dist");
const dist = at >= 0 && argv[at + 1] ? argv[at + 1] : "dist";
const csvAt = argv.indexOf("--csv");
const csv = csvAt >= 0 ? argv[csvAt + 1] : undefined;
if (csvAt >= 0 && !csv) throw new Error("[budgets] --csv needs a path");

const shell = readFileSync(join(dist, "index.html"), "utf8");
const href = (pattern: RegExp, what: string) => {
  const found = pattern.exec(shell)?.[1];
  if (!found) throw new Error(`[budgets] no ${what} in ${dist}/index.html`);
  return join(dist, found);
};
// The entry is a modulepreload since scripts/vite-plugin-boot-after-paint.ts;
// a plain module script tag before that.
const files: Record<keyof typeof BUDGETS, string> = {
  "entry script": href(/(?:rel="modulepreload"[^>]*href|<script type="module"[^>]*src)="\/(assets\/index-[^"]+\.js)"/, "entry script"),
  "entry stylesheet": href(/<link rel="stylesheet"[^>]*href="\/(assets\/index-[^"]+\.css)"/, "entry stylesheet"),
  "landing page HTML": join(dist, "_prerendered/home.html"),
};

const brotliSize = (file: string) =>
  existsSync(`${file}.br`) ? statSync(`${file}.br`).size : brotliCompressSync(readFileSync(file)).length;

const kb = (n: number) => `${(n / 1000).toFixed(1)} KB`;
const noHtml = argv.includes("--no-html");
if (noHtml && csv) throw new Error("[budgets] --csv records every file; not with --no-html");
const names = (Object.keys(BUDGETS) as (keyof typeof BUDGETS)[]).filter((n) => !(noHtml && n === "landing page HTML"));
const sizes = {} as Record<keyof typeof BUDGETS, number>;
let over = false;
for (const name of names) {
  const size = (sizes[name] = brotliSize(files[name]));
  const budget = BUDGETS[name];
  if (size > budget) over = true;
  console.log(
    `[budgets] ${name}: ${kb(size)} of ${kb(budget)} (${size > budget ? "OVER by " + kb(size - budget) : kb(budget - size) + " to spare"})  ${files[name]}`,
  );
}

if (csv) {
  // Bytes, brotli; a column per budgeted file, then its budget (budgets move on purpose).
  const header = ["date", "commit", ...names.flatMap((n) => [n, `${n} budget`])].join(",");
  const today = new Date().toISOString().slice(0, 10);
  const commit = (process.env.GITHUB_SHA ?? "").slice(0, 7);
  const row = [today, commit, ...names.flatMap((n) => [sizes[n], BUDGETS[n]])].join(",");
  const old = existsSync(csv) ? readFileSync(csv, "utf8").split("\n").filter(Boolean) : [];
  if (old.length && old[0] !== header) throw new Error(`[budgets] ${csv} has other columns: ${old[0]}`);
  const rows = [...old.slice(1).filter((r) => !r.startsWith(`${today},`)), row];
  writeFileSync(csv, [header, ...rows].join("\n") + "\n");
  console.log(`[budgets] recorded ${today} in ${csv}`);

  const summary = process.env.GITHUB_STEP_SUMMARY;
  if (summary) {
    const week = rows.slice(-8).reverse().map((r) => r.split(","));
    const lines = [
      "### Landing byte budgets (brotli)",
      "",
      `| date | commit | ${names.join(" | ")} |`,
      `|---|---|${names.map(() => "---:").join("|")}|`,
      ...week.map(
        ([date, sha, ...v]) =>
          `| ${date} | ${sha} | ${names.map((_, i) => `${kb(+v[2 * i])}${+v[2 * i] > +v[2 * i + 1] ? " ⚠️" : ""}`).join(" | ")} |`,
      ),
      "",
      `Budgets: ${names.map((n) => `${n} ${kb(BUDGETS[n])}`).join(", ")}.`,
      "",
    ];
    appendFileSync(summary, lines.join("\n"));
  }
}
process.exit(over ? 1 : 0);
