# Meridian · 旅行全生命周期工作台

> **这是 v1.0.0 封版时的完整 README，已归档。** 现行简明用法见 [根目录 README](../../README.md)；
> 工程规则见 [AGENTS.md](../../AGENTS.md) 与 [ENGINEERING_NOTES.md](../ENGINEERING_NOTES.md)。
> 下文保留的是历史写法，其中「自托管 Noto Serif SC」如今是 WOFF2 分片（见 ENGINEERING_NOTES §5.1），
> 且文中相对路径已按归档位置校正，其余内容不再随代码更新。

一个四域联动的旅行工作台：从国家风物志进入，把素材拖成行程，收进行囊，最后把照片放回地球。

视觉上靠近《Monocle》/《Kinfolk》的成人旅行特刊：暖白纸张与深墨双主题、细边框、克制的留白、琥珀强调色与自托管 Noto Serif SC 衬线体 — 冷静、有纸张质感，不网红、不炫技。技术上坚持 schema-first、免费地图栈、零配置可跑，同时支持真正的 AI 实时生成。

**当前版本 v1.0.0。** 接手开发的 AI / 工程师请先读 [`AGENTS.md`](../../AGENTS.md)：里面有美学规范、目录地图、以及三条用线上事故换来的 Vercel Serverless 铁律。版本里程碑见 [`CHANGELOG.md`](./CHANGELOG.md)。

## 快速开始

```bash
pnpm install
pnpm dev
# http://localhost:3000
```

生产构建：

```bash
pnpm build
pnpm start
```

**Mac 用户可以直接双击**根目录的 [`启动 Meridian.command`](../../启动%20Meridian.command)：不用开终端敲命令，双击后它会自动补全 Homebrew / nvm / fnm / pnpm 的 PATH、缺依赖时自动 `pnpm install`、顺手把 `.data/` 备份成 `.data.bak`，等端口就绪再打开浏览器。若服务已经在运行，它不会重复启动，只提示并直接开页面；要停止服务，关闭那个终端窗口或按 `Ctrl + C`。

零配置即可运行：行程写入 `.data/trips.json`，首次访问自动生成三份示例行程（京都 / 巴黎 / 冰岛）。清除该文件即可恢复种子数据。风物志的 AI 结果写入 `.data/briefings.json`，原子素材的 AI 结果写入 `.data/atoms.json`，重复搜索同一目的地零 Token 秒开。未配置 AI Key 时，所有 AI 入口自动使用内置演示生成器或离线精品档案，并在界面上明确标注「📦 离线演示档案」。

## 3 分钟 Vercel + Supabase 免费部署指南

目标：把 Meridian 放到公网，只给身边朋友内测；AI Key 与 Supabase 额度不被陌生人或爬虫刷爆。全程使用 Vercel Hobby + Supabase Free，0 成本。

### 第 1 分钟 · Supabase 建库（可选，但推荐）

