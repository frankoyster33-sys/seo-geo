import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { resolveWorkspace } from "../scripts/resolve-workspace.mjs";

test("explicit workspace, environment and ignored pointer resolve only the selected site's records",async t=>{
  const tmp=await fs.mkdtemp(path.join(os.tmpdir(),"seo-registry-"));
  t.after(()=>fs.rm(tmp,{recursive:true,force:true}));
  const root=path.join(tmp,"站点 甲"),second=path.join(tmp,"另一个根"),pointer=path.join(tmp,"workspace.local");
  for(const dir of [root,second]){
    await fs.mkdir(path.join(dir,"shop",".seo"),{recursive:true});
    await fs.writeFile(path.join(dir,"shop",".seo","project.md"),"# Project");
    await fs.mkdir(path.join(dir,".seo-geo"));
    await fs.writeFile(path.join(dir,".seo-geo","index.json"),JSON.stringify([{directory:"shop",aliases:["店铺"],status:"运营中",acceptanceSkill:"local-gate"}]));
  }
  await fs.writeFile(pointer,root+"\n");
  const local=resolveWorkspace({site:"店铺",root:"",pointer});
  assert.equal(local.workspace,path.join(root,"shop",".seo"));assert.equal(local.acceptanceSkill,"local-gate");
  assert.equal(resolveWorkspace({site:"shop",root:second,pointer}).workspace,path.join(second,"shop",".seo"));
  assert.equal(resolveWorkspace({workspace:path.join(root,"shop"),root:second,pointer}).source,"explicit");
  await assert.rejects(fs.access(path.join(root,"missing")));
  assert.throws(()=>resolveWorkspace({site:"../shop",root}),/目录/);
  assert.throws(()=>resolveWorkspace({site:"missing",root}),/未找到/);
});
test("ambiguous aliases are rejected; an unregistered existing directory still works",async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),"seo-registry-"));
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  await fs.mkdir(path.join(root,".seo-geo"));
  await fs.writeFile(path.join(root,".seo-geo","index.json"),JSON.stringify(["a","b"].map(directory=>({directory,aliases:["SAME"]}))));
  assert.throws(()=>resolveWorkspace({site:"same",root}),/多个/);
  await fs.mkdir(path.join(root,"fresh",".seo"),{recursive:true});
  await fs.writeFile(path.join(root,"fresh",".seo","project.md"),"# Project");
  assert.equal(resolveWorkspace({site:"fresh",root}).source,"directory");
});
