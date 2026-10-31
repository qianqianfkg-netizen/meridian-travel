const http = require("http");
const countryBriefing = require("./briefing-fixture");

const attractionEntities = [
  {
    id: "ai-attraction-1", name: "巴兰科艺术街区", nameEn: "Barranco",
    city: "利马", country: "秘鲁", countryCode: "PE", category: "attraction",
    coordinates: { lat: -12.1486, lng: -77.0214 },
    address: "Barranco, Lima", description: "太平洋边的旧别墅与壁画街区，适合把下午交给步行和咖啡。",
    durationMin: 120, rating: 4.6, tags: ["街区", "壁画", "日落"],
    bestTime: "16:30–18:30，先看壁画再去海边等日落", routeTip: "与米拉弗洛雷斯海滨步道串成一条南向动线",
    source: "ai"
  },
  {
    id: "ai-attraction-2", name: "Huaca Pucllana", nameEn: "Huaca Pucllana",
    city: "利马", country: "秘鲁", countryCode: "PE", category: "attraction",
    coordinates: { lat: -12.1116, lng: -77.0338 },
    address: "Miraflores, Lima", description: "被现代住宅包围的土坯金字塔，利马前印加时代的时间切片。",
    durationMin: 75, rating: 4.5, tags: ["考古", "金字塔", "城市"],
    bestTime: "09:00–10:30，避开正午海岸强光", routeTip: "安排在米拉弗洛雷斯午餐前，步行可达",
    source: "ai"
  },
  {
    id: "ai-attraction-3", name: "中央市场", nameEn: "Mercado Central",
    city: "利马", country: "秘鲁", countryCode: "PE", category: "shopping",
    coordinates: { lat: -12.0459, lng: -77.0282 },
    address: "Cercado de Lima", description: "利马老城的厨房：水果、辣椒、草药与日常交易，比游客市场更接近真实。",
    durationMin: 60, rating: 4.4, tags: ["市场", "本地生活", "早餐"],
    bestTime: "08:30–10:00 最新鲜，也最安全", routeTip: "与武器广场步行串联，注意保管随身物品",
    source: "ai"
  },
  {
    id: "ai-attraction-4", name: "拉尔科博物馆", nameEn: "Museo Larco",
    city: "利马", country: "秘鲁", countryCode: "PE", category: "attraction",
    coordinates: { lat: -12.0722, lng: -77.0708 },
    address: "Pueblo Libre, Lima", description: "前哥伦布时期陶器与金银器收藏，庭院里的三角梅比展柜更适合慢下来。",
    durationMin: 100, rating: 4.7, tags: ["博物馆", "前哥伦布", "庭院"],
    bestTime: "15:00–17:00，室内避开午后炎热", routeTip: "从米拉弗洛雷斯打车约 15 分钟，可与晚餐连排",
    source: "ai"
  }
];

const restaurantEntities = attractionEntities.map((entity, index) => ({
  ...entity,
  id: `ai-restaurant-${index + 1}`,
  name: ["Isolina", "La Mar", "Café Bisetti", "Maido"][index],
  nameEn: ["Isolina", "La Mar", "Café Bisetti", "Maido"][index],
  category: index === 2 ? "cafe" : "restaurant",
  durationMin: 75,
  priceLevel: ["¥¥", "¥¥¥", "¥", "¥¥¥¥"][index],
  tags: ["秘鲁菜", "本地评价"],
  positiveTags: ["食材新鲜", "本地人常来", "服务稳定"],
  negativeTags: ["高峰期需排队", "菜单英文有限"],
  neutralTags: ["建议提前确认营业时间"],
  positiveCount: 3,
  negativeCount: 2,
  neutralCount: 1,
  signatureDish: ["Aji de gallina", "Ceviche", "浓缩咖啡", "Nikkei tasting menu"][index],
  description: "基于评价的餐厅样本：菜系与氛围清晰，适合排进利马的一天。",
  bestTime: "13:00 或 19:30，避开周末午市高峰",
  routeTip: "放在巴兰科或米拉弗洛雷斯当天的主活动之后"
}));


