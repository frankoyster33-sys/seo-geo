import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const analyzer = fileURLToPath(new URL("../scripts/analyze-seo-data.mjs", import.meta.url));
const hasZipTools =
  spawnSync("zip", ["-v"], { stdio: "ignore" }).status === 0 &&
  spawnSync("unzip", ["-v"], { stdio: "ignore" }).status === 0;

test("GSC keeps the main URL and its paginated URLs separate", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "seo-geo-gsc-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const main = "https://example.com/product/";
  const page90 = `${main}?product-page=90`;
  const page89 = `${main}?product-page=89`;
  const missing = `${main}?product-page=91`;
  fs.writeFileSync(path.join(dir, "Pages.csv"), [
    "Top pages,Clicks,Impressions,CTR,Position",
    `${main},0,33,0%,21.18`,
    `${page90},0,1,0%,2`,
    `${page89},0,0,0%,0`,
    "",
  ].join("\n"));
  const urls = path.join(dir, "urls.txt");
  fs.writeFileSync(urls, [main, page90, page89, missing, ""].join("\n"));

  const args = [analyzer, "--gsc", dir, "--urls", urls];
  const { tables } = JSON.parse(execFileSync(process.execPath, [...args, "--json"], { encoding: "utf8" }));
  assert.deepEqual(tables.noImpressions, [
    { url: page90, impressions: 1, inExport: true, status: "low" },
    { url: page89, impressions: 0, inExport: true, status: "zero" },
    { url: missing, impressions: null, inExport: false, status: "notReturned" },
  ]);
  assert.deepEqual(tables.pageImpressions, [{ url: main, impressions: 33, inExport: true }]);

  const markdown = execFileSync(process.execPath, args, { encoding: "utf8" });
  assert.ok(markdown.includes(`| ${main} | 33 |`));
});

