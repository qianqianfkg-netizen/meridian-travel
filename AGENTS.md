> 顶层工作区规范见 [../../RULES.md](../../RULES.md)，跨项目总看板见 [../../TODO.md](../../TODO.md)。

# AGENTS.md · Meridian 红线

四域联动旅行工作台（`/briefing` → `/studio` → `/journeys` → `/globe`），v1.0.0 已上线封存。
**开工必读 [docs/ENGINEERING_NOTES.md](docs/ENGINEERING_NOTES.md)**（目录地图、API 清单、三条 Vercel 铁律、双写与地球算法全文）。动态状态见 [PROGRESS.md](PROGRESS.md)，版本记录见 [CHANGELOG.md](CHANGELOG.md)，用法见 [README](README.md)。

## 不可协商红线

1. **「初见山河 · 核心地标」固定 4 张单行卡片**：[iconic-highlights.tsx](components/briefing/iconic-highlights.tsx) 第 58 行 `.slice(0, 4)`、第 84 行 `lg:grid-cols-4`。不许改数量、不许折行、不许横向滚动。
2. **风物志第一章「山川与疆域」纯文字，严禁加回地图**。`GeographyMapCard` 已彻底移除，`scripts/e2e-briefing.js` 断言其 `data-testid` 不存在；不要重新引入 `components/briefing/` 下任何地图子组件。
3. **三条 Vercel 铁律**（详见 ENGINEERING_NOTES 第三章）：落盘只走 `lib/server/data-dir.ts`；每个路由保留 `export const maxDuration = 60;`；DeepSeek 端点不发 `response_format`，且必须处理 reasoning 失控。
4. **行囊读取必须并集**：`mergeTrips(remote, local)`，Supabase 返回 `[]` 或报错时**绝不**隐藏本地行程。
5. **业务代码 `console.log` 为 0**；`console.warn` / `console.error` 保留。

## 保护边界

- 已封存，**仅在用户明确要求时才动代码**；不改 `.env.local`、`.data/`，不把真实密钥带进提交。
- `_archive/`（v0 原型）与 `screenshots/` 已 gitignore，日常不读。
- 提交前跑 `pnpm typecheck` + `pnpm build`；E2E 必须跑在 `pnpm start` 上，不要用 `dev`。

【项目特例】美学按《Monocle》暗黑琥珀高定杂志执行（见 ENGINEERING_NOTES 1.2），优先于 `RULES.md` 第三部分的默认极简风；理由：本项目视觉定位在封版时已锁定，改动即破坏品牌一致性。
