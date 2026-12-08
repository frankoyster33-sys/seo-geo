#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const FEEDS = {
  docs: {
    label: "Google Search Central Documentation Updates (RSS)",
    url: "https://developers.google.com/search/updates/search_docs_updates.rss",
    kind: "rss",
  },
  status: {
    label: "Google Search Status Dashboard (Atom)",
    url: "https://status.search.google.com/en/feed.atom",
    kind: "atom",
  },
};

const USAGE = `seo-geo read-only Google official RSS/Atom update checker

Usage:
  node check-google-updates.mjs [options]

Options:
  --source <docs|status|all>   Which feed(s) to check (default: all)
  --since <YYYY-MM-DD>         Baseline date for splitting newer updates
                               (default: latest date in references/sources.md index header)
  --limit <n>                  Maximum items to keep per feed (default: 15)
  --timeout-ms <n>             Fetch timeout in milliseconds (default: 15000)
  --json                       Output structured JSON instead of Markdown
  --help                       Show this help message
`;

function parseArgs(argv) {
  const opts = {
    source: "all",
    since: null,
    limit: 15,
    timeoutMs: 15000,
    json: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      opts.help = true;
      return opts;
    }
    if (arg === "--json") {
      opts.json = true;
      continue;
    }
    const next = () => {
      if (i + 1 >= argv.length) throw new Error(`Missing value for ${arg}`);
      return argv[++i];
    };
    if (arg === "--source") opts.source = next().toLowerCase();
    else if (arg === "--since") opts.since = next();
    else if (arg === "--limit") opts.limit = parsePositiveInt(next(), arg);
    else if (arg === "--timeout-ms") opts.timeoutMs = parsePositiveInt(next(), arg);
    else throw new Error(`Unknown option: ${arg}`);
  }

  if (!["docs", "status", "all"].includes(opts.source)) {
    throw new Error(`Invalid --source "${opts.source}". Expected: docs | status | all`);
  }
  if (opts.since !== null && !/^\d{4}-\d{2}-\d{2}$/.test(opts.since)) {
    throw new Error(`Invalid --since "${opts.since}". Expected YYYY-MM-DD`);
  }
  return opts;
}

function parsePositiveInt(raw, flag) {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) throw new Error(`${flag} must be a positive integer`);
  return n;
}

function decodeEntities(str) {
  if (!str) return "";
  const named = {
    amp: "&",
    lt: "<",
    gt: ">",
    quot: '"',
    apos: "'",
    nbsp: " ",
  };
  return str
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&([a-z]+);/gi, (full, name) => named[name.toLowerCase()] ?? full);
}

function stripCdata(raw) {
  return raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
}

function extractTag(block, tagName) {
  const re = new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)<\\/${tagName}>`, "i");
  const m = block.match(re);
  return m ? stripCdata(m[1]).trim() : "";
}

function extractAtomLink(block) {
  const alt = block.match(/<link\b[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["'][^>]*\/?>/i);
  if (alt) return decodeEntities(alt[1].trim());
  const anyLink = block.match(/<link\b[^>]*href=["']([^"']+)["'][^>]*\/?>/i);
  return anyLink ? decodeEntities(anyLink[1].trim()) : "";
}

function normalizeUrlForMatch(rawUrl, baseOrigin = "https://developers.google.com") {
  if (!rawUrl) return "";
  try {
    const u = new URL(rawUrl.trim(), baseOrigin);
    u.hash = "";
    u.searchParams.delete("hl");
    let pathname = u.pathname;
    if (pathname.length > 1 && pathname.endsWith("/")) {
      pathname = pathname.slice(0, -1);
    }
    const qs = u.searchParams.toString();
    return `${u.protocol.toLowerCase()}//${u.host.toLowerCase()}${pathname}${qs ? `?${qs}` : ""}`;
  } catch {
    return rawUrl.trim();
  }
}

function parseHtmlFragment(encodedHtml, baseOrigin) {
  const decoded = decodeEntities(encodedHtml);
  const links = [];
  for (const m of decoded.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>/gi)) {
    try {
      const resolved = new URL(m[1].trim(), baseOrigin).toString();
      if (!links.includes(resolved)) links.push(resolved);
    } catch {
      // Ignore malformed links inside feed summary
    }
  }
  const text = decodeEntities(
    decoded
      .replace(/<\/?(p|br|li|div|tr|h[1-6]|hr)[^>]*>/gi, " ")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/\s+/g, " ")
    .trim();
  return { text, links };
}

