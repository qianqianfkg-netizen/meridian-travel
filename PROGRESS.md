# PROGRESS.md — Meridian 当前状态快照

> 动态台账，非追加日志。长期规则见 [AGENTS.md](AGENTS.md)，工程细节见 [docs/ENGINEERING_NOTES.md](docs/ENGINEERING_NOTES.md)，版本里程碑见 [CHANGELOG.md](CHANGELOG.md)，用法见 [README](README.md)。
> 维护口径见 [../../RULES.md](../../RULES.md) 第 6 条：本文件 ≤80 行。
> 本项目已上线封存（v1.0.0），日常不主动重构；任何改动须先取得授权。

## 一、当前基线

- 版本 **v1.0.0**（tag `v1.0.0`，`package.json` version `1.0.0`），工作树干净，HEAD `10064f4`（2026-11-25）。
- 四域联动：`/briefing` 国家风物志 → `/studio` 造物工作台（接受 `?trip=<id>`）→ `/journeys` 我的行囊 → `/globe` 地球相册；另有 `/` 落地页。
- 技术栈：Next.js 14 App Router · TypeScript strict · Tailwind · Zustand · zod（schema-first）· Supabase（可选，未配则落 `.data`）· 免费地图栈（MapLibre）。
- 规模：`app/` 5 个 `page.tsx`；`components/` 39 个 `.tsx`；`lib/` 58 个 `.ts`；dependencies 22 + devDependencies 8。
- 本地启动：`pnpm install && pnpm dev` → `http://localhost:3000`，或双击 `启动 Meridian.command`（`10064f4` 新增）。
- 验收脚本：`pnpm typecheck` / `pnpm e2e` / `pnpm e2e:briefing` / `pnpm e2e:atoms` / `pnpm e2e:studio` / `pnpm e2e:globe` / `pnpm e2e:security` / `pnpm e2e:all`。
- `_archive/` 存 v0 原型（`meridian-v0`、`terramind-v0`、`meridian_html.html`、`meridian_markdown.md`），默认不读。

## 二、生效中决策与已知坑点

- **铁律 A｜文件系统只读**：Vercel/Lambda 上 `.data` 不可写。`lib/server/data-dir.ts` 自动把 `.data` 迁到 `os.tmpdir()/.data`，并在 `ENOENT / EROFS / EACCES / EPERM` 时二次重试。任何新增落盘路径都必须走它。
- **铁律 B｜60 秒硬上限**：`vercel.json` 统一 `maxDuration: 60`，每个路由文件另保留 `export const maxDuration = 60;`。慢操作必须 `Promise.all` 并发，外部 HTTP 全部带超时与降级。
- **铁律 C｜JSON 输出与思考模型**：思考模型的 `reasoning_content` 会吃掉全部 `max_tokens`。模型名命中 `deepseek-reasoner|deepseek-flash|r1|thinking` 时映射回 `deepseek-chat`（除非 `LLM_ALLOW_REASONING=1`）；运行时检测 `reasoningRunaway` 直接抛 `LlmTruncatedError` 并降级重试，绝不解析半截草稿。DeepSeek 端点不发 `response_format`，改用 Prompt 引导 + `extractAndParseJson()` 宽容提取。
- **读取必须并集（最重要）**：行囊只读服务端，但 Studio 写本地 key `meridian:studio:last-trip:v1`。必须双写 + 并集合并——Supabase 返回 `[]`、报错或 RLS 拦截时本地行程不能消失。
- **「初见山河 · 核心地标」固定 4 张单行卡片**：[components/briefing/iconic-highlights.tsx](components/briefing/iconic-highlights.tsx) 第 58 行 `.slice(0, 4)`、第 84 行 `grid grid-cols-2 gap-3 lg:grid-cols-4`。不许改成 4–6 张、不许折两行、不许横向滚动。
- **风物志第一章「山川与疆域」是纯文字，严禁加回地图**：`GeographyMapCard` / `GeographyFeatureSchema` / `geography.features` 已彻底移除，`scripts/e2e-briefing.js` 会断言 `data-testid="geography-map-card"` 与 `data-testid="geography-maplibre"` 都不存在。
- **无 GPS 相机照去重**：时间簇吸附路径必须按 `fingerprint ?? id` 去重，否则同一张照片第二次导入会翻倍。
- **切语言不得抹掉演示相册**：`changePlaceLanguage()` 只清非 demo 照片的 `city / country / geocodeSource`。
- **离线地名表已删除**：`lib/globe/offline-places.ts`（546 行）零引用已移除；断网时照片保留、标签退化为 `12.35°N, 45.68°W` 坐标。不要再承诺「离线时内置字典可用」。
- **业务代码 `console.log` 计数必须为 0**；`console.warn` / `console.error` 保留用于线上可观测性。

## 三、下一步入口

- 无待办。项目已封存于 v1.0.0，仅在用户明确要求时才改动。
- 若需重启开发：先读 [AGENTS.md](AGENTS.md) 全文（七章，含美学规范与三条铁律），跑 `pnpm typecheck` + `pnpm e2e:all` 建立基线，再动代码。

## 四、近期里程碑

| 日期 | 提交 | 内容 |
|---|---|---|
| 2026-11-25 | `10064f4` | feat(dx)：新增一键 Mac 启动器 `启动 Meridian.command`。 |
| 2026-11-19 | `0c18f67` | test(globe)：e2e 断言同步到城市级聚类。 |
| 2026-11-19 | `afe3b13` | chore(release)：v1.0.0 生产发布 + AI 交接文档（AGENTS.md / CHANGELOG.md / `.env.example` 重写 / `.gitignore` 加固）。 |
| 2026-11-01 | `0c2e2d3` | feat(globe)：城市级聚类 + 二分法地理编码 + 时间簇落位。 |
| 2026-11-01 | `2725554` | feat(globe)：英文地名标签、EXIF 加固、相机照落位。 |