// Module 3 atomization fixtures (new AttractionAtom / RestaurantAtom contract).
const attractionAtoms = [
  {
    name: "巴兰科艺术街区", nameEn: "Barranco", city: "利马", country: "秘鲁", countryCode: "PE",
    lat: -12.1486, lng: -77.0214, address: "Barranco, Lima",
    categoryLabel: "太平洋壁画街区",
    summary: "太平洋边的旧别墅与壁画街区，适合把下午交给步行和咖啡。",
    ticketInfo: "免费步行；部分画廊单独收费", openingHours: "全天开放，画廊多为 10:00–19:00",
    durationHours: 2, bestTimeToVisit: "16:30–18:30，先看壁画再去海边等日落",
    routeSuggestion: "与米拉弗洛雷斯海滨步道串成一条南向动线",
    historicalBackground: "巴兰科在 19 世纪是利马精英的海滨度假区，20 世纪中期逐渐成为艺术家与音乐家的聚居地。1990 年代以后，壁画、独立画廊与咖啡馆把旧别墅重新填满，也让这里成为利马当代艺术最密集的街区。它不是被修复的博物馆，而是仍在被居住、被涂改的城区。",
    precautions: "傍晚海边风大；不要把相机贴在壁画上，部分墙面属于私人住宅。",
    highlights: ["壁画", "叹息桥", "海滨日落"], rating: 4.6,
    images: ["https://images.unsplash.com/photo-1477959858617-67f85cf4f1df?auto=format&fit=crop&w=900&q=70"],
    tags: ["街区", "壁画", "日落"]
  },
  {
    name: "Huaca Pucllana", nameEn: "Huaca Pucllana", city: "利马", country: "秘鲁", countryCode: "PE",
    lat: -12.1116, lng: -77.0338, address: "Miraflores, Lima",
    categoryLabel: "前印加土坯金字塔",
    summary: "被现代住宅包围的土坯金字塔，利马前印加时代的时间切片。",
    ticketInfo: "约 15 索尔，含导览；夜间另有晚餐团", openingHours: "周三至周一 09:00–17:00",
    durationHours: 1.5, bestTimeToVisit: "09:00–10:30，避开正午海岸强光",
    routeSuggestion: "安排在米拉弗洛雷斯午餐前，步行可达",
    historicalBackground: "Huaca Pucllana 建于约公元 500 年，是利马文化时期的礼仪与行政中心，用数百万块手工土坯砌成。公元 700 年后被瓦里文化沿用，随后逐渐废弃。20 世纪利马城市扩张把它包围，考古发掘与住宅建设长期拉扯，今天你看到的阶梯金字塔只是原址的一部分。",
    precautions: "必须跟导览进入；土坯怕雨，雨季可能临时关闭。",
    highlights: ["土坯金字塔", "前印加", "城市考古"], rating: 4.5,
    images: ["https://images.unsplash.com/photo-1518005020951-eccb494ad742?auto=format&fit=crop&w=900&q=70"],
    tags: ["考古", "金字塔", "城市"]
  },
  {
    name: "中央市场", nameEn: "Mercado Central", city: "利马", country: "秘鲁", countryCode: "PE",
    lat: -12.0459, lng: -77.0282, address: "Cercado de Lima",
    categoryLabel: "老城市场 · 本地厨房",
    summary: "利马老城的厨房：水果、辣椒、草药与日常交易，比游客市场更接近真实。",
    ticketInfo: "免费进入；建议带小额现金", openingHours: "每日 06:00–18:00",
    durationHours: 1, bestTimeToVisit: "08:30–10:00 最新鲜，也最安全",
    routeSuggestion: "与武器广场步行串联，注意保管随身物品",
    historicalBackground: "中央市场在 20 世纪初由利马市政府兴建，取代了更早的露天市集。它既是城市食品供应的节点，也是移民文化的交汇处：安第斯草药、非洲裔甜点、中国移民的酱油与面条都在同一屋檐下。今天它仍以本地交易为主，游客看到的“异国感”其实是利马日常的供应链。",
    precautions: "人多手杂，背包前背；不要在市场深处展示手机与现金。",
    highlights: ["水果摊", "辣椒", "本地早餐"], rating: 4.4,
    images: ["https://images.unsplash.com/photo-1533900298318-6b8da08a523e?auto=format&fit=crop&w=900&q=70"],
    tags: ["市场", "本地生活", "早餐"]
  },
  {
    name: "拉尔科博物馆", nameEn: "Museo Larco", city: "利马", country: "秘鲁", countryCode: "PE",
    lat: -12.0722, lng: -77.0708, address: "Pueblo Libre, Lima",
    categoryLabel: "前哥伦布陶器与金银器",
    summary: "前哥伦布时期陶器与金银器收藏，庭院里的三角梅比展柜更适合慢下来。",
    ticketInfo: "约 40 索尔，含多语种导览", openingHours: "每日 09:00–19:00",
    durationHours: 2, bestTimeToVisit: "15:00–17:00，室内避开午后炎热",
    routeSuggestion: "从米拉弗洛雷斯打车约 15 分钟，可与晚餐连排",
    historicalBackground: "拉尔科博物馆 1926 年开馆，建在一座 18 世纪的庄园里，收藏约 4.5 万件前哥伦布时期文物。最著名的是莫切文化的陶器，它们把战争、性、疾病与日常劳动都做成可读的图像。博物馆的展陈按时间与主题展开，庭院与餐厅让它更像一座可以待半天的庄园，而不是一排玻璃柜。",
    precautions: "部分展厅光线暗，注意台阶；庭院蚊虫多，傍晚备驱蚊液。",
    highlights: ["莫切陶器", "金银器", "庄园庭院"], rating: 4.7,
    images: ["https://images.unsplash.com/photo-1518998053901-5348d3961a04?auto=format&fit=crop&w=900&q=70"],
    tags: ["博物馆", "前哥伦布", "庭院"]
  }
];

