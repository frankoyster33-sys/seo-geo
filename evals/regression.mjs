#!/usr/bin/env node
// Regression test for scripts/analyze-seo-data.mjs. Run: node evals/regression.mjs
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fx = (p) => path.join(root, "evals/fixtures", p);
const out = execFileSync(process.execPath, [
  path.join(root, "scripts/analyze-seo-data.mjs"),
  "--gsc", fx("gsc"), "--semrush", fx("semrush"), "--prev-semrush", fx("semrush-prev"),
  "--domain", "example.com", "--urls", fx("urls.txt"), "--changes", fx("changes.md"),
  "--index", fx("index"), "--brand", "northvale", "--today", "2026-11-30", "--json",
], { encoding: "utf8" });
const r = JSON.parse(out), t = r.tables, sc = r.scorecard;

const checks = {
  "near page one: top row": t.nearPageOne[0].key === "custom poly bags",
  "brand queries excluded from opportunities": [...t.nearPageOne, ...t.lowCtrQueries].every((x) => !x.key.includes("northvale")),
  "decaying pages: top row": t.decayingPages[0].key.endsWith("/poly-bags/"),
  "competing URLs": JSON.stringify(t.competingUrls.map((x) => x.keyword).sort()) === JSON.stringify(["autobag bags", "poly bags wholesale"]),
  "content gaps: top row": t.contentGaps[0].keyword === "biodegradable mailer bags",
  "no-impression URLs": JSON.stringify(t.noImpressions.map((x) => x.url)) === JSON.stringify(["https://example.com/new-product/"]),
  "due re-checks": t.dueRechecks.length === 1,
  "property totals": r.totals.current.impressions === 15000 && r.totals.previous.clicks === 360,
  "brand split": sc.brandImpressions === 600,
  "index trend": sc.indexed === 280 && r.index.trend.peak.indexed === 350,
};
// Device-table fallback for property totals (export without a chart/dates CSV).
import fs from "node:fs";
import os from "node:os";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "seo-geo-dev-"));
fs.writeFileSync(path.join(tmp, "Queries.csv"), "Top queries,Clicks,Impressions,CTR,Position\nfoo,1,100,1%,5\n");
fs.writeFileSync(path.join(tmp, "Devices.csv"), "Device,Clicks,Impressions,CTR,Position\nDesktop,15,777,1.9%,32.37\nMobile,4,52,7.7%,13.94\n");
const dev = JSON.parse(execFileSync(process.execPath, [path.join(root, "scripts/analyze-seo-data.mjs"), "--gsc", tmp, "--json"], { encoding: "utf8" }));
fs.rmSync(tmp, { recursive: true, force: true });
checks["device-table totals fallback"] = dev.totals?.source === "devices" && dev.totals.current.impressions === 829 && dev.totals.current.clicks === 19;

let fail = 0;
for (const [k, v] of Object.entries(checks)) { console.log(`${v ? "PASS" : "FAIL"}  ${k}`); if (!v) fail++; }
console.log(fail ? `\n${fail} check(s) failed` : "\nAll checks passed");
process.exit(fail ? 1 : 0);
