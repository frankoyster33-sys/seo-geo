#!/usr/bin/env node
// seo-geo opportunity analyzer: GSC web-UI exports + SEMrush exports -> ranked opportunity tables.
// Inputs are read-only. ZIP archives use the system unzip utility and a temporary directory.

import fs from "node:fs";
import os from "node:os";
import { compareReview } from "./gsc-review.mjs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const USAGE = `seo-geo opportunity analyzer (read-only)

Usage:
  node analyze-seo-data.mjs [options]

Options:
  --gsc <dir|zip>        GSC Performance CSV folder or ZIP. Existing CSV inputs take precedence over a sibling ZIP
  --query-pages <file>   Read visible GSC query/page API response pages for --window (includes filtered snapshots)
  --window <from..to>    Current GSC window, inclusive PT dates in YYYY-MM-DD format
  --review-target <key>  Compare a single exact page URL, or "property" for a property/batch baseline
  --control-urls <file>  Comparable unchanged pages chosen for the two periods, one exact URL per line
  --semrush <dir>        SEMrush export folder (Organic Positions and/or Keyword Gap CSVs; type auto-detected)
  --prev-semrush <dir>   Older SEMrush Organic Positions export, to detect ranking-URL switches
  --domain <host>        Your domain (needed to read your column in a Keyword Gap export)
  --urls <file>          Important URLs: sitemap.xml or a text file with one URL per line
  --changes <file>       Site changes.md, to list re-checks that are due
  --brand <terms>        Comma-separated brand terms (e.g. "acme,acme packaging"); brand queries are reported apart and excluded from query opportunities
  --index <dir>          GSC Page indexing export folder (chart + critical/non-critical issue CSVs)
  --today <YYYY-MM-DD>   Date used for due re-checks (default: today)
  --min-impressions <n>  Minimum impressions for GSC rows (default: 20)
  --min-volume <n>       Minimum SEMrush search volume (default: 20)
  --min-prev-clicks <n>  Minimum previous-period clicks for the decline tables (default: 10)
  --top <n>              Rows per table (default: 15)
  --json                 Output JSON instead of Markdown
  --help
