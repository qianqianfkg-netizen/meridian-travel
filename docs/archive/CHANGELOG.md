# Changelog

本项目的所有重要变更都记录在这里。
格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

---

## [1.0.1] · 2026-12 · 三轮审计整改（安全 → 稳定性 → 性能瘦身）

v1.0.0 封版后按审计清单做了三轮整改。功能与视觉零变更，红线（四卡单行、纯文字首章、并集读取、三条 Vercel 铁律）全部保持。

### 第 1 轮 `a717e99` · 安全与一致性

- **BYOK 密钥隔离**：AI Key 只经请求头 / `lib/ai-runtime.ts`，不写 `.data`、不加 `NEXT_PUBLIC_` 前缀；`/api/ai/status` 只返回来源（`env` / `runtime` / `none`），不回显密钥。
- **口令边界补全**：配置 `APP_ACCESS_PASSCODE` 后，行程 GET、`/studio` 与 `/journeys` 的 SSR、以及全部 AI 路由都经 `middleware.ts` 校验；未配置时 fail-open，本地与 E2E 不受影响。
- **行囊墓碑删除**：删除写 `meridian:trips:tombstones:v1`，读取走 `mergeTripsWithTombstones`，不再用「列表里没有」表达删除；保存分「云端成功 / 本地成功」四种回执分别提示。
- **E2E 沙盒隔离**：`scripts/e2e-sandbox.js` 在 `os.tmpdir()` 另起 `MERIDIAN_DATA_DIR`，剔除全部外网凭据，工作区 `.data/` 永不触碰。

### 第 2 轮 `e35165b` · 稳定性与算法

- **55 秒共享预算**：`createAiDeadline(55_000)` 贯穿风物志多段生成，外网单请求仍 2.5–4 s，留 5 s 给 Vercel 60 s 上限收尾；reasoning 失控照旧降级重试。
- **城市级二分聚类**：经纬度按 2 位小数截断（`Math.trunc`）再查地名，`cityKeyOf` 做规范化城市键；锚点按时间排序后二分传播，200 张跨 6 城只需 3–6 次请求。
- **地球导入一致性**：指纹去重覆盖时间簇吸附路径；切语言只清非 demo 照片；EXIF 自切片渐进扫窗真正落地（64 KB → 512 KB）。
- **启动器加固**：`启动 Meridian.command` 改 `/api/health` 身份校验，`.data/` 改原子备份。

### 第 3 轮 · 性能与仓库瘦身

- **字体 42.30 MiB → 0.03 MiB**：`public/fonts/` 的 3 份完整 Noto Serif SC `.ttf`（44,353,536 B）换成 `@fontsource-variable/noto-serif-sc` 的 **101 个 WOFF2 分片**（可变字重 200–900，构建期不联网、运行期零 Google 请求），另加 3 个约 11 KB 的稀有字补充分片（34 字，含 `龗` U+9F97）。族名 `"Noto Serif SC"` 与变量 `--font-display-serif` 保持不变。
- **行程读取**：`getTrip(id)` 改为 Supabase 按 `id` 精确过滤（`?select=data&id=eq.<id>&limit=1`），不再全表拉 JSONB 后内存筛选；`/studio` 不再同一次渲染读两遍完整行程；`/journeys` 复用 SSR 首屏数据，不为水合再打一次全量 `/api/trips`，被动刷新（`focus` / `visibilitychange` / `storage`）加 30 s 节流与 in-flight 去重。
- **地球相册**：启动只读照片索引与各城市代表封面，点开相册或待落位面板时才按需取缩略图 / 预览 Blob；IndexedDB 写入合并为批量事务；预览 Blob 有容量预算淘汰；ObjectURL 所有权集中管理（含待落位 URL，卸载统一释放），迁移时显式交接，绝不在 state updater 内 `revoke`。
- **包体与世界时钟**：`maplibre-gl` 的 CSS 从 `app/globals.css` 下沉到实际用地图的两个组件，非地图页首载 CSS 变小；行囊非首屏封面 `loading="lazy"`；`Intl.DateTimeFormat` 按时区缓存，页面不可见时暂停每秒 tick。
- **路线**：拖拽重算用 `AbortController` 取消过期请求，客户端与服务端缓存均设 200 条上限（FIFO），键改为精确经纬度，避免不同点位复用同一路径几何。
- **死代码清理**：删除 `hooks/use-route.ts`、`components/studio/ai-atoms-dialog.tsx`、`components/studio/library-panel.tsx`（`categoryMeta` 抽到 `lib/studio/category-meta.ts`）、`MapPanel` 别名，以及 60 余个零引用导出、`ai-generation.ts` / `ai-prompts.ts` 的旧 `generateBriefing` / `generateAtoms` 分支、`globals.css` 中无引用的旧样式类；`completeSingle` 与其归一化辅助、真实文本心跳、Tavily 路径全部保留。

