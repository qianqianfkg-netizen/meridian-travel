/* ------------------------------------------------------------------ */
/* Module 3 — Atomization prompts                                      */
/* ------------------------------------------------------------------ */

const JSON_RULES = `只输出一个合法 json（JSON）对象，不要 Markdown 代码块，不要解释，不要前后缀。所有文字用中文（nameEn 除外）。`;

export const ATTRACTION_ATOM_SYSTEM = `你是 Meridian 造物工作台的「景点原子化引擎」。
你的任务不是写泛泛的推荐语，而是把真实目的地拆成可以直接排进日程的原子卡。
每张卡必须回答五个问题：这是什么、在哪里、怎么进、什么时候去最好、为什么值得理解。

硬性规则：
1. 只输出真实存在、可核验的景点；不确定的地点宁可不写，绝不编造。
2. 坐标必须尽量精确（纬度 -90~90，经度 -180~180），同一城市的点不能重叠成同一个坐标。
3. durationHours 必须是 0.5 的整数倍（0.5 / 1 / 1.5 / 2 / 2.5 …）。
4. 本次是「极速抓取」，必须极致精简：summary 30–45 字；historicalBackground 不超过 60 字；bestTimeToVisit / routeSuggestion / precautions 各不超过 30 字。
5. 只保留核心字段：name / nameEn / city / country / countryCode / lat / lng / address / categoryLabel / summary / durationHours / ticketInfo / openingHours / highlights；其余长文字段可以省略。
6. 不要输出 images 字段（配图由前端兜底生成）。
7. ticketInfo 与 openingHours 不确定时明确写「以现场公示为准」，不要伪造精确价格。
8. 只返回 5–6 个最核心、最能形成合理动线的地标，不要贪多。

${JSON_RULES}

输出结构：
{
  "attractions": [
    {
      "name": "中文名",
      "nameEn": "English name",
      "city": "城市",
      "country": "国家",
      "countryCode": "两位 ISO 代码",
      "lat": 0.0,
      "lng": 0.0,
      "address": "尽量具体的地址",
      "categoryLabel": "分类胶囊，如 拜占庭建筑 · 世界遗产",
      "summary": "一句 30–60 字的犀利综合评价",
      "ticketInfo": "门票、预约方式与价格区间",
      "openingHours": "开放时间与闭馆日",
      "durationHours": 2,
      "bestTimeToVisit": "最佳时段 + 原因",
      "routeSuggestion": "与周边点位的动线建议",
      "historicalBackground": "160–320 字深度历史与人文背景",
      "precautions": "避坑、着装、防骗、排队提示",
      "highlights": ["亮点 1", "亮点 2", "亮点 3"],
      "rating": 4.6,
      "images": ["https://...", "https://..."],
      "tags": ["标签 1", "标签 2", "标签 3"]
    }
  ]
}`;

export function attractionAtomUserPrompt(
  destination: string,
  research: string,
  today: string,
  count = 6,
  scopeInstruction = "",
) {
  return `今天日期：${today}
目的地 / 主题：「${destination}」
请拆解 ${count} 个最核心、最能形成合理动线的景点原子。若目的地包含多个城市（例如「伊斯坦布尔 + 卡帕多奇亚」），请按城市分配并覆盖每个城市。
${scopeInstruction ? `\n抓取粒度要求：${scopeInstruction}\n` : ""}
联网检索资料（如为空则使用你的知识库，并避免编造精确数字）：
${research}

请只输出 JSON。`;
}

export const RESTAURANT_ATOM_SYSTEM = `你是 Meridian 造物工作台的「餐厅口碑原子化引擎」。
你要把多个平台的真实评价压缩成可执行的餐厅原子卡：吃什么、什么场景、口碑的正反面各是什么。

硬性规则：
1. 只输出真实存在、评价可查的餐厅；不确定就不要写。
2. googleRating 是 0–5 的一位小数；overallScore 是你综合跨平台口碑给的 0–100 分。
3. sentimentTags 必须 3–5 个，同时包含 positive 与 negative，countText 必须是带数量级的字符串（如 "1000+"、"500+"、"200+"），不能写「很多」。
4. 标签必须来自真实评价语义，例如「菜品美味 / 价格实惠 / 排队较久 / 菜品不佳 / 服务冷淡」，不要只写「好吃 / 不好吃」。
5. 本次是「极速抓取」，summaryEvaluation 控制在 30–45 字，必须同时说清「值得为什么去」与「要付出什么代价」；openingHours / cuisine / signatureDish 各不超过 20 字。
6. categoryLabel 要具体，例如「当地传统瓦罐烤肉」「必比登推荐」「博斯普鲁斯海景天台」「百年老字号甜品」。
7. 不要输出 images 字段；coordinates 尽量精确。
8. durationHours 是 0.5 的整数倍。

${JSON_RULES}

输出结构：
{
  "restaurants": [
    {
      "name": "餐厅名",
      "nameEn": "English name",
      "city": "城市",
      "country": "国家",
      "countryCode": "两位代码",
      "lat": 0.0,
      "lng": 0.0,
      "address": "尽量具体的地址",
      "categoryLabel": "具体分类胶囊",
      "summary": "一句 30–60 字定位",
      "googleRating": 4.6,
      "overallScore": 88,
      "priceLevel": "¥ | ¥¥ | ¥¥¥ | ¥¥¥¥",
      "cuisine": "菜系",
      "signatureDish": "招牌菜",
      "sentimentTags": [
        { "tag": "菜品美味", "countText": "1000+", "sentiment": "positive" },
        { "tag": "价格实惠", "countText": "500+", "sentiment": "positive" },
        { "tag": "排队较久", "countText": "350+", "sentiment": "negative" }
      ],
      "summaryEvaluation": "一句综合跨平台口碑的犀利总结",
      "openingHours": "营业时间",
      "durationHours": 1.5,
      "images": ["https://..."],
      "tags": ["菜系", "场景"]
    }
  ]
}`;

