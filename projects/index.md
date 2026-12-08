# 定位站点工作区

用户给出站点目录时，从该目录或其 `.seo/` 读取 `project.md`。使用域名或明确别名时，从技能目录执行：

```sh
node scripts/resolve-workspace.mjs --site example.com
```

解析器先取环境变量 `SEO_WORKSPACE_ROOT`，未设置时读取本机 `projects/workspace.local`。指针文件只含一行站点根目录的绝对路径；Git 忽略该文件。指定 `--workspace <路径>` 可直接定位，适用于独立检出和无索引的主机。

私有索引位于根目录的 `.seo-geo/index.json`。在站点根目录为运营者维护下列结构，可选字段按需填写。

```json
[
  {"directory":"example.com","aliases":["示例商店"],"status":"运营中"}
]
```

`directory` 是根目录下的站点文件夹，档案在 `<directory>/.seo/project.md`。同一别名指向多个项目时须用明确域名或显式目录。没有索引时可直接匹配文件夹名。站点专用验收技能可写入 `acceptanceSkill`；显式路径模式从该站档案或对应的私有注册记录核实。工作区缺失时仍可按本次提供的页面和材料工作。

新站按 [项目模板](../assets/project-template.md) 建档，别名及状态登记在私有索引。基线按站点保存在 `.seo/scorecard.md` 或 `.seo/changes.md`，原始证据随站点保存。