---

## [1.0.0] · 2026-11-18 · 生产封版

Meridian 从「四个能跑的模块」收敛为一个**可交付的生产版本**。这一版的重点不是加功能，而是把四个月迭代里踩过的坑固化成约束，交给下一个接手的人。

### 新增 · 交接文档与工程基线

- **`AGENTS.md`**：面向 AI / 工程师的交接手册，含美学规范、目录与模块地图、三条 Vercel Serverless 铁律、双写持久化协议、3D 地球相册算法，以及一份提交前检查清单。
- **`CHANGELOG.md`**：本文件，记录版本里程碑。
- **`.env.example` 重写**：覆盖 LLM（含 DeepSeek 推荐端点与 `deepseek-chat` 默认模型）、Vision 独立端点、Tavily、Supabase 三键、内测口令与限流、运行时开关；只写变量名与注释，**不含任何真实密钥**。
- **`.gitignore` 加固**：补齐 `/tmp/`、`/.tmp/`、`*.bak`、`*.orig`、`*.rej`、`tmp*`、`test-*`，并将设计工具产物（`.oil-ui/`、`explore/`、`style-explorer.html`）排除在版本控制之外。
- `package.json` 版本号 `0.2.0` → **`1.0.0`**，打 annotated tag `v1.0.0`。

### 变更 · 冗余代码修剪

- 清除全部 **26 条** `noUnusedLocals` / `noUnusedParameters` 告警（`npx tsc --noEmit --noUnusedLocals --noUnusedParameters` 现为零输出）。涉及 15 个文件：未使用的图标 import、未读的 state、未消费的函数参数、被迁移后遗留的 EXIF 辅助函数、以及永不进入的分支。
- 删除 `lib/server/atom-generation.ts` 中已无调用方的 `filterByArea()`；`cachedNotice()` 去掉未使用的 `kind` 参数。
- **彻底移除风物志第一章的地图遗留物**：删除 `GeographyFeatureSchema` / `GeographyFeature` 类型 / `geography.features` 字段及其在 `lib/server/briefing-lenient.ts` 的构建逻辑、`lib/briefing-extras.ts` 的 10 国 `features` 数据、两份测试 fixture 中的同名数据。第一章现在只渲染 `<p>` 段落（`data-testid="geography-prose"`）。`scripts/e2e-briefing.js` 持续断言 `geography-map-card` 与 `geography-maplibre` 均不存在。
- 确认「初见山河 · 核心地标」为**固定 4 张单行卡片**（`.slice(0, 4)` + `grid-cols-2 lg:grid-cols-4`）。
- 删除 **546 行的离线世界地名字典** `lib/globe/offline-places.ts`（`distanceKm` / `lookupOfflinePlace` / `formatOfflineRegion` / `OFFLINE_PLACE_COUNT` 四个导出全仓零引用）。`0c2e2d3` 的城市级重构把它的三个调用点全删了，只留下文件本身，而 README / AGENTS.md 仍在承诺「离线时内置字典可用」。删掉后行为零变化，文档与实现恢复一致：断网时照片保留、标签退化为 `12.35°N, 45.68°W` 坐标。
- 业务代码中 `console.log` 计数为 **0**；`console.warn` / `console.error` 保留 31 处用于线上可观测性。