const restaurantAtoms = [
  {
    name: "Isolina", nameEn: "Isolina", city: "利马", country: "秘鲁", countryCode: "PE",
    lat: -12.1476, lng: -77.0234, address: "Av. San Martín 101, Barranco",
    categoryLabel: "秘鲁家常菜 · 本地口碑",
    summary: "把秘鲁妈妈菜做成大份量的街区餐厅，炖菜与海鲜饭都适合分享。",
    googleRating: 4.5, overallScore: 90, priceLevel: "¥¥", cuisine: "秘鲁家常菜",
    signatureDish: "Aji de gallina、Cau Cau",
    sentimentTags: [
      { tag: "菜品美味", countText: "1000+", sentiment: "positive" },
      { tag: "价格实惠", countText: "500+", sentiment: "positive" },
      { tag: "本地人常来", countText: "700+", sentiment: "positive" },
      { tag: "排队较久", countText: "350+", sentiment: "negative" },
      { tag: "份量大", countText: "200+", sentiment: "negative" }
    ],
    summaryEvaluation: "味道扎实、份量惊人，排队是唯一门槛；两个人点两份主菜会吃不完。",
    openingHours: "周二至周日 12:00–22:00", durationHours: 1.5,
    images: ["https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=900&q=70"],
    tags: ["秘鲁菜", "本地评价", "Barranco"]
  },
  {
    name: "La Mar", nameEn: "La Mar", city: "利马", country: "秘鲁", countryCode: "PE",
    lat: -12.1194, lng: -77.0372, address: "Av. La Mar 770, Miraflores",
    categoryLabel: "酸橘汁腌鱼 · 海鲜名店",
    summary: "利马海鲜的代表作，ceviche 的酸度与鱼生温度都被精确控制。",
    googleRating: 4.6, overallScore: 93, priceLevel: "¥¥¥", cuisine: "秘鲁海鲜",
    signatureDish: "Ceviche clásico、Tiradito",
    sentimentTags: [
      { tag: "食材新鲜", countText: "1500+", sentiment: "positive" },
      { tag: "调味精准", countText: "800+", sentiment: "positive" },
      { tag: "价格偏高", countText: "400+", sentiment: "negative" },
      { tag: "午市排队", countText: "600+", sentiment: "negative" }
    ],
    summaryEvaluation: "利马海鲜的基准线：好吃到值得排队，但别在周末 13:00 才到。",
    openingHours: "周二至周日 12:00–17:00", durationHours: 1.5,
    images: ["https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=900&q=70"],
    tags: ["海鲜", "Ceviche", "Miraflores"]
  },
  {
    name: "Café Bisetti", nameEn: "Café Bisetti", city: "利马", country: "秘鲁", countryCode: "PE",
    lat: -12.1199, lng: -77.0355, address: "Miraflores, Lima",
    categoryLabel: "本地烘焙咖啡馆",
    summary: "利马老牌烘焙坊，浓缩咖啡与甜面包是米拉弗洛雷斯最稳的早晨。",
    googleRating: 4.4, overallScore: 84, priceLevel: "¥", cuisine: "咖啡馆",
    signatureDish: "浓缩咖啡、Medialuna",
    sentimentTags: [
      { tag: "咖啡稳定", countText: "600+", sentiment: "positive" },
      { tag: "价格实惠", countText: "500+", sentiment: "positive" },
      { tag: "座位少", countText: "200+", sentiment: "negative" },
      { tag: "高峰嘈杂", countText: "150+", sentiment: "negative" }
    ],
    summaryEvaluation: "不网红、不踩雷的社区咖啡馆；适合出发前快速吃个早餐。",
    openingHours: "每日 07:00–21:00", durationHours: 0.5,
    images: ["https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=900&q=70"],
    tags: ["咖啡", "早餐", "Miraflores"]
  },
  {
    name: "Maido", nameEn: "Maido", city: "利马", country: "秘鲁", countryCode: "PE",
    lat: -12.1245, lng: -77.0368, address: "San Martín 399, Miraflores",
    categoryLabel: "Nikkei 日秘融合 · 亚洲 50 佳",
    summary: "把日料技法与秘鲁食材缝在一起的 tasting menu，是利马高端餐饮的门面。",
    googleRating: 4.7, overallScore: 96, priceLevel: "¥¥¥¥", cuisine: "Nikkei 日秘融合",
    signatureDish: "Nikkei tasting menu、寿司与酸橘汁",
    sentimentTags: [
      { tag: "菜品精致", countText: "900+", sentiment: "positive" },
      { tag: "服务专业", countText: "600+", sentiment: "positive" },
      { tag: "需提前预订", countText: "500+", sentiment: "negative" },
      { tag: "价格昂贵", countText: "350+", sentiment: "negative" }
    ],
    summaryEvaluation: "利马最值得把一晚交给它：预算要留够，订位要提前，期待值放在“理解”而不是“吃饱”。",
    openingHours: "周二至周六 12:30–15:00、19:00–23:00", durationHours: 2.5,
    images: ["https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=900&q=70"],
    tags: ["Fine dining", "Nikkei", "预约"]
  }
];

