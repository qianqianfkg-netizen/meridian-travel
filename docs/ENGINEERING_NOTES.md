# ENGINEERING_NOTES.md · Meridian 工程细节

> 本文件保留封版时不可丢的工程约束：三条 Vercel Serverless 铁律、双写持久化与并集读取、3D 地球相册算法、本地验收边界。
> 红线摘要见 [AGENTS.md](../AGENTS.md)，动态状态见 [PROGRESS.md](../PROGRESS.md)，版本记录见 [docs/archive/CHANGELOG.md](archive/CHANGELOG.md)，用法见 [README](../README.md)，旧版完整说明见 [README_LEGACY](archive/README_LEGACY.md)。
> 内容来自 v1.0.0 封存时的 `AGENTS.md` 第一至七章；未经代码核对不要改写其中的行号与常量。

---

## 一、项目定位与美学规范

### 1.1 定位

Meridian 是一个**四域联动的旅行全生命周期工作台**：

```
国家风物志 /briefing  →  造物工作台 /studio  →  我的行囊 /journeys  →  地球相册 /globe
     「去哪、为什么去」      「把素材排成日程」       「收好、随时回看」      「把照片放回地球」
```

技术底色：Next.js 14 App Router + TypeScript + Tailwind + Zustand + zod（schema-first）+ 免费地图栈，**零配置可跑**。

### 1.2 美学：Monocle 式暗黑琥珀高定杂志

| 维度 | 规范 |
| --- | --- |
| 气质 | 《Monocle》/《Kinfolk》的成人旅行特刊：冷静、克制、有纸张质感，不网红、不炫技、不满屏 emoji |
| 底色 | 暖白纸张（浅色）与深墨（暗色）双主题；卡片细边框 `border-border/60`，圆角克制，阴影极浅 |
| 主色 | 琥珀 `--accent`（`#c8842c` 系），只用于强调关键信息与交互焦点，绝不铺大面积背景 |
| 字体 | 展示字体 `--font-display-serif`（自托管 Noto Serif SC **可变字重 200–900 的 WOFF2 分片**，见 §五）；正文字体走无衬线；**章节字号必须严格小于栏目标题字号**，禁止中文伪斜体 |
| 图片 | 一律 magazine 质感：4:3 或 16:9 大图 + 多层暗色渐变压字；页面内显示真实署名 |
| 动效 | 若有似无。滚动淡入、抽屉滑出、地球缓慢自转；不做弹跳、不做炫光 |

### 1.3 文案

- **克制、文学感、信息密度高**。一句 `oneLiner` 要能独立成句、像杂志图注。
- 禁用词：`超赞`、`必打卡`、`YYDS`、`绝绝子`、`一键三连`、`宝子们`。
- 界面文案与 AI Prompt 的中文语感保持一致：从句少、意象具体、不堆形容词。
- 错误提示必须说清「发生了什么 + 下一步怎么办」，例如「模型把 token 耗尽在 reasoning 上，已触发极速降级重试」。

### 1.4 两条硬约束（回归即事故）

1. **「初见山河 · 核心地标」固定 4 张单行卡片。**
   `components/briefing/iconic-highlights.tsx` 第 58 行 `.slice(0, 4)`，第 84 行 `grid grid-cols-2 gap-3 lg:grid-cols-4`。
   不许改成 4–6 张、不许折两行、不许横向滚动。

2. **风物志第一章「山川与疆域」是纯文字，严禁加回地图。**
   曾经有一个 `GeographyMapCard`（MapLibre 地形视窗），已彻底移除。现在第一章只渲染 `<p>` 段落（容器 `data-testid="geography-prose"`）。
   `scripts/e2e-briefing.js` 会断言 `data-testid="geography-map-card"` 与 `data-testid="geography-maplibre"` **都不存在**。
   为这个地图卡服务的 `GeographyFeatureSchema` / `geography.features` 数据字段也已一并删除；**不要重新引入** `components/briefing/` 下的任何地图子组件。

---

## 二、AI 引擎与 Vercel Serverless 防坑铁律

这三条是本项目最贵的教训，**每条都对应一次线上事故**。

### 铁律 A · 文件系统只读

Vercel / Lambda 把部署包挂载在 `/var/task`，**只读**。直接 `fs.writeFile(".data/...")` 会抛 `ENOENT`。

