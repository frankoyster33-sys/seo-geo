#!/usr/bin/env node
import fs, { realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const DEFAULT_POINTER = fileURLToPath(new URL("../projects/workspace.local", import.meta.url));
const existingProject = dir => fs.existsSync(path.join(dir, "project.md"));
const readIndex = file => fs.existsSync(file) ? JSON.parse(fs.readFileSync(file,"utf8")) : [];
export function resolveWorkspace({site,workspace,root=process.env.SEO_WORKSPACE_ROOT,pointer=DEFAULT_POINTER}) {
  if (workspace) {
    const candidate = path.resolve(workspace);
    const dir = existingProject(candidate) ? candidate : path.join(candidate,".seo");
    if (!existingProject(dir)) throw Error("指定目录下没有站点 project.md。");
    return {workspace:dir,source:"explicit"};
  }
  if (!site?.trim()) throw Error("请给出 --site 域名/别名或 --workspace 站点路径。");
  root = root?.trim() || (fs.existsSync(pointer) ? fs.readFileSync(pointer,"utf8").trim() : "");
  if (!root || !path.isAbsolute(root) || /[\r\n]/.test(root)) throw Error("请设置 SEO_WORKSPACE_ROOT、单行绝对路径指针或 --workspace。");
  const index = path.join(root,".seo-geo","index.json");
  const registry = readIndex(index);
  if (!Array.isArray(registry)) throw Error("私有索引应为站点数组。");
  const key = site.trim().toLowerCase();
  const matches = registry.filter(r => [r.directory,...(r.aliases || [])].some(x => typeof x==="string" && x.toLowerCase()===key));
  if (matches.length > 1) throw Error("别名匹配多个站点，请提供明确域名或 --workspace。");
  const record = matches[0];
  const directory = record?.directory || site.trim();
  if (!directory || directory==="." || directory===".." || /[/\\\0]/.test(directory)) throw Error("请使用索引中的目录名或显式 --workspace。");
  const dir = path.join(root,directory,".seo");
  if (!existingProject(dir)) throw Error("未找到该站点的 .seo/project.md。请核对私有索引或显式路径。");
  return {workspace:dir,source:record?"index":"directory",status:record?.status,acceptanceSkill:record?.acceptanceSkill};
}

if (process.argv[1] && import.meta.url===pathToFileURL(realpathSync(process.argv[1])).href) {
  try {
    const {values}=parseArgs({options:{site:{type:"string"},workspace:{type:"string"},help:{type:"boolean",short:"h"}}});
    if (values.help) console.log("node scripts/resolve-workspace.mjs --site <域名/别名> | --workspace <站点或 .seo 目录>");
    else console.log(JSON.stringify(resolveWorkspace(values),null,2));
  } catch(e) { console.error(e.message); process.exitCode=1; }
}