function toIsoDate(rawDate) {
  if (!rawDate) return "";
  const d = new Date(rawDate);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

function parseRssItems(xml, baseOrigin) {
  const items = [];
  for (const m of xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
    const block = m[1];
    const title = decodeEntities(extractTag(block, "title")).replace(/\s+/g, " ").trim();
    const link = decodeEntities(extractTag(block, "link")).trim();
    const pubRaw = extractTag(block, "pubDate");
    const descRaw = extractTag(block, "description");
    const { text: summary, links } = parseHtmlFragment(descRaw, baseOrigin);
    const allLinks = link && !links.includes(link) ? [link, ...links] : links;
    items.push({
      title,
      link,
      date: toIsoDate(pubRaw),
      rawDate: pubRaw,
      summary,
      links: allLinks,
    });
  }
  return items;
}

function parseAtomEntries(xml, baseOrigin) {
  const items = [];
  for (const m of xml.matchAll(/<entry\b[^>]*>([\s\S]*?)<\/entry>/gi)) {
    const block = m[1];
    const title = decodeEntities(extractTag(block, "title")).replace(/\s+/g, " ").trim();
    const link = extractAtomLink(block);
    const updatedRaw = extractTag(block, "updated") || extractTag(block, "published");
    const summaryRaw = extractTag(block, "summary") || extractTag(block, "content");
    const { text: summary, links } = parseHtmlFragment(summaryRaw, baseOrigin);
    const allLinks = link && !links.includes(link) ? [link, ...links] : links;
    items.push({
      title,
      link,
      date: toIsoDate(updatedRaw),
      rawDate: updatedRaw,
      summary,
      links: allLinks,
    });
  }
  return items;
}

async function loadSourcesMetadata() {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const sourcesPath = path.resolve(scriptDir, "../references/sources.md");
  try {
    const content = await fs.readFile(sourcesPath, "utf8");
    const idxSection = content.split("## 官方资料索引")[1] || "";
    const headerPart = idxSection.split(/\n\|\s*ID\s*\|/)[0] || "";
    const dates = [...headerPart.matchAll(/\b(\d{4}-\d{2}-\d{2})\b/g)].map((m) => m[1]).sort();
    const latestBaselineDate = dates.length ? dates[dates.length - 1] : null;

    const trackedUrls = new Map();
    for (const line of idxSection.split(/\r?\n/)) {
      const rowMatch = line.match(/^\|\s*(G\d+|O\d+)\s*\|\s*([^|]+)\|/);
      if (!rowMatch) continue;
      const id = rowMatch[1].trim();
      const linkCol = rowMatch[2];
      for (const u of linkCol.matchAll(/https?:\/\/[^\s)>\]]+/g)) {
        const norm = normalizeUrlForMatch(u[0]);
        if (!norm) continue;
        if (!trackedUrls.has(norm)) trackedUrls.set(norm, new Set());
        trackedUrls.get(norm).add(id);
      }
    }
    return { sourcesPath, latestBaselineDate, trackedUrls };
  } catch {
    return { sourcesPath, latestBaselineDate: null, trackedUrls: new Map() };
  }
}