`;

// Rough fallback CTR by position, used only to rank opportunities, never reported as a forecast.
const DEFAULT_CTR = { 1: 0.28, 2: 0.15, 3: 0.1, 4: 0.07, 5: 0.05, 6: 0.04, 7: 0.03, 8: 0.025, 9: 0.02, 10: 0.018 };
const TARGET_POS = 3;

function localDate() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function parseArgs(argv) {
  const o = { minImpressions: 20, minVolume: 20, minPrevClicks: 10, top: 15, json: false, today: localDate() };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) throw new Error(`Missing value for ${a}`);
      return argv[++i];
    };
    if (a === "--help" || a === "-h") o.help = true;
    else if (a === "--json") o.json = true;
    else if (a === "--gsc") o.gsc = next();
    else if (a === "--query-pages") o.queryPages = next();
    else if (a === "--window") o.window = next();
    else if (a === "--review-target") o.reviewTarget = next();
    else if (a === "--control-urls") o.controlUrls = next();
    else if (a === "--semrush") o.semrush = next();
    else if (a === "--prev-semrush") o.prevSemrush = next();
    else if (a === "--domain") o.domain = next().trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
    else if (a === "--urls") o.urls = next();
    else if (a === "--changes") o.changes = next();
    else if (a === "--brand") o.brand = next().split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
    else if (a === "--index") o.index = next();
    else if (a === "--today") o.today = next();
    else if (a === "--min-impressions") o.minImpressions = Number(next());
    else if (a === "--min-volume") o.minVolume = Number(next());
    else if (a === "--min-prev-clicks") o.minPrevClicks = Number(next());
    else if (a === "--top") o.top = Number(next());
    else throw new Error(`Unknown option: ${a}`);
  }
  return o;
}

// ---------- CSV ----------
function parseCsv(text) {
  text = text.replace(/^\uFEFF/, "");
  const firstLine = text.split(/\r?\n/, 1)[0] || "";
  const counts = { ",": 0, ";": 0, "\t": 0 };
  let inQ = false;
  for (const ch of firstLine) {
    if (ch === '"') inQ = !inQ;
    else if (!inQ && ch in counts) counts[ch]++;
  }
  const d = Object.entries(counts).sort((x, y) => y[1] - x[1])[0][0];
  const rows = [];
  let row = [], field = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else q = false;
      } else field += c;
    } else if (c === '"') q = true;
    else if (c === d) { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((v) => v.trim() !== "")) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((v) => v.trim() !== "")) rows.push(row);
  if (!rows.length) return { header: [], rows: [] };
  const header = rows[0].map((h) => h.trim());
  return { header, rows: rows.slice(1) };
}

function num(v) {
  if (v === undefined || v === null) return NaN;
  let s = String(v).trim();
  if (s === "" || s === "-" || s.toLowerCase() === "n/a") return NaN;
  const pct = s.endsWith("%");
  s = s.replace(/%$/, "").replace(/,/g, "").replace(/\s/g, "");
  const n = Number(s);
  return pct ? n / 100 : n;
}

function readCsv(file) {
  return parseCsv(fs.readFileSync(file, "utf8"));
}

function listCsv(dir) {
  if (!dir || !fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith(".csv")).map((f) => path.join(dir, f));
}

// ---------- GSC ----------
function headerDates(header, dayFirst) {
  const months = ["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"];
  const monthNumber = name => months.indexOf(name.slice(0,3).toLowerCase()) + 1;
  header = header.replace(/\b([a-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})\b/gi, (s,m,d,y) => monthNumber(m) ? [y,monthNumber(m),d].join("-") : s)
    .replace(/\b(\d{1,2})\s+([a-z]{3,9})\s+(\d{4})\b/gi, (s,d,m,y) => monthNumber(m) ? [y,monthNumber(m),d].join("-") : s);
  const tokens = [...header.matchAll(/(\d{4})\s*(?:[-/.]|年)\s*(\d{1,2})\s*(?:[-/.]|月)\s*(\d{1,2})日?|(\d{1,2})[/. -](\d{1,2})[/. -](\d{4}|\d{2})(?!\d)/g)];
  if (!tokens.length) return [];
  return tokens.map(m => {
    const y = Number(m[1] || m[6]);
    const year = y < 100 ? y + 2000 : y;
    const month = Number(m[2] || (dayFirst ? m[5] : m[4]));
    const day = Number(m[3] || (dayFirst ? m[4] : m[5]));
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date.toISOString().slice(0, 10) : null;
  });
}

// Recognize either export locale when the calendar dates establish the same chronological order.
function compareHeaderOrder(headers, indexes) {
  const orders = new Set();
  for (const dayFirst of [false, true]) {
    const periods = indexes.map(i => headerDates(headers[i], dayFirst));
    if (!periods.every(p => p.length === 2 && p.every(Boolean) && p[0] <= p[1])) continue;
    const [a, b] = periods;
    if (a[0] <= b[0] && a[1] <= b[1] && a.join() !== b.join()) orders.add(1);
    if (b[0] <= a[0] && b[1] <= a[1] && a.join() !== b.join()) orders.add(0);
  }
  return orders.size === 1 ? [...orders][0] : null;
}
const isPrev = (h) => /(previous|prior|先前|之前|上一|上期|前一)/i.test(h);
function metricOf(h) {
  const s = h.toLowerCase();
  if (/\b(?:difference|change|delta)\b|差值|差异|变化[量率]|变动[量率]|[Δδ]/i.test(s)) return null;
  if (/ctr|点击率/.test(s)) return "ctr";
  if (/click|点击次数|点击/.test(s)) return "clicks";
  if (/impression|展示|展现|曝光/.test(s)) return "impressions";
  if (/position|排名|位置/.test(s)) return "position";
  return null;
}

function loadGscTable(file) {
  const { header, rows } = readCsv(file);
  const cols = { cur: {}, prev: {} };
  const byMetric = new Map();
  for (const [i, h] of header.entries()) {
    const metric = i && metricOf(h);
    if (!metric) continue;
    if (!byMetric.has(metric)) byMetric.set(metric, []);
    byMetric.get(metric).push(i);
  }
  for (const [metric, indexes] of byMetric) {
    if (indexes.length === 1) {
      const i = indexes[0];
      cols[isPrev(header[i]) ? "prev" : "cur"][metric] = i;
      continue;
    }
    let current = indexes.length === 2 ? compareHeaderOrder(header, indexes) : null;
    if (indexes.length === 2 && current === null) {
      const previous = indexes.map(i => isPrev(header[i]));
      if (previous[0] !== previous[1]) current = previous[0] ? 1 : 0;
    }
    if (current === null) {
      throw new Error(path.basename(file) + " 无法确定 " + metric + " 的新旧窗口，请给出明确日期区间或本期/上期标签。");
    }
    cols.cur[metric] = indexes[current];
    cols.prev[metric] = indexes[1 - current];
  }

  const compare = Object.keys(cols.prev).length > 0;
  const pick = (r, slot, m) => (cols[slot][m] === undefined ? NaN : num(r[cols[slot][m]]));
  const data = rows.map((r) => ({
    currentNotReturned: compare && cols.cur.clicks !== undefined && cols.cur.impressions !== undefined &&
      Object.values(cols.cur).every(i => typeof r[i] === "string" && r[i].trim() === ""),
    key: (r[0] || "").trim(),
    clicks: pick(r, "cur", "clicks"),
    impressions: pick(r, "cur", "impressions"),
    ctr: pick(r, "cur", "ctr"),
    position: pick(r, "cur", "position"),
    prev: compare
      ? { clicks: pick(r, "prev", "clicks"), impressions: pick(r, "prev", "impressions"), ctr: pick(r, "prev", "ctr"), position: pick(r, "prev", "position") }
      : null,
  })).filter((d) => d.key);
  for (const d of data) if (!Number.isFinite(d.ctr) && d.impressions > 0) d.ctr = d.clicks / d.impressions;
  const labels = {
    current: Object.fromEntries(Object.entries(cols.cur).map(([m, i]) => [m, header[i]])),
    previous: Object.fromEntries(Object.entries(cols.prev).map(([m, i]) => [m, header[i]])),
  };
  return { file: path.basename(file), compare, labels, data };
}

function findGscFile(dir, kind) {
  const files = listCsv(dir);
  const re = kind === "queries" ? /(quer|查询)/i : kind === "chart" ? /(chart|dates|图表|日期)/i : kind === "devices" ? /(device|设备)/i : /(page|网页|页面)/i;
  return files.find((f) => re.test(path.basename(f)));
}

function withGscInput(inputDir, analyzeDir) {
  if (!inputDir || !fs.existsSync(inputDir)) return analyzeDir(inputDir);
  let archive = inputDir;
  if (fs.statSync(inputDir).isDirectory()) {
    if (findGscFile(inputDir, "queries") || findGscFile(inputDir, "pages")) return analyzeDir(inputDir);
    const archives = fs.readdirSync(inputDir).filter(name => /\.zip$/i.test(name));
    if (!archives.length) return analyzeDir(inputDir);
    if (archives.length > 1) throw new Error("检测到多份 ZIP，请指定一个 ZIP 或已解压的 CSV 目录。");
    archive = path.join(inputDir, archives[0]);
  }
  // Stream CSV entries into our own files. No archive entry can choose its output path.
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "seo-geo-zip-"));
  try {
    const zip = path.resolve(archive);
    const entries = execFileSync("unzip", ["-Z1", zip], { encoding: "utf8" }).split(/\r?\n/);
    for (const entry of entries.filter(name => /\.csv$/i.test(name) && !name.startsWith("__MACOSX/"))) {
      if (/[[\]*?\\]/.test(entry)) throw new Error("压缩包内 CSV 路径含通配符，请先解压。");
      const fd = fs.openSync(path.join(tmp, path.basename(entry)), "wx");
      try { execFileSync("unzip", ["-p", zip, entry], { stdio: ["ignore", fd, "pipe"] }); }
      finally { fs.closeSync(fd); }
    }
    return analyzeDir(tmp);
  } catch (e) {
    if (e.code === "ENOENT" && e.path === "unzip") throw new Error("未找到 unzip。请先解压 CSV，然后通过 --gsc 指定目录。");
    throw e;
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

// Site CTR curve: median CTR per rounded position (1..10) from rows with enough impressions.
function ctrCurve(rows, minImpr, usePositiveReference = false) {
  const buckets = {};
  for (const r of rows) {
    if (!(r.impressions >= minImpr) || !Number.isFinite(r.position) || !Number.isFinite(r.ctr)) continue;
    const p = Math.round(r.position);
    if (p < 1 || p > 10) continue;
    (buckets[p] ||= []).push(r.ctr);
  }
  const curve = {}, source = {};
  for (let p = 1; p <= 10; p++) {
    const b = (buckets[p] || []).sort((a, c) => a - c);
    const median = (b[Math.floor((b.length - 1) / 2)] + b[Math.floor(b.length / 2)]) / 2;
    if (b.length >= 5 && (!usePositiveReference || median > 0)) {
      curve[p] = median;
      source[p] = `site(n=${b.length})`;
    } else {
      curve[p] = DEFAULT_CTR[p];
      source[p] = b.length >= 5 ? "default (site median=0)" : "default";
    }
  }
  return { curve, source };
}
const ctrAt = (curve, pos) => (pos <= 10 ? curve[Math.max(1, Math.round(pos))] : 0.01);

// ---------- SEMrush ----------
function classifySemrush(header) {
  const h = header.map((x) => x.toLowerCase());
  const has = (s) => h.some((x) => x === s || x.startsWith(s));
  if (has("keyword") && has("position") && h.some((x) => x === "url")) return "positions";
  if (has("keyword") && h.some((x) => /\.[a-z]{2,}$/.test(x) && !x.includes(" "))) return "gap";
  return "unknown";
}

function col(header, ...names) {
  const h = header.map((x) => x.toLowerCase().trim());
  for (const n of names) {
    const i = h.indexOf(n.toLowerCase());
    if (i >= 0) return i;
  }
  return -1;
}

function loadPositions(file) {
  const { header, rows } = readCsv(file);
  const k = col(header, "keyword"), p = col(header, "position"), pp = col(header, "previous position"),
    v = col(header, "search volume", "volume"), kd = col(header, "keyword difficulty", "kd", "kd%"), u = col(header, "url");
  return rows.map((r) => ({
    keyword: (r[k] || "").trim(),
    position: num(r[p]),
    prevPosition: pp >= 0 ? num(r[pp]) : NaN,
    volume: v >= 0 ? num(r[v]) : NaN,
    kd: kd >= 0 ? num(r[kd]) : NaN,
    url: (r[u] || "").trim(),
  })).filter((x) => x.keyword);
}

function loadGap(file, domain) {
  const { header, rows } = readCsv(file);
  const k = col(header, "keyword"), v = col(header, "search volume", "volume"), kd = col(header, "keyword difficulty", "kd", "kd%");
  const domCols = header.map((h, i) => [h.trim().toLowerCase().replace(/^www\./, ""), i]).filter(([h]) => /\.[a-z]{2,}$/.test(h) && !h.includes(" "));
  const exact = domCols.filter(([host]) => host === domain);
  if (exact.length !== 1) return { file: path.basename(file), domainFound: false, competitors: [], rows: [] };
  const [[, mineIndex]] = exact;
  const others = domCols.filter(([host]) =>
    host !== domain && !host.endsWith("." + domain) && !domain.endsWith("." + host));
  return {
    file: path.basename(file),
    domainFound: true,
    competitors: others.map(([h]) => h),
    rows: rows.map((r) => {
      const comp = others.map(([h, i]) => [h, num(r[i])]).filter(([, x]) => Number.isFinite(x) && x > 0);
      const best = comp.sort((a, b) => a[1] - b[1])[0];
      return {
        keyword: (r[k] || "").trim(),
        volume: v >= 0 ? num(r[v]) : NaN,
        kd: kd >= 0 ? num(r[kd]) : NaN,
        mine: num(r[mineIndex]),
        mineUnreported: typeof r[mineIndex] === "string" && /^(?:-|—|n\/a)?$/i.test(r[mineIndex].trim()),
        bestCompetitor: best ? best[0] : "",
        bestCompetitorPos: best ? best[1] : NaN,
      };
    }).filter((x) => x.keyword),
  };
}

function semrushSource(file) {
  const name = path.basename(file);
  const match = name.match(/(?:positions?|gap)[._ -]+([a-z]{2})(?=[._ -]|$)/i);
  const site = name.match(/^(.*?)\s*[-._ ](?:organic[._ -])?positions?/i)?.[1]?.toLowerCase();
  return { file: name, market: match ? match[1].toLowerCase() : null, site };
}

function keywordUrls(rows) {
  const byKeyword = new Map();
  for (const row of rows) {
    if (!row.url || !(row.position > 0)) continue;
    const key = row.keyword.toLowerCase();
    const entry = byKeyword.get(key) || { best: row, urls: new Map() };
    if (row.position < entry.best.position) entry.best = row;
    entry.urls.set(row.url, Math.min(entry.urls.get(row.url) ?? Infinity, row.position));
    byKeyword.set(key, entry);
  }
  return byKeyword;
}

function analyzeSemrush(o, res, queries, curve, isBrand) {
  const gscByQuery = new Map((queries?.data || []).map(row => [row.key.toLowerCase(), row]));
  const previous = [];
  for (const file of listCsv(o.prevSemrush)) {
    if (classifySemrush(readCsv(file).header) === "positions") previous.push({ ...semrushSource(file), rows: keywordUrls(loadPositions(file)) });
  }
  let recognized = false;
  for (const file of listCsv(o.semrush)) {
    const { header } = readCsv(file), kind = classifySemrush(header);
    const src = semrushSource(file);
    const provenance = { market: src.market, file: src.file };
    const input = res.inputs[src.file] = { semrush: kind, market: src.market };
    if (kind === "gap") {
      const gap = loadGap(file, o.domain);
      input.competitors = gap.competitors;
      if (!gap.domainFound) {
        input.error = o.domain ? "本站列未匹配或不唯一" : "未提供 --domain";
        res.notes.push("Keyword Gap " + src.file + "：" + input.error + "，已跳过此缺口表。");
        continue;
      }
      recognized = true;
      const candidates = gap.rows.filter(r => !isBrand(r.keyword) && r.bestCompetitorPos <= 10 &&
        (r.mineUnreported || r.mine === 0 || r.mine > 20) && r.volume >= o.minVolume)
        .sort((a,b) => b.volume-a.volume).slice(0,o.top);
      (res.tables.contentGaps ||= []).push(...candidates.map(r => ({ ...r, ...provenance })));
      continue;
    }
    if (kind !== "positions") {
      res.notes.push("SEMrush 无法识别导出类型：" + src.file);
      continue;
    }
    recognized = true;
    const byKeyword = keywordUrls(loadPositions(file));
    const opportunities = [...byKeyword.values()].map(e => e.best)
      .filter(r => !isBrand(r.keyword) && r.position >= 4 && r.position <= 20 && r.volume >= o.minVolume)
      .map(r => ({ ...r, ...provenance, potential: r.volume * Math.max(0, ctrAt(curve, TARGET_POS) - ctrAt(curve, r.position)),
        gsc: gscByQuery.get(r.keyword.toLowerCase()) || null }))
      .sort((a,b) => b.potential-a.potential).slice(0,o.top);
    (res.tables.semrushNearPageOne ||= []).push(...opportunities);
    const matching = previous.filter(p => p.file === src.file || (src.market && p.market === src.market && p.site === src.site));
    const prior = matching.find(p => p.file === src.file) || (matching.length === 1 ? matching[0] : null);
    if (!prior && matching.length > 1) res.notes.push(src.file + " 有多个可比上期文件，未推断 URL 切换。");
    const competing = [];
    for (const [key, entry] of byKeyword) {
      if (isBrand(key)) continue;
      const { best, urls } = entry;
      const item = { keyword: best.keyword, volume: best.volume, ...provenance };
      if (urls.size > 1) {
        competing.push({ ...item, urls: [...urls].map(([url,pos]) => url + " (#" + pos + ")"), reason: "同一导出中多个 URL，待核线索" });
      } else {
        const old = prior?.rows.get(key);
        if (old?.urls.size === 1 && normUrl(old.best.url) !== normUrl(best.url)) competing.push({ ...item, previousFile: prior.file,
          urls: [old.best.url + " (#" + old.best.position + ", 旧)", best.url + " (#" + best.position + ", 新)"], reason: "同市场排名 URL 切换，待核线索" });
      }
    }
    (res.tables.competingUrls ||= []).push(...competing.sort((a,b) => b.volume-a.volume).slice(0,o.top));
  }
  return recognized;
}

// ---------- URLs and changes ----------
function normUrl(u, { keepQuery = false } = {}) {
  try {
    const x = new URL(u.trim());
    const p = x.pathname.replace(/\/+$/, "") || "/";
    const key = (x.hostname.replace(/^www\./, "") + p).toLowerCase();
    return key + (keepQuery ? x.search : "");
  } catch { return u.trim().toLowerCase(); }
}

function loadUrls(file) {
  const t = fs.readFileSync(file, "utf8");
  const locs = [...t.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1]);
  if (locs.length) return locs;
  return t.split(/\r?\n/).map((s) => s.trim()).filter((s) => /^https?:\/\//.test(s));
}

function dueRechecks(file, today) {
  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/).filter((l) => l.trim().startsWith("|"));
  if (lines.length < 3) return [];
  const header = lines[0].split("|").slice(1, -1).map((s) => s.trim());
  const iDate = header.findIndex((h) => /复查日期|re-?check date/i.test(h));
  const iRes = header.findIndex((h) => /复查结果|re-?check result/i.test(h));
  const iUrl = header.findIndex((h) => /url/i.test(h));
  const iShip = header.findIndex((h) => /上线日期|ship/i.test(h));
  const iBaseline = header.findIndex(h => /基线|baseline/i.test(h));
  const iWhat = header.findIndex((h) => /改了什么|change/i.test(h));
  const out = [];
  for (const l of lines.slice(2)) {
    const c = l.split("|").slice(1, -1).map((s) => s.trim());
    const due = c[iDate] || "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(due) && due <= today && !(c[iRes] || "")) {
      const target = c[iUrl] || "", shipped = c[iShip] || "", baseline = c[iBaseline] || "";
      const singleUrl = /^https?:\/\/[^\s]+$/.test(target);
      const scope = /全站|属性级|property.level/i.test(baseline) ? "propertyBatch" : singleUrl ? "page" : "batch";
      out.push({ shipped, target, url: singleUrl ? target : null, scope, baseline, change: c[iWhat] || "", due });
    }
  }
  return out;
}

// ---------- totals, brand, index ----------
function totals(t) {
  const sum = (slot) => {
    const rows = t.data.map((r) => (slot === "cur" ? r : r.prev)).filter((r) => r && Number.isFinite(r.impressions));
    if (!rows.length) return null;
    const clicks = rows.reduce((a, r) => a + (r.clicks || 0), 0), impressions = rows.reduce((a, r) => a + r.impressions, 0);
    const wpos = rows.filter((r) => Number.isFinite(r.position) && r.impressions > 0);
    const position = wpos.length ? wpos.reduce((a, r) => a + r.position * r.impressions, 0) / wpos.reduce((a, r) => a + r.impressions, 0) : NaN;
    return { days: rows.length, clicks, impressions, ctr: impressions ? clicks / impressions : NaN, position };
  };
  return { current: sum("cur"), previous: t.compare ? sum("prev") : null };
}

function makeBrandTest(terms) {
  if (!terms || !terms.length) return () => false;
  const tests = terms.map(term => {
    if (/[^\x00-\x7f]/.test(term)) return q => q.includes(term);
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
    const token = new RegExp("(?<![a-z0-9_])" + escaped + "(?![a-z0-9_])", "i");
    return q => token.test(q);
  });
  return q => tests.some(test => test(q.toLowerCase()));
}

function loadIndex(dir) {
  const files = listCsv(dir);
  const out = { trend: null, reasons: [] };
  const chart = files.find((f) => /(chart|图表)/i.test(path.basename(f)));
  if (chart) {
    const { header, rows } = readCsv(chart);
    const iNot = header.findIndex((h) => /未编入索引|not indexed/i.test(h));
    const iIdx = header.findIndex((h, i) => i !== iNot && /已编入索引|^indexed/i.test(h.trim()));
    const pts = rows.map((r) => ({ date: r[0], indexed: num(r[iIdx]), notIndexed: num(r[iNot]) })).filter((x) => Number.isFinite(x.indexed));
    if (pts.length) {
      const first = pts[0], last = pts[pts.length - 1];
      const peak = pts.reduce((a, b) => (b.indexed > a.indexed ? b : a));
      out.trend = { first, last, peak, points: pts.length };
    }
  }
  for (const f of files.filter((f) => /(critical|issue|问题)/i.test(path.basename(f)))) {
    const { header, rows } = readCsv(f);
    const iPages = header.findIndex((h) => /pages|网页/i.test(h));
    const iVal = header.findIndex((h) => /validation|验证/i.test(h));
    const critical = !/non|非/i.test(path.basename(f));
    for (const r of rows) out.reasons.push({ reason: r[0], pages: num(r[iPages]), validation: iVal >= 0 ? r[iVal] : "", group: critical ? "未编入索引原因" : "其他提示" });
  }
  out.reasons.sort((a, b) => (b.pages || 0) - (a.pages || 0));
  return out;
}

function loadQueryPages(file, window, isBrand, domain, property) {
  if (!/^\d{4}-\d{2}-\d{2}\.\.\d{4}-\d{2}-\d{2}$/.test(window || "")) {
    throw new Error("--query-pages 需要 --window 起日..止日，明确当前 GSC 太平洋时间窗口。");
  }
  const input = JSON.parse(fs.readFileSync(file, "utf8"));
  let chunks = input;
  if (!Array.isArray(input) && input?.reports) {
    if (property && input.property !== property) throw new Error("联合明细与单维表所属的 GSC 属性不一致。");
    if (domain && input.property) {
      const host = input.property.startsWith("sc-domain:") ? input.property.slice(10) : new URL(input.property).hostname;
      if (host.replace(/^www\./, "") !== domain && !host.endsWith("." + domain)) throw new Error("联合明细的属性与指定站点不一致。");
    }
    const matches = Object.values(input.reports).filter(report => {
      const req = report[0]?.request;
      return req && req.dimensions?.length === 2 && ["query","page"].every(d => req.dimensions.includes(d)) &&
        req.startDate + ".." + req.endDate === window && !req.dimensionFilterGroups?.length;
    });
    if (matches.length !== 1) throw new Error("快照中没有唯一匹配该窗口的未筛选联合明细。");
    chunks = matches[0];
  }
  if (!Array.isArray(chunks) || !chunks.length) throw new Error("联合明细应为带 request 和 response 的 API 分页记录。");
  const scope = property || input.property;
  const prefix = scope && !scope.startsWith("sc-domain:") ? new URL(scope).href : null;
  const host = scope?.startsWith("sc-domain:") ? scope.slice(10) : domain;
  const byQuery = new Map(), pageSums = new Map(), visibleImpressions = new Map();
  let filtered = false, count = 0;
  let signature, offset = 0;
  for (const { request, response } of chunks) {
    if (!request || !response || request.startDate + ".." + request.endDate !== window) throw new Error("查询×页面与指定窗口不一致。");
    const dims = request.dimensions || [];
    const q = dims.indexOf("query"), p = dims.indexOf("page");
    if (dims.length !== 2 || q < 0 || p < 0 || (request.type || "web") !== "web" || (request.dataState || "final") !== "final") {
      throw new Error("联合明细需要相同 web、final、query × page 口径。");
    }
    const filterSignature = JSON.stringify([dims, request.dimensionFilterGroups || [], request.aggregationType || "auto"]);
    if ((signature !== undefined && signature !== filterSignature) || (request.startRow || 0) !== offset) throw new Error("联合明细分页筛选条件或偏移不一致。");
    signature = filterSignature;
    filtered ||= (request.dimensionFilterGroups || []).some(group => group.filters?.length || group.filterLists?.length);
    if (!Array.isArray(response.rows ?? [])) throw new Error("联合明细响应格式错误。");
    for (const row of response.rows || []) {
      const query = row.keys?.[q], url = row.keys?.[p];
      if (!query || !url || !Number.isFinite(row.impressions) || !Number.isFinite(row.clicks)) throw new Error("联合明细缺少查询、URL 或计数。");
      const page = new URL(url);
      if ((prefix && !page.href.startsWith(prefix)) || (host && page.hostname !== host && !page.hostname.endsWith("." + host))) {
        throw new Error("联合明细包含指定 GSC 属性或站点范围外的 URL。");
      }
      const key = query.toLowerCase();
      if (!byQuery.has(key)) byQuery.set(key, new Map());
      const pages = byQuery.get(key);
      if (pages.has(url)) throw new Error("重复的查询 × 页面行，请核对分页。");
      pages.set(url, { url, clicks: row.clicks, impressions: row.impressions, position: row.position });
      visibleImpressions.set(url, (visibleImpressions.get(url) || 0) + row.impressions);
      if (!isBrand(query) && row.impressions > 0 && Number.isFinite(row.position)) {
        const s = pageSums.get(url) || { key: url, clicks: 0, impressions: 0, weightedPosition: 0 };
        s.clicks += row.clicks; s.impressions += row.impressions; s.weightedPosition += row.position * row.impressions;
        pageSums.set(url, s);
      }
      count++;
    }
    offset += (response.rows || []).length;
  }
  const nonBrandPages = [...pageSums.values()].map(s => ({ key: s.key, clicks: s.clicks, impressions: s.impressions,
    ctr: s.clicks / s.impressions, position: s.weightedPosition / s.impressions }));
  return { byQuery, nonBrandPages, visibleImpressions, filtered, count };
}

function pageEvidence(query, evidence) {
  const pages = [...(evidence?.byQuery.get(query.toLowerCase())?.values() || [])]
    .sort((a, b) => b.impressions - a.impressions || b.clicks - a.clicks || a.url.localeCompare(b.url));
  const pageStatus = pages.length > 1 ? "同词多页，待核线索" : pages.length === 1 ? "已观察到承接页" : "待定位";
  return { pages, pageStatus };
}

// Home URLs with only tracking parameters represent the same entrance.
function interiorPage(row) {
  try {
    const url = new URL(row.key);
    return url.pathname !== "/" || [...url.searchParams.keys()].some(k => !/^(utm_.*|gclid|fbclid|msclkid)$/i.test(k));
  } catch { return false; }
}

const AGGREGATE_CTR = "页级聚合（含匿名查询，未按词剥离品牌）";

// ---------- analysis ----------
function analyze(o) {
  const res = { inputs: {}, notes: [], tables: {} };
  const minI = o.minImpressions;

  let queries = null, pages = null, property, periods;
  if (o.gsc && fs.existsSync(path.join(o.gsc, "metadata.json"))) {
    const metadata = JSON.parse(fs.readFileSync(path.join(o.gsc, "metadata.json"), "utf8"));
    periods = metadata.periods;
    const period = periods?.current;
    if (period && o.window && period.start + ".." + period.end !== o.window) throw new Error("采集快照与指定窗口不一致。");
    property = metadata.property;
  }
  if (o.gsc) {
    const qf = findGscFile(o.gsc, "queries"), pf = findGscFile(o.gsc, "pages");
    if (qf) queries = loadGscTable(qf);
    if (pf) pages = loadGscTable(pf);
    if (!qf && !pf) res.notes.push(`GSC: ${o.gsc} 中未找到 Queries/Pages CSV。`);
    for (const t of [queries, pages].filter(Boolean)) {
      res.inputs[t.file] = { rows: t.data.length, compare: t.compare, columns: t.labels };
      if (!periods && t.data.length >= 1000) res.notes.push(`${t.file} 有 ${t.data.length} 行，可能触及 GSC 网页导出 1000 行上限；长尾不完整。`);
    }
  }

  if (o.window) {
    for (const t of [queries,pages].filter(Boolean)) {
      for (const label of Object.values(t.labels.current)) {
        const candidates = [false,true].map(format => headerDates(label,format)).filter(days => days.length === 2 && days.every(Boolean));
        if (candidates.length && !candidates.some(days => days.join("..") === o.window)) throw new Error("CSV 表头与指定当前窗口不一致。");
      }
    }
  }
  const isBrand = makeBrandTest(o.brand);
  if (queries) for (const r of queries.data) r.brand = isBrand(r.key);
  if (o.gsc) {
    const cf = findGscFile(o.gsc, "chart");
    if (cf) {
      const c = loadGscTable(cf);
      if (o.window) {
        const [start, end] = o.window.split("..");
        if (c.data.some(row => /^\d{4}-\d{2}-\d{2}$/.test(row.key) && (row.key < start || row.key > end))) {
          throw new Error("属性日表与指定当前窗口不一致。");
        }
      }
      res.totals = totals(c);
      for (const slot of ["current", "previous"]) {
        const range = periods?.[slot], total = res.totals[slot];
        if (!range || !total) continue;
        const span = 1 + (Date.parse(range.end) - Date.parse(range.start)) / 86400000;
        if (!Number.isInteger(span) || span < total.days) throw Error("采集窗口长度与属性日表不符。");
        total.reportedDays = total.days;
        total.days = span;
        if (total.reportedDays !== span) res.notes.push(range.start + ".." + range.end + " 窗口 " + span + " 天，属性日表实际返回 " + total.reportedDays + " 天。");
      }
      res.inputs[c.file] = { rows: c.data.length, compare: c.compare, role: "property totals" };
    }
    else {
      const df = findGscFile(o.gsc, "devices");
      if (df) {
        const d = loadGscTable(df); res.totals = totals(d); res.totals.source = "devices";
        if (res.totals.current) res.totals.current.days = null;
        if (res.totals.previous) res.totals.previous.days = null;
        res.inputs[d.file] = { rows: d.data.length, compare: d.compare, role: "property totals (sum of devices)" };
        res.notes.push("属性总计取自设备表各行之和（无图表/日期 CSV）；天数未知，以导出筛选条件为准。");
      } else res.notes.push("未找到 GSC 图表/日期或设备 CSV，无法给出属性总计；记分卡只用查询/页面表。");
    }
  }
  const base = queries || pages;
  const nonBrandQueries = (queries?.data || []).filter(r => !r.brand);
  const evidence = o.queryPages ? loadQueryPages(o.queryPages, o.window, isBrand, o.domain, property) : null;
  if (evidence) {
    res.inputs[path.basename(o.queryPages)] = { role: "visible query × page", window: o.window, rows: evidence.count, filtered: evidence.filtered };
    res.notes.push("查询×页面仅覆盖接口返回的可见行；同词多页仅为待核线索。");
    res.tables.queryPageLeads = [...evidence.byQuery.keys()].filter(q => evidence.byQuery.get(q).size > 1)
      .map(query => ({ query, ...pageEvidence(query, evidence) }));
  }
  const interior = (pages?.data || []).filter(interiorPage);
  const sitewidePairs = evidence && !evidence.filtered;
  const pageRows = sitewidePairs ? evidence.nonBrandPages : interior;
  const basis = sitewidePairs ? (o.brand?.length ? "可见非品牌查询 × 页面" : "可见查询 × 页面（未配置品牌词）") : AGGREGATE_CTR;
  if (pages && !sitewidePairs) res.notes.push(basis + "。省略首页；局部联合明细仅用于定位承接页。");
  const { curve, source } = ctrCurve(nonBrandQueries, minI);
  const aggregateCurve = ctrCurve(interior, minI, true);
  const pageCurve = sitewidePairs ? ctrCurve(pageRows, minI) : aggregateCurve;
  res.pageCtrBasis = basis;
  const describeCurve = (values, sources) => Object.fromEntries(Object.entries(values).map(([p, ctr]) => [p, { ctr: +ctr.toFixed(4), source: sources[p] }]));
  res.ctrCurve = describeCurve(curve, source);
  res.pageCtrCurve = describeCurve(pageCurve.curve, pageCurve.source);

  // Near page one (GSC queries)
  if (queries) {
    res.tables.nearPageOne = queries.data
      .filter((r) => !r.brand && r.position >= 4 && r.position <= 20 && r.impressions >= minI)
      .map((r) => ({ ...r, ...pageEvidence(r.key, evidence), potential: r.impressions * Math.max(0, ctrAt(curve, TARGET_POS) - r.ctr) }))
      .sort((a, b) => b.potential - a.potential).slice(0, o.top);
  }

  // Low CTR (queries and pages, position <= 10)
  const lowCtr = (rows, expectedCurve) => rows
    .filter((r) => r.position > 0 && r.position <= 10 && r.impressions >= minI && Number.isFinite(r.ctr))
    .map((r) => ({ ...r, expected: ctrAt(expectedCurve, r.position) }))
    .filter((r) => r.ctr < 0.5 * r.expected)
    .map((r) => ({ ...r, gap: r.impressions * (r.expected - r.ctr) }))
    .sort((a, b) => b.gap - a.gap);
  if (queries) res.tables.lowCtrQueries = lowCtr(nonBrandQueries, curve).slice(0,o.top).map(r => ({ ...r, ...pageEvidence(r.key, evidence) }));
  if (pages) res.tables.lowCtrPages = lowCtr(pageRows, pageCurve.curve).slice(0,o.top).map(row => ({ ...row, basis }));
  if (pages && sitewidePairs) {
    res.tables.lowCtrPageCoverage = lowCtr(interior, aggregateCurve.curve).flatMap(row => {
      const visibleImpressions = evidence.visibleImpressions.get(row.key) || 0;
      const unexplainedImpressions = row.impressions - visibleImpressions;
      if (unexplainedImpressions < minI || unexplainedImpressions < row.impressions / 2) return [];
      return [{ ...row, visibleImpressions, unexplainedImpressions, basis: AGGREGATE_CTR }];
    }).slice(0,o.top);
    res.notes.push("内页汇总与可见联合行的差额可能来自匿名、接口截断或聚合差异；仅作待核线索。");
  }
  if (evidence && !evidence.filtered && o.brand?.length) res.notes.push("页级 CTR 仅按联合明细中可见的非品牌查询聚合；查询与页面曲线分开拟合，样本不足使用默认排序参考。");

  // Decaying (compare mode)
  for (const [name, t] of [["decayingPages", pages], ["decayingQueries", queries]]) {
    if (!t) continue;
    if (!t.compare) { res.notes.push(`${t.file} 不是对比模式导出，无法判断下降。`); continue; }
    const declines = t.data
      .map(r => r.currentNotReturned && Number.isFinite(r.prev?.clicks) && Number.isFinite(r.prev?.impressions)
        ? { ...r, clicks: 0, impressions: 0 } : r)
      .filter((r) => r.prev && r.prev.clicks > 0 && r.prev.clicks >= o.minPrevClicks && r.clicks <= r.prev.clicks * 0.7)
      .map((r) => ({ ...r, lost: r.prev.clicks - r.clicks }))
      .sort((a, b) => b.lost - a.lost);
    res.tables[name] = declines.filter(r => !r.brand).slice(0, o.top);
    if (name === "decayingQueries" && o.brand?.length) res.tables.decayingBrandQueries = declines.filter(r => r.brand).slice(0, o.top);
  }

  const hasSemrush = analyzeSemrush(o, res, queries, curve, isBrand);

  // Important URL impressions from the matching GSC page rows.
  if (o.urls) {
    const list = loadUrls(o.urls);
    if (!pages) res.notes.push("提供了 --urls 但缺少 GSC Pages.csv，无法核对展现。");
    else {
      const gscUrlOptions = { keepQuery: true };
      const seen = new Map(pages.data.map((row) => [normUrl(row.key, gscUrlOptions), row]));
      const trackedPages = list.map((url) => {
        const row = seen.get(normUrl(url, gscUrlOptions));
        const impressions = row && Number.isFinite(row.impressions) ? row.impressions : null;
        if (impressions >= 5) return { url, impressions, inExport: true };
        const status = !row || row.currentNotReturned ? "notReturned" : impressions === 0 ? "zero" : impressions > 0 ? "low" : "unknown";
        return { url, impressions, inExport: !!row && !row.currentNotReturned, status };
      });
      const lowImpressionThreshold = 5;
      res.tables.pageImpressions = trackedPages
        .filter((page) => page.impressions >= lowImpressionThreshold)
        .slice(0, o.top);
      res.tables.noImpressions = trackedPages
        .filter((page) => !page.inExport || page.impressions < lowImpressionThreshold)
        .slice(0, Math.max(o.top, 30));
      res.inputs[path.basename(o.urls)] = { urls: list.length };
      if (!periods && pages.data.length >= 1000) res.notes.push("Pages.csv 可能被 1000 行截断：“导出中没有”不等于零展现，需在 GSC 中按 URL 复核。");
    }
  }

  if (o.index) res.index = loadIndex(o.index);

  // Scorecard (current period). Query-table figures exclude anonymized queries.
  const sc = { date: o.today };
  if (res.totals?.current) Object.assign(sc, { totalImpressions: res.totals.current.impressions, totalClicks: res.totals.current.clicks, days: res.totals.current.days });
  if (queries) {
    const nb = queries.data.filter((r) => !r.brand), br = queries.data.filter((r) => r.brand);
    const s = (a, k) => a.reduce((x, r) => x + (Number.isFinite(r[k]) ? r[k] : 0), 0);
    Object.assign(sc, {
      nonBrandImpressions: s(nb, "impressions"), nonBrandClicks: s(nb, "clicks"),
      brandImpressions: s(br, "impressions"), brandClicks: s(br, "clicks"),
      queriesTop3: nb.filter((r) => r.impressions > 0 && r.position <= 3).length,
      queriesTop10: nb.filter((r) => r.impressions > 0 && r.position <= 10).length,
      queriesTop20: nb.filter((r) => r.impressions > 0 && r.position <= 20).length,
      brandTermsUsed: (o.brand || []).join(",") || "未提供",
    });
  }
  if (pages) sc.pagesWithImpressions = pages.data.filter((r) => r.impressions > 0).length;
  if (res.index?.trend) Object.assign(sc, { indexed: res.index.trend.last.indexed, notIndexed: res.index.trend.last.notIndexed, indexDate: res.index.trend.last.date });
  res.scorecard = sc;

  if (res.totals?.previous) res.propertyReview = compareReview("property", res.totals, null, []);
  if (o.reviewTarget) {
    const controls = o.controlUrls ? loadUrls(o.controlUrls) : [];
    res.review = o.reviewTarget === "property" && !controls.length && res.propertyReview
      ? res.propertyReview : compareReview(o.reviewTarget, res.totals, pages, controls);
  }
  if (o.changes && fs.existsSync(o.changes)) res.tables.dueRechecks = dueRechecks(o.changes, o.today);
  if (!base && !hasSemrush && !res.index && !o.changes) res.notes.push("没有可分析的数据。");
  return res;
}

// ---------- output ----------
const f0 = (n) => (Number.isFinite(n) ? Math.round(n).toLocaleString("en-US") : "—");
const f1 = (n) => (Number.isFinite(n) ? n.toFixed(1) : "—");
const pc = (n) => (Number.isFinite(n) ? (n * 100).toFixed(1) + "%" : "—");
const esc = (s) => String(s ?? "").replace(/\|/g, "\\|");

function table(head, rows) {
  if (!rows || !rows.length) return "_无符合条件的行。_\n";
  return [`| ${head.join(" | ")} |`, `|${head.map(() => "---").join("|")}|`, ...rows.map((r) => `| ${r.map(esc).join(" | ")} |`)].join("\n") + "\n";
}

function reviewTable(r) {
  const rows = [["点击", r.clicks], ["展现", r.impressions]].map(([label, m]) =>
    [label, f0(m.previous), f0(m.current), f0(m.change), pc(m.relativeChange), pc(m.relativeToControl)]);
  rows.push(["CTR", pc(r.ctrPrevious), pc(r.ctrCurrent), Number.isFinite(r.ctrPoints) ? r.ctrPoints.toFixed(2) + " 个百分点" : "—", "—", "—"]);
  rows.push(["平均排名", f1(r.positionPrevious), f1(r.positionCurrent), f1(r.positionChange), "—", "—"]);
  return table(["指标", "上期", "本期", "绝对差", "相对前期", "相对对照组的变化"], rows);
}

const exportLabel = row => row.market ? row.market.toUpperCase() + " · " + row.file : row.file;

function toMarkdown(r, o) {
  const out = [];
  out.push(`# 机会分析 · ${o.today}`, "");
  out.push("> 潜在点击/缺口点击是用于排序的粗略估算（按 CTR 曲线推算），不是流量预测。所有建议须结合页面实际内容判断。", "");
  out.push("## 输入", "```json", JSON.stringify(r.inputs, null, 2), "```", "");
  if (r.notes.length) out.push("## 注意", ...r.notes.map((n) => `- ${n}`), "");
  const t = r.tables, sc = r.scorecard || {};
  out.push("## 曝光记分卡（本期）", table(["指标", "数值"], [
    ["属性总展现 / 总点击", r.totals?.current ? `${f0(r.totals.current.impressions)} / ${f0(r.totals.current.clicks)}（${r.totals.current.days ? r.totals.current.days + " 天" : "设备表合计"}）` : "—"],
    ["非品牌查询展现 / 点击", sc.nonBrandImpressions !== undefined ? `${f0(sc.nonBrandImpressions)} / ${f0(sc.nonBrandClicks)}` : "—"],
    ["品牌查询展现 / 点击", sc.brandImpressions !== undefined ? `${f0(sc.brandImpressions)} / ${f0(sc.brandClicks)}（品牌词：${sc.brandTermsUsed}）` : "—"],
    ["非品牌查询数：前 3 / 前 10 / 前 20", sc.queriesTop10 !== undefined ? `${sc.queriesTop3} / ${sc.queriesTop10} / ${sc.queriesTop20}` : "—"],
    ["有展现的页面数", sc.pagesWithImpressions !== undefined ? f0(sc.pagesWithImpressions) : "—"],
    ["已编入索引 / 未编入索引", sc.indexed !== undefined ? `${f0(sc.indexed)} / ${f0(sc.notIndexed)}（${sc.indexDate}）` : "—"],
  ]));
  out.push("记分卡追加行（写入 `scorecard.md`）：", "", "`| " + [sc.date, r.totals?.current?.days ? r.totals.current.days + "天" : "见导出筛选", f0(sc.totalImpressions), f0(sc.totalClicks), f0(sc.nonBrandImpressions), f0(sc.nonBrandClicks), sc.queriesTop10 ?? "—", sc.queriesTop20 ?? "—", sc.pagesWithImpressions ?? "—", sc.indexed !== undefined ? f0(sc.indexed) : "—", sc.notIndexed !== undefined ? f0(sc.notIndexed) : "—"].join(" | ") + " |`", "");
  if (r.propertyReview && r.review?.scope !== "property") {
    out.push("## 属性总计：本期 vs 上期", reviewTable(r.propertyReview), ...r.propertyReview.notes, "");
  }
  if (r.review) {
    out.push("## 复查观察 · " + r.review.target, reviewTable(r.review),
      "对照页：" + (r.review.controlUrls.join("、") || "未提供"), ...r.review.notes, r.review.conclusion, "");
  }

  if (r.index) {
    const tr = r.index.trend;
    if (tr) out.push("## 索引健康", table(["时点", "日期", "已编入索引", "未编入索引"], [["最早", tr.first.date, f0(tr.first.indexed), f0(tr.first.notIndexed)], ["峰值", tr.peak.date, f0(tr.peak.indexed), f0(tr.peak.notIndexed)], ["最新", tr.last.date, f0(tr.last.indexed), f0(tr.last.notIndexed)]]));
    if (r.index.reasons.length) out.push("### 未编入索引原因", table(["原因", "网页数", "类别", "验证"], r.index.reasons.slice(0, 12).map((x) => [x.reason, f0(x.pages), x.group, x.validation])));
  }
  if (t.dueRechecks) out.push("## 到期复查", table(["上线日期", "URL", "改动", "复查日期"], t.dueRechecks.map((x) => [x.shipped, x.target + (x.scope === "propertyBatch" ? "（全站属性级基线）" : ""), x.change, x.due])));
  if (t.nearPageOne) out.push("## 接近首页的查询（GSC，排名 4–20）", table(["查询", "展现", "点击", "CTR", "排名", "潜在点击(到#3)", "承接页证据"], t.nearPageOne.map((x) => [x.key, f0(x.impressions), f0(x.clicks), pc(x.ctr), f1(x.position), f0(x.potential), [x.pageStatus, ...x.pages.map(p => p.url)].join("<br>")])));
  if (t.semrushNearPageOne) out.push("## 接近首页的关键词（SEMrush，排名 4–20）", table(["导出／市场", "关键词", "排名", "搜索量", "KD", "URL", "GSC 展现（所选窗口）", "潜在点击(到#3)"], t.semrushNearPageOne.map((x) => [exportLabel(x), x.keyword, f0(x.position), f0(x.volume), f0(x.kd), x.url, x.gsc ? f0(x.gsc.impressions) : "—", f0(x.potential)])));
  if (t.lowCtrPages) out.push("## 点击率偏低的页面（排名 ≤10，CTR < 同排名预期的一半）", table(["页面", "展现", "CTR", "预期 CTR", "排名", "缺口点击", "口径"], t.lowCtrPages.map((x) => [x.key, f0(x.impressions), pc(x.ctr), pc(x.expected), f1(x.position), f0(x.gap), x.basis])));
  if (t.lowCtrPageCoverage?.length) out.push("## 页级低 CTR · 可见查询覆盖有限", AGGREGATE_CTR,
    table(["内页", "总点击", "总展现", "联合可见展现（含品牌）", "差额", "页级 CTR"], t.lowCtrPageCoverage.map(x =>
      [x.key, f0(x.clicks), f0(x.impressions), f0(x.visibleImpressions), f0(x.unexplainedImpressions), pc(x.ctr)])));
  if (t.lowCtrQueries) out.push("## 点击率偏低的查询", table(["查询", "展现", "CTR", "预期 CTR", "排名", "缺口点击", "承接页证据"], t.lowCtrQueries.map((x) => [x.key, f0(x.impressions), pc(x.ctr), pc(x.expected), f1(x.position), f0(x.gap), [x.pageStatus, ...x.pages.map(p => p.url)].join("<br>")])));
  for (const [title, entries] of [["页面", t.decayingPages], ["查询", t.decayingQueries], ["品牌查询", t.decayingBrandQueries]]) {
    if (!entries) continue;
    out.push("## 点击下降的" + title + "（下降 ≥30%，前期 ≥" + o.minPrevClicks + " 次点击）",
      table([title, "前期点击", "本期点击", "损失", "本期展现", "排名 前→今", "本期行"], entries.map(x =>
        [x.key, f0(x.prev.clicks), f0(x.clicks), f0(x.lost), f0(x.impressions), f1(x.prev.position) + " → " + f1(x.position),
          x.currentNotReturned ? "本期未返回，下降表按 0 计" : "已返回"])));
  }
  if (t.queryPageLeads?.length) out.push("## GSC 同词多页 · 待核线索",
    table(["查询", "可见页面（点击／展现）"], t.queryPageLeads.slice(0,o.top).map(x =>
      [x.query, x.pages.map(p => p.url + "（" + p.clicks + "／" + p.impressions + "）").join("<br>")])));

  if (t.competingUrls) out.push("## 可能互相竞争的页面（SEMrush）", table(["导出／市场", "关键词", "搜索量", "URL", "依据"], t.competingUrls.map((x) => [exportLabel(x), x.keyword, f0(x.volume), x.urls.join("<br>"), x.reason])));
  if (t.contentGaps) out.push("## 内容缺口候选（竞品前 10、本站排名靠后或待核）", table(["导出／市场", "关键词", "搜索量", "KD", "本站排名", "最佳竞品", "竞品排名"], t.contentGaps.map((x) => [exportLabel(x), x.keyword, f0(x.volume), f0(x.kd), x.mineUnreported ? "本站排名未返回，待核" : x.mine > 0 ? f0(x.mine) : "未排名", x.bestCompetitor, f0(x.bestCompetitorPos)])));
  if (t.pageImpressions?.length) out.push("## 重要页面展现", table(["URL", "展现"], t.pageImpressions.map((x) => [x.url, f0(x.impressions)])));
  const statusLabel = { notReturned: "导出/API 未返回", zero: "0 展现", low: "1–4 次展现", unknown: "已返回，展现值缺失" };
  if (t.noImpressions) out.push("## 重要页面展现很少或没有", table(["URL", "展现", "本期状态"],
    t.noImpressions.map(x => [x.url, f0(x.impressions), statusLabel[x.status]])));
  out.push("## CTR 曲线（排序参考）", table(["排名", "查询 CTR", "查询样本来源", "页面 CTR", "页面样本来源"],
    Object.entries(r.ctrCurve).map(([p,v]) => [p, pc(v.ctr), v.source, pc(r.pageCtrCurve[p].ctr), r.pageCtrCurve[p].source])));

  return out.join("\n");
}

try {
  const o = parseArgs(process.argv.slice(2));
  if (o.help || (!o.gsc && !o.semrush && !o.changes && !o.index)) { process.stdout.write(USAGE); process.exit(o.help ? 0 : 1); }
  if (o.controlUrls && !o.reviewTarget) throw new Error("--control-urls 需要 --review-target。");
  const r = withGscInput(o.gsc, dir => analyze({ ...o, gsc: dir }));
  process.stdout.write(o.json ? JSON.stringify(r, null, 2) + "\n" : toMarkdown(r, o) + "\n");
} catch (e) {
  process.stderr.write(`Error: ${e.message}\n`);
  process.exit(1);
}
