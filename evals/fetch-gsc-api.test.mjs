import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { generateKeyPairSync, verify } from "node:crypto";
import { collectGsc, latestFinal, todayPT, googleClient, SCOPE } from "../scripts/fetch-gsc-api.mjs";

const analyzer=fileURLToPath(new URL("../scripts/analyze-seo-data.mjs",import.meta.url));
const point=(keys,n=10)=>({keys,impressions:n,clicks:1,ctr:1/n,position:5});
const range={property:"https://example.test/store/",days:2,today:"2026-12-01"};
async function scratch(t) {
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),"gsc-snapshot-"));
  t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  return dir;
}
function responseFor(request) {
  if(request.dataState==="all") return {metadata:{first_incomplete_date:"2026-11-30"}};
  const dim=request.dimensions.join(",");
  const cur=request.endDate==="2026-11-29";
  const url="https://example.test/store/"+(cur?"new":"old");
  const key={date:[request.startDate],query:['query, "q"'],page:[url],"query,page":['query, "q"',url],"":[]}[dim];
  return {rows:[point(key)]};
}
test("PT final detection crosses UTC midnight and uses the last returned final day for sparse properties",async()=>{
  assert.equal(todayPT(new Date("2026-12-01T03:00:00Z")),"2026-11-30");
  assert.equal((await latestFinal(responseFor,"2026-12-01")).day,"2026-11-29");
  const calls=[];
  const result=await latestFinal(async req=>{
    calls.push(req); return calls.length<3?{}:{rows:[point(["2026-09-08"]),point(["2026-09-04"])]};
  },"2026-12-01");
  assert.equal(result.day,"2026-09-08"); assert.equal(result.source,"latest_returned_final_date");
  await assert.rejects(latestFinal(async()=>({}),"2026-12-01"),/final/);
});
test("snapshot round-trips through analyzer with sparse dates, escaped CSV, property identity and disjoint review windows",async t=>{
  const out=await scratch(t);
  const snap=await collectGsc({...range,out,previousEnd:"2026-11-25"},responseFor);
  assert.deepEqual(snap.periods,{current:{start:"2026-11-28",end:"2026-11-29"},previous:{start:"2026-11-24",end:"2026-11-25"}});
  const pairs=path.join(snap.snapshot,"query-pages.json");
  const args=[analyzer,"--gsc",path.join(snap.snapshot,"compare"),"--query-pages",pairs,"--window",snap.window,"--min-impressions","1","--min-prev-clicks","1","--json"];
  const parsed=JSON.parse(execFileSync(process.execPath,args,{encoding:"utf8"}));
  assert.deepEqual([parsed.totals.current.days,parsed.totals.current.reportedDays,parsed.scorecard.days],[2,1,2]);
  assert.equal(parsed.tables.decayingPages[0].currentNotReturned,true);
  assert.equal(parsed.tables.nearPageOne[0].key,'query, "q"');
  assert.equal(parsed.tables.nearPageOne[0].pages[0].url,"https://example.test/store/new");
  const another=JSON.parse(await fs.readFile(pairs,"utf8")); another.property="https://example.test/other/";
  const other=path.join(out,"other.json");await fs.writeFile(other,JSON.stringify(another));
  const wrong=[...args];wrong[wrong.indexOf(pairs)]=other;
  assert.throws(()=>execFileSync(process.execPath,wrong,{stdio:"pipe"}),/属性/);
  await assert.rejects(collectGsc({...range,out,previousEnd:"2026-11-25"},responseFor),/已存在/);
  await assert.rejects(collectGsc({...range,out,end:"2026-11-30"},responseFor),/尚未定稿/);
});
test("failed and concurrent requests do not publish partial data or overwrite a completed snapshot",async t=>{
  const out=await scratch(t);
  await assert.rejects(collectGsc({...range,out},async r=>{
    if(r.dimensions.includes("page")) throw Error("fixture failure");
    return responseFor(r);
  }),/fixture failure/);
  assert.deepEqual(await fs.readdir(out),[]);
  const jobs=await Promise.allSettled([1,2].map(()=>collectGsc({...range,out},responseFor)));
  assert.equal(jobs.filter(r=>r.status==="fulfilled").length,1);
  assert.equal((await fs.readdir(out)).length,1);
});
test("pagination retains offset and row keys across a 25000-row response",async t=>{
  const out=await scratch(t);
  const offsets=[];
  const snap=await collectGsc({...range,out},async req=>{
    if(req.dimensions.join()==="query,page" && req.endDate==="2026-11-29") {
      offsets.push(req.startRow);
      const length=req.startRow?1:25000;
      return {rows:Array.from({length},(_,i)=>point(["q"+(req.startRow+i),"https://example.test/store/p"]))};
    }
    return responseFor(req);
  });
  assert.deepEqual(offsets,[0,25000]);
  assert.equal(snap.counts.current["query-page"],25001);
});
test("one service-account credential signs read-only claims for different properties and keeps credentials at Google",async()=>{
  const {privateKey,publicKey}=generateKeyPairSync("rsa",{modulusLength:2048});
  const info={type:"service_account",client_email:"fixture@example.test",private_key:privateKey.export({type:"pkcs8",format:"pem"}),token_uri:"https://untrusted.invalid/"};
  const endpoints=[];
  async function http(url,opts){
    endpoints.push(url);
    if(url==="https://oauth2.googleapis.com/token"){
      const [h,p,s]=opts.body.get("assertion").split(".");
      const claims=JSON.parse(Buffer.from(p,"base64url"));
      assert.equal(claims.scope,SCOPE);assert.equal(claims.aud,url);
      assert.ok(verify("RSA-SHA256",Buffer.from(h+"."+p),publicKey,Buffer.from(s,"base64url")));
      return Response.json({access_token:"test-token",expires_in:3600});
    }
    assert.equal(opts.headers.Authorization,"Bearer test-token");return Response.json({});
  }
  for(const site of [range.property,"sc-domain:other.test"]) await googleClient(site,info,http)({type:"web"});
  assert.ok(endpoints.some(u=>u.includes(encodeURIComponent(range.property))));assert.ok(endpoints.some(u=>u.includes("sc-domain%3Aother.test")));
});
test("OAuth refresh rejects broader permissions and verifies omitted scopes before querying",async()=>{
  const info={type:"authorized_user",client_id:"c",client_secret:"x",refresh_token:"r"};
  let lookup=0,queries=0;
  const http=async(url,opts)=>{
    if(url.endsWith("/token")) {assert.equal(opts.body.get("scope"),SCOPE);return Response.json({access_token:"unit-test"});}
    if(url.includes("/tokeninfo?")) {lookup++;return Response.json({scope:SCOPE});}
    queries++;return Response.json({});
  };
  await googleClient("sc-domain:example.test",info,http)({});
  assert.equal(lookup,1);assert.equal(queries,1);
  await assert.rejects(googleClient(range.property,info,async()=>Response.json({access_token:"x",scope:SCOPE+" other"}))({}),/只读/);
});
