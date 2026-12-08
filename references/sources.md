# 来源、范围和维护

方法ID及书籍覆盖保持可追溯：S01/S06在RFQ档案，S02–S05在content-operations。工业假设例子不变成其他网站事实。

本技能将来源分为：`书籍方法`、`当前官方资料`、`B2B业务改写`、`实验假设`。重要规则标明类别，不把模型推断归给作者或平台。书籍材料由用户提供，本文是面向任务的概括，不分发整书或大段摘录。

## 书籍材料

优先使用原生 EPUB 转换结果；PDF 只使用实际包含的章节。转录行号用于本机复核，移动或整理文件后应以章节标题/锚点定位。源文件可能有 OCR、图注和标题误序，模糊处回看 EPUB/PDF，不能把转换噪声升级成规则。

书籍逐项定位表 `book-coverage.md`、`art-epub-coverage.md` 及执行契约由维护者在技能外归档。源文件具体位置可记录在私有工作区根目录的 `.seo-geo/source-locations.md`。日常通过书名和稳定章节标题定位。

- **P** · Eli Schwartz, *Product-Led SEO*。
- **T** · Marcus Sheridan, *They Ask, You Answer*。
- **A** · Eric Enge、Stephan Spencer、Jessie Stricchiola, *The Art of SEO*，所用 EPUB 为八章 Fourth Edition Early Release，修订记录至 2023-03-14 Seventh Release。文件摘要 `955f81f2f6526c2021553e976d181fd3b87f8cb228ff1c356e1c126c2585a3bf`。以章节标题核对，元数据日期无法确认正式版出版。
- **A0** · 两章、149 页的旧 Early Release PDF，已与新 EPUB 第 1、7 章对照，保留 SF1–SF10 的溯源关系。

三本书不直接证明现代生成式搜索的优化规则；GEO 官方条目与实验另列。

覆盖与取舍（见维护归档）：P书9个编号章，T书67章，A书现有8章。A书新增加搜索基础、工具箱、规划、关键词、分析测量、审计排错六章；详细主题映射和旧新版本对应同在维护归档。本 EPUB 的第6、7、8章分别注明拟为正式版第7、8、9章，不能把8章视为完整正式版或连续最终章号。

覆盖分为三种不同检查：章/主题是否都有采用、合并或排除记录；提炼方法是否有来源和可执行表达；方法是否在代表任务中实际运行。前两项通过不代表所有方法都做过站点实验，更不代表排名或询盘增长。正文方法按任务分拆，主文件通过路由按需读取，不通过固定删除比例控制长度。

## 官方资料索引

条目保留各次核验日期：G2–G15、O1于2026-11-08；G16–G27于2026-11-09；G1、G29–G34于2026-11-10（并入G28至G1，不再维护重复条目）。2026-11-25以英文版官方文档为基准（中文`?hl=zh-cn`存在翻译滞后）复核G33并新增G35–G40；2026-11-30 依英文版更新日志页新增G41–G43（文档 RSS 当时只更新到 2026-11-23，以 HTML 日志为准）；2026-12-04 复核 G30（已上线 Clicks/CTR）并新增 G44（Search Analytics API `brandedClassification` 等更新）。使用变化频繁的政策/功能时重查相应官方来源。