function scratch(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "seo-fixture-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
function csv(dir, file, lines) {
  fs.writeFileSync(path.join(dir, file), lines.join("\n") + "\n");
}
function run(...args) {
  return JSON.parse(execFileSync(process.execPath, [analyzer, ...args, "--json"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }));
}
const qhead = "Top queries,Clicks,Impressions,CTR,Position";
const phead = "Top pages,Clicks,Impressions,CTR,Position";
const poshead = "Keyword,Position,Search Volume,URL";
const cmp = ",clicks,impressions,ctr,position,previous clicks,previous impressions,previous ctr,previous position";

test("an absent current period enters declines only; partial/malformed data and measured zero stay distinct", t => {
  const dir = scratch(t);
  for (const [file, title] of [["Pages.csv","page"],["Queries.csv","query"]]) {
    csv(dir, file, [title + cmp, "gone,,,,,12,200,0.06,7", "zero,0,0,,0,10,70,0.14,7",
      "partial,,3,,9,13,80,0.16,8", "invalid,-,-,-,-,14,100,0.14,8"]);
  }
  const r = run("--gsc", dir);
  for (const rows of [r.tables.decayingPages, r.tables.decayingQueries]) {
    assert.deepEqual(rows.map(x=>x.key), ["gone","zero"]);
    assert.deepEqual([rows[0].clicks,rows[0].impressions,rows[0].lost,rows[0].currentNotReturned], [0,0,12,true]);
    assert.ok(!rows[1].currentNotReturned);
  }
  assert.equal(r.scorecard.pagesWithImpressions,1);
  assert.match(execFileSync(process.execPath,[analyzer,"--gsc",dir],{encoding:"utf8"}), /本期未返回/);
});

test("dated headers classify both column orders and Chinese/US calendar forms chronologically", t => {
  const dir = scratch(t);
  for (const [older,newer] of [["2026-09-01 – 2026-09-28","2026-10-01 – 2026-10-28"],
      ["2026年9月1日至2026年9月28日","2026年10月1日至2026年10月28日"],
      ["9/1/26 - 9/28/26","10/1/26 - 10/28/26"]]) {
    for(const reverse of [false,true]) {
      const periods=reverse?[newer,older]:[older,newer];
      const h=periods.flatMap(p=>["点击次数","展示","点击率","排名"].map(m=>p+" "+m));
      csv(dir, "查询数.csv", ["热门查询," + h.join(",") + ",点击次数差值,Impressions difference,CTR change,排名差异",
        "bags," + periods.map(p => p === older ? "30,100,30%,7" : "10,100,10%,8").join(",") + ",-20,0,-20%,1"]);
      const [row]=run("--gsc",dir).tables.decayingQueries;
      assert.deepEqual([row.prev.clicks,row.clicks,row.lost],[30,10,20]);
    }
  }
});
test("ASCII aliases match tokens, Chinese aliases match text, and HS code stays generic with the project phrases", t => {
  const dir=scratch(t);
  csv(dir,"Queries.csv",[qhead,...["widths","lengths","HS bags","a.cme bag","axcme bag","东莞松岚厂"].map(x=>x+",2,100,2%,7")]);
  let r=run("--gsc",dir,"--brand","hs,a.cme,松岚");
  assert.deepEqual(r.tables.nearPageOne.map(x=>x.key),["widths","lengths","axcme bag"]);
  csv(dir,"Queries.csv",[qhead,"HS code,2,100,2%,7","HS packaging bags,2,100,2%,7"]);
  r=run("--gsc",dir,"--brand","hs packaging,hs poly");
  assert.deepEqual(r.tables.nearPageOne.map(x=>x.key),["HS code"]);
});
test("query CTR uses nonbrand queries only, page rows and brand queries cannot raise it", t => {
  const dir=scratch(t);
  csv(dir,"Queries.csv",[qhead,...[2,3,4,5,6].map(n=>"generic"+n+","+n+",100,"+n+"%,1"),
    ...Array.from({length:7},(_,i)=>"acme "+i+",50,100,50%,1")]);
  csv(dir,"Pages.csv",[phead,...Array.from({length:8},(_,i)=>"https://example.com/"+i+",70,100,70%,1")]);
  const r=run("--gsc",dir,"--brand","acme");
  assert.equal(r.ctrCurve[1].ctr,0.04);
  assert.equal(r.ctrCurve[1].source,"site(n=5)");
  assert.deepEqual(r.pageCtrCurve[1], {ctr:0.7, source:"site(n=8)"});
});

test("positions and gap exclude branded keywords", t => {
  const dir=scratch(t);
  csv(dir,"demo-organic.Positions-us.csv",[poshead,"ACME bags,6,80,https://example.com/a","film,8,30,https://example.com/b"]);
  csv(dir,"gap.csv",["Keyword,Volume,example.com,rival.net","acme film,80,0,3","generic film,50,0,5"]);
  const {tables}=run("--semrush",dir,"--domain","example.com","--brand","acme");
  assert.deepEqual(tables.semrushNearPageOne.map(x=>x.keyword),["film"]);
  assert.deepEqual(tables.contentGaps.map(x=>x.keyword),["generic film"]);
});
test("SEMrush limits, ranks and prior URL switches are isolated by export and market", t => {
  const dir=scratch(t), prev=scratch(t);
  for(const [market,rank] of [["us",9],["id",6]]) {
    csv(dir,"demo-organic.Positions-"+market+".csv",[poshead,"bags,"+rank+",80,https://example.com/"+market]);
  }
  csv(prev,"demo-organic.Positions-us.csv",[poshead,"bags,8,80,https://example.com/us"]);
  const {tables}=run("--semrush",dir,"--prev-semrush",prev,"--top","1");
  assert.deepEqual(tables.semrushNearPageOne.map(x=>[x.market,x.position]).sort(),[["id",6],["us",9]]);
  assert.deepEqual(tables.competingUrls,[]);
});
test("missing or unmatched domain skips only gap data and never lists the site's own column as a rival", t => {
  const dir=scratch(t);
  csv(dir,"gap.csv",["Keyword,Volume,example.com,rival.net","already ranking,50,2,5"]);
  csv(dir,"positions-us.csv",[poshead,"bags,7,30,https://example.com/a"]);
  for(const flags of [[],["--domain","wrong.com"]]) {
    const r=run("--semrush",dir,...flags);
    assert.equal(r.tables.contentGaps,undefined);
    assert.deepEqual(r.inputs["gap.csv"].competitors??[],[]);
    assert.match(r.notes.join(" "),/跳过/);
    assert.equal(r.tables.semrushNearPageOne.length,1);
  }
});
test("three low-impression states preserve missing current rows even in a comparison export", t => {
  const dir=scratch(t),base="https://example.com/";
  csv(dir,"Pages.csv",["page"+cmp,base+"absent,,,,,1,12,0.08,8",base+"zero,0,0,,0,0,1,0,3",base+"few,0,4,0,5,0,1,0,3"]);
  csv(dir,"urls.txt",["absent","zero","few","never"].map(s=>base+s));
  const rows=run("--gsc",dir,"--urls",path.join(dir,"urls.txt")).tables.noImpressions;
  assert.deepEqual(rows.map(x=>[x.status,x.impressions]),[["notReturned",null],["zero",0],["low",4],["notReturned",null]]);
});
test("ZIP input runs without changing or adding source CSV files", t => {
  if (!hasZipTools) {
    t.skip("system zip/unzip commands not available");
    return;
  }
  const dir=scratch(t), archive=scratch(t);
  csv(dir,"Filters.csv",["original"]);csv(archive,"Filters.csv",["archived"]);
  csv(archive,"Queries.csv",[qhead,"bags,2,100,2%,7"]);
  execFileSync("zip",["-q",path.join(dir,"export.zip"),"Queries.csv","Filters.csv"],{cwd:archive});
  const r=run("--gsc",dir);
  assert.equal(r.tables.nearPageOne[0].key,"bags");
  assert.deepEqual(fs.readdirSync(dir).sort(),["Filters.csv","export.zip"]);
  assert.equal(fs.readFileSync(path.join(dir,"Filters.csv"),"utf8"),"original\n");
});
test("query/page evidence retains observed URLs, unlocated queries, and unconfirmed multi-page leads", t => {
  const dir=scratch(t);
  csv(dir,"Queries.csv",[qhead,"bags,2,100,2%,7","film,2,100,2%,7"]);
  const evidence=path.join(dir,"evidence.json");
  const request={dimensions:["query","page"],startDate:"2026-10-01",endDate:"2026-10-28",type:"web",dataState:"final"};
  const rows=["a","b"].map(p=>({keys:["bags","https://example.com/"+p],clicks:1,impressions:50,position:7,ctr:0.02}));
  fs.writeFileSync(evidence,JSON.stringify([{request,response:{rows}}]));
  const r=run("--gsc",dir,"--query-pages",evidence,"--window","2026-10-01..2026-10-28");
  assert.deepEqual(r.tables.nearPageOne.map(x=>x.pageStatus),["同词多页，待核线索","待定位"]);
  assert.equal(r.tables.nearPageOne[0].pages.length,2);
  assert.equal(r.tables.queryPageLeads.length,1);
  assert.throws(()=>run("--gsc",dir,"--query-pages",evidence,"--window","2026-09-01..2026-09-28"),/窗口/);
});
test("relative change, percentage points and rank use explicit comparable control pages", t => {
  const dir=scratch(t),url="https://example.com/";
  csv(dir,"Pages.csv",["page"+cmp,url+"p,13,130,10%,6,10,100,10%,8",url+"c,14,140,10%,5,10,100,10%,6"]);
  csv(dir,"control.txt",[url+"c"]);
  const result=run("--gsc",dir,"--review-target",url+"p","--control-urls",path.join(dir,"control.txt")).review;
  assert.ok(Math.abs(result.impressions.relativeToControl-(1.30/1.40-1))<1e-8);
  assert.equal(result.ctrPoints,0);
  assert.equal(result.positionChange,-2);
  assert.ok(result.notes.some(x=>x.includes("35%")));
});
test("tiny or missing baselines suppress percent lifts but preserve exact changes and attribution hints", t => {
  const dir=scratch(t),url="https://example.com/";
  csv(dir,"Pages.csv",["page"+cmp,url+"p,10,200,5%,5,1,8,12.5%,7",url+"c,11,120,9%,5,10,100,10%,6"]);
  csv(dir,"control.txt",[url+"c"]);
  const r=run("--gsc",dir,"--review-target",url+"p","--control-urls",path.join(dir,"control.txt")).review;
  assert.deepEqual([r.clicks.change,r.impressions.change,r.clicks.relativeChange,r.impressions.relativeToControl],[9,192,null,null]);
  assert.equal(r.ctrPoints,-7.5);
  assert.ok(r.notes.length);
});
test("batch/date range changes preserve property scope; no fake single URL or automatic effect", t => {
  const dir=scratch(t),f=path.join(dir,"changes.md");
  csv(dir,"changes.md",["| 上线日期 | URL | 改了什么 | 基线（点击/展现/CTR/排名） | 复查日期 | 复查结果 |",
    "|---|---|---|---|---|---|","| 2025-04-08 至 04-09 | 12 个商品、2 个分类 | 批量 | 23 / 946（全站属性级） | 2025-05-07 | |"]);
  const [row]=run("--changes",f,"--today","2025-05-07").tables.dueRechecks;
  assert.equal(row.scope,"propertyBatch");assert.equal(row.url,null);assert.equal(row.shipped,"2025-04-08 至 04-09");assert.match(row.target,/12 个商品/);
});

test("ambiguous duplicate columns have no signed comparison; named calendar months work", t => {
  const dir=scratch(t);
  csv(dir,"Queries.csv",["query,Clicks,Clicks","bags,9,30"]);
  assert.throws(()=>run("--gsc",dir),/无法确定/);
  csv(dir,"Queries.csv",["query,1 Sep 2026 - 28 Sep 2026 Clicks,Oct 1 2026 - Oct 28 2026 Clicks","bags,30,9"]);
  const [r]=run("--gsc",dir).tables.decayingQueries;
  assert.deepEqual([r.prev.clicks,r.clicks],[30,9]);
});
test("brand declines are observable separately without displacing generic decline opportunities", t => {
  const dir=scratch(t);
  csv(dir,"Queries.csv",["query"+cmp,"acme,,,,,20,100,0.20,6","generic,,,,,10,80,0.125,9"]);
  const r=run("--gsc",dir,"--brand","acme","--top","1");
  assert.deepEqual(r.tables.decayingQueries.map(x=>x.key),["generic"]);
  assert.deepEqual(r.tables.decayingBrandQueries.map(x=>x.key),["acme"]);
});
test("page CTR uses only observed nonbrand pairs; a filtered subset cannot fit a sitewide page curve", t => {
  const dir=scratch(t);
  csv(dir,"Pages.csv",[phead,...[1,2,3,4,5].map(i=>"https://example.com/"+i+",60,100,60%,1")]);
  const req={dimensions:["page","query"],startDate:"2026-01-01",endDate:"2026-01-28",type:"web",dataState:"final"};
  const rows=[1,2,3,4,5].flatMap(i=>["generic","acme"].map(q=>({keys:["https://example.com/"+i,q],impressions:100,clicks:q==="acme"?60:i,position:1})));
  const file=path.join(dir,"pairs.json");
  const flags=["--gsc",dir,"--brand","acme","--window","2026-01-01..2026-01-28","--query-pages",file];
  fs.writeFileSync(file,JSON.stringify([{request:req,response:{rows}}]));
  const a=run(...flags);
  assert.deepEqual(a.pageCtrCurve[1],{ctr:0.03,source:"site(n=5)"});
  assert.equal(a.tables.lowCtrPages[0].key,"https://example.com/1");
  req.dimensionFilterGroups=[{filters:[{dimension:"query",operator:"equals",expression:"generic"}]}];
  fs.writeFileSync(file,JSON.stringify([{request:req,response:{rows}}]));
  const b=run(...flags);
  assert.deepEqual(b.pageCtrCurve[1], {ctr:0.6, source:"site(n=5)"});
  assert.match(b.pageCtrBasis,/页级聚合/);
  assert.deepEqual(b.tables.lowCtrPages,[]);
});
test("multiple gap files survive and the site's subdomains are never competitors", t => {
  const dir=scratch(t);
  for(const market of ["us","uk"]) csv(dir,"gap-"+market+".csv",["Keyword,Volume,shop.example.com,example.com,rival.net","film,50,1,0,5"]);
  const r=run("--semrush",dir,"--domain","example.com");
  assert.deepEqual(r.tables.contentGaps.map(x=>x.market).sort(),["uk","us"]);
  assert.ok(r.tables.contentGaps.every(x=>x.bestCompetitor==="rival.net"));
});
test("gap requires one exact site column and keeps explicitly unreported ranks visible for review", t => {
  const dir = scratch(t);
  function gap(header, row, domain = "example.com") {
    csv(dir, "gap-us.csv", [header, row]);
    return run("--semrush", dir, "--domain", domain);
  }
  for (const header of [
    "Keyword,Volume,shop.example.com,rival.net",
    "Keyword,Volume,example.com,www.example.com",
  ]) {
    const r = gap(header, "film,50,0,5");
    assert.match(r.inputs["gap-us.csv"].error, /本站列/);
    assert.equal(r.tables.contentGaps, undefined);
    assert.deepEqual(r.inputs["gap-us.csv"].competitors, []);
  }
  const r = gap("Keyword,Volume,shop.example.com,example.com,rival.net",
    "film,50,,1,7", "HTTPS://SHOP.EXAMPLE.COM/");
  assert.deepEqual(r.inputs["gap-us.csv"].competitors, ["rival.net"]);
  const [lead] = r.tables.contentGaps;
  assert.equal(lead.bestCompetitor, "rival.net");
  assert.equal(lead.mine, null);
  assert.equal(lead.mineUnreported, true);
  const md = execFileSync(process.execPath, [analyzer, "--semrush", dir, "--domain", "shop.example.com"], { encoding: "utf8" });
  assert.match(md, /本站排名未返回，待核/);
});
test("zero previous counts, zero current controls and unreturned review rows never produce inflated ratios", t => {
  const dir=scratch(t),url="https://example.com/";
  csv(dir,"Pages.csv",["page"+cmp,url+"new,9,210,0.043,7,0,0,,",
    url+"gone,,,,,12,110,0.11,8",url+"steady,12,200,0.06,8,10,120,0.08,9",url+"ctrl,0,0,,,10,150,0.07,9"]);
  csv(dir,"controls.txt",[url+"ctrl"]);
  const review=target=>run("--gsc",dir,"--review-target",url+target,"--control-urls",path.join(dir,"controls.txt")).review;
  const fresh=review("new");
  assert.deepEqual([fresh.clicks.change,fresh.clicks.relativeChange,fresh.impressions.relativeToControl],[9,null,null]);
  const gone=review("gone"); assert.deepEqual([gone.clicks.current,gone.clicks.change,gone.ctrPoints],[null,null,null]);
  assert.equal(review("steady").impressions.relativeToControl,null);
});
test("100 impressions and 10 clicks are warnings, not gates; target/control overlap is rejected", t => {
  const dir=scratch(t),url="https://example.com/";
  csv(dir,"Pages.csv",["page"+cmp,url+"p,7,50,0.14,5,6,40,0.15,6",url+"c,6,44,0.14,6,6,40,0.15,7"]);
  csv(dir,"control.txt",[url+"c"]);
  const flags=["--gsc",dir,"--review-target",url+"p","--control-urls",path.join(dir,"control.txt")];
  const r=run(...flags).review;
  assert.ok(Number.isFinite(r.impressions.relativeToControl));assert.match(r.notes.join(" "),/100/);
  csv(dir, "Chart.csv", ["date" + cmp, "2026-11-25,27,244,0.11,8,20,200,0.10,9"]);
  const siteChange = run(...flags).review;
  assert.match(siteChange.notes.join(" "), /全站点击.*35%/);
  assert.equal(siteChange.impressions.relativeToControl, r.impressions.relativeToControl);
  const property = run("--gsc", dir, "--review-target", "property").review;
  assert.match(property.notes.join(" "), /全站点击.*35%/);
  assert.equal(property.clicks.change, 7);
  assert.deepEqual(run("--gsc", dir).propertyReview, property);
  const md = execFileSync(process.execPath, [analyzer, "--gsc", dir], { encoding: "utf8" });
  assert.match(md, /全站点击.*35%/);
  csv(dir,"control.txt",[url+"p"]);assert.throws(()=>run(...flags),/对照/);
});

test("review applies the impression and click floors to each target and control separately", t => {
  const dir = scratch(t), prefix = "https://example.com/";
  csv(dir, "Pages.csv", ["page" + cmp,
    prefix + "ice,3,346,0.009,5,1,173,0.006,6", prefix + "control,3,220,0.014,6,1,200,0.005,6",
    prefix + "few,6,9,0.67,5,5,8,0.625,5", prefix + "other,7,12,0.58,5,5,9,0.56,5",
    prefix + "solid,12,300,0.04,6,10,200,0.05,6", prefix + "partial,,220,,6,,200,,6"]);
  function review(page, control) {
    csv(dir, "controls.txt", [prefix + control]);
    return run("--gsc", dir, "--review-target", prefix + page, "--control-urls", path.join(dir, "controls.txt")).review;
  }
  const ice = review("ice", "control");
  assert.equal(ice.clicks.relativeChange, null);
  assert.equal(ice.impressions.relativeChange, 1);
  assert.ok(Math.abs(ice.impressions.relativeToControl - (2 / 1.1 - 1)) < 1e-12);
  assert.ok(Number.isFinite(review("solid", "partial").impressions.relativeToControl));
  assert.equal(review("solid", "partial").clicks.relativeToControl, null);
  assert.equal(review("solid", "control").clicks.relativeToControl, null);
  assert.ok(Number.isFinite(review("solid", "control").impressions.relativeToControl));
  const few = review("few", "other");
  assert.ok(Number.isFinite(few.clicks.relativeToControl));
  assert.equal(few.impressions.relativeChange, null);
});

test("CSV-only interior pages retain low CTR signals, and joint-table gaps use all visible queries", t => {
  const dir = scratch(t), host = "https://example.com/";
  const names = ["", "?utm_source=x", "hidden", "brand", "covered", "partial", "normal"];
  csv(dir, "Pages.csv", [phead, ...names.map(n => host + n + (n === "normal" ? ",15,100,15%,5" : ",0,120,0%,5"))]);
  const flags = ["--gsc", dir, "--brand", "acme", "--domain", "example.com"];
  const csvOnly = run(...flags);
  assert.deepEqual(csvOnly.tables.lowCtrPages.map(r => r.key).sort(), ["hidden","brand","covered","partial"].map(n => host + n).sort());
  assert.ok(csvOnly.tables.lowCtrPages.every(r => r.basis.includes("含匿名查询，未按词剥离品牌")));
  const f = path.join(dir, "pairs.json");
  const request = { dimensions:["query","page"], startDate:"2026-10-01", endDate:"2026-10-28" };
  const rows = [["acme","brand",120],["bags","covered",120],["tags","partial",12]].map(([q,p,n]) =>
    ({keys:[q,host+p],clicks:0,impressions:n,ctr:0,position:5}));
  fs.writeFileSync(f, JSON.stringify([{request,response:{rows}}]));
  const result = run(...flags, "--window", "2026-10-01..2026-10-28", "--query-pages", f);
  assert.deepEqual(result.tables.lowCtrPages.map(x=>x.key), [host+"covered"]);
  assert.deepEqual(result.tables.lowCtrPageCoverage.map(x=>[x.key,x.visibleImpressions,x.unexplainedImpressions]).sort(),
    [[host+"hidden",0,120],[host+"partial",12,108]].sort());
  assert.ok(result.tables.lowCtrPageCoverage.every(r=>r.basis.includes("未按词剥离品牌")));
});

test("legacy joint data obey the known property prefix or domain including legitimate subdomains", t => {
  const dir = scratch(t), file = path.join(dir, "raw.json");
  csv(dir, "Queries.csv", [qhead, "bags,1,100,1%,7"]);
  const request = {dimensions:["query","page"],startDate:"2026-10-01",endDate:"2026-10-28"};
  const flags = ["--gsc",dir,"--query-pages",file,"--window","2026-10-01..2026-10-28","--domain","example.com"];
  function page(url) {
    fs.writeFileSync(file,JSON.stringify([{request,response:{rows:[{keys:["bags",url],clicks:1,impressions:100,position:7}]}}]));
  }
  page("https://example.com.other.test/store/");
  assert.throws(()=>run(...flags),/属性或站点范围外/);
  page("https://shop.example.com/store/");
  assert.equal(run(...flags).tables.nearPageOne[0].pages.length,1);
  fs.writeFileSync(path.join(dir,"metadata.json"),JSON.stringify({property:"https://shop.example.com/store/"}));
  page("https://shop.example.com/elsewhere/");
  assert.throws(()=>run(...flags),/属性或站点范围外/);
});