### 变更 · 文档同步

- `README.md` 全面对齐 v1.0.0 实现：修正「第一章左文右卡 / 地形图卡」「4–6 张地标卡」「两阶段区县级聚类」等已过时描述；新增「双写 + 并集」的我的行囊说明、DeepSeek 三条硬规则、以及地球相册的城市级 / 二分法 / 时间簇落位章节。
- 目录索引补齐 `lib/trips-local.ts`、`lib/image-fallbacks.ts`、`components/ui/safe-image.tsx`、`lib/globe/exif.ts`、`lib/globe/prefs.ts`、`lib/globe/place-cache.ts`、`components/globe/unplaced-clusters-panel.tsx`。

### 修复 · 地球相册

- **EXIF 深扫只剩文档不留代码**：`0c2e2d3` 把 EXIF 逻辑从 `lib/globe/photo-scanner.ts` 拆到 `lib/globe/exif.ts` 时，把「64KB → 512KB 二次扫描」漏掉了，`HEADER_SCAN_BYTES` 变成零引用常量，文档与实现脱节。现在真的实现了**自切片渐进扫窗**：`EXIF_SCAN_WINDOWS = [64 * 1024, 512 * 1024]`，`file.slice()` 出有界 buffer 再 `exifr.parse()`，命中即停。顺带纠正一个写反的旧注释：`chunked: false` 的语义是「不读取超出 firstChunkSize 的后续块」，照抄会制造它声称要修的 bug。
- **切语言会永久抹掉演示相册**：`changePlaceLanguage()` 原本把所有照片的 `city / country / geocodeSource` 清空重解析，而演示足迹的标签是写死的、离线地名表又只有中文，切一次英文演示相册就再也回不来。现在只清非 demo 照片。
- **无 GPS 相机照重复导入会多出一条**：时间簇吸附（absorption）路径绕过了指纹去重，同一张照片第二次导入会从 2 张变 4 张。现在合并时按 `fingerprint ?? id` 去重。

### 验证

- `pnpm typecheck` → 0 错误
- `pnpm build` → 0 错误（`/globe` 70.6 kB、`/studio` 87.7 kB、`/briefing` 21.1 kB、`/journeys` 9.15 kB，middleware 27.1 kB）
- `npx tsc --noEmit --noUnusedLocals --noUnusedParameters` → 零输出
- `node scripts/e2e.js`（基线 21 项）→ **21/21 通过**
- `node scripts/e2e-globe.js` → **已知缺口，本版未通过**。脚本没跟上城市级重构（demo 已从 8 行政区变 24 张 / 6 城市），且离线导入段一旦全程断网就只能拿到坐标桶 `34.99°N, 135.78°E`，要变成城市级真测试得先给 `/api/geocode` 打桩。README / AGENTS.md 第七节均已如实标注，未用恒真断言或 try/catch 掩盖。

---

## [0.2.0] · 2026-11 · 地球相册城市级重构

### 新增

