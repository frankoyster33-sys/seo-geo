#!/usr/bin/env node
// Collect one GSC property using Search Analytics read access only. Node 20+.
import fs from "node:fs/promises";
import { realpathSync } from "node:fs";
import path from "node:path";
import { createSign } from "node:crypto";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { setTimeout as delay } from "node:timers/promises";

const TOKEN = "https://oauth2.googleapis.com/token";
export const SCOPE = "https://www.googleapis.com/auth/webmasters.readonly";
const METRICS = ["clicks", "impressions", "ctr", "position"];
const LIMIT = 25000;
const HELP = [
  "node scripts/fetch-gsc-api.mjs --property <URL-prefix|sc-domain:host> --out <site data/gsc>",
  "  --days <n>              Length of each PT window (default 28)",
  "  --end <YYYY-MM-DD>      Current end (default latest confirmed final date)",
  "  --previous-end <date>   Previous end (default day before current window)",
  "  --credentials <file>    Service account / authorized-user OAuth JSON outside site data",
  "                         or GSC_CREDENTIALS_FILE / GOOGLE_APPLICATION_CREDENTIALS",
  "Writes a fresh snapshot under --out; stdout is a JSON summary. Existing snapshots are preserved.",
].join("\n");

export function propertyId(value) {
  if (typeof value !== "string" || !value.trim()) throw Error("请提供 --property，使用 GSC 中的实际属性。");
  const id = value.trim();
  if (/^sc-domain:[a-z0-9.-]+$/i.test(id)) return id.toLowerCase();
  let u;
  try { u = new URL(id); } catch {}
  if (!u || !["https:", "http:"].includes(u.protocol) || u.username || u.password || u.hash || u.search) {
    throw Error("GSC 属性应为 URL-prefix 或 sc-domain:域名。");
  }
  return u.href;
}

function dateValue(day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day || "")) throw Error("日期应为 YYYY-MM-DD。");
  const date = new Date(day + "T12:00:00Z");
  if (!Number.isFinite(+date) || date.toISOString().slice(0,10) !== day) throw Error("无效日期 " + day);
  return date;
}
function shift(day, days) {
  const d = dateValue(day);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0,10);
}
export function todayPT(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {timeZone:"America/Los_Angeles", year:"numeric", month:"2-digit", day:"2-digit"}).format(now);
}

async function requestJson(url, options, fetcher = fetch) {
  let lastStatus;
  for (let i = 0; i < 3; i++) {
    let wait = 300 * 2 ** i;
    try {
      const response = await fetcher(url, {...options, redirect:"error", signal:AbortSignal.timeout(45000)});
      lastStatus = response.status;
      if (response.ok) return await response.json();
      if (![429,500,502,503,504].includes(response.status)) break;
      const retry = Number(response.headers.get("retry-after"));
      if (retry > 0) wait = Math.min(retry * 1000, 30000);
    } catch {
      lastStatus = null;
    }
    if (i < 2) await delay(wait);
  }
  const error = new Error(lastStatus ? "Google API HTTP " + lastStatus : "Google API 连接失败，重试后仍未取得响应。");
  error.status = lastStatus;
  throw error;
}

export function googleClient(property, info, fetcher = fetch) {
  const endpoint = "https://www.googleapis.com/webmasters/v3/sites/" + encodeURIComponent(propertyId(property)) + "/searchAnalytics/query";
  let token, expires = 0;
  async function authorize() {
    let form;
    if (info.type === "service_account") {
      if (!info.client_email || !info.private_key) throw Error("Service Account JSON 缺少 client_email 或 private_key。");
      const now = Math.floor(Date.now()/1000);
      const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");
      const head = encode({alg:"RS256",typ:"JWT",kid:info.private_key_id});
      const payload = encode({iss:info.client_email,scope:SCOPE,aud:TOKEN,iat:now,exp:now+3600});
      const unsigned = head + "." + payload;
      const signature = createSign("RSA-SHA256").update(unsigned).sign(info.private_key, "base64url");
      form = {grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion:unsigned+"."+signature};
    } else {
      if (!info.client_id || !info.refresh_token || !info.client_secret) throw Error("OAuth JSON 需要 client_id、client_secret 和已授权的 refresh_token。");
      form = {grant_type:"refresh_token",client_id:info.client_id,client_secret:info.client_secret,refresh_token:info.refresh_token,scope:SCOPE};
    }
    const result = await requestJson(TOKEN, {method:"POST", body:new URLSearchParams(form)}, fetcher);
    if (!result.access_token) throw Error("Google 未返回 access token。");
    let granted = result.scope;
    if (!granted && info.type !== "service_account") {
      const verified = await requestJson("https://oauth2.googleapis.com/tokeninfo?access_token=" + encodeURIComponent(result.access_token), {method:"GET"}, fetcher);
      granted = verified.scope || "";
    }
    if ((info.type !== "service_account" || granted) && granted?.trim() !== SCOPE) throw Error("请使用仅获 Search Console 只读权限的凭证。");
    token = result.access_token;
    expires = Date.now() + (Number(result.expires_in) || 3600) * 1000 - 60000;
  }
  return async request => {
    if (!token || Date.now() >= expires) await authorize();
    const query = () => requestJson(endpoint, {method:"POST", headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(request)}, fetcher);
    try { return await query(); } catch (e) {
      if (e.status !== 401) throw e;
      await authorize();
      return query();
    }
  };
}