- 唯一入口：`lib/server/data-dir.ts` 的 `ensureDataDir()` / `writeDataFileAtomic()` / `readDataFile()`。
- 它会在 `process.env.VERCEL`、`AWS_LAMBDA_FUNCTION_NAME`、`AWS_EXECUTION_ENV` 命中时自动切到 `os.tmpdir()/.data`（即 `/tmp/.data`）；二次保险是任何 `ENOENT` / `EROFS` / `EACCES` / `EPERM` 也切过去并重试一次。
- `/tmp` 是**实例级、冷启动重置**的。所以：
  - 行程 / 缓存这类需要跨实例持久化的数据 → 必须配 Supabase。
  - 用户的 AI Key 这类必须活过冷启动的数据 → 走 `lib/ai-runtime.ts` 的请求头回传（浏览器 BYOK），不依赖磁盘。
- **禁止**在新代码里出现裸 `fs.writeFile("./.data/...")` 或 `process.cwd() + "/.data"`。

### 铁律 A′ · BYOK 密钥隔离

AI Key 有两条合法通道，**都不落盘**：

1. **服务端环境变量**（`LLM_API_KEY` / `LLM_VISION_API_KEY`）——部署者自己的 Key，只存在于 Vercel 环境变量里。
2. **浏览器 BYOK**（`lib/ai-runtime.ts`）——用户在「AI 设置」里填的 Key 通过请求头随每次调用回传，服务端只在当次请求内使用。

边界：

- 任何 Key 都**不得**加 `NEXT_PUBLIC_` 前缀（那会被打进客户端 bundle），也不得写进 `.data/`（Serverless 冷启动即丢，等于把密钥写进一个会被别人读到的临时目录）。
- `GET /api/ai/status` 只暴露「有没有配 / 哪个来源 / 模型名」；来源枚举是 `env | runtime | none`，永远不回显 Key 本身。
- 配置 `APP_ACCESS_PASSCODE` 后，`middleware.ts` 统一拦截：AI 生成路径（`/api/briefing/**`、`/api/atoms/**`、`/api/ocr/**`、`/api/ai/test`）、**全部**行程路径（`/api/trips`、`/api/trips/*`，含 GET）、以及 `/api/ai/config` 的写动词。口令校验走 `x-access-passcode` 请求头或 `PASSCODE_COOKIE`（30 天 HttpOnly 会话）。
- 服务端 SSR 也要认口令：`app/studio/page.tsx` 与 `app/journeys/page.tsx` 在渲染前校验 `PASSCODE_COOKIE`，未解锁就**不读**行程，直接给空首屏 / 演示档案。中间件只管 API，SSR 的 HTML 里同样不能漏出行程标题。
- 无口令时一律放行——这是刻意的 fail-open，保证本地开发与 204 条 E2E 断言无需任何改动。

### 铁律 B · 60 秒硬上限

Vercel Hobby 计划函数最长 60s，超时直接 504，前端只看到「生成失败」。

- `vercel.json` 里 `app/api/**/*.ts` 统一 `maxDuration: 60`，**并且**每个路由文件顶部保留 `export const maxDuration = 60;`（两道保险，缺一不可）。
- 慢操作必须并发：`Promise.all([research, fx])`、`Promise.all([metaDraft, deepDiveDraft])`、`Promise.all(iconicHighlights.map(...))`。
- Prompt 里要**精简字数**：风物志四章正文、素材库单卡描述都有明确长度上限，别让模型写论文。
- 外部检索（Tavily）是头号超时来源：默认**跳过**，仅在显式开启且已有 Key 时启用，且必须带 2.5s 级超时。
- 任何外部 HTTP 都要有超时 + 降级：Wikimedia 2.5s、OSRM 2.5s、汇率 2.5s、逆地理编码 2–4s。

**B-1 · 55 秒共享预算（比 60s 更早收手）。**
`lib/server/llm.ts` 的 `createAiDeadline(timeoutMs)` 返回 `{ signal, remainingMs(minimumMs) }`：一个 `AbortController` 加一个 `setTimeout(…, timeoutMs)`（`timer.unref()` 不吊住进程）。`/api/briefing` 的三条入口与 `/api/atoms/*` 都用 `createAiDeadline(55_000)`，然后把**同一个** deadline 沿调用链往下传：