function profile() {
  return {
    code: "PE", name: "秘鲁", nameEn: "Peru", capital: "利马",
    timeZone: "America/Lima", currency: "PEN", currencyName: "秘鲁索尔",
    languages: ["西班牙语", "克丘亚语"], flightFromShanghai: "约 30h，经北美或欧洲转机",
    visa: "持有效申根/美签等可免签入境，出行前请复核",
    bestSeason: "5–10 月旱季", accent: "#b45a3c", image: "",
    summary: "一条被安第斯山折叠的国家，海岸、山地与亚马逊是三种时间。",
    issue: "ISSUE · 太平洋与安第斯之间",
    stats: [
      { label: "人口", value: "3,400 万", note: "约三分之一在利马" },
      { label: "海岸线", value: "2,414 km", note: "太平洋东岸" },
      { label: "世界遗产", value: "12+ 项", note: "含马丘比丘" },
      { label: "海拔跨度", value: "0–6,768m", note: "从沙漠到雪峰" }
    ],
    sections: [
      { kicker: "01 · 引子", heading: "为什么是秘鲁", paragraphs: ["秘鲁不是一张明信片，而是一条垂直的气候梯度：海岸沙漠、安第斯山谷与亚马逊低地在几个小时车程内叠在一起。", "先理解这条梯度，才能理解为什么利马的美食、库斯科的旅游和雨林的资源政治，看起来像三个国家。"], pullQuote: "在秘鲁，海拔就是时间。" },
      { kicker: "02 · 现在", heading: "利马之外，国家如何运转", paragraphs: ["利马集中了金融、媒体与政治，但矿业和农业出口决定了外汇的底盘。旅游是增长叙事，却不是多数人的日常。", "非正规经济、土地权属和基础设施缺口，是理解城市扩张与乡村迁徙的三把钥匙。"], pullQuote: "首都的餐桌，和山里的水权，隔着一整条安第斯。" },
      { kicker: "03 · 历史", heading: "殖民城市与前哥伦布遗产", paragraphs: ["库斯科的石头基座之上叠着殖民教堂，这种物理叠层也是制度叠层：土地、语言与宗教被重新编排。", "今天的旅游叙事把印加包装成奇观，但真正延续下来的是社区组织、农产品交换与山地生态知识。"], pullQuote: "建筑会倒塌，分配结构不会。" },
      { kicker: "04 · 未来", heading: "水、铜与下一轮旅游", paragraphs: ["冰川退缩正在改变高原的水供给，而铜价与新能源需求又在重写矿业版图。两者会同时挤压社区的选择空间。", "对旅行者而言，最负责任的方式不是打卡更多，而是把消费留在社区、把时间留给非景区。"], pullQuote: "下一场旅行，最好也对当地更公平。" }
    ]
  };
}