function rows(response) {
  if (!response || typeof response !== "object" || !Array.isArray(response.rows ?? [])) throw Error("GSC 响应缺少有效的行列表。");
  return response.rows || [];
}
export async function latestFinal(query, today) {
  const probe = {startDate:shift(today,-30),endDate:today,type:"web",dimensions:["date"],aggregationType:"byProperty"};
  const recent = await query({...probe,dataState:"all"});
  const boundary = recent.metadata?.first_incomplete_date ?? recent.metadata?.firstIncompleteDate;
  if (boundary) {
    dateValue(boundary);
    if (boundary < probe.startDate || boundary > today) throw Error("Google 返回的未定稿边界超出探测窗口。");
    return {day:shift(boundary,-1),source:"first_incomplete_date",firstIncomplete:boundary};
  }
  for (const startDate of [probe.startDate, shift(today,-480)]) {
    const final = await query({...probe,startDate,dataState:"final"});
    const dates = rows(final).map(r => r.keys?.[0]).filter(d => d && d >= startDate && d <= today).sort();
    if (dates.length) {
      dateValue(dates.at(-1));
      return {day:dates.at(-1),source:"latest_returned_final_date"};
    }
  }
  throw Error("该属性未返回可确认的 final 日期。请核对属性、访问权限或使用已有 CSV。");
}