- 每一跳 LLM 调用前用 `remainingMs(最小额度)` 收窄自己的超时，剩余预算不够就直接失败而不是硬等到 504；
- `abortSignalFor(deadline, timeoutMs)` 优先用 deadline 的 signal，没有才退到 `AbortSignal.timeout(...)`；
- 留出的 5 秒用于「降级重写 / 回退离线档案 / JSON 序列化」——超时了还得有话说。

不要把 deadline 写成模块级单例：它是**单请求**的生命周期对象，跨请求复用会让一个慢请求提前掐死另一个。

### 铁律 C · JSON 输出与思考模型

**C-1 严禁 `response_format: { type: "json_object" }`。**
DeepSeek 在复杂嵌套 schema 下会因此返回空 `content` 或 `finish_reason: length`。正确做法：

- 认端点：`isDeepSeekBaseUrl(config.baseUrl)` 为真时**不发送** `response_format`（见 `lib/server/llm.ts` 约 420 行）。
- 靠 **Prompt 引导**：system 里注入 `ensureJsonInstruction()`，明确「只输出 JSON，不要 markdown 代码块，不要解释」。
- 靠 **宽容提取**：`extractAndParseJson(raw)` 会依次尝试直接 parse → 剥 ```json 围栏 → 截取首个 `{` 到末个 `}` → 截取首个 `[` 到末个 `]`。

**C-2 必须处理 reasoning 失控。**
DeepSeek 思考模型会把整个 `max_tokens` 烧在 `reasoning_content` 上，`content` 为空、`finish_reason: length`。两道防线：

- 模型名兜底：`lib/server/ai-config.ts` 的 `REASONING_MODEL_PATTERN`（`deepseek-reasoner|deepseek-flash|r1|thinking` 等）命中时，除非 `LLM_ALLOW_REASONING=1`，否则映射回 `deepseek-chat` 并 `console.warn`。
- 参数兜底：DeepSeek 端点且未开 `LLM_ALLOW_REASONING` 时，请求体附加关闭思考的参数；若上游拒绝这些参数，`chatJson` 去掉参数重试一次。
- 运行时检测：`lib/server/llm.ts` 判定 `reasoningRunaway`（`content` 空 + reasoning 超长 + `finish_reason: length`）时，**绝不解析半截英文草稿**，直接抛 `LlmTruncatedError` 并带 `reasoningRunaway` 标记，让上层立刻用非思考模型极速重试。

**C-3 必须保持 `normalizeJsonRoot` 的宽容性。**
模型有时输出顶层 Object、有时输出 Array（多国联游时尤其常见）。`normalizeJsonRoot(parsed, { arrayKey, expectRootArray })` 负责把两种形状归一，**不要为了「类型干净」把它删掉或改成严格模式**。历史事故：`Expected object, received array` 直接让整次生成失败。

**C-4 其他已知坑**

- 模型返回的 JSON 里会出现中文引号 / 弯引号导致 `JSON.parse` 失败 → 已由 `extractAndParseJson` + `normalizeJsonRoot` 覆盖，新增解析路径必须复用它们。
- **绝不相信模型给的图片 URL**：一律由后端调 Wikimedia Commons API 解析真实图片，写入 `image` / `imageCredit`。
- 生成失败时，有离线档案就回退并**明确标注原因**，没有就报错，**不许伪装成 AI 成功**。

---

## 三、双写持久化与行囊同步

### 3.1 双写

Studio 点「保存行程」时，**同时**写两处：

1. 服务端：`POST /api/trips` → `lib/server/trip-store.ts` → Supabase `trip_projects`（`{ id, data, updated_at }` 形状）→ 失败回退 `.data/trips.json`。
2. 浏览器：`lib/trips-local.ts` 的 `saveLocalTrip()` → `localStorage["meridian:trips:local:v1"]`（旧版单条 key `meridian:studio:last-trip:v1` 继续写，兼容老版本）。

写完立刻 `emitTripsUpdated()` 派发 `window` 自定义事件 `meridian:trips-updated`。

**双写回执必须分别汇报。** `components/studio/studio-client.tsx` 的 `save()` 把两次写入的结果分开处理：

- 云端成功 + 本机成功 → toast「已同步云端 · 行程已写入服务器并保存在本机」；
- 云端成功 + 本机失败（配额满 / 隐私模式）→ toast 降级为「仅同步云端」并附带失败原因；
- 云端失败 + 本机成功 → toast「仅保存在本机 · 稍后可重试云端同步」；
- 两边都失败 → 报错并给出可操作提示。

不要为了「界面干净」把四种结果合并成一句「保存成功」——那会让用户以为换了设备还能看到行程。

### 3.2 读取必须并集（**最重要的一条**）

「我的行囊」`/journeys` 读取时：

```
mergeTrips(remoteTrips, localTrips)  // by id，updatedAt 新者胜
```

- **绝不允许** Supabase 返回 `[]`、报错、或 RLS 拦截，就把本地 localStorage 里的行程藏起来。
- 合并结果永远以「两边并集」为准；同 `id` 冲突时比 `updatedAt`，新的赢。
- 任何一处 `JSON.parse` 与 `localStorage` 访问都必须 `try/catch`（隐私模式 / 配额满会抛）。

**删除必须走墓碑，不能用「列表里没有」表达。** `lib/trips-local.ts` 另外维护 `localStorage["meridian:trips:tombstones:v1"]`（`{ id, deletedAt }[]`）：

- `removeLocalTrip(id)` 先写墓碑再删条目；`saveLocalTrip()` 保存时顺手清掉该 id 的旧墓碑（重新保存等于复活）。
- `mergeTripsWithTombstones(remote, local, tombstones)` 先做并集，再把 `deletedAt >= updatedAt` 的条目剔除。这样「A 设备删了、B 设备还留着旧副本」不会让行程幽灵复活。
- 页面一律用 `mergeTripsWithTombstones` 而不是裸 `mergeTrips`；`mergeTrips` 只作为其内部步骤保留。

### 3.3 跨页实时刷新

`components/journeys/journeys-client.tsx` 必须同时监听，但**两条通道的语义不同**：

| 事件 | 处理 | 语义 |
| --- | --- | --- |
| `TRIPS_UPDATED_EVENT`（`meridian:trips-updated`） | `applyLocalMerge()` + `refreshTrips()` | 本标签页刚保存/删除，**立即**拉全量 |
| `focus` / `visibilitychange` / `storage` | `applyLocalMerge()` + `maybeRefreshTrips()` | 被动回到前台，**节流**（`PASSIVE_REFRESH_MS = 30_000`） |

节流实现有两个守卫：`inFlightRef` 保证同一时刻只有一个 `/api/trips` 请求；`lastFetchRef` 记录上次成功拉取时间，30 秒内的被动事件只做本地并集合并、不发请求。**水合完成后不再主动 `refreshTrips()`**——SSR 已经下发了首屏数据，再打一遍全量接口是纯浪费；首次水合时把 `lastFetchRef` 记为当前时间，节流窗口自然生效。

被动事件仍然必须调用 `applyLocalMerge()`：别的标签页可能刚写了 localStorage，本地并集不能等 30 秒。

### 3.4 深链

「我的行囊」卡片链接到 `/studio?trip=<id>`。`components/studio/studio-client.tsx` 的挂载 effect 会：

1. 先用服务端 SSR 传来的 trip；
2. 命中失败则从 `readLocalTrips()` 水合（toast：「已从浏览器缓存载入行程」）；
3. 都没有才回退京都演示。

**禁止**把这段水合逻辑删成「只有服务端有才显示」——这正是历史 bug 的成因。

---

## 四、3D 地球相册核心算法

`/globe` 是**纯本地照片域**：File System Access API / `<input webkitdirectory>` 读文件，IndexedDB 存缩略图，**照片永不上传服务器**。

### 4.1 EXIF 多级提取（`lib/globe/exif.ts`）

1. 先 `exifr.gps(file)` —— 快，覆盖绝大多数情况。
2. 再按 `EXIF_SCAN_WINDOWS = [64 * 1024, 512 * 1024]` **自切片渐进扫窗**：`file.slice(0, window)` → `new Uint8Array(await blob.arrayBuffer())` → `exifr.parse(buffer, DEEP_PARSE_OPTIONS)`，第一个拿到坐标或元数据的窗口就停；取 `GPSLatitude/Longitude` 并用 `dmsToDecimal()` 转十进制（S/W 取负）。
3. `validCoords()` 拒绝 `|lat| > 90`、`|lng| > 180`，以及 null island（`|lat| < 0.0001 && |lng| < 0.0001`）。
4. 时间戳优先级：`DateTimeOriginal` → `CreateDate` → `ModifyDate` → `file.lastModified`，并按 `timestampOffsetHours` 保持「相机墙钟 + 本地偏移」。

**关键教训：不要相信 `chunked` 这个选项名，连它自己的注释都别信。** 把 `File` 直接交给 exifr 时走的是 `BlobReader`：
- `chunked: true`（**默认值**，`src/options.mjs:184`）—→ `readChunked()`：先读 `firstChunkSize`（浏览器 `firstChunkSizeBrowser = 65536`），之后只有在 JPEG 解析器还想要段时，才按 `chunkSize`（64KB）追加，最多 `chunkLimit = 5` 个块，≈ 384KB 封顶就放弃。
- `chunked: false` —→ `readWhole()`：`readBlobAsArrayBuffer(this.input)` 一次性把**整个文件**读进内存。

也就是说 `src/options.mjs:181-183` 那三行注释（"`true` - forces reading the whole file"）把两个分支写反了；照着注释理解，就会在「不要相信选项名」的下一句继续相信选项名。

真实症状：带大段 `COM` 填充的相机（GPS APP1 写在 72KB 之后）在 `chunked: true` 下要么被 64KB 首块漏掉、要么在解析器提前收手时停止追加，最后静默报告「没有 EXIF」。而 `chunked: false` 虽然能读到，却会把几十 MB 的原图整个塞进内存。

正确做法是**自己切片**：先 `file.slice()` 出有界 buffer 再交给 exifr（`Uint8Array` 分支在 `src/reader.mjs:17` 直接包成 `BufferView`，根本不进 reader 的分块逻辑），增量读取的启发式被彻底绕开，内存上界由窗口决定而非文件大小。`node_modules/exifr/index.d.ts` 的 `Options` 里根本没有 `chunked` 字段（只有 `firstChunkSize` / `chunkSize` / `chunkLimit`），所以任何传 `chunked` 的写法都得 as-cast——出现 `as unknown as Parameters<typeof exifr.parse>[1]` 就是该反思的信号。

### 4.2 城市级收敛（`lib/globe/city-clustering.ts`）

- 精度固定到 **City + Country**，`normalizedPlace()` 清空 district，显示语言 `"en"`（默认）/ `"zh-CN"`。英文模式下 BigDataCloud 用 `localityLanguage=en`，Nominatim 用 `accept-language=en`；中文模式反向。
- 目的：消灭「塞拉耶佛 · 旧格拉德」这种区县级噪音，让相册按城市聚合。
- **经纬度按 2 位小数截断再查地名**：`truncateCoordinates()` 做 `Math.trunc(lat * 100) / 100`（不是 `toFixed`，也不是四舍五入）。截断让相邻两个点稳定落进同一个查询格，避免同一个 100 m 街区因浮点抖动被查成两个城市；缓存键再降一档，用 `toFixed(1)` 的 0.1° 网格（约 11 km）。
- **聚合用规范化城市键 `Map`**：`cityKeyOf(place)` 拼 `city|country` 的 `localeCompare` 归一形式，`buildAlbumBuckets()` 用它做 `Map<key, bucket>` 的 O(1) 归并，而不是逐个 `groups.find(...)` 线性比对。新代码不要再写「遍历已有分组、比较城市名」的 O(n²) 循环。
- **锚点定位用二分**：`assignCities()` 把带 GPS 的照片按拍摄时间排序后，`planPendingPlacement()` 找「前后最近锚点」时是对已排序数组做二分，而不是从头线性扫描——几千张照片时这一步从 O(n·m) 降到 O(m log n)。

### 4.3 二分法砍请求

上千张照片逐张逆地理编码必然打爆 API。做法：

1. 按拍摄时间排序。
2. 每 **6–10 小时**（`PROBE_HOURS = 8`）或每个自然日打一个「探针」查地名。
3. `propagate(lo, hi, placeLo)` 二分填充：
   - 两端距离 ≤ 25km（`SAME_CITY_KM`）→ 直接复制同一城市，**0 次额外请求**；
   - 否则查 `hi`：同城（≤ 35km，`CITY_MERGE_KM`）→ 填满整段；跨城 → 递归 `mid`。
4. 结果：一段跨 6 城的 200 张照片，通常只需 3–6 次请求，而不是 200 次。

### 4.4 GPS 落位与查地名彻底解耦

- 地名查询失败 / 断网 / 全部 500 → 照片**绝不丢弃**，用 `coordinatePlace()` 生成 `12.35°N, 45.68°W` 兜底标签。
- 双源：BigDataCloud → Nominatim；单请求 4s 超时；Nominatim 之间强制 400ms 间隔（`NOMINATIM_INTERVAL_MS`，遵守其使用政策）。
- 缓存：内存 + IndexedDB `place-cache`，0.1° 网格（约 11km）、按语言分键，重复打开秒开。

### 4.5 无 GPS 照片吸附（`planPendingPlacement`）

相机照（无 GPS）按时间推断位置：

1. 双端都有 GPS 且同城、时间跨度 ≤ 24h → 同城夹逼，`placement = "auto-day"`。
2. 距最近 GPS 锚点 ±4h 内 → 吸附到该锚点城市，`auto-day`。
3. 其余按自然日分组，同日且间隔 ≤ 6h 聚成一个**待指定簇** → 面板人工批量赋城 → `placement = "time-cluster"`。

**锚点必须排除演示照片**（`photo.demo === true`），否则 24 张演示帧会吞掉用户真实照片，导致待落位面板永远为空。

### 4.6 其他约束

- 所有键统一 `terramind:globe:v1:` 前缀；清空缓存只删这个命名空间。
- `scripts/e2e-globe.js` 有一条静态隔离断言：`app/globe`、`components/globe`、`lib/globe` 里**禁止出现 `localStorage`**。语言偏好等设置请走 `lib/globe/prefs.ts`（IndexedDB），不要为了省事写 localStorage。
- 重扫（`globe-rescan`）= 清地名缓存 + 清待落位 + 重新 `extractPhotoMeta`，不要只重跑聚类。

---

## 五、字体分片与性能基线

### 5.1 字体：42.30 MiB → 0.03 MiB

封版时 `public/fonts/` 放着 3 份完整的 Noto Serif SC `.ttf`（600 / 700 / 900，合计 **44,353,536 B = 42.30 MiB**）。浏览器只为了几个标题就要下载其中一份完整 CJK 字库，构建产物也被一起搬进 `.next`。

现在的方案：

| 项 | 做法 |
| --- | --- |
| 字库来源 | `@fontsource-variable/noto-serif-sc@5.3.1`（可变字重 `200 900`，只发 WOFF2，包体 5.9 MiB） |
| 分片 | 上游按 `unicode-range` 拆成 **101 个 WOFF2**，浏览器只下载页面真正用到的分片 |
| 引用方式 | `app/fonts.css` 里逐个 `@font-face` 指向 `../node_modules/@fontsource-variable/noto-serif-sc/files/*.woff2`，`format("woff2-variations")` |
| 族名 | 仍写 **`"Noto Serif SC"`**（不是包内默认的 `"Noto Serif SC Variable"`）——E2E 用 `document.fonts.check('700 40px "Noto Serif SC"')` 与 `fontFamily.includes("Noto Serif SC")` 断言，改族名会让 `e2e-briefing` / `e2e-studio` 直接红 |
| CSS 变量 | `--font-display-serif` 原样保留（`tailwind.config.ts` 的 `font-display-serif` 消费它） |
| `font-display` | 每个 `@font-face` 都是 `swap` |
| 稀有字补充 | 上游 15,609 字的覆盖缺 `龗`（U+9F97，`lib/atoms/archive.ts` 的贵船神社高龗神）与 GB2312 二级的 33 字，共 34 字。`public/fonts/NotoSerifSC-supplement-{600,700,900}.woff2`（各约 11 KB，合计 33,360 B）用 fontTools 从原始 TTF 子集化，`unicode-range` 精确限定 |
| 许可 | `OFL-1.1.txt` 保留在仓库根目录 |

实测：`document.fonts` 覆盖 **15,609 + 34 = 15,643** 字；仓库静态字体 **42.30 MiB → 0.03 MiB**（约 −99.92%）；`pnpm build` 的 `.next/static/media` 为 101 个 WOFF2 / 5.9 MiB，运行期零 Google 请求，国内网络与离线构建都成立。

**不要再做的事**：把整包 `.ttf` 放回 `public/fonts/`；把族名改成 `"Noto Serif SC Variable"`；用 `next/font/google` 换掉 fontsource（Google 的分片与覆盖率完全相同，但构建期要联网，Vercel 冷构建与国内环境都不稳）。

### 5.2 本轮性能改动速查

| 位置 | 改动 | 为什么 |
| --- | --- | --- |
| `lib/server/trip-store.ts` | `getTrip(id)` 走 `?select=data&id=eq.<id>&limit=1` | 原来全表拉 JSONB 再内存 `find`，行程一多每次 SSR 都付一次全表成本 |
| `app/studio/page.tsx` | 只在显式 `?trip=` 未命中时二次读默认行程 | 原来一次渲染读两遍完整行程 |
| `components/journeys/journeys-client.tsx` | 水合后不再立刻 `refreshTrips()`；`focus` / `visibilitychange` / `storage` 走 30s 节流 + in-flight 去重 | 消除 SSR 后的重复全量拉取；`TRIPS_UPDATED_EVENT` 仍立即刷新，并集语义不变 |
| `lib/routing.ts` / `app/api/route/route.ts` | 缓存上限 200（FIFO）、精确坐标键、`AbortSignal` 透传 | 长会话不无限增长；拖拽重算时旧请求不再写进缓存；不同点位不会因近似键共用路径几何 |
| `hooks/use-trip-routing.ts` | 220ms 防抖 + `AbortController` 取消 | 同上，避免过期请求覆盖新几何 |
| `app/globals.css` + `globe-canvas.tsx` / `studio-map.tsx` | `maplibre-gl.css` 从全局 import 下沉到两个真正用地图的组件 | 非地图页（`/briefing`、`/journeys`）不再首载地图 CSS |
| `components/briefing/live-widgets.tsx` | `Intl.DateTimeFormat` 按时区缓存；`visibilitychange` 时暂停 tick，切回立即刷新 | 每秒重建 formatter 是纯浪费；后台标签页不必空转 |
| `components/journeys/journeys-client.tsx` | 行囊封面 `loading="lazy"`（前 3 张 eager） | 非首屏封面不再抢带宽 |

---

## 六、本地开发与验收

```bash
pnpm install
pnpm dev                 # http://localhost:3000

pnpm typecheck           # tsc --noEmit，必须 0 错误
pnpm build               # 生产构建，必须 0 错误
pnpm start               # 生产服务（E2E 必须跑在 start 上，不要用 dev）

pnpm test:all            # typecheck + 全部 E2E（推荐）
pnpm e2e:all             # 只跑 E2E 总控
```

E2E 需要本机 Chrome + `playwright-core`，脚本在 `scripts/`，按「基线 → 风物志 → 素材库 → 工作室/行囊 → 地球 → AI → 安全」顺序执行。

**E2E 沙盒隔离（`scripts/e2e-sandbox.js`）。** 每个套件在 `os.tmpdir()/meridian-e2e-<label>-*` 下起自己的 `MERIDIAN_DATA_DIR` 与 `DATA_DIR`，跑的是 `pnpm start` 生产构建；沙盒构造时**删除**全部外网凭据（`LLM_API_KEY`、`LLM_VISION_API_KEY`、`TAVILY_API_KEY`、`NEXT_PUBLIC_SUPABASE_*`、`SUPABASE_*`、`APP_ACCESS_PASSCODE`），并置 `MERIDIAN_E2E=1` / `NEXT_PUBLIC_MERIDIAN_E2E=1` / `NEXT_PUBLIC_ENABLE_SERVER_AI_CONFIG=false`。因此：

- 工作区 `.data/` **永不被读写**（跑完 `git status` 里不出现 `.data`）；
- 真密钥不会在测试里被消费或落进临时目录；
- `cleanupE2eSandbox()` 只删 `os.tmpdir()/meridian-e2e-*` 前缀，且拒绝 `/` 与非该前缀路径。

需要口令的套件通过 `temporaryPasscode()` 现生成一次性口令，不读 `.env.local`。

**Mac 双击启动。** 根目录的 `启动 Meridian.command`（`100755`）是给非工程用户的一键入口：`cd "$(dirname "$0")"` 定位项目、补全 Homebrew / nvm / fnm / volta / asdf / pnpm 的 PATH（Finder 双击不加载 shell 配置，这是 `pnpm: command not found` 的根因）、缺 `node_modules` 时自动安装、用 `lsof` 判断端口、就绪后再 `open`。

两道安全细节：

1. **原子备份**：`.data/` 先 `cp -R` 到 `.data.bak.tmp.$$`，成功后才 `mv` 成 `.data.bak`（旧的 `.data.bak` 先挪到 `.bak.old`），失败则回滚并保留原备份。半截副本永远不会覆盖掉完好备份。
2. **健康校验而非端口探测**：端口已占用时请求 `/api/health`，只有返回 `{status:"ok", app:"Meridian Travel Workbench"}` 才判定「Meridian 已在运行」并直接开浏览器；别的进程占着 3000 端口不会被误认。

它跑的是 `pnpm dev`（不是 `start`），因此**不能用于 E2E**。改它时注意：保持 bash 3.2 兼容（macOS 自带 `/bin/bash` 是 3.2，没有 `mapfile`、没有关联数组），且不要写入任何密钥。

**提交前检查清单：**

- [ ] `pnpm typecheck` 0 错误
- [ ] `pnpm build` 0 错误
- [ ] `npx tsc --noEmit --noUnusedLocals --noUnusedParameters` 无输出（无未使用变量 / import）
- [ ] 「初见山河」仍是 4 张单行
- [ ] 第一章仍无地图
- [ ] 业务代码无 `console.log`（`console.warn` / `console.error` 保留）
- [ ] 没有把 `.env.local`、`.data/`、真实密钥带进提交
- [ ] `public/fonts/` 里没有整包 `.ttf`（只允许 `NotoSerifSC-supplement-*.woff2`）
- [ ] 新增的中文文案没有用到字体分片覆盖不到的字（见 §六 字体覆盖）

---

## 七、已知边界

- Supabase 未配置时，行程 / 缓存落 `.data`；Serverless 上会退到 `/tmp/.data`，**冷启动重置**。
- `/globe` 的逆地理编码依赖公共 API（BigDataCloud / Nominatim）。离线时**只有经纬度兜底**：照片保留、标签变成 `12.35°N, 45.68°W` 这样的坐标。曾经有一份 546 行的离线世界地名字典（`lib/globe/offline-places.ts`）声称能在 0 ms 内给出「京都」级标签，但 `0c2e2d3` 的城市级重构把 `lookupOfflinePlace` 的三个调用点全删了，留下一个导出却全仓零引用的文件——文档因此违背事实。v1.0.0 把它删掉，让「离线只会得到坐标」成为唯一真相。
- HEIC 解码依赖浏览器能力，Safari 正常，部分 Chrome 版本需降级跳过。
- 生成类接口在无 `LLM_API_KEY` 时一律走离线演示档案，界面上会明确标注。
- `scripts/e2e-globe.js` 已在 `e35165b` 对齐城市级重构，现在断言的是**城市口径**而不是旧的区县双段标签：
  - 演示足迹 = **24 张 / 7 座城市 / 5 个国家**（`buckets.length === 7`、`demoCountries === 5`）；
  - 两批京都样张必须收敛成 **1 个相册**（`buckets.length === 1 && count === 3`）；
  - 脚本全程 `abort()` 非本地域名，所以逆地理编码不可达，`buckets[0].label` 走 4.4 节的坐标兜底（`GEOCODE_LABEL` 正则匹配 `34.99°N, 135.78°E` 这类标签）。这**不是**测试降级，而是把「断网只给坐标」的产品契约写进了断言。
  - 改断言时**以 `window.__GLOBE_DEBUG__` 的真实输出为准**，不要为了让它变绿去放宽成恒真断言，也不要 try/catch 掩盖。
- 语言切换（EN / 中文）只对**非 demo**照片清空解析结果：demo 的标签是随足迹固定写死的，清空会让演示相册在第一次切英文时永久变空。
