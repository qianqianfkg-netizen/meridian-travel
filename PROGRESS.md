# PROGRESS.md — Meridian 当前状态快照

> 动态台账，非追加日志。长期规则见 [AGENTS.md](AGENTS.md)，工程细节见 [docs/ENGINEERING_NOTES.md](docs/ENGINEERING_NOTES.md)，版本里程碑见 [docs/archive/CHANGELOG.md](docs/archive/CHANGELOG.md)，用法见 [README](README.md)。
> 维护口径见 [../../RULES.md](../../RULES.md) 第 6 条：本文件 ≤80 行。
> 本项目已上线封存（v1.0.0）；2026-12 完成三轮审计整改（安全 → 稳定性 → 性能与瘦身），日常仍不主动重构，改动须先取得授权。

## 一、当前基线

- 版本 **v1.0.0**（tag `v1.0.0`，`package.json` version `1.0.0`）；三轮整改后 HEAD 为 `e35165b`（安全 `a717e99` → 稳定性 `e35165b` → 性能瘦身本轮）。
- 四域联动：`/briefing` 国家风物志 → `/studio` 造物工作台（接受 `?trip=<id>`）→ `/journeys` 我的行囊 → `/globe` 地球相册；另有 `/` 落地页。
- 技术栈：Next.js 14 App Router · TypeScript strict · Tailwind · Zustand · zod（schema-first）· Supabase（可选，未配则落 `.data`）· 免费地图栈（MapLibre）。
- 规模：`app/` 5 个 `page.tsx`；`components/` 37 个 `.tsx`；`lib/` 59 个 `.ts`；dependencies 23 + devDependencies 8（本轮新增 `@fontsource-variable/noto-serif-sc`）。
- 本地启动：`pnpm install && pnpm dev` → `http://localhost:3000`，或双击 `启动 Meridian.command`（含 `/api/health` 健康校验与 `.data` 原子备份）。
- 验收脚本：`pnpm typecheck` / `pnpm e2e` / `pnpm e2e:briefing` / `pnpm e2e:atoms` / `pnpm e2e:studio` / `pnpm e2e:globe` / `pnpm e2e:security` / `pnpm e2e:all`；全部在 `scripts/e2e-sandbox.js` 的临时目录里跑 `pnpm start`，绝不触碰工作区 `.data`。
- `_archive/` 存 v0 原型（`meridian-v0`、`terramind-v0`、`meridian_html.html`、`meridian_markdown.md`），默认不读。

## 二、生效中决策与已知坑点