| ID | 官方来源 | 支持的有限结论 |
| --- | --- | --- |
| G1 | [Google AI optimization guide](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide) | 非同质内容、用户任务与扇出查询扩页边界；索引/摘要与AI纳入资格；无专用AI格式或schema、Google忽略llms.txt；报告与控制入口另见G30/G31 |
| G2 | [People-first content](https://developers.google.com/search/docs/fundamentals/creating-helpful-content) | 原创增值、可核实的专业性、面向读者的评价框架 |
| G3 | [Structured data policies](https://developers.google.com/search/docs/appearance/structured-data/sd-policies) | 标记真实性、与可见内容一致、有效标记不保证展示 |
| G4 | [Technical requirements](https://developers.google.com/search/docs/essentials/technical) | Googlebot访问、成功响应、可索引内容为最低技术条件 |
| G5 | [noindex](https://developers.google.com/search/docs/crawling-indexing/block-indexing) | Google需能抓取才能看见noindex；robots不能代替noindex |
| G6 | [Canonicalization](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls) | canonical等为规范URL偏好信号；避免信号冲突 |
| G7 | [Title links](https://developers.google.com/search/docs/appearance/title-link) | 标题准确简洁、避免堆砌；不存在通用固定字符上限 |
| O1 | [OpenAI crawlers](https://developers.openai.com/api/docs/bots) | 搜索、训练和用户主动访问的代理与控制区别 |
| B1 | [Bing AI Performance 帮助](https://www.bing.com/webmasters/help/?topicid=9f8e7d6c) · [Citation Share 定义](https://blogs.bing.com/search/2026/6/New-AI-Visibility-Insights-in-Bing-Webmaster-Tools-Intents-Topics-Citation-Share-Compare/) | 2026-12-01 核验。Copilot、Bing 的 AI 摘要及部分合作集成的抽样可见引用。检索短语和页面视图可能采用不同抽样窗口。Citation Share 以同一短语下全体站点的可见引用为分母；点击、访问和排名各需独立证据 |
| B2 | [微软训练与 grounding 偏好公告及迁移时间表](https://blogs.bing.com/search/2026/10/your-content-your-choice-clearer-preferences-for-training-and-grounding/) | 2026-10-30 公布，2026-12-01 核验。2027-02-01 起随抓取采用新偏好；2027-03-01 起旧 NoArchive/NoCache 对这两种 AI 用途的作用终止。旧指令站点的过渡条件见 GEO 库“跨平台控制与取数” |
| P1 | [Perplexity Crawlers 与官方 IP 清单](https://docs.perplexity.ai/docs/resources/perplexity-crawlers) · [Cloudflare Bot Fight Mode 排障](https://developers.cloudflare.com/bots/troubleshooting/false-positives/) | 2026-12-01 核验。PerplexityBot 负责搜索发现，Perplexity-User 是用户发起的访问；各自核验 UA 与官方 IP。启用了 Cloudflare 的站点发生抓取异常时再查命中服务 |
| C1 | [Anthropic 爬虫及站点控制](https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler) | 2026-12-01 核验。ClaudeBot、Claude-SearchBot、Claude-User 用途不同。2026-10-30 起逐步采用基于 IETF aipref 草案的训练偏好；显式 ClaudeBot 规则优先。可见性和引用须按相应渠道实测 |
| G8 | [Multilingual/multi-regional sites](https://developers.google.com/search/docs/specialty/international/managing-multi-regional-sites) | 市场与语言分开；独立语言URL、明确正文语言、用户语言选择 |
| G9 | [Localized versions](https://developers.google.com/search/docs/specialty/international/localized-versions) | hreflang的语言组、自引用/回链、全限定URL与代码 |
| G10 | [Links](https://developers.google.com/search/docs/crawling-indexing/links-crawlable) | 可解析的链接与有意义的锚文本 |
| G11 | [JavaScript SEO](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics) | 抓取/渲染/索引不同阶段；源码不等于渲染结果 |
| G12 | [Product snippets](https://developers.google.com/search/docs/appearance/structured-data/product-snippet) | 目标富结果所需name与offers/review/aggregateRating，区别语义和展示资格 |
| G13 | [Manual actions](https://support.google.com/webmasters/answer/9044175) | 一方报告、处理范围与整改复审；流量下降本身不能证明人工处置 |
| G14 | [Security issues](https://support.google.com/webmasters/answer/9044101) | 安全报告与发现范围，不与人工处置或一般流量下降混同 |
| G15 | [Spam policies](https://developers.google.com/search/docs/essentials/spam-policies) | 现行违规判定需看目的、实际内容与行为，不能只按旧网站类别清单判定 |
| G16 | [Core Web Vitals](https://developers.google.com/search/docs/appearance/core-web-vitals) | 真实页面体验指标；普通HTTP耗时不能冒充CWV |
| G17 | [Search Console and Analytics](https://developers.google.com/search/docs/monitor-debug/google-analytics-search-console) | 搜索到达前与站内行为；点击不等于会话，比较时统一渠道与维度 |
| G18 | [Search Console dimensions](https://support.google.com/webmasters/answer/17011259?hl=en) | 匿名查询、行截断、canonical归属与筛选会影响汇总，查询行和不等于总量 |
| G19 | [GA4 attribution settings](https://support.google.com/analytics/answer/16291112?hl=en) | 事件范围归因设置不改变用户/会话范围维度；解释报表先查实际scope与设置 |
| G20 | [Keyword Planner metrics](https://support.google.com/google-ads/answer/3022575?hl=en) | 搜索量估计与设置/近似变体相关；Competition是广告主竞争，预测不是自然流量承诺 |
| G21 | [Google Trends data](https://support.google.com/trends/answer/4365533?hl=en) | 抽样与0–100相对指数；低量0不证明无需求，不同条件不可直接拼成绝对量 |
| G22 | [Disavow links](https://support.google.com/webmasters/answer/2648487?hl=en) | 大多数站点不需要；须考虑大量人为垃圾链接及已造成/可能造成的人工处置，非毒性分数阈值 |
| G23 | [Removals](https://support.google.com/webmasters/answer/9689846?hl=en) | 临时隐藏搜索结果，不等于永久删除、阻止抓取或互联网撤回 |
| G24 | [Paywalled content](https://developers.google.com/search/docs/appearance/structured-data/paywalled-content) | 想让搜索抓取/索引的订阅内容应按适用条件标记；不要求开放所有私有资料 |
| G25 | [Business Profile guidelines](https://support.google.com/business/answer/3038177?hl=en) | 真实顾客可到访地点或上门服务等资格；有工厂地址不自动符合资格 |
| G26 | [Faceted navigation](https://developers.google.com/crawling/docs/faceted-navigation) | 控制不必要参数组合抓取，先确定应存在的买方页面；抓取控制不等于移除已有索引 |
| G27 | [Redirects](https://developers.google.com/search/docs/crawling-indexing/301-redirects) | 永久/临时重定向按迁移持续性选择；按迁移用途选择状态，规范化信号结合实际平台状态判断 |
| G29 | [Using generative AI content](https://developers.google.com/search/docs/fundamentals/using-gen-ai-content) | 发布前人工事实核查包含正文及title/meta/alt/schema；搜索质量评估不直接决定排名；更新日期的含义见G33 |
| G30 | [Search Console Generative AI performance report](https://support.google.com/webmasters/answer/16984139) | 2026-12-04 复核。覆盖搜索中的 AI Overviews 与 AI Mode，现已包含 **Clicks、Impressions、CTR**（维度为 Pages、Countries、Dates、Devices，仍无 Queries 与 Position）；需满足展示门槛才可见，目前通过网页端导出 ZIP/CSV，尚未开放至 Search Analytics API；Web 总表现已含该数据，不可叠加 |
| G31 | [Search generative AI control](https://support.google.com/webmasters/answer/16908024?hl=en) | 默认包含；子属性默认继承，实际有效值需读取该属性及覆盖关系；不等同训练/全站索引控制 |
| G32 | [Review snippet guidelines](https://developers.google.com/search/docs/appearance/structured-data/review-snippet#guidelines) | 企业控制其自身评价时，LocalBusiness/Organization页面不具评价星级展示资格，含嵌入第三方组件；不将此范围套到具体产品的合规用户评价 |
| G33 | [Search documentation updates](https://developers.google.com/search/updates) | 2026-05-08条目明确FAQ富结果自2026-05-07停止展示；2026-06-15条目记录移除文档；2026-10-01条目为生成式内容指南文档更新及同步质量评估指南；2026-11-12/23/24分别新增搜索流量识别、后退按钮劫持FAQ、Ranking栏目与生成式AI控制/归因文档，均不用作文档之外的处罚启动日期 |
| G34 | [Snippet controls](https://developers.google.com/search/docs/appearance/snippet#how-to-prevent-snippets-or-adjust-snippet-length) | nosnippet控制页面摘要，max-snippet控制最大长度，data-nosnippet控制指定部分；按实际指令/范围检查 |
| G35 | [Control how your content is used for generative AI](https://developers.google.com/search/docs/fundamentals/gen-ai-controls) | 区分AI模型训练与部署后Grounding/RAG；提供Search Console AI控制、`Google-Extended`、`GoogleOther`、`nosnippet`/`data-nosnippet`/`max-snippet`、`noindex`五类可独立组合开关；付费墙可配`data-nosnippet`/`max-snippet`；预告2027年初支持`user-agent: __usage_ai-training` |
| G36 | [Attribution and factuality in Search generative AI features](https://developers.google.com/search/docs/fundamentals/gen-ai-attribution-factuality) | 说明AI Overviews/AI Mode经索引检索、query fan-out、grounding/corroboration选源加链及YMYL/安全护栏；重要信息须为可见纯文本、无实质改动不改页面日期；给出归因报错、改页/Removals、他站抢归因（syndication禁索引/canonical或DMCA）与局部禁摘四类处置 |
| G37 | [Identify Google Search traffic in analytics and logs](https://developers.google.com/search/docs/monitor-debug/identify-google-search-traffic) | Google搜索与Discover采用`origin` Referer策略（仅含协议与域名，不含查询词；Android Google App跳浏览器标签可为`android-app://com.google.android.googlequicksearchbox/https/www.google.com`）；列明Referer为空场景与客户端跳转覆盖Referer/丢`gclid`等与GSC无法1:1对平原因 |
| G38 | [Ranking principles](https://developers.google.com/search/docs/ranking/principles-for-ranking-results) & [Stay informed](https://developers.google.com/search/docs/ranking/stay-informed) | 蓝链、AI Overviews、图片、视频等统一以实用性（utility）与Honest Results Policy评估；重大更新由Search Status Dashboard/RSS预告与公告；建议待更新标为完成且至少累积一周更新后数据再评估GSC流量变化 |
| G39 | [Third-party SEO tools and advice](https://developers.google.com/search/docs/fundamentals/third-party-seo) | Google不评估或认证第三方SEO/AEO/GEO工具与服务；第三方无Google内部排名数据且不保证效果；以一方Search Console为准 |
| G40 | [Search docs updates RSS](https://developers.google.com/search/updates/search_docs_updates.rss) & [Search Status Dashboard Atom](https://status.search.google.com/en/feed.atom) | 官方文档变更与已确认排名事件的一手订阅源；可按需运行`../scripts/check-google-updates.mjs`比对增量（文档RSS偶尔略晚于HTML更新页） |
| G41 | [Troubleshoot crawling errors · page gone](https://developers.google.com/search/docs/crawling-indexing/troubleshoot-crawling-errors#pagegone) | 2026-11-27 更新。无同类替代的已删页面返回 404/410；多数 404 正常，不触发人工处置、不损害整体索引或排名；404/410 不降低抓取容量、已抓取的 404 不实质消耗抓取预算（5xx/429 才降低容量）；已删 URL 移出 sitemap；410 通常使复查抓取更少（索引上与 404 同等）；不用 robots.txt 屏蔽 404 URL；不把已删页面重定向到首页或做占位页（按软 404 处理），仅在有等价替代页时重定向 |
| G42 | [Sitemap index](https://developers.google.com/search/docs/crawling-indexing/sitemaps/large-sitemaps) & [Build a sitemap](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap) | 2026-11-27 更新。sitemap index 只能列出单个 sitemap，不支持嵌套 index；每站可在 Search Console 提交最多 500 个 index；HTML 网站地图可帮助导航，但不是可在 Search Console 提交的 sitemap 格式 |
| G43 | [December 2026 core update（Search Status Dashboard）](https://status.search.google.com/incidents/AXrqxXXdtSjj3672ux7X) | 2026-11-24 07:02 PT 预告，计划 2026 年 12 月发布；面板显示的“Active”是事件已开启，不等于已开始推送。评估影响前按 G38 等待标为完成并累积至少 1 周数据；使用前重查状态 |
| G44 | [Search Analytics API update (2026-11)](https://developers.google.com/search/blog/2026/11/search-analytics-api-update) · [API query](https://developers.google.com/webmaster-tools/v1/searchanalytics/query) | 2026-12-04 核验。新增 `brandedClassification`（`BRANDED`/`NON_BRANDED`，仅支持 `equals`，不可与 `query` 筛选同用，数据自 `2026-02-21` 起，仅向达到体量门槛的顶级属性返回，否则返回空行）、`type: webMultimodal` 与 `filterLists` 多国家/多设备筛选 |

G33核验定位：官方更新页的 **May 2026 → May 8 → Deprecating the FAQ rich result feature**、**June 2026 → June 15 → Removing documentation for the FAQ rich result feature**、**October 2026 → October 1 → Updated guidance on using generative AI content**、**November 2026 → November 12 → Added documentation on identifying traffic from Google Search**、**November 2026 → November 23 → Added an FAQ to the back button hijacking spam policy**、**November 2026 → November 24 → Added a ranking section to the Search Central documentation** 与 **Added documentation about generative AI controls and attribution**。这里分别记录功能停止日、公告日和文档变更日，不把它们混为一次算法或处罚上线。

G1为唯一AI优化指南条目；细分报告与属性控制统一参照G30/G31/G35/G36。站点设置的实查日期和有效值写入匹配项目档案，不放在通用参考中。按需核验英文全站入口或检查官方变更时，见 [Google Search Central 英文文档速查目录](google-docs-map.md) 与 [官方更新检查脚本](../scripts/check-google-updates.mjs)。

## 冲突与更新

先识别冲突类型：事实变更、不同平台、不同市场、不同采购任务还是方法假设。当前平台行为以当次官方资料和实际证据核验；原书框架保留为方法，不伪装成平台规范。用户的业务事实、公开范围与本次授权不得被书中案例替代。

修改规则时记录来源与核验日期；有明确失败才增补相应说明，不因单次个案堆积通用禁令。通过格式校验不能证明决策质量，实质改动要用代表任务重新验证。

## 有限资料怎样继续扩充

《The Art of SEO》新增EPUB已把可用范围从2章扩至8章，尚缺的最终版章节仍需对应原文才能纳入书籍覆盖。当前用官方文档补充必要技术执行，明确标为官方/工程流程，不将补充内容归给书籍。涉及其他搜索/AI平台时增加对应的一手来源与实测，不能把Google/OpenAI规则套给所有平台。新材料进入后重新核对章节、版本、方法冲突和受影响任务，不只往参考库追加摘录。