function briefingFor(prompt) {
  const base = countryBriefing();
  if (!/阿根廷|argentina/i.test(prompt)) return base;
  return {
    ...base,
    countryName: "阿根廷",
    countryCode: "AR",
    nameEn: "Argentina",
    capital: "布宜诺斯艾利斯",
    summary: "在潘帕斯草原、锂三角与长期通胀之间，一个反复重写自己的国家。",
    accent: "#5b7fa6",
    heroStats: [
      { label: "GDP", value: "≈ $6,300 亿", detail: "拉美第三大经济体" },
      { label: "人口", value: "4,600 万", detail: "约 1/3 在大布宜诺斯艾利斯" },
      { label: "核心产业", value: "农业 + 锂矿", detail: "大豆、牛肉与锂出口" },
      { label: "通胀", value: "高位回落", detail: "贫困率仍超过 40%" },
    ],
    timezone: "America/Argentina/Buenos_Aires",
    currencyCode: "ARS",
    exchangeRateToCNY: 0.005,
    religion: "天主教 63%",
    geography: {
      bounds: { north: -21.8, south: -55.1, west: -73.6, east: -53.6 },
      capital: { name: "布宜诺斯艾利斯", lat: -34.6037, lng: -58.3816 },
      neighbors: {
        north: "玻利维亚 · 巴拉圭",
        south: "智利 · 合恩角",
        east: "巴西 · 乌拉圭 · 大西洋",
        west: "智利 · 安第斯山脉",
      },
      areaKm2: 2780400,
      areaComparison: "约等于新疆 + 西藏",
      population: "约 4,600 万",
      region: "南美洲南部 · 安第斯东麓",
      terrainSummary: "从安第斯山脊铺向潘帕斯草原与巴塔哥尼亚荒原",
      highestPoint: { name: "阿空加瓜山", elevationM: 6961 },
      lowestPoint: { name: "卡尔本潟湖", elevationM: -105 },
      coreRivers: ["拉普拉塔河", "巴拉那河", "乌拉圭河"],
      coreRanges: ["安第斯山脉", "潘帕斯草原", "巴塔哥尼亚高原"],
      climateZones: ["温带草原气候", "高山气候", "亚寒带荒漠气候"],
      features: [
        { label: "安第斯山脉", kind: "mountain", x: 20, y: 45 },
        { label: "潘帕斯草原", kind: "plain", x: 55, y: 62 },
        { label: "巴塔哥尼亚", kind: "plateau", x: 45, y: 85 },
        { label: "拉普拉塔河", kind: "river", x: 68, y: 58 },
        { label: "大西洋", kind: "sea", x: 86, y: 55 },
      ],
    },
    iconicHighlights: [
      {
        name: "佩里托莫雷诺冰川",
        nameEn: "Perito Moreno Glacier",
        city: "埃尔卡拉法特",
        oneLiner: "一条仍在生长的冰川把湖面劈成两半，冰块崩落时像雷声滚过巴塔哥尼亚。",
      },
      {
        name: "伊瓜苏瀑布",
        nameEn: "Iguazu Falls",
        city: "米西奥内斯",
        oneLiner: "两百多条水帘同时坠入魔鬼咽喉，水雾里永远挂着彩虹。",
      },
      {
        name: "布宜诺斯艾利斯",
        nameEn: "Buenos Aires",
        city: "布宜诺斯艾利斯",
        oneLiner: "探戈、牛排与欧洲式街景，把南美的热烈藏在巴黎式的立面背后。",
      },
      {
        name: "巴塔哥尼亚",
        nameEn: "Patagonia",
        city: "埃尔查尔腾",
        oneLiner: "风把云吹过花岗岩尖峰，徒步者在这片荒原里重新学习尺度。",
      },
    ],
    deepDive: {
      geographyAndEndowment:
        "阿根廷位于南美洲南部，国土约 278 万平方公里，约等于新疆加西藏；人口约 4,600 万。西侧以安第斯山脉与智利为界，北接玻利维亚与巴拉圭，东北接巴西与乌拉圭，东临大西洋，南望合恩角与南极。国土从亚热带的伊瓜苏雨林一路拉到亚寒带的巴塔哥尼亚，潘帕斯草原是农业与人口的核心，西部安第斯山则是锂、铜与滑雪场的所在。这种狭长而多样的地理，让阿根廷同时拥有世界级的农业、能源与旅游，却也让交通、治理与人口分布极度不均。",
      currentStatus: "阿根廷的当下，是一场关于货币、补贴与政治合法性的长期拉锯。米莱政府在 2023 年底上台后推行大幅贬值、放松管制与财政紧缩，月度通胀从高位回落，但工资、养老金与贫困线仍在重新定价。布宜诺斯艾利斯的咖啡馆与潘帕斯草原的农场，过着两种速度的生活：前者讨论美元与出国，后者盯着大豆价格与雨季。\n\n经济结构上，阿根廷同时拥有世界级的农业、锂矿与页岩油气，却长期被财政赤字、外汇管制与债务重组拖住。理解阿根廷，不能只看宏观数字，也要看超市里不断更换的价签，以及普通人如何把工资迅速换成美元或实物。",
      historicalEvolution: "阿根廷的历史，是一部「资源富国如何反复错过自己」的历史。19 世纪末，潘帕斯草原的牛肉与小麦让布宜诺斯艾利斯成为世界最富裕的城市之一；但土地高度集中、出口依赖与寡头政治，让增长没有转化为稳定的工业与税基。1946 年庇隆上台，用国有化、福利扩张与进口替代赢得工人支持，也埋下了财政赤字与通胀的种子。\n\n此后的军政府、马岛战争、民主化与 2001 年债务危机，一次次把国家推回原点。2001 年圣诞节前后的挤兑与「五个总统在一周内」的记忆，至今塑造着阿根廷人对银行与货币的不信任。",
      futureOutlook: "阿根廷的未来，首先取决于能否把反通胀从休克变成制度。财政盈余、外汇储备与央行独立性，是米莱改革的三块试金石；如果社会代价过高，政治反弹会迅速吞掉改革成果。\n\n第二条线是资源：锂三角的盐湖、瓦卡穆尔塔的页岩油气，以及农业科技，都可能让阿根廷重新进入全球供应链的核心。但资源收益若再次被汇率管制与地方补贴吞噬，繁荣仍会是短命的。阿根廷不缺天赋，它缺的是把天赋变成长期契约的能力。",
    },
  };
}