function matchTrackedIds(links, trackedUrls) {
  const matched = new Set();
  for (const link of links) {
    const norm = normalizeUrlForMatch(link);
    const exactIds = trackedUrls.get(norm);
    if (exactIds) {
      for (const id of exactIds) matched.add(id);
    }
  }
  return [...matched].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

async function fetchFeed(key, def, timeoutMs, trackedUrls, limit, since) {
  try {
    const res = await fetch(def.url, {
      headers: { "User-Agent": "seo-geo-update-checker/1.0 (+read-only)" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ${res.statusText}`);
    }
    const xml = await res.text();
    const baseOrigin = new URL(def.url).origin;
    const rawItems = def.kind === "rss" ? parseRssItems(xml, baseOrigin) : parseAtomEntries(xml, baseOrigin);

    const items = rawItems.slice(0, limit).map((item) => {
      const matchedIds = matchTrackedIds(item.links, trackedUrls);
      const isNewer = Boolean(since && item.date && item.date > since);
      return {
        ...item,
        matchedIds,
        tag: matchedIds.length ? `[MATCHED: ${matchedIds.join(", ")}]` : "[UNTRACKED]",
        isNewer,
      };
    });

    return {
      ok: true,
      url: def.url,
      label: def.label,
      totalParsed: rawItems.length,
      items,
      newerCount: items.filter((i) => i.isNewer).length,
    };
  } catch (err) {
    return {
      ok: false,
      url: def.url,
      label: def.label,
      error: err.message,
      items: [],
      newerCount: 0,
    };
  }
}

function formatMarkdown(report) {
  const lines = [
    "# Google Search Official Updates Check",
    "",
    `- **Checked at (UTC)**: ${report.checkedAt}`,
    `- **Baseline \`--since\`**: ${report.since || "none (no baseline date detected)"}`,
    `- **Tracked URLs loaded from \`references/sources.md\`**: ${report.trackedUrlCount}`,
    `- **Mode**: Read-only RSS/Atom inspection (never modifies \`sources.md\` or queries Google SERPs)`,
    "",
    "> **Note**: `search_docs_updates.rss` may lag the HTML changelog (`https://developers.google.com/search/updates`) by 1–2 days. Re-check the HTML page directly when verifying very recent updates.",
    "",
  ];

  for (const [key, feed] of Object.entries(report.feeds)) {
    lines.push(`## ${feed.label} (\`${key}\`)`, "");
    lines.push(`- **Feed URL**: ${feed.url}`);
    if (!feed.ok) {
      lines.push(`- **Status**: FAILED (${feed.error})`, "");
      continue;
    }
    lines.push(`- **Status**: OK (parsed ${feed.totalParsed}, showing ${feed.items.length})`, "");

    const newer = feed.items.filter((i) => i.isNewer);
    const baseline = feed.items.filter((i) => !i.isNewer);

    lines.push(`### 新增于基准日之后 (After ${report.since || "N/A"})`, "");
    if (!newer.length) {
      lines.push("_None in fetched items._", "");
    } else {
      for (const item of newer) {
        const docLinks = item.links.filter((l) => l !== item.link).slice(0, 3);
        const linkNote = docLinks.length ? ` | Links: ${docLinks.join(", ")}` : "";
        lines.push(`- **${item.date || "unknown-date"}** ${item.tag} **${item.title}**`);
        lines.push(`  - ${item.summary || "(no summary)"}${linkNote}`);
      }
      lines.push("");
    }

    lines.push(`### 基准日及之前的最近动态 (Recent Baseline <= ${report.since || "N/A"})`, "");
    if (!baseline.length) {
      lines.push("_None in fetched items._", "");
    } else {
      for (const item of baseline) {
        const docLinks = item.links.filter((l) => l !== item.link).slice(0, 3);
        const linkNote = docLinks.length ? ` | Links: ${docLinks.join(", ")}` : "";
        lines.push(`- **${item.date || "unknown-date"}** ${item.tag} **${item.title}**`);
        lines.push(`  - ${item.summary || "(no summary)"}${linkNote}`);
      }
      lines.push("");
    }
  }
  return lines.join("\n");
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(USAGE);
    return;
  }

  const meta = await loadSourcesMetadata();
  const since = opts.since ?? meta.latestBaselineDate;
  const selectedKeys = opts.source === "all" ? ["docs", "status"] : [opts.source];

  const feedEntries = await Promise.all(
    selectedKeys.map(async (k) => [
      k,
      await fetchFeed(k, FEEDS[k], opts.timeoutMs, meta.trackedUrls, opts.limit, since),
    ])
  );
  const feeds = Object.fromEntries(feedEntries);

  const report = {
    checkedAt: new Date().toISOString(),
    since,
    sourcesFile: meta.sourcesPath,
    trackedUrlCount: meta.trackedUrls.size,
    caveat:
      "search_docs_updates.rss may lag https://developers.google.com/search/updates HTML by 1-2 days; read-only output.",
    feeds,
  };

  if (opts.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(formatMarkdown(report));
  }

  const allFailed = Object.values(feeds).every((f) => !f.ok);
  if (allFailed) process.exit(1);
}

main().catch((err) => {
  console.error(`Error: ${err.message}`);
  process.exit(1);
});
