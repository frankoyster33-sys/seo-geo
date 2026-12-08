# Google Search Central 英文文档速查目录

> **权威口径提示（遵循 SKILL.md `F6` 与验收案例 `E17`）：** 本目录基于 **2026-11-25** Google Search Central **英文版**文档结构整理。由于中文版（`?hl=zh-cn`）存在翻译滞后（例如 `2026-11-24` 新增的 Ranking 一级栏目与生成式 AI 控制/归因文档尚未同步至中文侧边栏），涉及最新规则核验时一律以英文原始 URL 为准。本索引仅用于定位一手原文，**不得仅因条目列在此表就宣称本次运行已核验**；核验最近变更可运行 `node scripts/check-google-updates.mjs`。

---

## 1. 搜索要素（Search Essentials）

| 决策主题 | 英文官方权威 URL | 对应 `sources.md` ID / 工作流 |
|---|---|---|
| 技术最低要求（访问/响应/可索引） | https://developers.google.com/search/docs/essentials/technical | `G4` / `technical.md` |
| 网络垃圾政策（含 scaled content abuse、后退按钮劫持 FAQ） | https://developers.google.com/search/docs/essentials/spam-policies | `G15` / `technical.md`、`page.md` |

## 2. SEO 与生成式 AI 基础（Fundamentals）

| 决策主题 | 英文官方权威 URL | 对应 `sources.md` ID / 工作流 |
|---|---|---|
| SEO 入门指南（基础原则） | https://developers.google.com/search/docs/fundamentals/seo-starter-guide | `research.md`、`page.md` |
| Google 搜索工作原理（抓取/索引/呈现） | https://developers.google.com/search/docs/fundamentals/how-search-works | `technical.md` |
| 创建实用、可靠、以人为本的内容 | https://developers.google.com/search/docs/fundamentals/creating-helpful-content | `G2` / `page.md` |
| 针对生成式 AI 搜索优化（RAG / query fan-out / `llms.txt`） | https://developers.google.com/search/docs/fundamentals/ai-optimization-guide | `G1` / `geo.md` |
| 使用生成式 AI 内容的指导 | https://developers.google.com/search/docs/fundamentals/using-gen-ai-content | `G29` / `page.md`、`geo.md` |
| 控制内容如何用于 Google 生成式 AI（5 类开关矩阵） | https://developers.google.com/search/docs/fundamentals/gen-ai-controls | `G35` / `references/geo.md` |
| 搜索生成式 AI 的归因与事实性（选源/加链/报错） | https://developers.google.com/search/docs/fundamentals/gen-ai-attribution-factuality | `G36` / `references/geo.md` |
| 第三方 SEO / AEO / GEO 工具与建议指南 | https://developers.google.com/search/docs/fundamentals/third-party-seo | `G39` / `geo.md`、`measurement.md` |
| 网站 SEO 长期维护 | https://developers.google.com/search/docs/fundamentals/get-started | `research.md` |
| 开发者搜索指南 | https://developers.google.com/search/docs/fundamentals/get-started-developers | `technical.md` |

## 3. 抓取与编入索引（Crawling & Indexing）

| 决策主题 | 英文官方权威 URL | 对应 `sources.md` ID / 工作流 |
|---|---|---|
| URL 结构（连字符 vs 下划线等） | https://developers.google.com/search/docs/crawling-indexing/url-structure | `technical.md` |
| 可抓取链接与锚文本 | https://developers.google.com/search/docs/crawling-indexing/links-crawlable | `G10` / `page.md`、`technical.md` |
| Sitemap 概览与制作 | https://developers.google.com/search/docs/crawling-indexing/sitemaps/overview | `technical.md` |
| Sitemap index（不支持嵌套）与 HTML 网站地图不可提交 | https://developers.google.com/search/docs/crawling-indexing/sitemaps/large-sitemaps<br>https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap | `G42` / `technical.md` |
| 抓取错误排查：已删页面、404/410 与抓取预算 | https://developers.google.com/search/docs/crawling-indexing/troubleshoot-crawling-errors#pagegone | `G41` / `technical.md` |
| `robots.txt` 入门 | https://developers.google.com/search/docs/crawling-indexing/robots/intro | `technical.md` |
| 规范化（`rel="canonical"`）与疑难排查 | https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls<br>https://developers.google.com/search/docs/crawling-indexing/canonicalization-troubleshooting | `G6` / `technical.md` |
| 移动优先索引 | https://developers.google.com/search/docs/crawling-indexing/mobile/mobile-sites-mobile-first-indexing | `technical.md` |
| JavaScript SEO 基础 | https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics | `G11` / `technical.md` |
| Robots Meta / `data-nosnippet` / `X-Robots-Tag` | https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag | `G34`、`G35` / `technical.md`、`geo.md` |
| `noindex` 阻止编入索引 | https://developers.google.com/search/docs/crawling-indexing/block-indexing | `G5` / `technical.md` |
| 从 Google 搜索移除页面（Removals） | https://developers.google.com/search/docs/crawling-indexing/remove-information | `G23` / `technical.md`、`geo.md` |
| 重定向与站点迁移 | https://developers.google.com/search/docs/crawling-indexing/301-redirects<br>https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes | `G27` / `technical.md` |
| 网站 A/B 测试规范 | https://developers.google.com/search/docs/crawling-indexing/website-testing | `measurement.md`、`technical.md` |
| 分面导航抓取控制 | https://developers.google.com/crawling/docs/faceted-navigation | `G26` / `technical.md` |