1. 打开 [supabase.com](https://supabase.com) → **New project**，区域选离你最近的（如 Singapore / Tokyo），数据库密码自行保存。
2. 进入 **SQL Editor**，把仓库根目录的 [`supabase/schema.sql`](../../supabase/schema.sql) 全文粘贴进去 → **Run**。脚本是幂等的，重复执行不会清空数据。
3. 进入 **Project Settings → API**，记下：
   - `Project URL` → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon public` → `NEXT_PUBLIC_SUPABASE_ANON_KEY`（本版本客户端不直连，保留备用）
   - `service_role` → `SUPABASE_SERVICE_ROLE_KEY`（**只在服务端使用，绝不能提交到仓库**）

> 不建 Supabase 也能跑：应用会自动回退到 `.data/trips.json` / `.data/briefings.json` / `.data/atoms.json`。在 Vercel 等 Serverless 环境，部署目录 `/var/task` 只读，服务端会自动把 `.data` 迁到 `/tmp/.data`（实例级、冷启动会重置）；浏览器里的 AI BYOK 配置通过请求头自动回传，因此 AI Key 不受冷启动影响。行程与缓存要跨实例持久化，仍建议开启 Supabase。

### 第 2 分钟 · Vercel 一键部署

1. 把仓库推到 GitHub / GitLab。
2. 打开 [vercel.com/new](https://vercel.com/new) → 选择该仓库 → Framework 自动识别 **Next.js**，Build Command / Output 保持默认。
3. 在 **Environment Variables** 中按需填入（完整清单见 [`.env.example`](../../.env.example)）：

   | 变量 | 必填 | 说明 |
   | --- | --- | --- |
   | `LLM_API_KEY` | 想用实时 AI 时必填 | OpenAI-compatible Key；留空则全站离线演示 |
   | `LLM_BASE_URL` | 否 | 默认 `https://api.openai.com/v1`，也可填 DeepSeek / OpenRouter 等 |
   | `LLM_MODEL` / `LLM_VISION_MODEL` | 否 | 文本 / 票据 Vision 模型名 |
   | `TAVILY_API_KEY` | 否 | 联网检索攻略与评价 |
   | `NEXT_PUBLIC_SUPABASE_URL` | 用 Supabase 时必填 | 项目 URL |
   | `SUPABASE_SERVICE_ROLE_KEY` | 用 Supabase 时必填 | 服务端密钥，绕过 RLS |
   | `APP_ACCESS_PASSCODE` | **公网内测强烈建议** | 内测邀请口令；留空 = 完全关闭口令锁 |
   | `API_RATE_LIMIT_PER_MIN` | 否 | 单 IP 每分钟 AI 上限，默认 20 |

4. 点 **Deploy**。仓库根目录的 [`vercel.json`](../../vercel.json) 已为 `app/api/**/*` 统一设置 `maxDuration: 60`，正好对齐 Hobby 计划的函数上限，AI 深度长文不会在 10s / 60s 边界被硬切。

### 第 3 分钟 · 上锁、验收、发口令

1. 生成一个足够长的随机口令并写入 Vercel 环境变量，然后 **Redeploy**：

   ```bash
   openssl rand -base64 24
   # 例如：APP_ACCESS_PASSCODE=Q2x5...（只私下发给朋友）
   ```

2. 打开部署域名，顶栏 AI 状态灯旁出现 **🔒 待解锁**。点它输入口令 → **🔓 已解锁**，本设备 30 天内免输入。
3. 命令行验收：

   ```bash
   BASE=https://your-app.vercel.app
   curl -s $BASE/api/auth/passcode
   # {"required":true,"unlocked":false}

   curl -s -X POST $BASE/api/briefing \
     -H 'content-type: application/json' \
     -H 'x-access-passcode: 你的口令' \
     -d '{"countryName":"日本"}' | head -c 120
   ```

4. 在 Supabase **Table Editor** 中确认 `country_briefings` / `destination_atoms` / `trip_projects` 开始出现行；没配 Supabase 则看 Vercel Function Logs。

> **免费额度提示**：Vercel Hobby 单次函数最长 60s；Supabase Free 约 500MB 数据库 + 5GB 出网；地图使用 Esri / OpenFreeMap / Natural Earth / NASA Blue Marble，无需付费 Key。限流器是进程内滑动窗口，Serverless 多实例各自计数，对朋友内测足够；要严格全局配额可换成 Upstash Redis。

## 四个一级路由

| 路由 | 内容 |
| --- | --- |
| `/briefing` | 多国胶囊书架 + 5 宫格国情 / 核心地标图鉴（固定 4 张单行）+ 四章深度速写（第一章纯文字）+ 双时钟 / 汇率 / 禁忌 / 美食 + 原生语音；任意国家 AI 实时生成 |
| `/studio` | 双模式原子采集（目的地搜索 / 粘贴攻略拆解）+ 景点深度档案抽屉 + 餐厅正负向口碑标签 + 心愿单 + A/B/C 批量导入 + 多日拖拽时间轴 + MapLibre 路线图；酒店续住继承、Vision OCR |
| `/journeys` | 行囊画廊、**双写并集（Supabase + localStorage）与跨页实时刷新**、三合一封面选择器（首日首景 / 行程图库 / 本地上传）、载入工作室（`?trip=<id>` 深链）、删除 |
| `/globe` | 纯前端地球相册：目录/拖拽导入、**EXIF 多级提取**、240px 缩略图、**城市级聚类 + 二分法逆地理编码**、Supercluster 合并/拆分、相册抽屉与灯箱 |

## 技术栈

- Next.js 14 App Router + TypeScript strict + React 18
- Tailwind CSS + shadcn/ui 风格自有组件 + Lucide
- Zustand（Studio 交互状态 + 风物志书架 / 跨域交接，localStorage 持久化）
- zod（所有 API / 数据结构 / 本地相册元数据 / AI 输出）
- MapLibre GL JS 5（2D 路线 + 3D globe，唯一地图引擎）
- idb-keyval（IndexedDB 缩略图与相册）
- exifr（GPS / 拍摄时间 / 相机）
- tesseract.js（本地离线 OCR 兜底）
- OpenAI-compatible Vision / LLM 接口（服务端，支持 OpenAI、DeepSeek、Gemini OpenAI-compatible、OpenRouter 等）
- Tavily（可选，联网检索攻略与餐厅评价）
- Web Speech API（零成本听书，浏览器原生）
- Nominatim（景点 / 餐厅坐标校准，可选且限速）
- sonner、next-themes

## AI 引擎

### 配置

```bash
cp .env.example .env.local
# 必需（启用实时 AI）
LLM_API_KEY=
LLM_BASE_URL=https://api.deepseek.com/v1
LLM_MODEL=deepseek-chat
LLM_VISION_MODEL=

# 可选（先联网检索，再交给模型）
TAVILY_API_KEY=

# 公网内测防护（强烈建议在部署时开启）
APP_ACCESS_PASSCODE=
API_RATE_LIMIT_PER_MIN=20
```

完整清单（含 Supabase、Vision 独立端点、运行时开关）见 [`.env.example`](../../.env.example)，只写变量名与注释、**不含任何真实密钥**。

也可以点击顶栏右侧的 **AI 状态灯**，在弹窗里直接填写 `Base URL / API Key / Model / Vision Model / Tavily Key`，点「保存并测试」立即验证。这份 **BYOK 配置会存进浏览器 localStorage**，并通过 `x-meridian-ai-*` 请求头随每次 AI 调用透传；服务端同时缓存到可写数据目录的 `ai-runtime.json`（本地 `<cwd>/.data`，Vercel 等 Serverless 为 `/tmp/.data`，权限 `0600`）。解析优先级为 **请求头 > 服务端缓存 > 环境变量**，所以 Vercel 冷启动不会丢配置；点「清除本机配置」会同时清空浏览器与服务端缓存并回退环境变量。填入 DeepSeek 端点（`api.deepseek.com`）时，模型默认推荐 `deepseek-chat`。

### 三种运行状态

| 状态 | 行为 |
| --- | --- |
| 🟢 配置了 `LLM_API_KEY` | 所有生成接口调用真实模型；配置 Tavily 时先检索再生成；结果写入风物志缓存 |
| 🟡 未配置 Key | 内置高质量演示生成器；风物志读取 10 国离线档案；UI 与 API 响应均明确标记 `mock` / `📦 离线演示档案` |
| ⚡ 视觉 OCR | 优先调用 `LLM_VISION_MODEL`；未配置、超时或服务端异常时自动回退 Tesseract |

### 生成链路

- `/briefing`：小王 Albert 风格的「地理 + 政经史」四章深度速写；先查缓存，再 Tavily 检索，最后由模型输出 `CountryBriefingSchema` JSON。
- `/api/atoms/attractions`：景点 / 自然 / 街区原子，含最佳时段与动线建议。
- `/api/atoms/restaurants`：餐厅 / 咖啡原子，含正向、负向、中性评价标签及数量统计。
- `/api/atoms/complete-single`：给定地点名补全一张完整 GeoEntity 卡。
- `/api/ocr/transport`：Vision LLM 直接输出 `TransportItemSchema` 结构；前端把图片压到最大边 1280px 后 Base64 上传。

所有输出都经过 zod 校验；配置了 Key 但模型返回非法 JSON 时，会做一次严格修复重试，仍然失败则返回 502，不会静默伪装成 AI 成功。

### 与 DeepSeek / 思考模型共存的三条硬规则

线上踩过三次坑，已固化成代码约束，详见 [`AGENTS.md`](../../AGENTS.md) 第三节「铁律 C」：

1. **不发 `response_format: { type: "json_object" }`**。DeepSeek 在复杂嵌套 schema 下会因此返回空 `content` 或 `finish_reason: length`。改为 Prompt 引导 `ensureJsonInstruction()` + `extractAndParseJson()` 宽容提取（剥代码围栏 / 截取首个 `{` 到末个 `}`）。
2. **处理 reasoning 失控**。思考模型会把整个 `max_tokens` 烧在 `reasoning_content` 上，`content` 为空。名字命中 `deepseek-reasoner|deepseek-flash|r1|thinking` 时自动映射回 `deepseek-chat`（除非 `LLM_ALLOW_REASONING=1`）；运行时检测到 `reasoningRunaway` 绝不解析半截英文草稿，直接降级重试。
3. **保持 `normalizeJsonRoot` 宽容**。模型有时给顶层 Object、有时给 Array，归一化逻辑删掉就会重现 `Expected object, received array` 事故。

## 模块二：国家风物志 `/briefing`

### 数据契约

`types/schema.ts` 新增 `CountryBriefingSchema`：

- `countryName / countryCode / nameEn / timezone（Intl 运行时校验）/ currencyCode / exchangeRateToCNY`
- `religion`：主要宗教、派别与比例；无单一主导宗教时必须给出构成
- `geography`：板块/地缘区位、地形骨架一句话、经纬范围、首都坐标、东/南/西/北四邻、面积、人口、最高点 / 最低点、核心河流与山脉、气候带；当前仅用于首都定位与章节文案，**地图卡已移除**
- `heroStats`：恰好 4 项 `{ label, value, detail }`，加上独立的 `religion` 卡片组成 Hero 5 宫格
- `practicalInfo`：签证、插座电压、小费、紧急电话
- `customsAndTaboos`：4–6 条可执行禁忌
- `signatureFoods`：4–6 种传统美食与风味描述
- `image / imageCredit`：Wikimedia Commons 实景图与署名
- `iconicHighlights`：核心地标（模型可给 4–6 个，界面固定取前 4 个），含 `name / nameEn / city / oneLiner / imageUrl / coordinates`，可「带着它去造物台」
- `deepDive.geographyAndEndowment / currentStatus / historicalEvolution / futureOutlook`：四章长文，支持 `\n\n` 段落

`deepDive` 保持三段核心字段，不额外拆 Schema；风俗与美食、Hero 指标与配图作为外层字段。

### 多级缓存

`POST /api/briefing` 的查询顺序：

1. 若配置了 Supabase（`NEXT_PUBLIC_SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`），先查 `country_briefings` 表；
2. 否则 / 未命中，查服务端本地 `.data/briefings.json`；
3. 命中则直接返回 `source: "cache"`，零 Token、零等待；
4. `forceRefresh: true` 跳过缓存，重新生成并 upsert。

表结构见 `supabase/schema.sql`。缓存键会归一化国家名 / 英文名 / 两位代码，因此 `土耳其`、`Turkey`、`TR` 共享同一条记录。

### 实时生成与离线降级

- 配置 `LLM_API_KEY` 时：先按需 Tavily 检索「最新汇率 / 签证 / 政经近况」，再调用 OpenAI-compatible 接口。System Prompt 设定为「兼具深厚历史底蕴、宏观政经视野与人文关怀的深度旅行学者（小王 Albert 叙事风格）」，要求输出严格 JSON，并强制给出 `religion`、`geography`、4 项 `heroStats`、4–6 个 `iconicHighlights`、四章 `deepDive` 与合法 IANA 时区；图片 URL 一律由后端解析，不接受模型编造。
- **真实配图**：模型只提供 `nameEn`；后端调用 Wikimedia Commons 搜索 API 解析真实风光 / 地标图（1920px 缩略图），写入 `image` 与 `imageCredit`。绝不接受模型编造的图片 URL。
- **真实汇率**：后端用 `open.er-api.com/v6/latest/CNY`（2.5s 超时）按 `currencyCode` 校准 `exchangeRateToCNY`；失败才保留模型估算值。前端 `/api/fx` 仍提供实时双向换算。
- 未配置 Key 时：读取内置离线档案，UI 明确标记「📦 离线演示档案（配置 LLM_API_KEY 可解锁全球任意国家实时深度生成）」。
- 内置档案：日本、土耳其、柬埔寨、肯尼亚、老挝、秘鲁、冰岛、法国、意大利、摩洛哥（共 10 国）；每国都有真实 Wikimedia 实景图与本地等高线 SVG 兜底。
- 配置了 Key 但模型调用失败时，若该国有离线档案则回退并标注原因；否则返回错误，不伪装成 AI 成功。

### 前端体验

页面动线：**Hero 5 宫格 → 旅行实时工具箱 → 四章深度速写（第一章纯文字）→ 初见山河 · 核心地标 → 新建行程收尾**。

- **展示字体**：`app/fonts.css` 自托管 Noto Serif SC 600 / 700 / 900，绑定 `--font-display-serif`；主标题、Hero 国家名、工具箱 / 深度速写栏目标题与章节标题统一使用 `font-display-serif`，且章节字号严格小于栏目标题，彻底移除中文伪斜体。「子午线」以琥珀底色强调。
- **多国胶囊栏**：切换、移除（至少保留 1 个）、搜索添加、生成进度文案、`localStorage` 持久化；`dossierCountries` 支持「占位胶囊」，后台补齐后自动替换为可读档案。
- **Hero 大图 + 5 宫格**：10 国全部使用 Wikimedia Commons 真实风光 / 地标，多层暗色渐变保证白字；GDP / 人口 / 支柱 / 社会指标 + 🕌 宗教信仰及比例，桌面 `md:grid-cols-5`。宗教卡片只保留占比超过 1/3 的群体，避免罗列小众教派。
- **实时工具箱**：`Intl.DateTimeFormat` 每秒双时钟 + 时差 + 日夜状态；`/api/fx` 双向汇率联动 + 100/500/1000 面额速查；行前速查、禁忌胶囊、美食图鉴。
- **四章深度阅读**：01 山川与疆域（**纯文字排版，无地图组件**，容器 `data-testid="geography-prose"`）→ 02 当下镜像 → 03 历史回响 → 04 未来十字路口；左侧目录 4 章锚点，正文 `w-full` + `text-justify leading-[1.9]`；`speechSynthesis` 中文朗读包含全部四章。
- **初见山河 · 核心地标**：**严格 4 张单行** 4:3 杂志海报卡（`grid-cols-2 lg:grid-cols-4`），一图一 city 一 `oneLiner`；图片走 `SafeImage` 多级兜底（主图 → Wikimedia 备用 → 11 张固定 curated Unsplash 池 → 本地 SVG 剪影海报）；右上角「➕ 带着它去造物台」会把地标作为 Day 1 种子（含真实坐标）带入 Studio 时间轴。
- **单国 / 多国建行程弹窗**：顶部与文末双入口；单国默认当前国家，多国以当前国家为锁定第一站，支持输入国家名、回车添加、缓存国家小字胶囊一键加入。确认后立即跳转 `/studio`，不等待补档。
- **后台静默补档**：`ensureDossierCountry()` 先挂占位 Dossiers，`syncDossierCountries()` 异步 `POST /api/briefing`，`addBriefing({ activate: false })` 回填且不抢当前阅读国家；失败自动移除占位。
- **跨域交接**：`useTripStore.beginTripFromBriefing({ primaryCountry, countries, mode })` 写入一次性 handoff，`/studio` 生成未保存的多国草稿；URL 自动清理，交接数据用后即焚。

## 模块三：造物工作台原子素材库 `/studio`

目标是把全网碎片化的攻略与多平台评价，压缩成可以直接排进日程的 **景点原子卡** 与 **餐厅原子卡**。

### 数据契约

`types/atom.ts` 新增：

- `AttractionAtomSchema`：`lat / lng`、`ticketInfo`、`openingHours`、`durationHours`（0.5 步进）、`bestTimeToVisit`、`routeSuggestion`、`historicalBackground`（160–320 字）、`precautions`、`highlights`、`rating`、1–3 张 `images`。
- `RestaurantAtomSchema`：`googleRating`、`overallScore`（0–100）、`categoryLabel`、`priceLevel`、`cuisine`、`signatureDish`、`summaryEvaluation`，以及 3–6 个带数量级的 `sentimentTags`：
  ```json
  [
    { "tag": "菜品美味", "countText": "1000+", "sentiment": "positive" },
    { "tag": "排队较久", "countText": "350+", "sentiment": "negative" }
  ]
  ```
- `DestinationAtomSchema` 是二者的 discriminated union；`atomToGeoEntity()` 把它们投影回 v0 的 `GeoEntity`，时间轴与地图不需要知道新 schema 的存在。

### 三个 API

| 方法 | 路径 | 输入 | 行为 |
| --- | --- | --- | --- |
| `POST` | `/api/atoms/attractions` | `{ destination, mode: "search" \| "paste", rawText?, forceRefresh? }` | `search` 结合 Tavily + 模型知识库拆出 6–10 个景点；`paste` 从长文里提取文中所有景点与餐厅（混合返回 `atoms`），并补全客观字段 |
| `POST` | `/api/atoms/restaurants` | `{ destination, cityOrArea?, forceRefresh? }` | 6–8 个餐厅原子，含 Google 评分、综合分、分类胶囊与正负向统计标签 |
| `POST` | `/api/atoms/complete-single` | `{ name, destination, itemType }` | 单点补全：AI + Nominatim 秒级填满整张 Schema；离线时优先匹配 4 国精品档案，否则返回可编辑骨架 |

三个接口都复用顶栏 AI 状态灯写入的运行时 Key（`.data/ai-runtime.json`）或 `.env.local` 的 `LLM_API_KEY` / `TAVILY_API_KEY`。旧版 `{ destination, country, count }` → `{ entities }` 契约仍然兼容（`scripts/e2e-ai.js` 与旧弹窗无需改动）。

### 多级缓存

1. Supabase `destination_atoms` 表（`supabase/schema.sql`）；
2. 服务端 `.data/atoms.json`；
3. 命中返回 `source: "cache"`、`cached: true`，零 Token、零等待；
4. `forceRefresh: true` 跳过两层缓存重新生成并 upsert。

缓存键：`attractions:<normalised destination>`、`restaurants:<destination>:<city>`。粘贴模式不写缓存（每段文本都是独一无二的）。

### 无 Key 离线高保真

内置 4 个目的地、61 张完整原子卡：

- 土耳其（伊斯坦布尔 + 卡帕多奇亚）：9 景点 + 7 餐厅
- 柬埔寨（吴哥 / 暹粒）：7 景点 + 7 餐厅
- 肯尼亚（马赛马拉 / 内罗毕）：8 景点 + 7 餐厅
- 日本（京都）：9 景点 + 7 餐厅

每张卡都带真实坐标、门票 / 开放时间、0.5 步进时长、最佳时段、动线、历史背景、避坑提示，以及带数量级的红绿口碑标签。粘贴模式在无 Key 时走**规则提取**：先匹配 61 张档案里的真实名称，再按「教堂 / 博物馆 / 餐厅 / 咖啡」等关键词抽取通用骨架，保证筛选、收藏与导入链路都能完整测试。

### 前端体验

`components/studio/atom-library-panel.tsx` 替换了旧素材库，位于 `/studio` 左栏：

- **双模式头部**：目的地全网采集（自动带入当前行程目的地）与粘贴攻略拆解。
- **三栏子 Tab**：`🏛️ 景点库 (N)` / `🍽️ 餐厅库 (N)` / `⭐ 心愿单池 (N)`，支持城市筛选、评分 / 时长排序、关键词即时过滤。
- **原子卡**：封面、名称、城市胶囊、`⏱️ 2.5h`、`🌅 最佳时段` / `★ 4.6 Google`、分类胶囊、绿底正向与橙红底负向口碑标签。
- **深度档案抽屉**：完整历史背景、门票与开放时间、动线、避坑、坐标；餐厅则展示正负向统计与到店提示。
- **心愿单与导入闭环**：`⭐` 同步到 Zustand atom store；单卡 `➕ 日程 → Day X`；勾选多张后底部浮现「已选 N 项 → 一键导入至 Day X」。
- **手动添加**：输入名字 → `✨ AI 自动补全字段` → 微调 → 存入素材库或直接导入指定 Day。
- **封面零裂图**：`AtomCover` 依次尝试 1–3 张外链图，4.5 秒超时或 `onError` 后回退为**内建制 SVG 艺术封面**（景点名、城市、经纬度网格、按目的地生成的建筑剪影），不会出现浏览器裂图图标。

### 验收脚本

```bash
node scripts/e2e-atoms.js
```

覆盖 62 项：目的地搜索入库、输入框退格删空不反弹、单国作用域屏蔽柬埔寨、多国联游胶囊、景点抽屉（历史 / 最佳时段）、餐厅红绿标签与数量级、心愿单收藏 / 取消、单卡导入 Day 1、勾选 A/B/C 批量导入 Day 5、粘贴攻略拆解、手动补全与导入、精确单点置顶、行政区过滤、阻断 CDN 后的 SVG 封面、API Schema / 半日步进 / 双模缓存 / 旧版兼容。

### 素材库作用域与三级抓取（Studio 修复）

- 目的地输入框是**纯本地 `queryInput` state**：可以退格删空、任意输入，空值不会被 effect 写回；右侧提供一键清空 `×`。只有点击「抓取景点 & 餐厅」或按 Enter 才更新 Store 并发起 `/api/atoms/*` 请求。默认文本只在**切换行程 `project.id`** 时初始化一次。
- 素材库默认严格按当前行程国家作用域过滤：京都/日本行程只显示日本原子，柬埔寨、土耳其、肯尼亚等第三国素材默认隐藏，不再混入。
- 顶部作用域胶囊：
  - **单国行程**：`📍 当前目的地 (N)` ↔ `🌐 展开全量库 (Total)`；跨目的地主动搜索不会偷偷切到全量视图，必须由用户主动展开。
  - **多国联游**（`countries: ["柬埔寨", "老挝"]`）：自动渲染 `全部联游国` | `柬埔寨` | `老挝`，国家间秒切，同时屏蔽无关第三国。
- 切换行程（包括从 `/journeys` 载入另一条行程）后自动重置为当前行程作用域与输入框；素材库缓存本身跨行程保留，不会丢失。
- 后端 `/api/atoms/attractions` 与 `/api/atoms/restaurants` 统一支持三级粒度，并在响应中返回 `granularity` / `focus`：
  1. **国家/大区级**（如「日本」「土耳其 伊斯坦布尔+卡帕多奇亚」）：按可用城市展开；
  2. **城市/行政区级**（如「京都」「暹粒」「京都东山区」「伊斯坦布尔法提赫区」）：只返回该城市/行政区原子，并自动切换焦点城市；
  3. **精确定点级**（如「伏见稻荷大社」「菊乃井 本店」）：锁定精确原子并置顶，扩展 2–4 个同区域周边点位；同作用域内自动把 `destination` 对齐到当前行程。
- 离线档案命中时优先使用可复现的本地数据；配置 LLM 后 prompt 会附带对应粒度的抓取指令，要求模型按城市/区域/地标扩展；非法坐标仍由 Nominatim 校准。

验收脚本：

```bash
node scripts/e2e-studio-scope.js   # 14 项：输入框清空 / 单国+多国作用域 / 三级 API
node scripts/e2e-atoms.js          # 62 项：完整模块三验收（含上述作用域与粒度）
```

## 模块四：造物工作台（下）与「我的行囊」`/studio` + `/journeys`

模块四把「日程编排 → 交通/酒店联动 → 实时路线地图 → 保存进行囊」接成一条闭环。

### 行程头部管理

- `/studio` 头部可直接编辑标题、目的地、起止日期。
- 起止日期变更时自动增减 `days` 数组：延长日期追加空白日；缩短日期移除越界日程，并把跨日酒店退房日收束到新范围。
- 「💾 保存行程至我的行囊」同时写入：
  1. `.data/trips.json`（未配置 Supabase 时）；
  2. `localStorage["meridian:studio:last-trip:v1"]`（浏览器快照，服务器离线也不丢）；
  3. Supabase `trip_projects` 表（配置后优先；旧库自动回退 `trips`）。
- 保存时若封面仍是默认「首日首景」，会自动提取 Day 1 第一个核心景点的首张封面；没有图片则使用目的地 SVG 艺术封面。

### 酒店自动继承与连住

- 每天顶部固定「🛏️ 昨夜酒店（起点）」，底部固定「🌙 今夜酒店（终点）」。
- 在 Day N「今夜酒店」填入酒店后，Day N+1 的「昨夜酒店」自动继承名称、地址与经纬度，并标注「自动继承」；同一酒店继续入住时标注「续住」。
- 酒店名称输入会调用 `/api/geocode/search`：
  1. 先查内置酒店坐标库（暹粒柏悦、伊斯坦布尔佩拉宫、京都四季、巴黎丽兹…）；
  2. 未命中再限时调用 Nominatim，返回候选地址与坐标；
  3. 也允许只保存名称，稍后补全。
- 「连住至 Day X」下拉一键把退房日延伸到指定日期，后续所有日期自动继承同一酒店。

### @dnd-kit 拖拽编排

- 同日内上下拖拽使用 `@dnd-kit/core` + `@dnd-kit/sortable`，带 6px 激活阈值，点击与拖拽互不干扰。
- 跨天移动有两条路径：直接拖到另一天列，或卡片「↪️ 移至 Day X」快捷菜单。
- 点击任意景点/餐厅卡片，直接打开模块三的深度档案抽屉（历史、门票、最佳时段、口碑标签）。

### 车程自动重算 `lib/routing.ts`

- 每当节点顺序、跨天移动、酒店入住/退房或日期变化，`useTripRouting()` 会重建当日动线：
  `昨夜酒店 → 节点 1 → 节点 2 … → 今夜酒店`。
- 每天一次 `POST /api/route`，优先 OSRM（2.5s 超时）；API 返回逐段 `legs`，直接写回：
  `driveMinutesToNext / driveDistanceKmToNext / driveMinutesFromPrev`。
- OSRM 超时或断网时立即用 `Haversine × 1.3 曲折系数 / 35km/h` 计算，并在连接线标注「估算」。
- 时间轴连接线上渲染 `🚗 车程约 22 分钟 (11.8 km)`，同时候选值缓存在浏览器内存 5 分钟。
- 每天列头自动汇总 `⏱️ 预计游玩 X.X 小时 / 🚗 累计车程 Y 分钟`；单日游玩 + 车程超过 10 小时时整枚徽章变为琥珀色并提示 `⚠️ 当日行程较满`。

### 三模极速票据录入

- 每日日程的「✈️/🚄 添加交通」打开票据弹窗，支持三种模式：
  1. **图片识别**：配置 `LLM_API_KEY` / `LLM_VISION_MODEL` 时，图片压到 1280px 后调用 `/api/ocr/transport`，通常 2–4 秒返回 `TransportItemSchema`；
  2. **一键示例票据**：内置机票 / 高铁票 / 轮渡单三张 SVG 样张，点击 <1 秒回填，另有航旅纵横短信、12306 订单、邮件确认单文本模板；
  3. **手动编辑**：任意字段可微调，并可显式选择「插入到 Day X 日程」。
- 未配置 Vision 时仍保留 Tesseract 本地兜底，并先把图片压到 1280px 再识别；但示例与文本路径始终离线秒级可用。
- 插入后的交通节点渲染为登机牌/列车票样式：班次徽章、起降箭头、起止时间、座位、确认号与虚线撕口。

### MapLibre 实时联动地图

- 默认「清爽街道」= OpenFreeMap Positron 矢量瓦片；首帧会先用 Esri World Street Map 清爽街道栅格秒开，再在后台升级矢量。矢量不可达或 2.5s 内未完成时回退到 World Street Map 栅格（道路 / 水系 / 街区与标签清晰），与卫星影像、暗色底图保持明显区分，绝不黑屏。
- CARTO 已从降级链移除；右上角固定三档胶囊：`🗺️ 街道` | `🛰️ 卫星 (Esri)` | `🌙 暗色`，底图切换时自动重建路线层。
- 街道/暗色栅格通过 CSS 滤镜柔化对比度，水系、道路与街区轮廓保持清晰。
- 四类差异化 Marker：
  - 🛏️ 昨夜酒店：暖灰床铺 + 「昨夜起点」；
  - 🏛️ 今日景点：皇家蓝序号圆章（1/2/3…）；
  - 🍽️ 今日餐厅：琥珀橙地标 + 序号与评分；
  - 🌙 今夜酒店：深紫星月床铺 + 「今夜下榻」。
- 当日动线按 `昨夜酒店 → 节点 → 今夜酒店` 绘制，带流动虚线动画；切换日期或「全部日期」自动 `fitBounds`。
- 双向联动：时间轴悬停 → 地图 Marker 放大并显示名称；点击 Marker → 地图浮层卡片 → 「查看完整档案」打开模块三抽屉，或「定位时间轴」滚动并高亮对应卡片。

### 我的行囊 `/journeys`

**双写 + 并集**（v1.0.0 修复的核心问题）：Studio 保存行程时同时写服务端（Supabase `trip_projects`，形状 `{ id, data, updated_at }`，失败回退 `.data/trips.json`）与浏览器 `localStorage["meridian:trips:local:v1"]`，并派发 `window` 事件 `meridian:trips-updated`。行囊读取时用 `mergeTrips(remote, local)` 做 **按 id 并集、`updatedAt` 新者胜** —— **Supabase 返回 `[]`、报错或 RLS 拦截时，本地行程绝不会消失**。

- 跨页实时刷新：监听 `meridian:trips-updated`、`window.focus`、`storage`（过滤 `meridian:trips:local:v1` 与旧版 `meridian:studio:last-trip:v1`）、`visibilitychange`。
- 卡片「载入工作台」深链到 `/studio?trip=<id>`；服务端没命中时客户端会从本地镜像水合（toast「已从浏览器缓存载入行程」），只有两边都没有才回退京都演示。
- 画廊支持「全部 / 规划中 (`planning`) / 已完成 (`completed`)」筛选；卡片展示封面、标题、目的地、日期跨度、总天数、景点/餐厅/酒店统计。
- 每张卡片可以：载入工作台继续编辑、打开只读行程单、切换状态、更换封面、删除（二次确认；删除后 API 返回 404）。
- 只读行程单为沉浸式逐日视图，支持 `window.print()` 打印样式与系统分享 / 复制分享链接；`/journeys?preview=<tripId>` 可直接深链打开。
- 三合一封面选择器 `CoverImagePickerModal`：
  1. `🏛️ 行程内景点图库`：自动汇总行程内所有图片；
  2. `🎨 目的地精选壁纸`：按国家提供内建 SVG 艺术封面 + Unsplash 目的地照片；
  3. `💻 上传本地图片`：Canvas 压到最长边 1600px 后写入行程，不经过第三方图床。
- `/studio` 头部同样提供「🖼️ 更换封面」入口。

### 验收脚本

```bash
node scripts/e2e-studio-journeys.js   # 53 项模块四验收
```

覆盖：行程头部日期伸缩、酒店录入与 `Day1 今夜 → Day2 昨夜` 继承、连住至 Day X、同日拖拽与跨天移动、相邻节点车程重算、三张示例票据/12306 文本/Vision API 回填、四类 Marker、双向联动、三档底图、保存与默认封面、三合一封面选择器、只读预览、深链分享、重新载入与删除。

## API

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/api/trips` | 行程列表 + 存储模式（Supabase 优先 `trip_projects`） |
| `POST` | `/api/trips` | 保存 / 新建行程（zod 校验，含酒店、车程、封面字段） |
| `GET/PATCH/DELETE` | `/api/trips/:id` | 单行程读取 / 更新 / 删除 |
| `POST` | `/api/route` | OSRM 代理；2.5s 超时自动 Haversine 降级；返回逐段 `legs` |
| `GET` | `/api/geocode/search` | 酒店/地点搜索：内置坐标库优先，未命中再走 Nominatim |
| `GET` | `/api/fx` | 汇率，1 小时缓存，失败使用快照 |
| `GET` | `/api/health` | 健康检查（含 AI 配置状态，不泄露 Key） |
| `GET` | `/api/ai/status` | 引擎状态（掩码 Key） |
| `POST/DELETE` | `/api/ai/config` | 保存 / 清除本机运行时 AI 配置 |
| `POST` | `/api/ai/test` | 真实调用一次模型并返回延迟 |
| `POST` | `/api/briefing` | `{ countryName, forceRefresh? }` → `{ source, cached, briefing, research?, notice? }`；兼容旧 `{ query }` 返回 |
| `POST` | `/api/atoms/attractions` | `{ destination, mode, rawText?, forceRefresh? }` → `{ source, atoms, attractions, restaurants, entities, notice? }`；兼容旧 `{ destination, country, count }` → `{ entities }` |
| `POST` | `/api/atoms/restaurants` | `{ destination, cityOrArea?, forceRefresh? }` → 餐厅原子 + `sentimentTags`；同样兼容旧契约 |
| `POST` | `/api/atoms/complete-single` | `{ name, destination, itemType }` → 完整单个原子（`{ atom, entity }`）；兼容旧 `{ kind, name, city }` |
| `POST` | `/api/ocr/transport` | 票据 Vision 结构化 |
| `GET` | `/api/auth/passcode` | 口令状态 `{ required, unlocked }` |
| `POST` | `/api/auth/passcode` | 校验口令并种下 30 天 HttpOnly Cookie |
| `DELETE` | `/api/auth/passcode` | 清除口令 Cookie（锁定此设备） |

启用 `APP_ACCESS_PASSCODE` 后，上表中的 AI 生成接口、`POST/PATCH/DELETE /api/trips` 与 `POST/DELETE /api/ai/config` 需要携带 `terramind_passcode_session` Cookie 或 `x-access-passcode` 请求头；未携带返回 `401 PASSCODE_REQUIRED`。AI 生成接口另有单 IP 20 次/分钟限流，超出返回 `429 RATE_LIMITED`。未设置口令时全部放行。

## 地图与路线降级链

`DayMapPanel` 使用 **栅格秒开 + 矢量升级** 的策略：

1. 首帧立即挂载 **Esri World Street Map 栅格**，地图与 Marker 立即可用；
2. 后台 1.8s 探测并升级到 **OpenFreeMap Positron** 矢量街道；
3. 矢量不可达时停留 World Street Map 栅格，并在角落明确标注 `矢量离线 · Esri 街道栅格`；
4. 右上角三档胶囊随时切换 **街道 / 卫星 (Esri World Imagery) / 暗色 (Esri Dark Gray)**。

- CARTO 已完全移除，不再依赖不可达端点。
- 路线层在每次 `style.load` 后重建，切换底图不会丢线。
- 探测结果与路线坐标均在客户端缓存，减少重复等待。
- 3D 地球：MapLibre `projection: 'globe'` + Esri World Imagery + Natural Earth 暗色国界；卫星瓦片缺口用本地 NASA Blue Marble 纹理兜底。
- 车程：`/api/route` 优先请求 OSRM 公共路由（2.5s 超时），失败按 `Haversine × 1.3`、`35km/h` 估算。
- 逆地理编码：BigDataCloud，失败再尝试 Nominatim。

## 票据 OCR

`/studio` → 时间轴右上「票据 OCR」：

1. 图片在浏览器内压到最长边 1280px。
2. 若配置了 Vision 模型：调用 `/api/ocr/transport`，通常 2–5 秒返回 `TransportItemSchema` 结构化 JSON。
3. 若未配置、超时或服务端异常：自动回退浏览器内 tesseract.js，并在界面明确提示「本地离线 OCR 兜底」。
4. 所有字段可手工修正；粘贴文本与手动录入始终离线可用。

## 模块五：地球相册 `/globe`（v1.0.0 城市级）

`/globe` 是纯前端照片域，**不读取** `localStorage["terramind:trips:v1"]`，不导入 `useTripStore`，也不调用任何 `/api/trips` 接口。即使书架里没有任何国家或行程，只要选择一个本地照片目录，就能独立生成全球足迹。照片**永不上传服务器**。

### 本地导入与 IndexedDB

- 三种入口：`<input webkitdirectory>` 文件夹、`window.showDirectoryPicker` 系统文件夹、多选照片 / 把目录直接拖进画布。
- 支持 JPG / JPEG / PNG / WEBP / HEIC；自动忽略隐藏文件、`__MACOSX`、`Thumbs.db`、`desktop.ini`。
- **EXIF 多级提取**（`lib/globe/exif.ts`）：先 `exifr.gps(file)` 快扫，再按 `EXIF_SCAN_WINDOWS = [64 KB, 512 KB]` **自切片渐进扫窗**（`file.slice()` → `Uint8Array` → `exifr.parse(buffer, DEEP_PARSE_OPTIONS)`），第一个拿到坐标或元数据的窗口即停；取 `GPSLatitude / GPSLongitude` 并 `dmsToDecimal()` 转十进制（S / W 取负）；`validCoords()` 拒绝 `|lat| > 90`、`|lng| > 180` 与 null island。
- **关键坑**：不要相信 `chunked` 这个选项名。exifr 的增量 Blob reader 只读 `firstChunkSize`（浏览器 64KB），遇到 COM 填充会提前收手，把 72KB 之后的 GPS 整段漏掉；而 `chunked: false` 的语义恰好相反（"do not read beyond firstChunkSize"），照抄会制造同一个 bug。正确做法是自己切片，把有界 buffer 交给 exifr，内存上界由窗口决定而非文件大小。
- 时间戳优先级 `DateTimeOriginal → CreateDate → ModifyDate → file.lastModified`，配合「本地时区偏移」保持相机墙钟，不因时区把照片挪到前后一天。
- 顶部状态胶囊实时显示「📸 已扫描 X 张 · 📍 成功定位 Y 张 · ⚪ 待落位 Z 张」，并提供新增 / 更新 / 跳过 / 失败统计。
- 缩略图生成使用严格的 **6 并发队列**，每批结束 `requestAnimationFrame` 让出主线程；`ImageBitmap.close()` / `URL.revokeObjectURL()` / Canvas backing store 均在 finally 中主动释放。
- 每张照片生成 **240×240 / WebP quality 0.72** 缩略图；1280px 预览按「每个城市前 8 张代表图」生成，并设 512 张全局硬预算，其余照片仅在会话内灯箱读取原始 `File`。
- 解码时通过 `createImageBitmap` 的 `resizeWidth/Height` 直接生成小位图（缩略图最长边 720，预览最长边 1280），避免 6 张 50MP 照片的 RGBA 原始像素同时驻留内存；相册抽屉首屏只渲染 120 张，超出按需「加载更多」。
- 所有键统一使用 `terramind:globe:v1:` 前缀；刷新或下次打开直接从 IndexedDB 秒开恢复，无需重新选择文件夹。
- 指纹 = 文件名 + 大小 + 修改时间；重复导入只更新，不会产生重复气泡。
- 「🔄 追加/更新文件夹」增量合并；「♻️ 重扫全部照片」= 清地名缓存 + 清待落位 + 重新 `extractPhotoMeta`；「🗑️ 清空本地足迹缓存」需二次确认，只删除 `terramind:globe:v1:` 命名空间。

### 城市级收敛与中英切换

- 精度固定到 **City + Country**，`normalizedPlace()` 强制清空 district，消灭「塞拉耶佛 · 旧格拉德」这类区县级噪音。
- 顶部 EN / 中文 开关（`data-testid` 为 `globe-lang-en` / `globe-lang-zh`）：英文模式 BigDataCloud 用 `localityLanguage=en`、Nominatim 用 `accept-language=en`；中文模式反向。
- 语言偏好存 IndexedDB（`lib/globe/prefs.ts`），**不写 localStorage** —— `scripts/e2e-globe.js` 有一条静态隔离断言禁止 `app/globe` / `components/globe` / `lib/globe` 出现 `localStorage`。

### 二分法逆地理编码

1. 按拍摄时间排序，每 **8 小时**（`PROBE_HOURS`）或每个自然日打一个「探针」查地名。
2. `propagate(lo, hi, placeLo)` 二分填充：两端距离 ≤ 25km（`SAME_CITY_KM`）直接复制城市、**0 次额外请求**；否则查 `hi`，同城（≤ 35km `CITY_MERGE_KM`）就填满整段，跨城则递归 `mid`。
3. 效果：跨 6 城的 200 张照片，通常只需 3–6 次请求，而不是 200 次。
4. 双源 BigDataCloud → Nominatim，单请求 4s 超时，Nominatim 之间强制 400ms 间隔；0.1°（约 11km）网格 + 按语言分键的 IndexedDB 缓存，重复打开秒开。
5. **GPS 落位与查地名彻底解耦**：地名接口全挂 / 断网，照片依然在，标签退化为 `12.35°N, 45.68°W` 之类的坐标串，绝不丢照片。

### 无 GPS 相机照吸附

- 双端都有 GPS 且同城、跨度 ≤ 24h → 同城夹逼，`placement = "auto-day"`。
- 距最近 GPS 锚点 ±4h 内 → 吸附到该锚点城市，`placement = "auto-day"`。
- 其余按自然日分组，同日且间隔 ≤ 6h 聚成**待指定簇**（`data-testid="unplaced-clusters-panel"`），人工输入城市批量赋城后 `placement = "time-cluster"`。锚点计算必须排除演示照片，否则 24 张演示帧会吞掉真实照片。

### 3D 地球与缩放合并/拆分

- MapLibre GL 5 `projection: { type: "globe" }`，Esri World Imagery + 本地 `public/geo/ne-110m-countries.geojson`（Natural Earth 暗色国界）+ 运行时经纬网 + 本地 NASA Blue Marble 离线兜底；完全不依赖 CARTO。
- 「🛰️ 卫星地球 / 🌑 极夜暗黑地球」样式切换；「🌐 自动缓慢自转」在鼠标/触控/滚轮交互时暂停，2.4 s 后恢复。
- 低 Zoom（< 4.5）：Supercluster 把相邻城市合并为聚合相册卡片；点击平滑 `flyTo` 拆分。
- 高 Zoom（≥ 4.5）：拆成每座城市的「拍立得首图封面 + 照片数量角标 + 毛玻璃城市标签」；相距很近的城市会自动纵向错位，避免标签重叠。

### 区域相册抽屉与灯箱

- 点击城市封面，地球把该点偏左居中，右侧滑出毛玻璃「区域相册抽屉」。
- 抽屉头部展示国家 · 城市、照片总数、拍摄日期跨度（如 `2026.02.20 – 2026.02.22`）；照片墙网格显示拍摄时间与文件名，支持时间正序/倒序。
- 点击照片进入全屏灯箱：`← / →` 切换、`ESC` 关闭，展示拍摄时间、精确经纬度、所属城市、相机与尺寸，并标注落位来源（GPS / 同日推断 / 时间簇）。
- 当前会话持有原始 `File` 时直接渲染原图画质；刷新后跨会话则读取 IndexedDB 中的本地高清预览。

### 演示足迹

- 顶部「✨ 演示足迹」内置 **24 张**横跨 6 座城市的示例帧（摩尔曼斯克、卡帕多奇亚、伊斯坦布尔、东京、内罗毕、暹粒）。
- 所有示例图都是本地生成的 SVG 旅行海报（data URL），因此断网也能完整体验「缩小合并 → 放大拆分 → 点击封面铺开照片墙 → 灯箱」的完整链路，且不写入 IndexedDB、不访问服务器。

## 模块六：内测口令锁 / 限流 / 部署收官

公网内测最大的风险不是功能，而是把 `LLM_API_KEY` 与 `TAVILY_API_KEY` 暴露给爬虫。模块六用一套**默认完全关闭、按需一键开启**的保护层解决它，并且对本地开发与既有 204 项 E2E **零侵入**。

### 防回归铁律：默认放行

| 服务端 `APP_ACCESS_PASSCODE` | 行为 |
| --- | --- |
| 未设置 / 空字符串 | 中间件直接 `NextResponse.next()`；所有 API 100% 放行，不弹窗、不拦截，现有 E2E 无需任何修改 |
| 设置了口令 | AI 生成、OCR、行程写操作、运行时 AI 配置写入需要口令；读接口照常开放 |

这是刻意的 fail-open 设计：保护层绝不能成为本地开发和自动化测试的故障源。

### 受保护范围与 401 契约

- AI 生成：`POST /api/briefing`、`/api/atoms/*`、`/api/ocr/*`、`POST /api/ai/test`
- 云端写操作：`POST /api/trips`、`PATCH/DELETE /api/trips/:id`
- 运行时配置：`POST/DELETE /api/ai/config`
- 读接口（`GET /api/trips`、`GET /api/auth/passcode`、`/api/health` 等）不拦截

未通过时统一返回：

```json
{
  "error": "PASSCODE_REQUIRED",
  "message": "请输入内测邀请口令以解锁 AI 与云端功能"
}
```

HTTP 状态 `401`，`Cache-Control: no-store`。支持两种凭证：

1. `HttpOnly` Cookie `terramind_passcode_session`（浏览器自动携带，30 天有效）
2. 请求头 `x-access-passcode: <口令>`（适合 curl / 脚本）

### 口令接口 `/api/auth/passcode`

| 方法 | 行为 |
| --- | --- |
| `GET` | 返回 `{ required: boolean, unlocked: boolean }`；未启用口令时 `{ false, true }` |
| `POST` | 接收 `{ passcode }`，常量时间比对；成功种下 30 天 `HttpOnly` + `SameSite=Lax` Cookie，`https` 下自动加 `Secure` |
| `DELETE` | 清除 Cookie（前端「锁定此设备」使用） |

Cookie 里存的是口令的 SHA-256 派生令牌，不是口令明文；口令一旦更换，旧 Cookie 立即失效。`POST` 还带独立的 10 次/分钟尝试限流，防止暴力猜测。

### 前端毛玻璃解锁交互

- 顶栏 AI 状态灯旁显示徽章：启用口令时 `🔒 待解锁` / `🔓 已解锁`；未启用时徽章完全不渲染。
- 处于 `required && !unlocked` 时，点击徽章或触发任意受保护请求，会弹出毛玻璃弹窗（背景模糊 + 渐变顶边 + 内联错误 + 显示/隐藏口令）。
- **自动重试刚才的操作**：`PasscodeProvider` 在客户端包了一层 `fetch`。任何受保护请求拿到 `401 PASSCODE_REQUIRED` 后，会挂起该请求并打开弹窗；口令校验成功后自动用原参数重放，业务组件不需要写一行口令相关代码。
- 用户按 `ESC` / 点遮罩取消时，挂起请求收到原始 401，业务层照常显示错误，不会永远卡住。
- 已解锁状态下点徽章可查看状态，也可「锁定此设备」立即清除 Cookie。

### 内存级 IP 滑动窗口限流

`lib/server/rate-limit.ts` 为 AI 生成接口提供零依赖、进程内滑动窗口：

- 默认单 IP **20 次 / 60s**，可用 `API_RATE_LIMIT_PER_MIN` 覆盖。
- 本地 `127.0.0.1` / `::1` / `localhost` 与 `NODE_ENV=test` 自动放宽，保证 E2E 不被误伤。
- 远程 IP 按 `x-forwarded-for` / `cf-connecting-ip` / `x-real-ip` 识别；超出后返回 `429`：

  ```json
  {
    "error": "RATE_LIMITED",
    "code": "RATE_LIMITED",
    "message": "请求太频繁，请稍后再试（AI 接口每 IP 每分钟上限 20 次）",
    "retryAfter": 37
  }
  ```

  并附 `Retry-After` 与 `X-RateLimit-*` 响应头。
- 限流桶按 `scope:ip` 隔离，口令尝试与 AI 生成互不影响；Map 会机会式清理过期桶，避免长期运行内存膨胀。

### 部署就绪文件

| 文件 | 作用 |
| --- | --- |
| [`middleware.ts`](../../middleware.ts) | Edge 中间件：默认放行；启用口令时校验 Cookie / 请求头 |
| [`lib/auth/passcode.ts`](../../lib/auth/passcode.ts) | 口令读取、常量时间比对、SHA-256 会话令牌、Cookie / IP 解析 |
| [`lib/server/rate-limit.ts`](../../lib/server/rate-limit.ts) | 滑动窗口限流器 + 429 响应 |
| [`app/api/auth/passcode/route.ts`](../../app/api/auth/passcode/route.ts) | 状态 / 验证 / 清除 Cookie |
| [`components/auth/passcode-provider.tsx`](../../components/auth/passcode-provider.tsx) | 全局状态、fetch 拦截、解锁后自动重试 |
| [`components/auth/passcode-modal.tsx`](../../components/auth/passcode-modal.tsx) | 毛玻璃口令弹窗 |
| [`vercel.json`](../../vercel.json) | `/api/**/*` 函数 `maxDuration: 60` |
| [`supabase/schema.sql`](../../supabase/schema.sql) | 幂等建表 + RLS 注释 + 一键验收查询 |
| [`scripts/e2e-security.js`](../../scripts/e2e-security.js) | 30 项模块六专项验收 |
| [`scripts/e2e-all.js`](../../scripts/e2e-all.js) | 全套聚合，结束自动恢复 17 节点种子 |

## 目录

```
app/                        路由、API、全局样式
middleware.ts               Edge 内测口令门禁（未设置 APP_ACCESS_PASSCODE 时 100% 放行）
components/auth/            毛玻璃口令弹窗 + 全局 fetch 拦截 / 解锁后自动重试
components/briefing/        胶囊栏、核心地标图鉴（4 张单行）、四章纯文字阅读器、单国/多国弹窗、主页面
components/                  studio / journeys / globe / providers / ui
lib/briefings.ts             10 国离线档案、国旗 / 货币 / 封面辅助
lib/briefing-extras.ts       10 国宗教 / 地理章正文 / 地标图鉴数据
lib/briefing-highlight-coords.ts  核心地标真实坐标（Studio 种子）
lib/briefing-trip.ts         风物志 → 工作室草稿构造
lib/briefing-sync.ts         多国联游后台静默补档（Dossiers）
lib/trips-local.ts           行囊浏览器镜像：localStorage 并集合并 + meridian:trips-updated 事件
lib/image-fallbacks.ts       11 张固定 Unsplash 兜底池 + 确定性轮换
components/ui/safe-image.tsx 多级图片兜底（onError 前进 + 2.5s 挂起超时）
components/studio/atom-*.tsx 原子素材库 / 封面 / 抽屉 / 手动补全弹窗
lib/atoms/archive.ts         4 国 61 张离线精品原子档案
lib/atoms/atom-utils.ts      atom ↔ GeoEntity 投影、图片与排序辅助
lib/atoms/cover.ts           内建 SVG 艺术封面生成器
lib/globe/exif.ts            EXIF 多级 GPS 提取、坐标校验、拍摄时间与本地时区偏移
lib/globe/photo-scanner.ts   头窗 EXIF 分诊、6 并发缩略图 + rAF、代表预览、指纹
lib/globe/prefs.ts           相册偏好（EN / 中文）存 IndexedDB，绕开 e2e 的 localStorage 隔离断言
lib/globe/place-cache.ts     0.1° 网格 + 按语言分键的地名缓存（IndexedDB）
components/globe/unplaced-clusters-panel.tsx 无 GPS 相机照的待指定城市批量落位面板
lib/globe/city-clustering.ts 城市级聚类、二分法探针逆地理编码、无 GPS 时间簇吸附
lib/globe/globe-storage.ts   terramind:globe:v1 命名空间 / IndexedDB 读写
lib/globe/demo-photos.ts     24 张本地生成演示足迹
lib/globe/format.ts          拍摄时间 / 坐标 / 文件大小格式化
lib/hotels.ts                内置酒店坐标库（柏悦 / 佩拉宫 / 四季 / 丽兹…）
lib/routing.ts               当日动线、OSRM 2.5s、Haversine 降级、四类地图点位投影
lib/atoms/entity-atom.ts    GeoEntity → DestinationAtom 抽屉适配
components/studio/hotel-slot.tsx       昨夜/今夜酒店槽、自动继承与连住
components/journeys/cover-image-picker-modal.tsx 三合一封面选择器
components/globe/globe-canvas.tsx      MapLibre 3D 地球 + 聚合/行政区 Marker
components/globe/album-drawer.tsx      区域相册抽屉 / 子地点筛选 / 时间排序
components/globe/photo-lightbox.tsx    全屏灯箱 / 键盘切换 / 原图与缩略图
lib/server/atom-*.ts         原子生成、提示词、Supabase / 本地文件缓存
lib/server/geocode.ts        Nominatim 坐标校准（限速 + 静默失败）
lib/server/briefing-*.ts     LLM 生成、Supabase / 本地文件多级缓存
lib/auth/passcode.ts         口令 / 常量时间比对 / SHA-256 会话令牌 / Cookie 解析
lib/server/rate-limit.ts     AI 接口 IP 滑动窗口限流 + 429 中文响应
app/api/auth/passcode/       口令状态 / 验证 / 清除 Cookie
store/useTripStore.ts        风物志书架 + 跨域 handoff（localStorage）
store/atom-store.ts          素材库 / 心愿单 / 批量选择（localStorage）
store/studio-store.ts        工作室交互状态 + importAtoms 批量排程
types/schema.ts              行程、地图与 CountryBriefing zod schema
types/atom.ts                AttractionAtom / RestaurantAtom / API 契约
types/ai.ts                  AI 引擎、生成、Vision OCR 的请求/响应 schema
types/globe.ts               AlbumBucket / GlobeMarker / ScanStats / 聚类契约
supabase/schema.sql          幂等建表（country_briefings / destination_atoms / trip_projects / trips）+ RLS 注释
scripts/                     e2e / briefing / atoms / studio / globe / AI / security / 总控 / fixtures
scripts/e2e-security.js      模块六 30 项：口令拦截 / Cookie 流转 / 自动重试 / 限流 429
scripts/e2e-all.js           全套聚合；开始与结束都恢复 17 节点京都种子
scripts/fixtures/trips.seed.json  规范种子快照（3 段行程 / 京都 17 节点）
scripts/make-globe-fixtures.js  生成带真实 EXIF GPS 的 JPEG 验收样张
vercel.json                  /api/**/* maxDuration 60（Hobby 上限）
AGENTS.md                    AI 交接文档：美学规范 / 模块地图 / 三条 Serverless 铁律 / 双写同步 / 地球算法
CHANGELOG.md                 版本里程碑
.env.example                 分类注释的完整环境变量模板（无任何真实密钥）
```

## 验证

```bash
pnpm typecheck
pnpm build
pnpm start        # 生产服务常驻 http://localhost:3000（勿用 dev 跑总控）

# 全套总控（推荐）：自动串联 7 个套件，结束恢复 17 节点种子
pnpm test:all     # typecheck + 全部 E2E
pnpm e2e:all      # 只跑全部 E2E

# 或逐个跑（另开终端）
node scripts/e2e.js                   # 21 项基线回归
node scripts/e2e-briefing.js          # 模块二验收（宗教 5 宫格 / 4 张地标图鉴 / 四章纯文字 / 种子交接 / 字体 / 10 国实景 / 单国+多国弹窗 / 后台补档 / 图片兜底 / 时钟 / 汇率 / 朗读 / Globe）
node scripts/e2e-atoms.js             # 43 项模块三验收（采集 / 拆解 / 抽屉 / 标签 / 心愿单 / 批量导入 / 缓存）
node scripts/e2e-studio-scope.js      # 14 项素材库作用域 / 输入框 / 三级粒度 API
node scripts/e2e-studio-journeys.js   # 53 项模块四验收（字体 / 酒店继承 / 拖拽 / 车程 / 日负荷 / OCR / 地图 / 行囊 / 封面）
node scripts/e2e-globe.js             # 模块五验收（渐进窗口 EXIF / 代表预览上限 / 聚类 / 合并拆分 / 抽屉 / 灯箱 / IndexedDB / 离线兜底 / 移动端）—— 断言正在从「城市 · 行政区」迁移到城市级，当前会红，见下方说明
node scripts/e2e-ai.js                # 21 项 AI / Vision / 新国家实景+汇率增强 / 回退 / 地图测试
node scripts/e2e-security.js          # 30 项模块六验收（口令拦截 / Cookie / 自动重试 / 限流 429）
# 合计约 286 项
```

`pnpm e2e:all` 会先把 [`scripts/fixtures/trips.seed.json`](../../scripts/fixtures/trips.seed.json) 复制回 `.data/trips.json`，再按「基线 → 模块二 → 模块三 → 模块四 → 模块五 → AI → 模块六」顺序运行；无论中间某个套件失败还是被杀，`finally` 都会再次恢复种子并校验京都行程恰好 **17 个节点**，不会污染下一次测试或演示环境。

`scripts/e2e-security.js` 会在 `3101` 端口临时拉起一个带 `APP_ACCESS_PASSCODE` 的生产实例（不打扰 3000 端口），验证：未启用口令时 AI 接口零拦截、启用后 401 精确文案、`x-access-passcode` 请求头、30 天 `HttpOnly` Cookie 流转、行程写入/删除的解锁与拦截、远程 IP 第 6 次请求返回 429、本地回环放宽，以及浏览器里「🔒 待解锁 → 毛玻璃弹窗 → 错误提示 → 解锁 → 自动重放刚才的 AI 请求 → 🔓 已解锁 → 刷新保持 → 手动锁定」的完整链路。

> **v1.0.0 已知缺口**：`scripts/e2e-globe.js` 未跟上 `0c2e2d3` 的城市级重构，`pnpm e2e:globe` 会红。两类原因，都不是产品缺陷：
> 1. **演示足迹口径过期**——脚本首个等待是 `buckets.length === 8`，而 demo 现在是 **24 张 / 6 座城市**，因此直接超时；后续还有一批 `城市 · 行政区` 双段标签断言（「伊斯坦布尔 · 法提赫区」「京都 · 东山区」等）也已不成立，`buckets[].label` 现在只有城市名（`markers[].kind` 才是 album / cluster 的分界）。
> 2. **离线导入断言本身不可满足**——脚本全程 abort 外网，而导入的京都样张只能靠外部逆地理编码拿到「京都」；断网时产品会如实降级成坐标桶 `34.99°N, 135.78°E`（这正是 5.4 节设计的兜底行为）。实测：3 张 fixture 导入 → `photos=3`、`stats={scanned:3, located:2, ignored:1, added:2}`、`buckets=["34.99°N, 135.78°E"]`、`pending=0`。要让这一段变成城市级真测试，得先给 `/api/geocode` 打桩，属于新增测试基建，不在 v1.0.0 范围内。
>
> 修断言时以 `window.__GLOBE_DEBUG__` 的真实输出为准，**不要放宽成恒真断言，也不要用 try/catch 掩盖**。其余六个套件（基线 / 风物志 / 素材库 / 作用域 / 工作室·行囊 / AI / 安全）不受影响，`node scripts/e2e.js` 当前 21/21 通过。

`scripts/e2e-globe.js` 使用真实带 EXIF GPS 的 JPEG 样张（`scripts/fixtures/globe/`）验证：无 GPS 优雅过滤与时间簇落位、城市级聚类、低 Zoom 合并/高 Zoom 拆分、抽屉筛选与时间排序、灯箱键盘浏览、240×240 IndexedDB 缩略图、刷新自动恢复、重复导入去重、拖拽导入、断网经纬度兜底、样式/自转、清空缓存与移动端布局；并额外用 24 张同行政区照片验证「24 个缩略图 + 仅 8 个代表预览」的配额上限，再构造 EXIF 位于 72KB 之后的 JPEG 证明渐进窗口会加宽到 512KB 把它捞回来。测试全程拦截外网请求，只有同源资源可访问，因此能证明「断网时照片不丢、退化为坐标标签」与 Blue Marble 兜底路径真实可用。

`scripts/e2e-briefing.js` 使用真实浏览器验证 Noto Serif SC 字体加载、10 国内置实景图、宗教信仰 5 宫格、**固定 4 张核心地标图鉴**、四章目录与**第一章纯文字（断言 `geography-map-card` / `geography-maplibre` 均不存在）**、地标种子进入 Studio Day 1、多国切换与后台补档、双时钟、汇率、章节折叠、正文两端对齐、Web Speech、`/studio` 交接与 localStorage 持久化，并确认 `/globe` 不请求 `/api/trips`，以及远端图片被阻断时回退到本地 SVG 剪影海报。`scripts/e2e-atoms.js` 覆盖 62 项模块三交互与 API 契约（输入框删空、单国/多国作用域、单点置顶、行政区过滤），并在本地 mock LLM 下验证 `.data/atoms.json` 缓存命中。`scripts/e2e-ai.js` 会自行拉起本机 OpenAI-compatible mock（`scripts/mock-llm.js`），通过 UI 完成配置、真实生成、Vision OCR 与失败回退；并额外验证第 11 个国家（阿根廷）能同时拿到 Wikimedia 实景图、open.er-api.com 当日汇率、合法 IANA 时区与 4 项 heroStats。结束时清除运行时配置与测试缓存。全部脚本都需要本机 Chrome 与 `playwright-core`。

## 素材署名

- 风物志实景图：Wikimedia Commons（自由许可，页面内显示署名）。
- 其他页面示例影像：Unsplash；`/globe` 演示帧为本地生成 SVG，不依赖网络。
- 地球纹理：NASA Blue Marble。
- 卫星影像：Esri World Imagery / Maxar / Earthstar Geographics。
- 国界：Natural Earth。
- 矢量底图：OpenFreeMap Positron（街道首选）。
- 栅格底图：Esri World Street Map（街道兜底）/ Dark Gray Canvas（暗色）；卫星为 Esri World Imagery。
