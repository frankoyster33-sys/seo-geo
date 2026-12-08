# 数据导出清单

向用户索取数据时，从下表复制对应步骤。界面中文或英文均可，脚本同时识别两种表头。
手工导出存入站点 `.seo/data/`，文件夹以导出日期命名。API 快照的目录名包含两期的起止日期。

## 只读 API 快照

在站点档案登记 GSC 中实际授权的完整属性。Service Account 须对该属性有读取权限；OAuth 使用已授予 `webmasters.readonly` 的刷新令牌。凭证通过 `--credentials`、`GSC_CREDENTIALS_FILE`、`GOOGLE_APPLICATION_CREDENTIALS`（依序）指向工作区外的 JSON。OAuth 支持含 client_id、client_secret、refresh_token 的 authorized_user 或等价本地文件。

`node scripts/fetch-gsc-api.mjs --property "$GSC_PROPERTY" --out "$SITE_SEO/data/gsc" --days 28` 输出两个等长窗口。可用 `--end` 指定已定稿日，`--previous-end` 指定独立前期结束日。按太平洋日查询 `all + date` 的首个未定稿日，取前一日；无该元数据时取属性最近实际返回的 `final` 日。稀疏站点可能落后，metadata 记录依据。

- `metadata.json` 记录属性、搜索类型、定稿边界、两期日期与各表行数。每次写入新目录；已有快照可直接复用。
- `raw/` 保留两期属性总计、按日、按查询、按页的请求和响应。`query-pages.json` 含两期可见联合明细。使用 25,000 行分页；平台仅暴露可见高位行，匿名与截断会影响覆盖。
- `compare/` 中的 Chart、Queries、Pages CSV 直接交分析器，上一期独有的行保留当期空值。日表按两窗内的第几日对齐，窗口天数与实际返回天数分别记录。
- 按页面与按属性的聚合方式不同，联合明细也可能缺行。G-5 为单独的索引报告。只有当前任务需要其聚合计数或原因时才补取。[Search Analytics query](https://developers.google.com/webmaster-tools/v1/searchanalytics/query) · [Google 取数与限制](https://developers.google.com/webmaster-tools/v1/how-tos/all-your-data)

## GSC（Search Console）

GSC 网页导出每张表最多 1,000 行，查询表不含匿名查询；查询与页面是分开的两张表，不含“查询 × 页面”组合。

### G-1 常规 3 个月

1. 效果 → 搜索结果；搜索类型：网页。
2. 日期：过去 3 个月。
3. 右上角“导出” → 下载 CSV。
4. 解压到 `data/gsc/<日期>/`（保留 `查询数.csv`/`Queries.csv`、`网页.csv`/`Pages.csv` 等）。

### G-2 对比模式

1. 日期 → “比较”标签 → 选“过去 28 天与上一时段比较”或“过去 3 个月与上一时段比较”。
2. 导出 CSV，解压到 `data/gsc/<日期>-compare/`。

### G-3 单页复查

1. 添加筛选：网页 → 网址完全匹配 → 填入目标 URL。
2. 日期 → 比较 → 自定义：发布后 28 天 vs 发布前 28 天。
3. 导出到 `data/gsc/<日期>-recheck/`；文件夹内另建 `url.txt` 写明 URL。

### G-4 定位查询与承接页（可选）

只有词时：效果 → 搜索结果 → 查询完全匹配该词 → 网页（Pages）标签，按同一搜索类型和窗口导出页面表。没有可见页时保留“待定位”。已有目标页时反向操作，精确筛选页面后在 Queries 标签导出该页可见查询。

### G-5 网页索引报告（需核对索引数量或原因时）

1. 编制索引 → 网页 → 右上角“导出” → 下载 CSV。
2. 解压到 `data/gsc/<日期>-index/`（含 `图表.csv`/`Chart.csv`、`严重问题.csv`/`Critical issues.csv` 等）。
3. 需要具体 URL 时，点开某个原因（如“已抓取 - 尚未编入索引”）再导出示例列表，存入同一文件夹的子文件夹。

### G-6 搜索生成式 AI 表现报告（按需 / 每月，未达门槛则记缺失）

1. 效果 → 搜索生成式 AI 功能（覆盖 AI Overviews 与 AI Mode；若左侧无此入口，记“展示不足或未启用”，不强行推算）。
2. 选择与当期一致的 28 天或对比窗口，导出 ZIP/CSV（含按日、按页、按国家、按设备的 `Clicks / Impressions / CTR`，无 Query 与 Position）。
3. 存入 `data/gsc/<日期>-genai/`。该数据已包含在 Web 总表现中，不可与 G-1/G-2 相加。

## SEMrush

每个目标市场（数据库）单独导出，文件名保留 SEMrush 默认名称（含域名与数据库代码）。

### S-1 Organic Positions（需补市场机会时）

1. Organic Research → 输入本站域名 → 选择数据库（如 US、UK、AE）。
2. Positions 标签 → Export → CSV（全部行）。
3. 存入 `data/semrush/<日期>/`。

### S-2 Keyword Gap（规划新内容时）

1. Keyword Gap → 第一栏本站，其余填 2–4 个竞品域名（每次向用户确认竞品）。
2. 选择数据库；结果中选 All 或 Missing/Weak → Export → CSV。
3. 存入同一文件夹；运行脚本时加 `--domain <本站域名>`。

### S-3 Position Changes（可选）

排名变化排查时导出 Lost/Declined，用于和 GSC 下降表交叉核对。

### S-4 Backlinks（每季度）

1. Backlink Analytics → 输入本站域名。
2. 记录概览中的 Referring Domains、Backlinks 与新增/丢失趋势（截图或手抄到 `scorecard.md`）。
3. Referring Domains 标签 → Export → CSV，存入 `data/semrush/<日期>/`。

### S-5 Backlink Gap（每季度）

1. Backlink Gap → 第一栏本站，其余填 2–4 个竞品（每次向用户确认）。
2. 选择“Best”或“Unique”视图 → Export → CSV，存入同一文件夹。
3. 交 [authority.md](../workflows/authority.md) 筛选可获得的来源。

## 重要 URL 清单

保存站点 sitemap（如 `/sitemap_index.xml` 下的产品与分类 sitemap）为 `data/urls.xml`，或手工列 `data/urls.txt`（每行一个 URL），只放应获得搜索展现的页面。