/** Split-pipeline request A: everything except deepDive. */
function briefingMetaFor(prompt) {
  const { deepDive: _deepDive, ...meta } = briefingFor(prompt);
  return meta;
}

/** Split-pipeline request B: only the four deep-dive chapters. */
function briefingDeepDiveFor(prompt) {
  return { deepDive: briefingFor(prompt).deepDive };
}

function pickContent(messages) {
  const system = (messages || []).find((m) => m.role === "system")?.content || "";
  if (system.includes("连接测试器")) return { ok: true, message: "mock engine connected" };
  if (system.includes("交通票据")) {
    return { type: "flight", code: "MU515", departurePlace: "上海浦东 PVG", arrivalPlace: "大阪关西 KIX", departureTime: "2026-11-12 09:05", arrivalTime: "2026-11-12 12:20", notes: "Seat 32A, Passenger SAMPLE PASSENGER, Confirmation MU7K2P", confidence: 0.96 };
  }
  if (system.includes("美食编辑")) {
    return {
      signatureFoods: [
        { name: "Ceviche", description: "生鱼用青柠汁与辣椒腌熟，配玉米与红薯，酸辣清爽。" },
        { name: "Lomo Saltado", description: "牛肉番茄大火快炒配薯条米饭，中式炒锅的秘鲁变体。" },
        { name: "Anticuchos", description: "炭烤牛心串刷辣椒酱，街头夜宵的经典代表。" },
      ],
    };
  }
  if (system.includes("国家基础档案") || system.includes("风物志编辑")) {
    const user = (messages || [])
      .filter((m) => m.role === "user")
      .map((m) => (typeof m.content === "string" ? m.content : ""))
      .join(" ");
    return briefingMetaFor(user);
  }
  if (
    system.includes("deepDive") ||
    system.includes("四章深度阅读") ||
    system.includes("深度旅行学者")
  ) {
    const user = (messages || [])
      .filter((m) => m.role === "user")
      .map((m) => (typeof m.content === "string" ? m.content : ""))
      .join(" ");
    return briefingDeepDiveFor(user);
  }
  if (system.includes("风物志主编")) return profile();
  if (system.includes("景点原子化引擎")) return { attractions: attractionAtoms };
  if (system.includes("餐厅口碑原子化引擎")) return { restaurants: restaurantAtoms };
  if (system.includes("攻略拆解器")) return { attractions: attractionAtoms.slice(0, 2), restaurants: restaurantAtoms.slice(0, 2) };
  if (system.includes("单点景点补全器")) return { atom: attractionAtoms[0] };
  if (system.includes("单点餐厅补全器")) return { atom: restaurantAtoms[3] };
  if (system.includes("餐厅素材编目员")) return { entities: restaurantEntities };
  if (system.includes("旅行原子素材编目员")) return { entities: attractionEntities };
  if (system.includes("单个素材补全器")) return { entity: { ...attractionEntities[0], name: "Maido", category: "restaurant", description: "利马代表性的 Nikkei 餐厅。", positiveTags: ["菜品精致"], negativeTags: ["需提前预订"] } };
  return { ok: true };
}

http.createServer((req, res) => {
  let body = "";
  req.on("data", (chunk) => (body += chunk));
  req.on("end", () => {
    try {
      const payload = JSON.parse(body || "{}");
      const content = pickContent(payload.messages);
      const response = { choices: [{ message: { role: "assistant", content: JSON.stringify(content) } }], model: payload.model || "mock-vision" };
      setTimeout(() => {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(response));
      }, 700);
    } catch (error) {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: { message: String(error) } }));
    }
  });
}).listen(Number(process.env.MOCK_LLM_PORT || 4011), "127.0.0.1", () => console.log(`mock llm on ${process.env.MOCK_LLM_PORT || 4011}`));