async function pagesOf(query, range, dimensions) {
  const chunks = [], seen = new Set();
  for (let offset = 0; ; offset += LIMIT) {
    const request = {startDate:range.start,endDate:range.end,type:"web",dataState:"final",dimensions,
      aggregationType:dimensions.includes("page") ? "byPage" : "byProperty",rowLimit:LIMIT,startRow:offset};
    const response = await query(request);
    const page = rows(response);
    if (page.length > LIMIT) throw Error("GSC 响应行数超过请求上限。");
    for (const row of page) {
      const keys = row.keys ?? [];
      if (!Array.isArray(keys) || keys.length !== dimensions.length || !keys.every(k=>typeof k==="string")
          || !METRICS.every(m=>Number.isFinite(row[m]))) throw Error("GSC 行字段不完整。");
      const key = JSON.stringify(keys);
      if (seen.has(key)) throw Error("GSC 分页出现重复键，未发布该快照。");
      seen.add(key);
    }
    chunks.push({request,response});
    if (page.length < LIMIT) return chunks;
  }
}
const flatten = chunks => chunks.flatMap(p=>rows(p.response));
const writeJson = (dir, name, value) => fs.writeFile(path.join(dir,name), JSON.stringify(value)+"\n", {mode:0o600,flag:"wx"});
function cell(value) {
  const s = String(value ?? "");
  return /[",\n\r]/.test(s) ? '"' + s.replaceAll('"','""') + '"' : s;
}

async function comparisonCsv(dir, file, dim, current, previous, periods) {
  const cur = new Map(flatten(current).map(r=>[r.keys[0],r]));
  const prev = new Map(flatten(previous).map(r=>[r.keys[0],r]));
  const header = [dim, ...METRICS, ...METRICS.map(m=>"previous "+m)];
  const lines = [header.join(",")];
  function add(key, a, b) {
    lines.push([key,...METRICS.map(m=>a?.[m]),...METRICS.map(m=>b?.[m])].map(cell).join(","));
  }
  if (dim === "date") {
    let a = periods.current.start, b = periods.previous.start;
    while (a <= periods.current.end) {
      add(a,cur.get(a),prev.get(b));
      a=shift(a,1); b=shift(b,1);
    }
  } else {
    for (const key of new Set([...cur.keys(),...prev.keys()])) add(key,cur.get(key),prev.get(key));
  }
  await fs.writeFile(path.join(dir,"compare",file),lines.join("\n")+"\n",{mode:0o600,flag:"wx"});
}

export async function collectGsc({property,out,days=28,end,previousEnd,today=todayPT()}, query) {
  property=propertyId(property);
  if (!out) throw Error("请提供 --out 站点数据目录。");
  if (!Number.isSafeInteger(days) || days < 1) throw Error("--days 需要正整数。");
  const final=await latestFinal(query,today);
  end=end || final.day;
  dateValue(end);
  if (end > final.day) throw Error("请求窗口尚未定稿，最新可确认日 " + final.day);
  const start=shift(end,1-days);
  previousEnd=previousEnd || shift(start,-1);
  dateValue(previousEnd);
  if (previousEnd >= start) throw Error("前后窗口重叠。");
  const periods={current:{start,end},previous:{start:shift(previousEnd,1-days),end:previousEnd}};
  const root=path.resolve(out);
  const target=path.join(root,start+"_"+end+"-vs-"+periods.previous.start+"_"+previousEnd+"-api");
  await fs.mkdir(root,{recursive:true,mode:0o700});
  const lock=target+".lock";
  try { await fs.mkdir(lock,{mode:0o700}); } catch(e) {
    if (e.code==="EEXIST") throw Error("同一快照正在写入或有残留锁：" + lock);
    throw e;
  }
  let tmp;
  try {
    try { await fs.lstat(target); throw Error("快照已存在，请复用或另选 --out：" + target); }
    catch(e) { if (e.code!=="ENOENT") throw e; }
    tmp=await fs.mkdtemp(path.join(root,".gsc-"));
    await fs.mkdir(path.join(tmp,"raw")); await fs.mkdir(path.join(tmp,"compare"));
    const joint={}, counts={current:{},previous:{}};
    for (const [name,dimensions,file] of [["property",[],null],["date",["date"],"Chart.csv"],["query",["query"],"Queries.csv"],
        ["page",["page"],"Pages.csv"],["query-page",["query","page"],null]]) {
      const pair={};
      for (const [period,range] of Object.entries(periods)) {
        const chunks=await pagesOf(query,range,dimensions);
        pair[period]=chunks;
        counts[period][name]=chunks.reduce((count,ch)=>count+rows(ch.response).length,0);
        if (name==="query-page") joint[period]=chunks;
        else await writeJson(tmp,"raw/"+period+"-"+name+".json",chunks);
      }
      if (file) await comparisonCsv(tmp,file,name,pair.current,pair.previous,periods);
    }
    const metadata={property,type:"web",dataState:"final",timezone:"America/Los_Angeles",scope:SCOPE,latestFinal:final,periods,counts};
    await writeJson(tmp,"metadata.json",metadata);
    await writeJson(tmp,"compare/metadata.json",{property,type:"web",dataState:"final",periods});
    await writeJson(tmp,"query-pages.json",{property,reports:joint});
    await fs.rename(tmp,target); tmp=null;
    return {snapshot:target, window:start+".."+end, ...metadata};
  } finally {
    if (tmp) await fs.rm(tmp,{recursive:true,force:true});
    await fs.rmdir(lock);
  }
}

async function main() {
  const {values:v}=parseArgs({options:{help:{type:"boolean",short:"h"},property:{type:"string"},out:{type:"string"},days:{type:"string"},
    end:{type:"string"},"previous-end":{type:"string"},credentials:{type:"string"}}});
  if (v.help) { console.log(HELP); return; }
  const property=propertyId(v.property);
  if (!v.out) throw Error("请提供 --out。");
  const credentials=v.credentials || process.env.GSC_CREDENTIALS_FILE || process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (!credentials) throw Error("请指定 GSC_CREDENTIALS_FILE 或 --credentials 的本地只读凭证文件。");
  const source=await fs.readFile(credentials,"utf8");
  let info;
  try { info=JSON.parse(source); } catch { throw Error("凭证文件应为有效的 JSON。"); }
  const result=await collectGsc({property,out:v.out,days:v.days===undefined?28:Number(v.days),end:v.end,previousEnd:v["previous-end"]},googleClient(property,info));
  console.log(JSON.stringify(result,null,2));
}
if (process.argv[1] && import.meta.url===pathToFileURL(realpathSync(process.argv[1])).href) {
  main().catch(e=>{ console.error(e.message); process.exitCode=1; });
}
