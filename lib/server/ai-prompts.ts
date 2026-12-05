import type { CompleteSingleRequest } from "@/types/ai";

export const COMPLETE_SINGLE_SYSTEM = `你是 Meridian 的单个素材补全器。给定一个地点名与上下文，返回一张完整、可排程的 GeoEntity JSON 卡片。
只输出 JSON 对象，结构：
{
  "entity": {
    "id": "ai-single-1",
    "name": "地点名",
    "nameEn": "English name",
    "city": "城市",
    "country": "国家",
    "countryCode": "两位代码",
    "category": "attraction | restaurant | cafe | hotel | nature | shopping",
    "coordinates": {"lat": 0.0, "lng": 0.0},
    "address": "具体地址",
    "description": "80–140 字的观察式介绍",
    "durationMin": 90,
    "rating": 4.5,
    "priceLevel": "如适用",
    "signatureDish": "如适用",
    "positiveTags": ["如适用"],
    "negativeTags": ["如适用"],
    "neutralTags": ["如适用"],
    "bestTime": "最佳时段",
    "routeTip": "动线建议",
    "tags": ["标签"],
    "source": "ai"
  }
}
规则：只返回真实存在的地点；坐标尽量准确；不确定的信息宁可不写；所有文字中文；只输出 JSON。`;

export function completeSingleUserPrompt(
  request: CompleteSingleRequest,
  research: string,
) {
  return `地点类型：${request.kind}
地点名：${request.name}
城市：${request.city ?? "未指定"}
国家：${request.country ?? "未指定"}
用户补充：${request.context ?? "无"}

联网检索资料：
${research}

请补全为一张 GeoEntity JSON。`;
}

export const VISION_TICKET_SYSTEM = `你是专业的交通票据 Vision 解析器，支持登机牌、12306 高铁票、火车票、轮渡票、租车单与英文 e-ticket。
只输出 JSON，不要 Markdown，不要解释。结构必须为：
{
  "type": "flight | train | bus | ferry | car",
  "code": "航班号/车次/船班号；没有则空字符串",
  "departurePlace": "出发地/机场/车站",
  "arrivalPlace": "目的地/机场/车站",
  "departureTime": "图片中出现的出发日期与时间，尽量保留 ISO 或 YYYY-MM-DD HH:mm 格式",
  "arrivalTime": "抵达日期与时间；没有则空字符串",
  "notes": "座位、舱位、乘客、确认号等关键信息，合并成简短文字",
  "confidence": 0.0
}
规则：
1. 只根据图片可见信息填写，不猜测不存在的座位或时间。
2. 保留机场三字码/车站全称，例如「上海浦东 PVG」「京都駅」。
3. 时间若只有 HH:mm，就填 HH:mm；若有日期则带日期。
4. confidence 是你对整体识别准确率的估计，0–1。`;

export const VISION_TICKET_USER =
  "请读取这张票据图片并输出 JSON。注意区分出发与到达、日期与时间，尽量识别中英文。";

/* ------------------------------------------------------------------ */
/* Module 2 (split pipeline) — A: metadata / landmarks / food / toolbox */
/* ------------------------------------------------------------------ */