- **EXIF 多级提取**（`lib/globe/exif.ts`）：`exifr.gps()` 快扫 → `exifr.parse()` 深扫 → `dmsToDecimal()` 带符号转换；`validCoords()` 拒绝越界坐标与 null island。时间戳按 `DateTimeOriginal → CreateDate → ModifyDate → file.lastModified` 回退，并保留「相机墙钟 + 本地偏移」。（本版深扫尚未做渐进扫窗，1.0.0 补齐。）
- **城市级地名收敛**：精度固定为 `City + Country`，`normalizedPlace()` 强制清空 district，消灭「塞拉耶佛 · 旧格拉德」这类区县级噪音。语言支持 EN / 中文 双向切换（`lib/globe/prefs.ts`，IndexedDB 存储）。
- **二分法逆地理编码**：按时间排序后每 8 小时打一个探针，`propagate(lo, hi, placeLo)` 两端 ≤ 25km 直接填充，跨城递归 `mid`。跨 6 城的 200 张照片从 200 次请求降到 3–6 次。
- **GPS 落位与查地名解耦**：地名接口全挂也不丢照片，退化为 `12.35°N, 45.68°W` 坐标标签。
- **无 GPS 相机照吸附**（`planPendingPlacement`）：双端同城 24h 夹逼 → `auto-day`；±4h 最近锚点 → `auto-day`；其余按自然日 + ≤6h 间隔聚成待指定簇 → 人工批量赋城 → `time-cluster`。
- **待指定城市面板**（`components/globe/unplaced-clusters-panel.tsx`）：按簇批量赋城，赋能后自动合并同名城市。
- **重扫全部照片**（`globe-rescan`）：清地名缓存 + 清待落位 + 重新提取 EXIF。
- **11km 网格地名缓存**（`lib/globe/place-cache.ts`）：0.1° 网格、按语言分键，重复打开秒开。

### 修复

- **带 COM 填充的相机照片漏读 GPS**：exifr 的增量 Blob reader 只读 `firstChunkSize`（浏览器 64KB），解析器以为「段都不在了」就提前收手，把写在 72KB 之后的 GPS 整段漏掉。注意 `chunked: false` 的语义恰好相反（"do not read beyond firstChunkSize"），照抄会制造同一个 bug。改为**自切片渐进扫窗**：`file.slice()` 出有界 buffer 再交给 exifr，窗口 `EXIF_SCAN_WINDOWS = [64 KB, 512 KB]`，拿到坐标或元数据即停。
- **`e2e:globe` 静态隔离断言失败**：该脚本禁止 `app/globe` / `components/globe` / `lib/globe` 出现 `localStorage`，而语言偏好原本写在 localStorage。新增 `lib/globe/prefs.ts` 改存 IndexedDB，回归修复。
- **照片重建无限循环**：build effect 原先用对象引用比较判断照片是否变化，导致页面卡死、按钮点不动。改为比较 `id / city / country / geocodeSource`。
- **待落位面板永远为空**：`planPendingPlacement` 的锚点未排除演示照片，24 张 demo 帧把真实相机照全吞了。锚点现排除 `photo.demo`。

---

## [0.1.2] · 2026-11 · 行囊同步与图片韧性

### 新增

- **行程双写**：Studio 保存时同时写服务端（Supabase `trip_projects`，形状 `{ id, data, updated_at }`，失败回退 `.data/trips.json`）与浏览器 `localStorage["meridian:trips:local:v1"]`；写入后派发 `meridian:trips-updated` 事件。
- **`lib/trips-local.ts`**：`readLocalTrips()` / `mergeTrips(remote, local)`（按 id 并集、`updatedAt` 新者胜）/ `saveLocalTrip()` / `removeLocalTrip()` / `emitTripsUpdated()`。
- **跨页实时刷新**：`/journeys` 监听 `meridian:trips-updated`、`window.focus`、`storage`、`visibilitychange`。
- **`/studio?trip=<id>` 深链水合**：服务端未命中时从本地镜像载入（toast「已从浏览器缓存载入行程」）。
- **多级图片兜底**：`components/ui/safe-image.tsx` 支持 `fallbacks[]`，`onError` 逐个前进；`lib/image-fallbacks.ts` 提供 11 张固定 Unsplash curated 池 + 确定性轮换，覆盖「初见山河」与原子封面。

### 修复

- **保存了却看不见**：Studio 只写单条旧 key `meridian:studio:last-trip:v1`，而行囊只读服务端。改为双写 + 并集合并 —— Supabase 返回 `[]`、报错或 RLS 拦截时，本地行程不再消失。
- **景点图 404 裂图**：主图失败时无兜底。改为「主图 → Wikimedia 备用 → curated 池 → 本地 SVG」梯子，并加 2.5s 挂起超时（CDN 卡住不触发 `onError`）。
- **Supabase upsert 静默失败**：告警文案明确为 `[store] Supabase trip_projects upsert failed; persisting to file fallback instead:`。