## 4. 排名与更新（Ranking，2026-11-24 新设独立栏目）

| 决策主题 | 英文官方权威 URL | 对应 `sources.md` ID / 工作流 |
|---|---|---|
| 搜索结果排名核心原则（utility 与公正政策） | https://developers.google.com/search/docs/ranking/principles-for-ranking-results | `G38` / `measurement.md` |
| 搜索排名系统指南 | https://developers.google.com/search/docs/appearance/ranking-systems-guide | `measurement.md` |
| 核心更新（Core updates） | https://developers.google.com/search/docs/appearance/core-updates | `measurement.md` |
| 垃圾信息更新（Spam updates） | https://developers.google.com/search/docs/appearance/spam-updates | `measurement.md` |
| 评价系统（Reviews system） | https://developers.google.com/search/docs/appearance/reviews-system | `page.md`、`measurement.md` |
| 跟踪排名更新预告与观察期 | https://developers.google.com/search/docs/ranking/stay-informed | `G38` / `measurement.md` |
| 提交排名变化反馈 | https://developers.google.com/search/docs/ranking/submit-feedback | `measurement.md` |

## 5. 搜索结果呈现与结构化数据（Search Appearance）

| 决策主题 | 英文官方权威 URL | 对应 `sources.md` ID / 工作流 |
|---|---|---|
| 搜索 AI 功能概览 | https://developers.google.com/search/docs/appearance/ai-features | `G1`、`G36` / `geo.md` |
| 标题链接（Title links） | https://developers.google.com/search/docs/appearance/title-link | `G7` / `page.md` |
| 搜索摘要控制（Snippets） | https://developers.google.com/search/docs/appearance/snippet | `G34` / `page.md`、`geo.md` |
| Core Web Vitals 与页面体验 | https://developers.google.com/search/docs/appearance/core-web-vitals<br>https://developers.google.com/search/docs/appearance/page-experience | `G16` / `technical.md` |
| 图片与视频最佳实践 | https://developers.google.com/search/docs/appearance/google-images<br>https://developers.google.com/search/docs/appearance/video | `page.md`、`technical.md` |
| 结构化数据通用准则与支持功能总表 | https://developers.google.com/search/docs/appearance/structured-data/sd-policies<br>https://developers.google.com/search/docs/appearance/structured-data/search-gallery | `G3` / `technical.md`、`page.md` |
| 商品片段 / 商家商品 / 多变体 | https://developers.google.com/search/docs/appearance/structured-data/product-snippet<br>https://developers.google.com/search/docs/appearance/structured-data/merchant-listing<br>https://developers.google.com/search/docs/appearance/structured-data/product-variants | `G12` / `technical.md`、`page.md` |
| 评价片段（含 LocalBusiness 自评限制） | https://developers.google.com/search/docs/appearance/structured-data/review-snippet | `G32` / `technical.md`、`SKILL.md` F7 |
| 付费墙内容标记 | https://developers.google.com/search/docs/appearance/structured-data/paywalled-content | `G24`、`G35` / `technical.md`、`geo.md` |
| 署名与发布/更新日期 | https://developers.google.com/search/docs/appearance/publication-dates | `G36` / `page.md` |

## 6. 监控与调试（Monitoring & Debugging）

| 决策主题 | 英文官方权威 URL | 对应 `sources.md` ID / 工作流 |
|---|---|---|
| 排查搜索流量下降 | https://developers.google.com/search/docs/monitor-debug/debugging-search-traffic-drops | `measurement.md` |
| 联合使用 Search Console 与 GA | https://developers.google.com/search/docs/monitor-debug/google-analytics-search-console | `G17` / `measurement.md` |
| 在分析与日志中识别 Google 搜索流量 | https://developers.google.com/search/docs/monitor-debug/identify-google-search-traffic | `G37` / `measurement.md` |
| 搜索运算符（`site:` 等限诊断用） | https://developers.google.com/search/docs/monitor-debug/search-operators | `technical.md` |
| 预防用户生成垃圾（UGC spam） | https://developers.google.com/search/docs/monitor-debug/prevent-abuse | `technical.md` |
| 站点安全问题指南 | https://developers.google.com/search/docs/monitor-debug/security | `G14` / `technical.md` |
| Google Trends 数据入门 | https://developers.google.com/search/docs/monitor-debug/trends-start | `G21` / `research.md` |

## 7. 特定网站指南（Specialty Guides）

| 决策主题 | 英文官方权威 URL | 对应 `sources.md` ID / 工作流 |
|---|---|---|
| 电商网站结构 / URL 设计 / 分页与增量加载 | https://developers.google.com/search/docs/specialty/ecommerce/help-google-understand-your-ecommerce-site-structure<br>https://developers.google.com/search/docs/specialty/ecommerce/designing-a-url-structure-for-ecommerce-sites<br>https://developers.google.com/search/docs/specialty/ecommerce/pagination-and-incremental-page-loading | `technical.md`、`research.md` |
| 电商优质评价撰写 | https://developers.google.com/search/docs/specialty/ecommerce/write-high-quality-reviews | `page.md` |
| 多区域与多语言网站 / `hreflang` / 语言自适应页 | https://developers.google.com/search/docs/specialty/international/managing-multi-regional-sites<br>https://developers.google.com/search/docs/specialty/international/localized-versions<br>https://developers.google.com/search/docs/specialty/international/locale-adaptive-pages | `G8`、`G9` / `technical.md`、`research.md` |
| 显式/成人内容网站指南 | https://developers.google.com/search/docs/specialty/explicit/guidelines | `technical.md` |