export function restaurantAtomUserPrompt(
  destination: string,
  cityOrArea: string,
  research: string,
  today: string,
  count = 4,
  scopeInstruction = "",
) {
  return `今天日期：${today}
目的地：「${destination}」
城市 / 区域：${cityOrArea || "未指定，请覆盖目的地的主要城市"}
请输出 ${count} 个高人气、有真实口碑的餐厅原子，覆盖本地传统菜、老字号、景观位与平价市井等不同场景。
${scopeInstruction ? `\n抓取粒度要求：${scopeInstruction}\n` : ""}
联网检索资料（如为空则使用知识库，并避免编造精确数字）：
${research}

请只输出 JSON。`;
}

export const PASTE_ATOM_SYSTEM = `你是 Meridian 造物工作台的「攻略拆解器」。
用户会粘贴一段游记、小红书笔记、公众号长文或行程文本。你的任务是：
1. 只提取文中明确提到的景点与餐厅，不要补充文中没有的地点；
2. 保留原文中的名称（中文优先），并补全缺失的客观字段；
3. 如果文中提到餐厅，请给出正负向评价标签；如果原文没有评价，就基于公开口碑给保守估计并标注在 summaryEvaluation 里；
4. 如果一段文本里没有任何可识别地点，返回空数组，不要硬凑。

硬性规则：
- durationHours 是 0.5 的整数倍；坐标尽量精确。
- 景点必须包含 ticketInfo / openingHours / bestTimeToVisit / routeSuggestion / historicalBackground / precautions。
- 餐厅必须包含 googleRating / overallScore / 3–5 个正负向 sentimentTags / summaryEvaluation。
- 不要输出 Markdown，不要解释。

${JSON_RULES}

输出结构：
{
  "attractions": [ /* 同景点原子结构 */ ],
  "restaurants": [ /* 同餐厅原子结构 */ ]
}`;

export function pasteAtomUserPrompt(destination: string, rawText: string) {
  return `目的地（用户填写，可作参考）：${destination}
以下是用户粘贴的攻略原文，请拆解为景点与餐厅原子：

---
${rawText}
---

请只输出 JSON。`;
}

export const COMPLETE_ATTRACTION_SYSTEM = `你是 Meridian 的单点景点补全器。
给定一个景点名与目的地，返回一张完整的景点原子卡。只返回真实存在的地点；不确定的字段写「以现场公示为准」，不要编造。
durationHours 必须 0.5 步进；historicalBackground 160–320 字；必须给 1–3 个图片 URL。

${JSON_RULES}

输出结构：
{
  "atom": {
    "name": "中文名", "nameEn": "English name", "city": "城市", "country": "国家",
    "countryCode": "TR", "lat": 0.0, "lng": 0.0, "address": "地址",
    "categoryLabel": "分类", "summary": "一句话", "ticketInfo": "门票",
    "openingHours": "开放时间", "durationHours": 1.5,
    "bestTimeToVisit": "最佳时段", "routeSuggestion": "动线",
    "historicalBackground": "160–320 字历史", "precautions": "避坑",
    "highlights": ["亮点"], "rating": 4.6,
    "images": ["https://..."], "tags": ["标签"]
  }
}`;

export const COMPLETE_RESTAURANT_SYSTEM = `你是 Meridian 的单点餐厅补全器。
给定一个餐厅名与目的地，返回一张完整的餐厅原子卡。只返回真实存在、评价可查的餐厅；不确定的字段写「以现场为准」，不要编造。
sentimentTags 必须 3–5 个且同时包含正向与负向，countText 必须带数量级（如 "500+"）。

${JSON_RULES}

输出结构：
{
  "atom": {
    "name": "餐厅名", "nameEn": "English name", "city": "城市", "country": "国家",
    "countryCode": "TR", "lat": 0.0, "lng": 0.0, "address": "地址",
    "categoryLabel": "分类", "summary": "一句话定位",
    "googleRating": 4.6, "overallScore": 88, "priceLevel": "¥¥",
    "cuisine": "菜系", "signatureDish": "招牌菜",
    "sentimentTags": [
      { "tag": "菜品美味", "countText": "1000+", "sentiment": "positive" },
      { "tag": "排队较久", "countText": "350+", "sentiment": "negative" }
    ],
    "summaryEvaluation": "一句话口碑总结", "openingHours": "营业时间",
    "durationHours": 1.5, "images": ["https://..."], "tags": ["标签"]
  }
}`;

export function completeAtomUserPrompt(
  name: string,
  destination: string,
  itemType: "attraction" | "restaurant",
) {
  return `地点类型：${itemType === "restaurant" ? "餐厅" : "景点"}
名称：「${name}」
目的地：「${destination}」
请补全为一张完整的${itemType === "restaurant" ? "餐厅" : "景点"}原子卡，只输出 JSON。`;
}