---

## [0.1.1] · 2026-10 · AI 稳定性三修

### 修复

- **`Expected object, received array`**：模型顶层输出形状不稳定直接让整次生成失败。新增 `normalizeJsonRoot(parsed, { arrayKey, expectRootArray })` 兼容 Object / Array。
- **reasoning 烧穿 token 预算**：思考模型的 `reasoning_content` 吃掉全部 `max_tokens`，`content` 为空、`finish_reason: length`。双重防线：模型名命中 `deepseek-reasoner|deepseek-flash|r1|thinking` 时映射回 `deepseek-chat`（除非 `LLM_ALLOW_REASONING=1`）；运行时检测 `reasoningRunaway` 直接抛 `LlmTruncatedError` 并降级重试，绝不解析半截英文草稿。
- **`response_format: json_object` 导致空响应**：DeepSeek 端点不再发送 `response_format`，改为 Prompt 引导 + `extractAndParseJson()` 宽容提取（直接 parse → 剥代码围栏 → 截首尾花括号 → 截首尾方括号）。
- **中文弯引号污染 JSON**：由上述宽容提取链路覆盖。

---

## [0.1.0] · 2026-10 · 模块一至四

### 新增

- **国家风物志 `/briefing`**：10 国离线档案（日本、土耳其、柬埔寨、肯尼亚、老挝、秘鲁、冰岛、法国、意大利、摩洛哥）+ 任意国家 AI 实时生成；Hero 5 宫格（含宗教信仰）、双时钟、实时汇率、禁忌胶囊、美食图鉴、`speechSynthesis` 中文朗读、四章深度速写、「初见山河」地标图鉴、「带着它去造物台」种子交接。
- **造物工作台 `/studio`**：双模式原子采集（目的地搜索 / 粘贴攻略拆解）、景点深度档案抽屉、餐厅正负向口碑标签、心愿单、A/B/C 批量导入、`@dnd-kit` 多日拖拽时间轴、酒店续住继承、车程自动重算（OSRM → Haversine 降级）、三模票据录入（图片 Vision OCR / 12306 文本 / 手动）、MapLibre 实时联动地图。
- **我的行囊 `/journeys`**：画廊筛选、三合一封面选择器、只读行程单、`window.print()` 打印样式、深链分享。
- **多级缓存**：Supabase `country_briefings` / `destination_atoms` → `.data/briefings.json` / `atoms.json`，重复搜索零 Token 秒开。
- **schema-first**：所有 API 契约、数据结构、AI 输出统一 zod 校验。
- **零配置可跑**：未配 Supabase 落 `.data`，未配 AI Key 走离线演示档案并在界面明确标注。

---

## [0.0.x] · 2026-09 · 基础设施

### 新增

- Next.js 14 App Router + TypeScript strict + Tailwind + Zustand 骨架。
- **只读文件系统降级**（`lib/server/data-dir.ts`）：Vercel / Lambda 上自动把 `.data` 迁到 `os.tmpdir()/.data`，并在 `ENOENT / EROFS / EACCES / EPERM` 时二次重试。
- **60 秒硬上限**：`vercel.json` 统一 `maxDuration: 60`，每个路由文件另保留 `export const maxDuration = 60;`；慢操作 `Promise.all` 并发；外部 HTTP 全部带超时与降级。
- **内测口令锁**：`APP_ACCESS_PASSCODE` + Edge middleware + 30 天 `HttpOnly` Cookie + 毛玻璃解锁弹窗 + 解锁后自动重放请求；未设置口令时 100% 放行。
- **IP 滑动窗口限流**：AI 接口每 IP 每分钟上限，本地回环自动放宽。
- **3D 地球相册 `/globe`** 初版：本地导入、EXIF GPS、IndexedDB 缩略图、Supercluster 合并/拆分、区域相册抽屉与灯箱、24 张本地生成演示足迹。