- **铁律 A｜文件系统只读**：Vercel/Lambda 上 `.data` 不可写。`lib/server/data-dir.ts` 自动把 `.data` 迁到 `os.tmpdir()/.data`，并在 `ENOENT / EROFS / EACCES / EPERM` 时二次重试。任何新增落盘路径都必须走它。
- **铁律 B｜60 秒硬上限**：`vercel.json` 统一 `maxDuration: 60`，每个路由文件另保留 `export const maxDuration = 60;`。慢操作必须 `Promise.all` 并发，外部 HTTP 全部带超时与降级。
- **铁律 C｜JSON 输出与思考模型**：思考模型的 `reasoning_content` 会吃掉全部 `max_tokens`。模型名命中 `deepseek-reasoner|deepseek-flash|r1|thinking` 时映射回 `deepseek-chat`（除非 `LLM_ALLOW_REASONING=1`）；运行时检测 `reasoningRunaway` 直接抛 `LlmTruncatedError` 并降级重试，绝不解析半截草稿。DeepSeek 端点不发 `response_format`，改用 Prompt 引导 + `extractAndParseJson()` 宽容提取。
- **读取必须并集（最重要）**：行囊只读服务端，但 Studio 写本地 key `meridian:studio:last-trip:v1`。必须双写 + 并集合并——Supabase 返回 `[]`、报错或 RLS 拦截时本地行程不能消失。
- **删除走墓碑 + 双写回执**：`lib/trips-local.ts` 的 `meridian:trips:tombstones:v1` 记录 `{id, deletedAt}`，`mergeTripsWithTombstones()` 让「删除」压过任何一侧的旧副本；Studio 保存时云端回包与 localStorage 各给一次回执，只有一个成功就降级提示「仅同步云端 / 仅保存在本机」，绝不假装全部成功。
- **55 秒共享预算**：`/api/briefing` 与 `/api/atoms/*` 用 `createAiDeadline(55_000)`（`lib/server/llm.ts`）贯穿整条调用链，单请求外部 HTTP 再各自带 2.5–4s 超时；Vercel 60s 硬上限内预留 5s 收尾。
- **BYOK 密钥隔离**：AI Key 只走请求头 / `lib/ai-runtime.ts`，绝不落 `.data`、绝不进 `NEXT_PUBLIC_*`；`/api/ai/config` 的写动词与所有 AI 生成路由在配置口令后一律校验 `APP_ACCESS_PASSCODE`（Cookie 或 `x-access-passcode`）。
- **「初见山河 · 核心地标」固定 4 张单行卡片**：[components/briefing/iconic-highlights.tsx](components/briefing/iconic-highlights.tsx) 第 58 行 `.slice(0, 4)`、第 84 行 `grid grid-cols-2 gap-3 lg:grid-cols-4`。不许改成 4–6 张、不许折两行、不许横向滚动。
- **风物志第一章「山川与疆域」是纯文字，严禁加回地图**：`GeographyMapCard` / `GeographyFeatureSchema` / `geography.features` 已彻底移除，`scripts/e2e-briefing.js` 会断言 `data-testid="geography-map-card"` 与 `data-testid="geography-maplibre"` 都不存在。
- **无 GPS 相机照去重**：时间簇吸附路径必须按 `fingerprint ?? id` 去重，否则同一张照片第二次导入会翻倍。
- **切语言不得抹掉演示相册**：`changePlaceLanguage()` 只清非 demo 照片的 `city / country / geocodeSource`。
- **字体是 WOFF2 分片，不是整包 TTF**：`app/fonts.css` 通过 `@fontsource-variable/noto-serif-sc` 按 `unicode-range` 拆成 101 个 WOFF2 分片，另加 3 个稀有字补充片（`public/fonts/NotoSerifSC-supplement-*.woff2`，覆盖 `龗` 等 GB2312 二级字）。字体族名仍是 `"Noto Serif SC"`，`--font-display-serif` 变量不变；**不要**再把整包 `.ttf` 放回 `public/fonts/`。
- **离线地名表已删除**：`lib/globe/offline-places.ts`（546 行）零引用已移除；断网时照片保留、标签退化为 `12.35°N, 45.68°W` 坐标。不要再承诺「离线时内置字典可用」。
- **业务代码 `console.log` 计数必须为 0**；`console.warn` / `console.error` 保留用于线上可观测性。

## 三、下一步入口

- 无待办。三轮审计整改（安全 / 稳定性 / 性能瘦身）已全部落地，项目重新封存。
- 若需重启开发：先读 [AGENTS.md](AGENTS.md) 与 [docs/ENGINEERING_NOTES.md](docs/ENGINEERING_NOTES.md)（含三条铁律与地球算法），跑 `pnpm typecheck` + `pnpm e2e:all` 建立基线，再动代码。
- 遗留可选项（未做，非缺陷）：`lib/globe/globe-storage.ts` 的 `removeGlobePhotoBlobs` 暂无调用方，保留给未来的「按城市删除相册」功能；`types/schema.ts` / `types/atom.ts` 里的若干 `*Schema` 是 zod 契约面，供外部脚本与后续扩展使用。

## 四、近期里程碑

| 日期 | 提交 | 内容 |
|---|---|---|
| 2026-12 | 本轮 | perf：字体 42.30 MiB → 0.03 MiB（WOFF2 分片）、行程按 ID 读取、地球相册懒读与批事务、路线请求取消与缓存上限、世界时钟防空转；chore：清理 3 个孤儿文件 + 60 余个零引用导出；docs：三轮整改后的架构状态收口。 |
| 2026-11-25 | `10064f4` | feat(dx)：新增一键 Mac 启动器 `启动 Meridian.command`。 |
| 2026-11-19 | `0c18f67` | test(globe)：e2e 断言同步到城市级聚类。 |
| 2026-11-19 | `afe3b13` | chore(release)：v1.0.0 生产发布 + AI 交接文档（AGENTS.md / CHANGELOG.md / `.env.example` 重写 / `.gitignore` 加固）。 |
| 2026-11-01 | `0c2e2d3` | feat(globe)：城市级聚类 + 二分法地理编码 + 时间簇落位。 |
| 2026-11-01 | `2725554` | feat(globe)：英文地名标签、EXIF 加固、相机照落位。 |