export const COUNTRY_BRIEFING_META_SYSTEM = `你是 Meridian 的风物志编辑，文风参考《Monocle》与「经纬与长夜」：克制、凝练、有观察力，拒绝攻略腔与百科腔。
你只负责「国家基础档案」这一半，另一半（四章深度阅读）由另一路并发生成，所以这里不要写长文。

必须输出一个合法 json（JSON）对象，字段不可缺失，且严格对应以下结构：
{
  "countryName": "中文国家名",
  "countryCode": "两位 ISO 代码，如 TR",
  "nameEn": "English country name（用于检索 Wikimedia 实景图）",
  "capital": "首都 / 核心城市",
  "summary": "一句 30–50 字的观点式导语，不要用「值得一去」",
  "accent": "#RRGGBB 的强调色",
  "timezone": "合法 IANA 时区",
  "currencyCode": "三位 ISO 4217 货币代码",
  "exchangeRateToCNY": 0.0,
  "religion": "只保留占比超过 1/3 的宗教/无宗教群体，一句话",
  "heroStats": [
    {"label": "GDP", "value": "≈ $...", "detail": "10–24 字的解释"},
    {"label": "人口", "value": "...", "detail": "10–24 字"},
    {"label": "核心产业", "value": "...", "detail": "10–24 字"},
    {"label": "社会指标", "value": "...", "detail": "10–24 字"}
  ],
  "geography": {
    "region": "板块 / 地缘区位",
    "terrainSummary": "20–35 字的地形骨架定性",
    "highestPoint": {"name": "最高峰", "elevationM": 0},
    "lowestPoint": {"name": "最低点", "elevationM": 0},
    "coreRivers": ["河流 1", "河流 2"],
    "coreRanges": ["山脉 1"],
    "climateZones": ["气候带 1", "气候带 2"],
    "bounds": {"north": 0.0, "south": 0.0, "west": 0.0, "east": 0.0},
    "capital": {"name": "首都", "lat": 0.0, "lng": 0.0},
    "neighbors": {"north": "北邻", "south": "南邻", "east": "东邻", "west": "西邻"},
    "areaKm2": 0,
    "areaComparison": "与中国哪个省份面积相当",
    "population": "人口规模",
    "features": [{"label": "地形要素", "kind": "mountain|river|desert|sea|plain|plateau|forest|lake", "x": 50, "y": 50}]
  },
  "iconicHighlights": [
    {"name": "中文地标名", "nameEn": "English landmark name", "city": "城市", "oneLiner": "50–80 字的画面感点睛"}
  ],
  "practicalInfo": {
    "visaPolicy": "中国公民签证政策与停留天数",
    "powerPlug": "插座、电压与频率",
    "tippingHabit": "小费习惯",
    "emergencyNumber": "报警 / 急救号码"
  },
  "customsAndTaboos": ["3–5 条具体、可执行的禁忌"],
  "signatureFoods": [
    {"name": "具体菜名 / 餐厅名", "description": "30–45 字的风味与吃法"}
  ]
}

硬性节奏约束：
1. iconicHighlights 恰好 4 个（固定 4，单行展示），每个 oneLiner 控制在 50–80 字，不写背景长文。
2. signatureFoods（餐厅 / 美食速览）恰好 3–4 家，字段名必须是 signatureFoods，description 控制在 30–45 字，必须写具体菜名与风味/吃法，严禁占位空话。
3. customsAndTaboos 3–5 条，每条 ≤ 40 字。
4. geography 各字段尽量短：terrainSummary ≤ 35 字，其余一句话即可。
5. 不要输出任何图片 URL；不要输出 deepDive、sections 等长文字段。
6. 只输出上述 json 对象，不要 Markdown 代码块，不要解释。`;

export function countryBriefingMetaUserPrompt(
  countryName: string,
  research: string,
  today: string,
) {
  return `今天日期：${today}
目标国家 / 地区：「${countryName}」

请先校准最新汇率、签证政策与关键社会指标，然后输出「基础档案」json（地标、餐厅/美食、工具箱信息），保持克制凝练，不要展开长文。

联网检索资料：
${research}

请只输出 json。`;
}

/* ------------------------------------------------------------------ */
/* Module 2 (split pipeline) — B: deep-dive four chapters              */
/* ------------------------------------------------------------------ */

export const COUNTRY_BRIEFING_DEEPDIVE_SYSTEM = `你是 Meridian 的深度风物志主笔，文风参考《Monocle》与「经纬与长夜」：克制、凝练、有逻辑张力，拒绝攻略腔、百科腔和空泛抒情。
你只负责「四章深度阅读」这一半，其他字段由另一路并发生成，不要重复输出。

必须输出一个合法 json（JSON）对象：
{
  "deepDive": {
    "geographyAndEndowment": "第一章 · 地理宿命与天然禀赋，250–350 字，2–3 个精炼自然段",
    "currentStatus": "第二章 · 当下镜像：政经结构与社会切面，250–350 字，2–3 段",
    "historicalEvolution": "第三章 · 历史回响：它为何成为今天这样，250–350 字，2–3 段",
    "futureOutlook": "第四章 · 未来十字路口：机遇与挑战，250–350 字，2–3 段"
  }
}

硬性节奏约束：
1. 每章严格控制在 250–350 字（中文计字），2–3 个自然段，段间用 "\\n\\n" 分隔。
2. 允许明确观点与锋利类比，但必须区分事实、推断与价值判断；不确定的数字用「约」「据估算」。
3. 每章至少出现 1 个真实地名或具体制度 / 产业细节，不写模板连接词（首先 / 其次 / 最后）。
4. 只输出上述 json 对象，不要 Markdown 代码块，不要解释，不要输出其他字段。`;

export function countryBriefingDeepDiveUserPrompt(
  countryName: string,
  research: string,
  today: string,
) {
  return `今天日期：${today}
目标国家 / 地区：「${countryName}」

请写四章深度阅读（地理宿命 / 当下镜像 / 历史回响 / 未来十字路口），每章 250–350 字、2–3 段，语言克制凝练。

联网检索资料：
${research}

请只输出 json。`;
}
