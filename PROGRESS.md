# PROGRESS.md — Meridian 当前状态快照

> 动态台账，非追加日志。长期规则见 [AGENTS.md](AGENTS.md)，全局规范见 [../../RULES.md](../../RULES.md)（≤80 行且 ≤3KB）。工程细节见 [docs/ENGINEERING_NOTES.md](docs/ENGINEERING_NOTES.md)，版本记录见 [docs/archive/CHANGELOG.md](docs/archive/CHANGELOG.md)。
> 状态头：`更新: 2026-12-13` | `HEAD: 011e624` | `代码基线: 011e624` | `工作树: clean` | `活跃任务: 无（已上线封存）`

## 一、当前基线
- v1.0.0，已上线封存；四域联动 `/briefing` → `/studio` → `/journeys` → `/globe`，另有落地页 `/`。
- 包管理器以 `pnpm-lock.yaml` 为准：`pnpm install`、`pnpm dev`、`pnpm typecheck`、`pnpm e2e:all`；E2E 在临时沙箱运行，不碰工作区 `.data`。
- `_archive/` 为 v0 原型冷层，默认不读；日常不主动重构，改动须先授权。

## 二、生效中决策与已知坑点
- 服务端 `.data` 在 Vercel/Lambda 只读，所有落盘路径走 `lib/server/data-dir.ts` 的临时目录迁移与重试。
- `vercel.json` 与每个路由统一 `maxDuration: 60`；慢操作并发，外部 HTTP 带超时与降级。
- AI Key 只走请求头与 `lib/ai-runtime.ts`，不落 `.data`、不进 `NEXT_PUBLIC_*`；配置口令后校验 `APP_ACCESS_PASSCODE`。
- 行程读取必须合并服务端与本地 key 的并集；删除走墓碑表压过旧副本，云端/本地单侧成功要如实提示。
- `components/briefing/iconic-highlights.tsx` 的 `IconicHighlights` 固定 4 张单行卡片，断言见 `scripts/e2e-briefing.js`。
- 风物志第一章“山川与疆域”保持纯文字；`GeographyMapCard`、`geography-map-card`、`geography-maplibre` 均不得回归。
- 字体为 WOFF2 分片，不是整包 TTF；离线地名表已删除，断网时标签退化为坐标。业务代码 `console.log` 必须为 0。

## 三、下一步入口
- 无；如需重启维护，先读 `AGENTS.md` 与 `docs/ENGINEERING_NOTES.md`，再跑 `pnpm typecheck` + `pnpm e2e:all` 建立基线，未获授权不改业务代码。

## 四、近期里程碑
| 日期 | 提交 | 内容 |
|---|---|---|
| 2026-12-13 | `5275950` | README 换为《漫游者指南》并新增宣传落地页 `meridian_html.html`；仓库转公开。 |
| 2026-12-13 | `011e624` | 删除 README 中与实现不符的「山川与疆域」地形视窗表述。 |
| 2026-12-07 | `ce6a529` | 对齐三轮整改后的工程与运维文档。 |
| 2026-12-06 | `9681543` | 性能与瘦身：CJK 字体分片、行程按 ID 读取、地球相册懒读。 |
| 2026-12-05 | `e35165b` | 稳定性加固：AI 预算、地球聚类、OCR 与启动器。 |
| 2026-12-03 | `a717e99` | 安全加固：AI 凭据隔离、行程一致性、地球导入与 E2E 隔离。 |
| 2026-11-25 | `10064f4` | 新增一键 Mac 启动器 `启动 Meridian.command`。 |

## 五、最近实测基线
| 检查项 | 日期 | 范围 | 命令 | 结果 |
|---|---|---|---|---|
| 类型检查 | 2026-12-06 | 全量 | `pnpm typecheck` | 0 错误（沿用三轮整改验收，本轮未重跑） |
| E2E 总控 | 2026-12-06 | 全量 | `pnpm e2e:all` | 通过（沿用三轮整改验收，本轮未重跑） |
| 写后验证 | 2026-12-07 | 只读 | `git status -sb` + `git rev-parse --short HEAD` | `## main...origin/main`，HEAD `ce6a529`，与远端同步 |
