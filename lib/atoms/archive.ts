import {
  AttractionAtomSchema,
  RestaurantAtomSchema,
  type AttractionAtom,
  type RestaurantAtom,
} from "@/types/atom";
import {
  atomId,
  imageUrlsFor,
  type AtomVisualTheme,
  visualThemeFor,
  wikimediaImage,
} from "@/lib/atoms/atom-utils";

/**
 * Offline high-fidelity atom archive.
 *
 * Four destinations ship as first-class data (not "lorem ipsum"): Türkiye,
 * Cambodia, Kenya and Japan. Every atom carries the full Module 3 contract —
 * coordinates, tickets, hours, half-step duration, best time, route advice,
 * deep history, precautions, and for restaurants 3–5 signed sentiment tags
 * with an explicit magnitude.
 *
 * This is what makes the studio fully testable with zero API keys, and it is
 * also the safety net when a live model call fails or returns junk.
 */

const ARCHIVE_TIME = "2026-10-01T00:00:00.000Z";

type AttractionSeed = Omit<
  AttractionAtom,
  | "id"
  | "kind"
  | "destination"
  | "country"
  | "countryCode"
  | "source"
  | "createdAt"
  | "images"
> & {
  wiki: string;
  theme: AtomVisualTheme;
  images?: string[];
};

type RestaurantSeed = Omit<
  RestaurantAtom,
  | "id"
  | "kind"
  | "destination"
  | "country"
  | "countryCode"
  | "source"
  | "createdAt"
  | "images"
> & {
  images?: string[];
};

type EntryMeta = {
  key: string;
  aliases: string[];
  destination: string;
  country: string;
  countryCode: string;
  center: { lat: number; lng: number };
};

function attractionImages(seed: AttractionSeed) {
  if (seed.images?.length) return seed.images.slice(0, 3);
  return [
    wikimediaImage(seed.wiki),
    imageUrlsFor(seed.theme, seed.name, 1)[0]!,
  ];
}

function buildAttractions(
  meta: EntryMeta,
  seeds: AttractionSeed[],
): AttractionAtom[] {
  return seeds.map((seed) =>
    AttractionAtomSchema.parse({
      ...seed,
      id: atomId("attraction", meta.destination, seed.name),
      kind: "attraction",
      destination: meta.destination,
      country: meta.country,
      countryCode: meta.countryCode,
      images: attractionImages(seed),
      source: "archive",
      createdAt: ARCHIVE_TIME,
    }),
  );
}

function buildRestaurants(
  meta: EntryMeta,
  seeds: RestaurantSeed[],
): RestaurantAtom[] {
  return seeds.map((seed) => {
    const theme = visualThemeFor({
      kind: "restaurant",
      country: meta.country,
      city: seed.city,
      tags: seed.tags,
    });
    return RestaurantAtomSchema.parse({
      ...seed,
      id: atomId("restaurant", meta.destination, seed.name),
      kind: "restaurant",
      destination: meta.destination,
      country: meta.country,
      countryCode: meta.countryCode,
      images: seed.images?.slice(0, 3) ?? imageUrlsFor(theme, seed.name, 2),
      source: "archive",
      createdAt: ARCHIVE_TIME,
    });
  });
}

/* ------------------------------------------------------------------ */
/* 01 · Türkiye — Istanbul + Cappadocia                                */
/* ------------------------------------------------------------------ */

const TURKEY: EntryMeta = {
  key: "turkey",
  aliases: [
    "土耳其",
    "turkey",
    "türkiye",
    "turkiye",
    "伊斯坦布尔",
    "istanbul",
    "卡帕多奇亚",
    "cappadocia",
    "格雷梅",
    "goreme",
    "安卡拉",
  ],
  destination: "土耳其",
  country: "土耳其",
  countryCode: "TR",
  center: { lat: 41.0082, lng: 28.9784 },
};

const turkeyAttractions: AttractionSeed[] = [
  {
    name: "圣索菲亚大教堂",
    nameEn: "Hagia Sophia",
    city: "伊斯坦布尔",
    lat: 41.0086,
    lng: 28.9802,
    address: "Sultan Ahmet, Ayasofya Meydanı No:1, Fatih/İstanbul",
    categoryLabel: "拜占庭建筑 · 世界遗产",
    summary:
      "一座被四次改写信仰的建筑：查士丁尼的穹顶、奥斯曼的宣礼塔与今天的清真寺身份，叠在同一个空间里。",
    ticketInfo:
      "外国游客需购票（约 25 欧元），入口在侧门而非正门；祈祷时段暂停参观，价格与时段以官网当日公示为准。",
    openingHours:
      "每日约 09:00–18:00；周五中午及每日五次礼拜前后约 30 分钟暂停游客进入。",
    durationHours: 1.5,
    bestTimeToVisit:
      "开门后 09:00–10:30 或 16:30 之后旅行团最少；上午阳光从南侧高窗打入穹顶，马赛克最清楚。",
    routeSuggestion:
      "与蓝色清真寺、地下水宫、托普卡帕宫同属苏丹艾哈迈德半岛，步行 5–12 分钟即可串联；把它放在当天第一站，避开 11 点后的团队潮。",
    historicalBackground:
      "532 年尼卡暴动烧毁旧教堂后，查士丁尼命特拉勒斯的安提莫斯与米利都的伊西多尔重建，537 年落成，此后近千年保持世界最大穹顶教堂纪录。1453 年奥斯曼征服后改为清真寺，增建宣礼塔、米哈拉布与苏丹包厢；1935 年凯末尔将其改为博物馆，2020 年又恢复清真寺功能。今天你在同一屋檐下能看到拜占庭马赛克、奥斯曼书法与共和国时期的修复痕迹——它更像一部被反复批注的羊皮卷，而不是一座单一信仰的建筑。",
    precautions:
      "女性需头巾（门口可借），男女都要遮肩膝；礼拜进行时不要走动或拍摄。广场上主动搭讪的“导游”、擦鞋匠与出租车绕路是常见套路，直接拒绝即可。",
    highlights: ["537 年查士丁尼原构", "近千年的世界最大穹顶", "马赛克圣母像", "奥斯曼宣礼塔"],
    rating: 4.7,
    tags: ["世界遗产", "拜占庭", "建筑", "必去"],
    wiki: "Hagia_Sophia_(Istanbul)_2014-01.jpg",
    theme: "sacred",
  },
  {
    name: "托普卡帕宫",
    nameEn: "Topkapı Palace",
    city: "伊斯坦布尔",
    lat: 41.0115,
    lng: 28.9833,
    address: "Cankurtaran, 34122 Fatih/İstanbul",
    categoryLabel: "奥斯曼皇宫 · 帝国博物馆",
    summary:
      "奥斯曼帝国四百年的权力中枢：不是一座宫殿，而是由庭院、厨房、后宫与 treasury 组成的微型城市。",
    ticketInfo:
      "主体票约 1,700 里拉，后宫（Harem）与圣物室需另购；建议用官方售票机或官网，门口“快速通道”加价多为智商税。",
    openingHours: "每日 09:00–18:00（冬季提前至 16:00 闭馆），周二闭馆。",
    durationHours: 3,
    bestTimeToVisit:
      "08:45 到门口排队，先冲后宫再回看庭院；11:00 后旅行团涌入，第二庭院会非常拥挤。",
    routeSuggestion:
      "从圣索菲亚步行 5 分钟即到，出宫后沿 Gülhane 公园下山到 Sirkeci 吃午饭，再接地下水宫，动线顺且少爬坡。",
    historicalBackground:
      "1459 年穆罕默德二世在君士坦丁堡半岛顶端动工，此后近四百年是苏丹的居所与帝国行政中心，直到 1856 年多尔玛巴赫切宫启用。四重庭院对应着严格的等级秩序：外庭是公共事务，第二庭院处理政务，第三庭院是苏丹的私人领域，第四庭院则是花园与亭阁。帝国解体后，1924 年凯末尔将其改为博物馆。这里的厨房瓷器、圣物室与后宫，比任何教科书都更直观地解释了奥斯曼如何用空间来管理差异。",
    precautions:
      "宫殿面积大、石板路多，穿好走的鞋；后宫单独排队，别在主体票窗口重复排。安检严格，大包需寄存。",
    highlights: ["四重庭院等级秩序", "后宫 Harem", "圣物室", "帝国厨房瓷器"],
    rating: 4.6,
    tags: ["皇宫", "奥斯曼", "博物馆", "必去"],
    wiki: "Topkapi_Palace_(Istanbul)_2014.jpg",
    theme: "sacred",
  },
  {
    name: "蓝色清真寺",
    nameEn: "Sultan Ahmed Mosque",
    city: "伊斯坦布尔",
    lat: 41.0054,
    lng: 28.9768,
    address: "Sultan Ahmet, Atmeydanı Cd. No:7, Fatih/İstanbul",
    categoryLabel: "奥斯曼清真寺 · 六根宣礼塔",
    summary:
      "17 世纪的六塔清真寺，内部两万余块伊兹尼克蓝瓷砖把光线染成冷蓝色；它仍是活跃的礼拜场所，不是布景。",
    ticketInfo: "免费进入，出口设自愿捐款箱；礼拜时段对游客关闭约 30 分钟。",
    openingHours:
      "游客开放约 09:00–18:00，每日五次礼拜前后暂停；周五中午主麻日人流最大。",
    durationHours: 1,
    bestTimeToVisit:
      "清晨 08:30 或傍晚 17:00 后，光线斜射入彩窗；正午逆光且团队最多。",
    routeSuggestion:
      "与圣索菲亚隔广场相望，步行 3 分钟；建议先圣索菲亚、后蓝色清真寺，中午在广场北侧吃烤肉，再下地下水宫。",
    historicalBackground:
      "1609 年，19 岁的艾哈迈德一世下令建造，由建筑师 Sedefkâr Mehmed Ağa 主持，1617 年完工。它刻意建在圣索菲亚对面，用六根宣礼塔和更大的庭院宣示奥斯曼的自信；传说六塔一度与麦加禁寺平起平坐，苏丹只得出资为麦加加建第七塔。内部使用超过两万块伊兹尼克瓷砖，蓝色由此而来。它从未停止礼拜，所以你看到的不是封存的古迹，而是一座仍在使用的城市教堂。",
    precautions:
      "入口发放头巾与塑料袋装鞋，女性遮发、男女遮肩膝；礼拜时游客走侧廊，不要对着礼拜者正面拍摄。",
    highlights: ["六根宣礼塔", "两万块伊兹尼克瓷砖", "仍在使用", "庭院回廊"],
    rating: 4.6,
    tags: ["清真寺", "奥斯曼", "建筑", "免费"],
    wiki: "Sultan_Ahmed_Mosque_(Istanbul)_2014.jpg",
    theme: "sacred",
  },
  {
    name: "地下水宫",
    nameEn: "Basilica Cistern",
    city: "伊斯坦布尔",
    lat: 41.0084,
    lng: 28.9779,
    address: "Alemdar, Yerebatan Cd. 1/3, Fatih/İstanbul",
    categoryLabel: "拜占庭地下蓄水池 · 美杜莎",
    summary:
      "六世纪的地下蓄水池，336 根石柱从黑水里升起；倒置的美杜莎头像让这里成了全城最上镜的“废墟剧场”。",
    ticketInfo:
      "约 900 里拉，现场与官网均可购；旺季排队 20–40 分钟，建议早上开门就去。",
    openingHours: "每日 09:00–19:00（冬季至 17:30），最后入场提前 30 分钟。",
    durationHours: 0.5,
    bestTimeToVisit:
      "09:00 开门第一批，水面平静、倒影完整；下午团队多，灯光反射会被人影打碎。",
    routeSuggestion:
      "就在圣索菲亚与蓝色清真寺之间，步行 2 分钟；把它安排在两个大景点之间当“降温和休息”，正好 30–40 分钟。",
    historicalBackground:
      "由查士丁尼于 532 年前后扩建，为皇宫及周边区域储水，水源来自贝尔格莱德森林的引水渠。奥斯曼时期它被遗忘，直到 1545 年法国学者 Petrus Gyllius 在本地人打水时重新发现。1987 年清理后对公众开放。两根柱子下的美杜莎头像来源不明，通常被解释为从更古老的罗马建筑拆来的构件——把它们倒置，是为了“镇住”蛇发女妖的凝视。",
    precautions:
      "地面湿滑、光线很暗，穿防滑鞋；内部温差大，夏天也备一件薄外套。不要触摸石柱与水面。",
    highlights: ["336 根石柱", "倒置美杜莎", "泪柱", "地下倒影"],
    rating: 4.5,
    tags: ["地下水宫", "拜占庭", "摄影", "室内"],
    wiki: "Basilica_Cistern_Istanbul_2007.jpg",
    theme: "city",
  },
  {
    name: "加拉塔塔",
    nameEn: "Galata Tower",
    city: "伊斯坦布尔",
    lat: 41.0256,
    lng: 28.9741,
    address: "Bereketzade, Galata Kulesi, Beyoğlu/İstanbul",
    categoryLabel: "热那亚瞭望塔 · 360° 城景",
    summary:
      "1348 年热那亚人建的石塔，今天仍是看金角湾与博斯普鲁斯最直接的一双眼睛。",
    ticketInfo:
      "约 30 欧元 / 650 里拉，含电梯至观景层；日落后价格不变但排队最长。",
    openingHours: "每日 09:00–22:00，最后入场 21:30。",
    durationHours: 1,
    bestTimeToVisit:
      "日落前 45 分钟上去，能同时拍到金角湾的金色水面与亮灯后的城市；上午逆光。",
    routeSuggestion:
      "从加拉塔桥步行上坡 10 分钟，逛完塔后沿独立大街（İstiklal）向北，接 Karaköy 的甜品店或晚餐，形成一条“下坡回家”的动线。",
    historicalBackground:
      "1348 年由热那亚殖民者在他们的加拉塔城墙内建造，当时叫 Christea Turris（基督塔）。奥斯曼征服后继续用作瞭望与火警塔，1717 年大火后重建，1960 年代又修复。传说 1638 年学者 Hezârfen Ahmed Çelebi 用自制滑翔翼从塔顶飞越博斯普鲁斯——无论真假，它都说明这座塔长期是这座城市“向上看”的坐标。今天塔身仍是 Beyoğlu 天际线最硬的轮廓。",
    precautions:
      "塔顶平台窄、风大，别把手机伸出栏杆；周边小巷旅行社与换汇点密集，换钱去正规银行或珠宝店。",
    highlights: ["1348 年热那亚石塔", "金角湾日落", "独立大街入口", "360° 观景台"],
    rating: 4.4,
    tags: ["观景", "日落", "Beyoğlu", "地标"],
    wiki: "Galata_Tower_2014.jpg",
    theme: "city",
  },
  {
    name: "大巴扎",
    nameEn: "Grand Bazaar",
    city: "伊斯坦布尔",
    lat: 41.0108,
    lng: 28.968,
    address: "Beyazıt, 34126 Fatih/İstanbul",
    categoryLabel: "六百年室内市集 · 4000 家店",
    summary:
      "1461 年开市的室内迷宫，60 多条街巷与 4,000 家店铺；最好看的不是商品，是讨价还价的节奏。",
    ticketInfo:
      "免费进入；购物砍价从标价的 50–60% 开始，先问“Son fiyat?”（最低价）再决定。",
    openingHours: "周一至周六 09:00–19:00，周日与宗教节日闭市。",
    durationHours: 2,
    bestTimeToVisit:
      "10:00–12:00 店主刚开张、心情好；17:00 后接近收摊，砍价空间更大但好货被挑走。",
    routeSuggestion:
      "从 Beyazıt 门进、Nuruosmaniye 门出，顺路接香料市场（Mısır Çarşısı）与 Eminönü 码头，避免原路折返。",
    historicalBackground:
      "1453 年征服后，穆罕默德二世在旧皇宫附近建起 Cevahir Bedesteni，逐渐扩展成今天的 Kapalıçarşı。它不只是一个市场，而是一套信托（waqf）经济体：租金供养清真寺、学校与浴场。多次地震与大火后重建，拱顶与街巷格局仍保留奥斯曼商业城市的逻辑。今天这里游客与本地批发商共用同一套空间，只是前者买纪念品，后者按公斤拿货。",
    precautions:
      "人多手杂，背包前背；不要接受“带你去看更好的货”的陌生人。买地毯、珠宝先查退税与证书，别在情绪上头时刷卡。",
    highlights: ["1461 年开市", "60 余条街巷", "Cevahir Bedesteni", "地毯与金饰"],
    rating: 4.4,
    tags: ["市集", "购物", "奥斯曼", "砍价"],
    wiki: "Grand_Bazaar_Istanbul.jpg",
    theme: "market",
  },
  {
    name: "卡帕多奇亚热气球",
    nameEn: "Cappadocia Balloon Flight",
    city: "格雷梅",
    lat: 38.6431,
    lng: 34.8289,
    address: "Göreme, Nevşehir 50180",
    categoryLabel: "日出热气球 · 火山岩谷",
    summary:
      "在精灵烟囱与鸽子谷上空看日出：上百只热气球同时升空，是卡帕多奇亚最值得早起的一次消费。",
    ticketInfo:
      "标准 60 分钟约 200–300 欧元，含酒店接送与保险；务必选民航局认证运营商，风大取消可全额退。",
    openingHours:
      "日出前约 04:30–05:30 酒店接人，06:00 前后升空；冬季与夏季时间随日出调整。",
    durationHours: 3,
    bestTimeToVisit:
      "4–6 月与 9–11 月气流最稳；夏季也飞但更热，冬季取消率高。预订时留一个备选清晨。",
    routeSuggestion:
      "把热气球放在卡帕多奇亚第一个清晨，落地后回酒店吃早饭，10:00 再进格雷梅露天博物馆，体力衔接最好。",
    historicalBackground:
      "卡帕多奇亚的凝灰岩来自 Erciyes 与 Hasan 两座火山，风与水把岩层蚀刻成“精灵烟囱”。人类早在赫梯时期就凿洞而居，拜占庭时期又挖出地下城与岩窟教堂。热气球产业在 1990 年代兴起，如今受民航局与气象条件严格管控——能否起飞，本质上由当天 1500 米高空的风速决定，而不是旅行社的承诺。",
    precautions:
      "恐高或腰背不适者慎选；穿长裤与防滑鞋，清晨 5°C 左右需外套。不要在吊篮里突然换位，降落时听飞行员口令屈膝。",
    highlights: ["日出升空", "精灵烟囱", "鸽子谷", "100+ 气球同框"],
    rating: 4.8,
    tags: ["热气球", "日出", "卡帕多奇亚", "必体验"],
    wiki: "Cappadocia_balloon_flight.jpg",
    theme: "nature",
  },
  {
    name: "格雷梅露天博物馆",
    nameEn: "Göreme Open Air Museum",
    city: "格雷梅",
    lat: 38.6404,
    lng: 34.8265,
    address: "Müze Cd. No:1, Göreme/Nevşehir",
    categoryLabel: "岩窟教堂群 · 世界遗产",
    summary:
      "一整片凿在岩壁里的拜占庭修道院群，暗黑教堂的湿壁画保存得让人忘记这已是一千年前的颜色。",
    ticketInfo:
      "约 20 欧元 / 700 里拉，黑暗教堂（Karanlık Kilise）另收约 5 欧元；建议买联票。",
    openingHours: "每日 08:00–19:00（冬季至 17:00）。",
    durationHours: 2,
    bestTimeToVisit:
      "08:00 开门即入，岩窟内没有空调，10 点后旅行团与热气一起上来；下午 16:00 后光线柔和。",
    routeSuggestion:
      "与乌奇希萨尔城堡、帕夏贝精灵烟囱串成半天；从博物馆步行 15 分钟可到 Tokalı 教堂，少走回头路。",
    historicalBackground:
      "这里在 4–13 世纪是重要的修道院聚落，岩壁被凿成教堂、食堂、储藏室与墓室。托卡利教堂（Tokalı Kilise）的壁画跨越多个时期，黑暗教堂因窗少光弱而保留了极鲜艳的蓝色与红色。1920 年代希腊人口交换后，聚落逐渐空置，1985 年随格雷梅国家公园与卡帕多奇亚岩址列入世界遗产。它提醒你：这里的“洞穴”不是原始，而是高度成熟的建筑技术。",
    precautions:
      "洞内禁止闪光灯与触摸壁画；部分通道低矮湿滑，戴帽子容易碰头。夏季洞内闷热，带水。",
    highlights: ["托卡利教堂壁画", "黑暗教堂", "岩窟食堂", "世界遗产"],
    rating: 4.7,
    tags: ["世界遗产", "拜占庭", "壁画", "岩窟"],
    wiki: "Göreme_Open_Air_Museum.jpg",
    theme: "sacred",
  },
  {
    name: "博斯普鲁斯海峡游船",
    nameEn: "Bosphorus Cruise",
    city: "伊斯坦布尔",
    lat: 41.0176,
    lng: 28.9742,
    address: "Eminönü İskelesi, Fatih/İstanbul",
    categoryLabel: "海峡游船 · 欧亚分界",
    summary:
      "从 Eminönü 上船，一小时里看完清真寺天际线、木造别墅与两座跨海大桥——伊斯坦布尔的剖面图。",
    ticketInfo:
      "短程约 250–400 里拉，长程至黑海约 600–900 里拉；官方码头购票，别买路边“包船”。",
    openingHours: "短程每日 10:00–18:00 每小时一班；长程通常 10:30 出发、15:00 返回。",
    durationHours: 2,
    bestTimeToVisit:
      "日落前 1.5 小时上船，回程能看到加拉塔塔与清真寺亮灯；冬季风大，选有舱内的船。",
    routeSuggestion:
      "上午逛完老城，13:00 在 Eminönü 吃烤鱼三明治，14:00 上船，16:00 回岸后步行去香料市场，一天不折返。",
    historicalBackground:
      "博斯普鲁斯把欧洲与亚洲分开，也把黑海与地中海连起来。奥斯曼时期沿岸建满木造 yalı 别墅与夏宫；19 世纪以后，多尔玛巴赫切宫、贝勒贝伊宫等石造宫殿取代了木构，成为帝国面向西方的立面。今天两岸仍是伊斯坦布尔最贵的住宅带，游船经过的每一栋水边宅子，背后都是一段贸易、外交或家族史。",
    precautions:
      "海上风大，夏天也带薄外套；不要坐无牌照私船。甲板湿滑，拍照别站在船舷外侧。",
    highlights: ["欧亚分界", "多尔玛巴赫切宫", "少女塔", "日落回程"],
    rating: 4.6,
    tags: ["游船", "海峡", "日落", "城市"],
    wiki: "Bosphorus_Strait_Istanbul.jpg",
    theme: "city",
  },
];

const turkeyRestaurants: RestaurantSeed[] = [
  {
    name: "Çiya Sofrası",
    nameEn: "Çiya Sofrası",
    city: "伊斯坦布尔",
    lat: 41.0265,
    lng: 29.0299,
    address: "Caferağa Mah. Güneşli Bahçe Sok. No:43, Kadıköy",
    categoryLabel: "安纳托利亚家常菜 · 传奇老店",
    summary:
      "主厨 Musa Dağdeviren 把土耳其各地濒临失传的乡土菜做成日常菜单，是理解这个国家味觉地理的捷径。",
    googleRating: 4.5,
    overallScore: 92,
    priceLevel: "¥¥",
    cuisine: "土耳其东南部与安纳托利亚家常菜",
    signatureDish: "Kuzu Tandır 慢烤羊肩、酿茄子 Karnıyarık",
    sentimentTags: [
      { tag: "菜品美味", countText: "1000+", sentiment: "positive" },
      { tag: "本地人常来", countText: "800+", sentiment: "positive" },
      { tag: "价格实惠", countText: "500+", sentiment: "positive" },
      { tag: "位置偏远", countText: "200+", sentiment: "negative" },
      { tag: "午市排队", countText: "350+", sentiment: "negative" },
    ],
    summaryEvaluation:
      "味道比位置更值得专程过海：一次能吃到黑海、东南部与爱琴海三种乡土逻辑，排队是入场费。",
    openingHours: "每日 11:00–22:00，周五午市最挤。",
    durationHours: 1.5,
    tags: ["本地菜", "老店", "Kadıköy", "必吃"],
  },
  {
    name: "Karaköy Güllüoğlu",
    nameEn: "Karaköy Güllüoğlu",
    city: "伊斯坦布尔",
    lat: 41.0246,
    lng: 28.9751,
    address: "Kemankeş Karamustafa Paşa, Mumhane Cd. 171/A, Beyoğlu",
    categoryLabel: "百年果仁蜜饼 · 老字号甜品",
    summary:
      "1820 年代起家、Karaköy 起灶的 baklava 名店，酥皮薄到透光，开心果给得不手软。",
    googleRating: 4.4,
    overallScore: 88,
    priceLevel: "¥",
    cuisine: "土耳其甜品 / Baklava",
    signatureDish: "开心果 Baklava、Künefe",
    sentimentTags: [
      { tag: "酥皮层次好", countText: "2000+", sentiment: "positive" },
      { tag: "开心果足", countText: "1200+", sentiment: "positive" },
      { tag: "太甜", countText: "400+", sentiment: "negative" },
      { tag: "堂食拥挤", countText: "300+", sentiment: "negative" },
    ],
    summaryEvaluation:
      "把“甜”做成技术活：酥皮与坚果的比例是标杆，但一次别点三块，土耳其甜度不跟你商量。",
    openingHours: "每日 07:00–22:00。",
    durationHours: 0.5,
    tags: ["甜品", "老字号", "Baklava", "Karaköy"],
  },
  {
    name: "Seven Hills Restaurant",
    nameEn: "Seven Hills Restaurant",
    city: "伊斯坦布尔",
    lat: 41.0059,
    lng: 28.9762,
    address: "Cankurtaran, Tevkifhane Sok. No:8, Fatih",
    categoryLabel: "博斯普鲁斯海景天台 · 清真寺双景",
    summary:
      "屋顶同时框住圣索菲亚与蓝色清真寺，海鸥在桌边盘旋；景观是主菜，海鲜是配菜。",
    googleRating: 4.3,
    overallScore: 85,
    priceLevel: "¥¥¥",
    cuisine: "土耳其海鲜与地中海菜",
    signatureDish: "海鲜拼盘、烤鲈鱼",
    sentimentTags: [
      { tag: "景观无敌", countText: "1500+", sentiment: "positive" },
      { tag: "拍照出片", countText: "900+", sentiment: "positive" },
      { tag: "价格偏高", countText: "600+", sentiment: "negative" },
      { tag: "服务慢", countText: "350+", sentiment: "negative" },
    ],
    summaryEvaluation:
      "为景观付溢价可以，为味道专程不必；订日落前 1 小时的位置，拍完照再点菜。",
    openingHours: "每日 12:00–23:00。",
    durationHours: 1.5,
    tags: ["海景", "天台", "游客热门", "日落"],
  },
  {
    name: "Tarihi Sultanahmet Köftecisi",
    nameEn: "Tarihi Sultanahmet Köftecisi",
    city: "伊斯坦布尔",
    lat: 41.0066,
    lng: 28.9764,
    address: "Alemdar, Divanyolu Cd. No:12, Fatih",
    categoryLabel: "1920 年老字号 · 炭烤肉丸",
    summary:
      "只卖肉丸、豆沙拉和 Ayran 的三件套老店，菜单短到不需要翻译，翻台快得像车站。",
    googleRating: 4.3,
    overallScore: 84,
    priceLevel: "¥",
    cuisine: "土耳其烤肉丸 Köfte",
    signatureDish: "炭烤 Köfte、白豆沙拉",
    sentimentTags: [
      { tag: "肉丸多汁", countText: "1200+", sentiment: "positive" },
      { tag: "上菜快", countText: "700+", sentiment: "positive" },
      { tag: "环境拥挤", countText: "300+", sentiment: "negative" },
      { tag: "只收现金", countText: "200+", sentiment: "negative" },
    ],
    summaryEvaluation:
      "圣索菲亚旁最可靠的一顿快速午饭：不惊艳，但 20 分钟就能回到景点，价格也没被游客税吃掉。",
    openingHours: "每日 11:00–22:00。",
    durationHours: 0.5,
    tags: ["肉丸", "老字号", "快餐", "Sultanahmet"],
  },
  {
    name: "Balık Ekmek Eminönü",
    nameEn: "Balık Ekmek",
    city: "伊斯坦布尔",
    lat: 41.0176,
    lng: 28.9742,
    address: "Eminönü Meydanı, Fatih",
    categoryLabel: "码头烤鱼三明治 · 市井快餐",
    summary:
      "停在码头边的彩绘船现烤鲭鱼，夹进面包加洋葱与生菜；站着吃、看海鸥、手上全是油，才算到过 Eminönü。",
    googleRating: 4.2,
    overallScore: 78,
    priceLevel: "¥",
    cuisine: "土耳其街头小吃",
    signatureDish: "烤鲭鱼三明治 Balık Ekmek",
    sentimentTags: [
      { tag: "便宜管饱", countText: "900+", sentiment: "positive" },
      { tag: "码头氛围", countText: "600+", sentiment: "positive" },
      { tag: "腥味重", countText: "250+", sentiment: "negative" },
      { tag: "卫生一般", countText: "180+", sentiment: "negative" },
    ],
    summaryEvaluation:
      "别把它当美食，当城市体验：10 分钟、几美元，换来一张最真实的码头照片。",
    openingHours: "每日 08:00–20:00。",
    durationHours: 0.5,
    tags: ["街头小吃", "码头", "便宜", "Eminönü"],
  },
  {
    name: "Mikla",
    nameEn: "Mikla",
    city: "伊斯坦布尔",
    lat: 41.0255,
    lng: 28.9737,
    address: "The Marmara Pera, Meşrutiyet Cd. No:15, Beyoğlu",
    categoryLabel: "新安纳托利亚料理 · 屋顶 fine dining",
    summary:
      "主厨 Mehmet Gürs 用安纳托利亚食材做当代 tasting menu，屋顶正对金角湾，是伊斯坦布尔最成熟的高端餐桌之一。",
    googleRating: 4.6,
    overallScore: 94,
    priceLevel: "¥¥¥¥",
    cuisine: "新安纳托利亚料理",
    signatureDish: "羊尾油慢炖、发酵谷物 tasting menu",
    sentimentTags: [
      { tag: "创意菜单", countText: "800+", sentiment: "positive" },
      { tag: "城市夜景", countText: "700+", sentiment: "positive" },
      { tag: "服务专业", countText: "500+", sentiment: "positive" },
      { tag: "价格昂贵", countText: "400+", sentiment: "negative" },
      { tag: "分量偏小", countText: "250+", sentiment: "negative" },
    ],
    summaryEvaluation:
      "把它当一场关于安纳托利亚风土的演出：预算要留够，期待值放在“理解”而不是“吃饱”。",
    openingHours: "周二至周日 18:00–24:00，需提前订位。",
    durationHours: 2,
    tags: ["Fine dining", "屋顶", "预约", "夜景"],
  },
  {
    name: "Hafız Mustafa 1864",
    nameEn: "Hafız Mustafa 1864",
    city: "伊斯坦布尔",
    lat: 41.0096,
    lng: 28.9713,
    address: "Hobyar, Hamidiye Cd. No:84, Fatih",
    categoryLabel: "1864 年甜品老铺 · 伴手礼",
    summary:
      "从土耳其软糖到鸡肉布丁一应俱全的老铺，包装体面、口味稳定，是买伴手礼最省心的选择。",
    googleRating: 4.4,
    overallScore: 87,
    priceLevel: "¥",
    cuisine: "土耳其软糖与甜品",
    signatureDish: "土耳其软糖 Lokum、鸡肉布丁 Tavuk Göğsü",
    sentimentTags: [
      { tag: "品种丰富", countText: "1500+", sentiment: "positive" },
      { tag: "伴手礼方便", countText: "800+", sentiment: "positive" },
      { tag: "游客价", countText: "300+", sentiment: "negative" },
      { tag: "部分偏甜", countText: "200+", sentiment: "negative" },
    ],
    summaryEvaluation:
      "不一定是全城最好吃，但一定是最不会出错的礼物采购点；散装称重比礼盒划算。",
    openingHours: "每日 08:00–22:00。",
    durationHours: 0.5,
    tags: ["甜品", "伴手礼", "老字号", "软糖"],
  },
];

/* ------------------------------------------------------------------ */
/* 02 · Cambodia — Angkor / Siem Reap                                  */
/* ------------------------------------------------------------------ */

const CAMBODIA: EntryMeta = {
  key: "cambodia",
  aliases: [
    "柬埔寨",
    "cambodia",
    "吴哥",
    "angkor",
    "暹粒",
    "siem reap",
    "siemreap",
    "金边",
    "phnom penh",
  ],
  destination: "柬埔寨",
  country: "柬埔寨",
  countryCode: "KH",
  center: { lat: 13.4125, lng: 103.867 },
};

const cambodiaAttractions: AttractionSeed[] = [
  {
    name: "吴哥窟",
    nameEn: "Angkor Wat",
    city: "暹粒",
    lat: 13.4125,
    lng: 103.867,
    address: "Krong Siem Reap, Cambodia",
    categoryLabel: "高棉寺庙 · 世界遗产",
    summary:
      "12 世纪为毗湿奴而建的国寺，五塔倒影与回廊浮雕把它变成一座“用石头写成的宇宙模型”。",
    ticketInfo:
      "一日票 37 美元、三日票 62 美元、七日票 72 美元，需现场拍照制票；门票含全部核心寺庙，崩密列另收 5 美元。",
    openingHours: "每日 05:00–17:30；日出时段 05:00 开门，售票处 04:30 开始。",
    durationHours: 2.5,
    bestTimeToVisit:
      "05:00 到西池边占位拍日出，07:00 进主殿避开团队；下午 15:30 后回廊光线最好且人少。",
    routeSuggestion:
      "小圈第一天：吴哥窟日出 → 巴戎寺 → 塔布隆寺 → 巴肯山日落；把吴哥窟放清晨，正午回城休息，避免 40°C 暴晒。",
    historicalBackground:
      "1113–1150 年间，苏利耶跋摩二世主持建造，供奉毗湿奴，也是他自己的陵庙。护城河宽 190 米、周长约 5 公里，中央五塔象征须弥山，回廊浮雕长达 800 米，讲述《摩诃婆罗多》、苏利耶跋摩二世的征战与地狱审判。1431 年暹罗攻陷吴哥后，都城逐渐南迁金边，寺庙被丛林接管；19 世纪法国人“重新发现”并推动修复。它从未完全废弃，当地僧侣与朝圣者一直在使用。",
    precautions:
      "着装需过膝、遮肩，否则禁止上第三层；第三层限流、需排队，禁止背包与自拍杆。日出时西池边湿滑，注意脚下。",
    highlights: ["五塔须弥山", "800 米回廊浮雕", "西池日出", "第三层限流"],
    rating: 4.8,
    tags: ["世界遗产", "高棉", "日出", "必去"],
    wiki: "Angkor_Wat_temple.jpg",
    theme: "temple",
  },
  {
    name: "巴戎寺",
    nameEn: "Bayon Temple",
    city: "暹粒",
    lat: 13.4414,
    lng: 103.8586,
    address: "Angkor Thom, Siem Reap",
    categoryLabel: "高棉微笑 · 四面佛塔",
    summary:
      "54 座塔、200 多张巨大的微笑面孔，从任何角度看都像被同一双眼睛注视着。",
    ticketInfo: "含在吴哥通票内，无需另购；入口查票，照片需与本人一致。",
    openingHours: "每日 07:30–17:30。",
    durationHours: 1.5,
    bestTimeToVisit:
      "07:30 开门即入，或 16:00 后；正午石面反光强、团队集中。",
    routeSuggestion:
      "位于吴哥通王城中心，从南门进、北门出，顺接巴方寺与空中宫殿，步行即可串成 2 小时。",
    historicalBackground:
      "由阇耶跋摩七世于 12 世纪末至 13 世纪初建造，最初可能供奉佛陀，后经历印度教与佛教的反复。巴戎寺最著名的是塔顶的巨型面孔，传统解释为观世音菩萨（Lokeshvara），也有学者认为是国王本人的神化形象。回廊浮雕罕见地描绘了日常生活：市场、斗鸡、厨房与战争，而不只是神话。它位于吴哥通王城正中，象征须弥山与王权的交汇。",
    precautions:
      "台阶陡且窄，穿防滑鞋；不要攀爬佛像或坐在面部雕刻上拍照。现场小孩兜售明信片，拒绝要干脆。",
    highlights: ["216 张微笑面孔", "54 座塔", "日常生活浮雕", "吴哥通王城中心"],
    rating: 4.7,
    tags: ["高棉微笑", "佛塔", "浮雕", "吴哥通"],
    wiki: "Bayon_Temple_Siem_Reap.jpg",
    theme: "temple",
  },
  {
    name: "塔布隆寺",
    nameEn: "Ta Prohm",
    city: "暹粒",
    lat: 13.435,
    lng: 103.8892,
    address: "Angkor Archaeological Park, Siem Reap",
    categoryLabel: "树根缠绕 · 古墓丽影取景地",
    summary:
      "巨大的木棉树根像手指一样插进石缝，把整座寺院按在丛林里；《古墓丽影》让这里成了最出名的“废墟”。",
    ticketInfo: "含在吴哥通票内；部分区域因修复封闭，按现场指示绕行。",
    openingHours: "每日 07:30–17:30。",
    durationHours: 1.5,
    bestTimeToVisit:
      "07:30–09:00，光线穿过树冠、游客最少；下午 15:00 后逆光但氛围更暗。",
    routeSuggestion:
      "小圈中段，从巴戎寺车程 15 分钟；出寺后接达松寺与东梅奔，顺路不回头。",
    historicalBackground:
      "阇耶跋摩七世于 1186 年建造，最初是佛教寺院与大学的复合体，碑铭记载寺内曾有 12,500 人居住、18 位高级祭司。吴哥衰落后，丛林接管，木棉与绞杀榕的根系成为建筑的一部分。20 世纪初法国修复者选择“让树保留”，只做必要的支撑——这也让塔布隆寺成为关于“保护还是任其生长”的经典案例。",
    precautions:
      "树根区地面不平，穿好走的鞋；禁止触摸树根与攀爬墙体。部分通道狭窄，背包容易刮到石雕。",
    highlights: ["绞杀榕树根", "古墓丽影取景地", "12,500 人碑铭", "丛林寺院"],
    rating: 4.7,
    tags: ["树根", "废墟", "电影", "小圈"],
    wiki: "Ta_Prohm_(Angkor).jpg",
    theme: "temple",
  },
  {
    name: "女王宫",
    nameEn: "Banteay Srei",
    city: "暹粒",
    lat: 13.5984,
    lng: 103.9627,
    address: "Banteay Srei, Siem Reap Province",
    categoryLabel: "粉红砂岩 · 高棉雕刻明珠",
    summary:
      "用粉红色砂岩雕出的微型神庙，门楣与山花的精细程度在吴哥所有遗址里没有对手。",
    ticketInfo: "含在吴哥通票内；距暹粒约 35 公里，包车往返通常 25–35 美元。",
    openingHours: "每日 07:30–17:30。",
    durationHours: 2,
    bestTimeToVisit:
      "07:30 开门或 15:30 后，避开 09:00–14:00 的团队；上午顺光，浮雕细节最清楚。",
    routeSuggestion:
      "与崩密列串成“外圈”：07:00 出发先到女王宫，10:30 前往崩密列，15:00 回程，正好避开正午。",
    historicalBackground:
      "967 年由罗贞陀罗跋摩二世的一位大臣建造，供奉湿婆，是吴哥建筑中少见的非国王主持工程。粉红砂岩来自附近采石场，质地细腻、易于雕刻，也容易风化。1914 年被法国人重新发现，1923 年曾发生盗窃案，后来促成了柬埔寨文物法的诞生。它的尺度很小，却把高棉雕刻的曲线、火焰纹与叙事密度推到了极限。",
    precautions:
      "外围已用绳索隔离，不能进入中央塔；长焦镜头比广角更适合拍门楣。地面红土扬尘，带口罩。",
    highlights: ["粉红砂岩", "门楣浮雕", "967 年碑铭", "外圈必去"],
    rating: 4.8,
    tags: ["雕刻", "粉红砂岩", "外圈", "世界遗产"],
    wiki: "Banteay_Srei_Temple.jpg",
    theme: "temple",
  },
  {
    name: "崩密列",
    nameEn: "Beng Mealea",
    city: "暹粒",
    lat: 13.4764,
    lng: 104.2389,
    address: "Beng Mealea, Siem Reap Province",
    categoryLabel: "未修复废墟 · 丛林探险",
    summary:
      "没有回廊、没有恢复的塔顶，只有坍塌的石块与穿墙而过的树；这是吴哥最接近“发现现场”的地方。",
    ticketInfo: "吴哥通票不覆盖，需另购 5 美元门票；包车从暹粒约 1.5 小时。",
    openingHours: "每日 07:00–18:00。",
    durationHours: 2.5,
    bestTimeToVisit:
      "上午 08:00–10:00，光线从东侧照进废墟；下午雷阵雨多，石面湿滑。",
    routeSuggestion:
      "与女王宫同属外圈，建议 07:00 出发先女王宫、10:30 崩密列、13:00 在附近农家午饭，15:00 回暹粒。",
    historicalBackground:
      "11 世纪中叶由苏利耶跋摩二世时期建造，规模约 1 平方公里，原本有护城河与引水系统。它没有像吴哥窟那样被大规模修复，部分原因是位置偏远、石材坍塌严重。法国远东学院与柬埔寨机构只做了清障与木栈道，保留“废墟感”。走在木栈道上，你能看到一块块雕刻过的石块散落在树根之间——修复者刻意没有把它们放回原位。",
    precautions:
      "必须走木栈道，不要攀爬石堆；部分区域没有护栏，带小孩要牵好。雨季蚊虫多，备驱蚊液。",
    highlights: ["未修复废墟", "木栈道", "树根穿墙", "外圈探险"],
    rating: 4.6,
    tags: ["废墟", "探险", "外圈", "丛林"],
    wiki: "Beng_Mealea_Temple.jpg",
    theme: "temple",
  },
  {
    name: "巴肯山",
    nameEn: "Phnom Bakheng",
    city: "暹粒",
    lat: 13.4239,
    lng: 103.8558,
    address: "Angkor Archaeological Park, Siem Reap",
    categoryLabel: "山顶日落 · 限流 300 人",
    summary:
      "吴哥通王城外的山顶寺，向西能看吴哥窟五塔剪影；日落限流 300 人，去晚了只能在山脚看人头。",
    ticketInfo: "含在吴哥通票内；16:00 开始放行，限流 300 人，建议 15:30 前到山脚。",
    openingHours: "每日 05:00–19:00；日落时段 16:00–18:30。",
    durationHours: 1,
    bestTimeToVisit:
      "15:30 上山占位，17:30–18:15 是金色时刻；旱季（11–3 月）能见度最好。",
    routeSuggestion:
      "放在小圈最后：吴哥窟 → 巴戎寺 → 塔布隆寺 → 16:00 巴肯山日落，回城吃饭正好 19:00。",
    historicalBackground:
      "9 世纪末耶输跋摩一世迁都吴哥时建的第一座国寺，供奉湿婆，建在 natural hill 上，象征须弥山。它比吴哥窟早两百多年，是吴哥王朝“山寺”传统的起点。山顶平台可 360° 俯瞰吴哥通王城与西池，也是今天最拥挤的日落点。考古学家认为它的 109 座塔围绕中央塔，构成一套复杂的宇宙图式。",
    precautions:
      "上山路陡、石阶高低不一，穿运动鞋；日落后下山没有路灯，带手机照明。限流时不要与工作人员争执。",
    highlights: ["吴哥最早山寺", "吴哥窟剪影", "限流 300", "日落"],
    rating: 4.4,
    tags: ["日落", "山寺", "限流", "小圈"],
    wiki: "Phnom_Bakheng_Sunset.jpg",
    theme: "temple",
  },
  {
    name: "洞里萨湖空邦鲁",
    nameEn: "Kompong Khleang",
    city: "暹粒",
    lat: 13.1028,
    lng: 104.0714,
    address: "Kompong Khleang, Siem Reap Province",
    categoryLabel: "水上村庄 · 东南亚最大淡水湖",
    summary:
      "洞里萨湖边的吊脚楼村庄，旱季房子悬在 6 米高的木桩上，雨季湖水直接漫到门口——一种随水位切换的生活。",
    ticketInfo:
      "船票约 25–35 美元/船（可拼船），另加村庄维护费；从暹粒车程约 1.5 小时。",
    openingHours: "每日 07:00–17:00；建议上午出发，下午湖面风浪大。",
    durationHours: 3,
    bestTimeToVisit:
      "旱季（12–4 月）看吊脚楼全貌，雨季（7–10 月）看水上生活；黄昏光线最好但返程晚。",
    routeSuggestion:
      "与女王宫、崩密列不同方向，建议单独半天：08:00 出发，10:00 上船，13:00 回村午饭，15:30 回暹粒。",
    historicalBackground:
      "洞里萨湖是东南亚最大的淡水湖，雨季面积可扩大约 5 倍，湄公河倒灌形成独特的“脉冲”生态。空邦鲁的居民多为越南裔渔民，长期面临身份与土地权问题；旅游业带来收入，也带来过度捕捞与垃圾。这里的吊脚楼不是奇观布景，而是对水位变化的技术回应——旱季把房子抬高，雨季靠船出行。",
    precautions:
      "尊重居民，不要对着人脸近距离拍摄；坐船穿救生衣，雨季风浪大。不要给孩子现金，若想帮助可通过正规社区项目。",
    highlights: ["吊脚楼", "水上村庄", "洞里萨湖", "旱雨两季"],
    rating: 4.5,
    tags: ["水上村庄", "洞里萨湖", "人文", "船"],
    wiki: "Tonle_Sap_Kompong_Khleang.jpg",
    theme: "nature",
  },
  {
    name: "吴哥国家博物馆",
    nameEn: "Angkor National Museum",
    city: "暹粒",
    lat: 13.3667,
    lng: 103.8625,
    address: "968 Vithei Charles de Gaulle, Siem Reap",
    categoryLabel: "高棉文明 · 抵达首日预习",
    summary:
      "空调、导览与按年代排列的石雕，把接下来几天要看的遗址先讲一遍；抵达首日下午最值得花的两小时。",
    ticketInfo: "门票约 12 美元，含中文语音导览另加 5 美元；建议提前网上购票。",
    openingHours: "每日 08:30–18:00（最后入场 17:30）。",
    durationHours: 1.5,
    bestTimeToVisit:
      "抵达当天 14:00 后，避开正午；先看“高棉文明”主展厅，再看千佛廊。",
    routeSuggestion:
      "机场到市区途中顺路；看完去老市场吃晚饭，第二天再进吴哥，理解成本最低。",
    historicalBackground:
      "2007 年开馆，由泰国公司承建，展陈按高棉王朝的年代与宗教展开，收藏超过 1,000 件石雕、青铜与陶器。它不在遗址区，却是理解吴哥的最佳“序言”：毗湿奴与湿婆的图像学、阇耶跋摩七世的佛教转向、吴哥的水利系统，都在这里被拆解。对第一次到吴哥的人，先看博物馆能显著降低第二天的“石头疲劳”。",
    precautions:
      "馆内禁止闪光灯与三脚架；空调很足，带薄外套。语音导览有中文，但部分展品编号与导览不完全对应。",
    highlights: ["千佛廊", "高棉王朝年表", "石雕收藏", "中文导览"],
    rating: 4.3,
    tags: ["博物馆", "预习", "室内", "高棉"],
    wiki: "Angkor_National_Museum.jpg",
    theme: "city",
  },
];

const cambodiaRestaurants: RestaurantSeed[] = [
  {
    name: "Cuisine Wat Damnak",
    nameEn: "Cuisine Wat Damnak",
    city: "暹粒",
    lat: 13.3479,
    lng: 103.8561,
    address: "Wat Damnak, Krong Siem Reap",
    categoryLabel: "现代高棉料理 · 亚洲 50 佳",
    summary:
      "主厨 Joannès Rivière 用市场当日食材做高棉 tasting menu，把乡野香草与法餐结构缝在一起。",
    googleRating: 4.7,
    overallScore: 95,
    priceLevel: "¥¥¥",
    cuisine: "现代高棉料理",
    signatureDish: "季节性高棉 tasting menu",
    sentimentTags: [
      { tag: "创意高棉菜", countText: "600+", sentiment: "positive" },
      { tag: "庭院氛围", countText: "400+", sentiment: "positive" },
      { tag: "需提前订", countText: "300+", sentiment: "negative" },
      { tag: "上菜慢", countText: "150+", sentiment: "negative" },
    ],
    summaryEvaluation:
      "暹粒最值得把一晚交给它：不是“改良高棉菜”的猎奇，而是认真把本地香草讲清楚。",
    openingHours: "周二至周日 18:00–22:00，需预约。",
    durationHours: 2,
    tags: ["Fine dining", "高棉菜", "预约", "庭院"],
  },
  {
    name: "Malis Restaurant",
    nameEn: "Malis Restaurant",
    city: "暹粒",
    lat: 13.3615,
    lng: 103.8596,
    address: "Pokambor Ave, Krong Siem Reap",
    categoryLabel: "高棉宫廷菜 · 花园庭院",
    summary:
      "把宫廷菜谱做成可日常点的菜单，Amok 与皇家炸鱼都稳；庭院与室内都适合慢慢吃。",
    googleRating: 4.5,
    overallScore: 90,
    priceLevel: "¥¥¥",
    cuisine: "高棉宫廷菜",
    signatureDish: "Fish Amok、皇家炸鱼",
    sentimentTags: [
      { tag: "环境优雅", countText: "900+", sentiment: "positive" },
      { tag: "菜品精致", countText: "700+", sentiment: "positive" },
      { tag: "价格偏高", countText: "300+", sentiment: "negative" },
      { tag: "游客多", countText: "200+", sentiment: "negative" },
    ],
    summaryEvaluation:
      "适合第一顿“正式高棉菜”：口味被调得更温和，服务与英文都友好，代价是少了点街头锐度。",
    openingHours: "每日 11:00–22:00。",
    durationHours: 1.5,
    tags: ["高棉菜", "庭院", "正式", "游客友好"],
  },
  {
    name: "The Sugar Palm",
    nameEn: "The Sugar Palm",
    city: "暹粒",
    lat: 13.351,
    lng: 103.859,
    address: "Taphul Village, Krong Siem Reap",
    categoryLabel: "高棉家常菜 · 老宅餐厅",
    summary:
      "开在老木屋里的高棉家常菜，Amok 用整只椰子蒸，甜咸平衡比多数游客店更接近本地口味。",
    googleRating: 4.5,
    overallScore: 88,
    priceLevel: "¥¥",
    cuisine: "高棉家常菜",
    signatureDish: "椰子 Amok、Lok Lak",
    sentimentTags: [
      { tag: "地道家常", countText: "800+", sentiment: "positive" },
      { tag: "服务友好", countText: "500+", sentiment: "positive" },
      { tag: "份量一般", countText: "200+", sentiment: "negative" },
      { tag: "蚊虫多", countText: "150+", sentiment: "negative" },
    ],
    summaryEvaluation:
      "木屋、风扇、椰子 Amok，是暹粒最舒服的一顿“家常饭”；别指望空调，蚊香要主动要。",
    openingHours: "每日 11:00–22:00。",
    durationHours: 1.5,
    tags: ["家常菜", "木屋", "Amok", "性价比"],
  },
  {
    name: "Haven",
    nameEn: "Haven",
    city: "暹粒",
    lat: 13.358,
    lng: 103.856,
    address: "Chocolate Rd, Krong Siem Reap",
    categoryLabel: "公益培训餐厅 · 高棉融合菜",
    summary:
      "为弱势青年提供厨艺培训的公益餐厅，菜品稳定、分量足，是“吃饭也在做点好事”的少数不尴尬选择。",
    googleRating: 4.6,
    overallScore: 91,
    priceLevel: "¥¥",
    cuisine: "高棉融合菜",
    signatureDish: "Lok Lak、南瓜椰奶汤",
    sentimentTags: [
      { tag: "公益背景", countText: "600+", sentiment: "positive" },
      { tag: "味道稳定", countText: "700+", sentiment: "positive" },
      { tag: "位置隐蔽", countText: "150+", sentiment: "negative" },
      { tag: "晚上路暗", countText: "100+", sentiment: "negative" },
    ],
    summaryEvaluation:
      "味道不输同价位游客店，还多一层社会价值；位置在小巷里，晚上打 tuk-tuk 更安全。",
    openingHours: "周二至周日 11:30–22:00，周一休息。",
    durationHours: 1.5,
    tags: ["公益", "融合菜", "性价比", "小巷"],
  },
  {
    name: "Chanrey Tree",
    nameEn: "Chanrey Tree",
    city: "暹粒",
    lat: 13.3533,
    lng: 103.8585,
    address: "Pokambor Ave, Krong Siem Reap",
    categoryLabel: "河畔高棉菜 · 精致摆盘",
    summary:
      "靠近河的庭院餐厅，摆盘与器皿都比同城精致，适合把“高棉菜”当作一顿正式晚餐来吃。",
    googleRating: 4.5,
    overallScore: 89,
    priceLevel: "¥¥¥",
    cuisine: "高棉菜",
    signatureDish: "Fish Amok、香蕉花沙拉",
    sentimentTags: [
      { tag: "摆盘精致", countText: "700+", sentiment: "positive" },
      { tag: "河景", countText: "500+", sentiment: "positive" },
      { tag: "价格偏贵", countText: "250+", sentiment: "negative" },
      { tag: "服务参差", countText: "180+", sentiment: "negative" },
    ],
    summaryEvaluation:
      "适合拍照与约会，不适合赶时间；点套餐比单点更能吃到厨师的想法。",
    openingHours: "每日 11:00–22:00。",
    durationHours: 1.5,
    tags: ["河畔", "精致", "晚餐", "高棉菜"],
  },
  {
    name: "Blue Pumpkin",
    nameEn: "The Blue Pumpkin",
    city: "暹粒",
    lat: 13.3547,
    lng: 103.8563,
    address: "Old Market Area, Krong Siem Reap",
    categoryLabel: "暹粒网红咖啡馆 · 二楼懒人沙发",
    summary:
      "老市场旁的白房子咖啡馆，二楼整层是懒人沙发与空调；逛完吴哥来这里瘫一小时，比任何攻略都治愈。",
    googleRating: 4.2,
    overallScore: 80,
    priceLevel: "¥",
    cuisine: "咖啡馆 / 甜品",
    signatureDish: "椰子冰淇淋、冰拿铁",
    sentimentTags: [
      { tag: "空调舒服", countText: "900+", sentiment: "positive" },
      { tag: "甜品好吃", countText: "600+", sentiment: "positive" },
      { tag: "价格游客化", countText: "300+", sentiment: "negative" },
      { tag: "高峰拥挤", countText: "200+", sentiment: "negative" },
    ],
    summaryEvaluation:
      "不追求咖啡极致，追求“有空调、有沙发、能充电”；中午 12–15 点最值得进来躲太阳。",
    openingHours: "每日 07:00–23:00。",
    durationHours: 0.5,
    tags: ["咖啡", "空调", "甜品", "休息"],
  },
  {
    name: "Khmer Kitchen",
    nameEn: "Khmer Kitchen Restaurant",
    city: "暹粒",
    lat: 13.3538,
    lng: 103.8557,
    address: "Old Market Area, Krong Siem Reap",
    categoryLabel: "酒吧街高棉菜 · 老牌平价",
    summary:
      "酒吧街边的老牌游客餐厅，Amok 与 Lok Lak 都在平均线以上，价格透明、上菜快，适合第一次到暹粒的晚饭。",
    googleRating: 4.3,
    overallScore: 83,
    priceLevel: "¥",
    cuisine: "高棉菜",
    signatureDish: "Amok、Lok Lak、冬阴汤",
    sentimentTags: [
      { tag: "价格实惠", countText: "1200+", sentiment: "positive" },
      { tag: "上菜快", countText: "600+", sentiment: "positive" },
      { tag: "环境嘈杂", countText: "400+", sentiment: "negative" },
      { tag: "口味偏游客", countText: "250+", sentiment: "negative" },
    ],
    summaryEvaluation:
      "不惊艳但绝不踩雷的“安全牌”；想吃饱、不想研究菜单时，它是最省心的选择。",
    openingHours: "每日 10:00–23:00。",
    durationHours: 1,
    tags: ["平价", "酒吧街", "高棉菜", "游客友好"],
  },
];

/* ------------------------------------------------------------------ */
/* 03 · Kenya — Maasai Mara / Nairobi                                  */
/* ------------------------------------------------------------------ */

const KENYA: EntryMeta = {
  key: "kenya",
  aliases: [
    "肯尼亚",
    "kenya",
    "马赛马拉",
    "maasai mara",
    "masai mara",
    "mara",
    "内罗毕",
    "nairobi",
    "纳库鲁",
    "nakuru",
    "奈瓦沙",
    "naivasha",
    "safari",
  ],
  destination: "肯尼亚",
  country: "肯尼亚",
  countryCode: "KE",
  center: { lat: -1.4927, lng: 35.1428 },
};

const kenyaAttractions: AttractionSeed[] = [
  {
    name: "马赛马拉国家保护区",
    nameEn: "Maasai Mara National Reserve",
    city: "马赛马拉",
    lat: -1.4927,
    lng: 35.1428,
    address: "Narok County, Kenya",
    categoryLabel: "草原保护区 · 动物大迁徙",
    summary:
      "1,510 平方公里的稀树草原，7–10 月角马与斑马从塞伦盖蒂涌入；这里不是动物园，是捕食者与降雨共同写的日程表。",
    ticketInfo:
      "非居民约 80 美元/24 小时（保护区费），通常含在营地套餐里；热气球、马赛村访问另计。",
    openingHours: "每日 06:00–18:00；夜间禁止自驾进入，必须由持证向导陪同。",
    durationHours: 8,
    bestTimeToVisit:
      "7–10 月看大迁徙与马拉河渡河；1–3 月产仔季适合看幼崽。每天 06:00–09:00 与 16:00–18:30 动物最活跃。",
    routeSuggestion:
      "至少住 3 晚：第一天下午 game drive 熟悉地形，第二天全天追迁徙与狮群，第三天清晨热气球后返程；不要试图一天往返内罗毕。",
    historicalBackground:
      "马赛马拉是马赛人的传统牧场，1961 年设立保护区，与坦桑尼亚塞伦盖蒂连成同一生态系统。每年约 150 万头角马、数十万斑马与瞪羚追着降雨循环移动，马拉河渡口是整条迁徙线上最危险的节点——鳄鱼与激流都在等。旅游收入与牧业、野生动物冲突长期拉扯：保护区外的私人 conservancy 试图用“社区分成 + 限牧”换取栖息地，但土地碎片化仍在加速。",
    precautions:
      "必须接种黄热病疫苗并携带证书；疟疾预防按医生建议。不要下车、不要大声、不要用无人机（需许可）。清晨 10°C 左右，带抓绒。",
    highlights: ["动物大迁徙", "马拉河渡口", "狮群与猎豹", "马赛社区"],
    rating: 4.9,
    tags: ["Safari", "大迁徙", "草原", "必去"],
    wiki: "Maasai_Mara_National_Reserve.jpg",
    theme: "safari",
  },
  {
    name: "马拉河渡口",
    nameEn: "Mara River Crossing",
    city: "马赛马拉",
    lat: -1.4177,
    lng: 35.0167,
    address: "Mara River, Maasai Mara",
    categoryLabel: "迁徙渡河 · 鳄鱼与激流",
    summary:
      "角马群在岸边来回试探几个小时，然后突然集体冲下水；等待本身比“看到”更接近迁徙的真相。",
    ticketInfo: "含在保护区门票内；具体渡口位置每天变化，由向导根据队伍与降雨判断。",
    openingHours: "日出至日落；渡河多发生在 09:00–15:00，取决于队伍位置。",
    durationHours: 2,
    bestTimeToVisit:
      "7 月下旬至 9 月概率最高；清晨与午后各有一波。看到队伍在岸边聚集就耐心等，别催向导开车。",
    routeSuggestion:
      "住在保护区北部或马拉河附近营地，减少往返；把渡口等待与午餐打包，车上解决，避免错过瞬间。",
    historicalBackground:
      "马拉河从肯尼亚高地流向维多利亚湖，是塞伦盖蒂—马赛马拉生态系统的主动脉。角马渡河没有“固定节目表”：它们会因鳄鱼、水流、河岸坡度甚至游客车辆而反复退缩。研究者认为，群体过河是一种“集体决策”，个体在风险与收益之间不断试探。对旅行者而言，最好的伦理是保持距离、不围堵、不追逐。",
    precautions:
      "车辆必须停在渡口一定距离外，不要堵住动物上岸点；禁止下车。长焦镜头比靠近更有用。",
    highlights: ["角马渡河", "鳄鱼", "集体决策", "马拉河"],
    rating: 4.8,
    tags: ["渡河", "角马", "鳄鱼", "摄影"],
    wiki: "Wildebeest_Mara_River_Crossing.jpg",
    theme: "safari",
  },
  {
    name: "奥洛洛洛断崖",
    nameEn: "Oloololo Escarpment",
    city: "马赛马拉",
    lat: -1.2667,
    lng: 34.95,
    address: "Mara Triangle, Narok County",
    categoryLabel: "断崖观景 · 草原日落",
    summary:
      "从西部断崖俯瞰整片马拉三角洲，草原像被风压平的毯子；日落时云影移动，是全程最便宜的大景。",
    ticketInfo: "含在保护区门票内；部分私人 conservancy 路段需额外许可。",
    openingHours: "每日 06:00–18:00。",
    durationHours: 1.5,
    bestTimeToVisit: "17:00–18:15 日落；雨后云层更有层次，但路面泥泞。",
    routeSuggestion:
      "放在抵达当天傍晚或离开当天清晨，与马拉三角洲的 game drive 串联，不必专程折返。",
    historicalBackground:
      "断崖是东非大裂谷西支的边界，约形成于数百万年前的构造运动。它不只提供视野，也影响降雨与植被：崖上更湿、崖下更干，形成不同的牧草带。马赛人传统上把这里当作放牧与观察天气的高点；今天它是营地安排 sundowner（日落酒）的标配。",
    precautions:
      "崖边风大、无护栏，别靠近边缘；日落返程天会迅速黑，务必让向导提前规划路线。",
    highlights: ["东非大裂谷", "草原全景", "日落", "三角洲"],
    rating: 4.7,
    tags: ["观景", "日落", "断崖", "大裂谷"],
    wiki: "Oloololo_Escarpment_Maasai_Mara.jpg",
    theme: "safari",
  },
  {
    name: "马赛村落文化访问",
    nameEn: "Maasai Village Visit",
    city: "马赛马拉",
    lat: -1.5,
    lng: 35.1667,
    address: "Maasai Village, Narok County",
    categoryLabel: "社区访问 · 马赛文化",
    summary:
      "进入仍在放牧的马赛村落，看围栏、牛群与跳歌舞；关键不是“原始”，而是他们如何在旅游、土地与现代化之间谈判。",
    ticketInfo: "约 20–30 美元/人，通常含向导与歌舞；购买手工艺品另计，务必确认费用去向。",
    openingHours: "每日 08:00–17:00，需通过营地或正规社区项目预约。",
    durationHours: 1.5,
    bestTimeToVisit: "上午 09:00–11:00，光线好、村民在家；避免午间放牧时间。",
    routeSuggestion:
      "让营地安排步行可达的村落，避免“大巴团式”参观；与 game drive 分开半天，减少打扰。",
    historicalBackground:
      "马赛人以牧牛为核心，传统上在东非裂谷两侧季节性迁徙。英国殖民划界、独立后的保护区制度与旅游业，逐步压缩了他们的牧场。今天的“文化村”是收入来源，也是刻板印象的舞台：游客想看跳歌舞与红袍，村民则需要学费与医疗。选择有社区分成、允许提问与自由拍照的正规项目，比单纯“打卡”更接近尊重的底线。",
    precautions:
      "先问能否拍照、哪些区域可以进入；不要给孩子糖果或现金。购买手工艺可以砍价但别压到羞辱性价格。",
    highlights: ["马赛牧牛", "跳歌舞", "社区分成", "红袍文化"],
    rating: 4.3,
    tags: ["文化", "社区", "马赛", "人文"],
    wiki: "Maasai_Village_Kenya.jpg",
    theme: "safari",
  },
  {
    name: "热气球日出 Safari",
    nameEn: "Mara Balloon Safari",
    city: "马赛马拉",
    lat: -1.5,
    lng: 35.1,
    address: "Mara Triangle launch sites",
    categoryLabel: "日出热气球 · 草原早餐",
    summary:
      "05:30 在黑暗里升空，看太阳把草原从灰蓝染成金色；落地后在金合欢树下吃一顿香槟早餐。",
    ticketInfo: "约 450–550 美元/人，含接送、飞行、草原早餐与证书；需提前通过营地预订。",
    openingHours: "每日日出前起飞，约 05:30–07:30；天气不适时取消并改期。",
    durationHours: 3.5,
    bestTimeToVisit: "7–10 月与 1–3 月能见度较稳；雨季取消率高，留一个备选清晨。",
    routeSuggestion:
      "安排在马拉的最后一个清晨：飞行 + 早餐后直接回营地退房，11:00 出发返内罗毕，时间刚好。",
    historicalBackground:
      "马赛马拉的热气球从 1970 年代开始运营，最初用于野生动物计数与航拍，后来变成高端旅游项目。气球飞行高度通常在 50–300 米，能越过车辆无法进入的沼泽与河道。它并不“更接近动物”——从空中看，动物对人的存在更不敏感，但噪音仍会惊扰。选小篮子、限载的运营商，是对草原更友好的选择。",
    precautions:
      "恐高、腰背伤、孕妇不建议；清晨 8°C 左右，穿 layers。降落时听飞行员口令，不要站立。",
    highlights: ["日出升空", "草原早餐", "航拍视角", "金合欢"],
    rating: 4.8,
    tags: ["热气球", "日出", "早餐", "高端"],
    wiki: "Balloon_Safari_Maasai_Mara.jpg",
    theme: "safari",
  },
  {
    name: "奈瓦沙湖",
    nameEn: "Lake Naivasha",
    city: "奈瓦沙",
    lat: -0.7667,
    lng: 36.35,
    address: "Naivasha, Nakuru County",
    categoryLabel: "淡水湖 · 观鸟与河马",
    summary:
      "裂谷里的淡水湖，清晨坐船看鱼鹰俯冲、河马浮在水面；湖边金合欢与纸莎草是内罗毕周末的后花园。",
    ticketInfo:
      "船游约 30–40 美元/船（可拼），新月岛步行约 25 美元/人；从内罗毕车程约 2 小时。",
    openingHours: "每日 06:00–18:00；船游建议 07:00–10:00。",
    durationHours: 3,
    bestTimeToVisit: "清晨与傍晚观鸟最好；6–9 月水位较低，湖岸线更清晰。",
    routeSuggestion:
      "内罗毕 → 奈瓦沙（住 1 晚）→ 纳库鲁 → 马赛马拉，是陆路 Safari 的经典顺序，避免一天长途。",
    historicalBackground:
      "奈瓦沙湖是东非大裂谷内的淡水湖，没有出口，水位受降雨与地下水影响剧烈波动。湖中新月岛是私人保护区，可步行接近长颈鹿与斑马；湖岸的纸莎草湿地是鱼鹰、鹈鹕与河马的重要栖息地。花卉产业曾在湖边大量取水，引发水位与生态争议——你看到的花田与湖面，其实是同一套水资源账本。",
    precautions:
      "河马是非洲最危险的大型动物之一，船必须保持距离；不要靠近岸边草丛。湖边蚊虫多，穿长袖。",
    highlights: ["鱼鹰俯冲", "河马", "新月岛", "纸莎草"],
    rating: 4.5,
    tags: ["湖泊", "观鸟", "河马", "裂谷"],
    wiki: "Lake_Naivasha_Kenya.jpg",
    theme: "nature",
  },
  {
    name: "纳库鲁湖国家公园",
    nameEn: "Lake Nakuru National Park",
    city: "纳库鲁",
    lat: -0.3667,
    lng: 36.0833,
    address: "Nakuru County, Kenya",
    categoryLabel: "火烈鸟湖 · 黑白犀牛",
    summary:
      "曾经以百万火烈鸟闻名，水位上涨后鸟群减少，却成了黑白犀牛最稳定的避难所之一。",
    ticketInfo: "非居民约 60 美元/24 小时；从内罗毕车程约 2.5–3 小时。",
    openingHours: "每日 06:00–18:00。",
    durationHours: 4,
    bestTimeToVisit:
      "清晨 06:30–09:30 找犀牛与狮群；火烈鸟数量随水位变化，不要抱“粉色湖面”的固定期待。",
    routeSuggestion:
      "内罗毕 → 奈瓦沙 → 纳库鲁（住 1 晚）→ 马赛马拉；公园内环湖一圈约 2–3 小时，适合半天。",
    historicalBackground:
      "1961 年设立，最初以火烈鸟与鹈鹕闻名。2010 年代水位上升淹没了部分湖岸与金合欢林，火烈鸟数量骤减，公园的生态叙事被迫改写。肯尼亚野生动物管理局将这里作为黑白犀牛的重要保护区，围栏与巡逻降低了偷猎。它也是少数能在一天内同时看到犀牛、罗斯柴尔德长颈鹿与狮群的国家公园。",
    precautions:
      "公园内禁止下车（除指定观景点）；犀牛附近保持 30 米以上。湖边泥泞，车辆可能陷车，跟有经验的司机。",
    highlights: ["黑白犀牛", "罗斯柴尔德长颈鹿", "火烈鸟遗址", "环湖"],
    rating: 4.5,
    tags: ["犀牛", "火烈鸟", "国家公园", "裂谷"],
    wiki: "Lake_Nakuru_National_Park.jpg",
    theme: "nature",
  },
  {
    name: "谢尔德里克大象孤儿院",
    nameEn: "Sheldrick Wildlife Trust",
    city: "内罗毕",
    lat: -1.3765,
    lng: 36.744,
    address: "Nairobi National Park, KWS Workshop, Nairobi",
    categoryLabel: "大象孤儿院 · 11 点开放",
    summary:
      "每天 11 点，饲养员带着孤儿小象出来喝奶、洗澡；一小时里你会知道象牙贸易到底在摧毁什么。",
    ticketInfo: "约 25 美元/人，需官网提前预约；11:00–12:00 对公众开放。",
    openingHours: "每日 11:00–12:00（仅这一小时对公众开放）。",
    durationHours: 1,
    bestTimeToVisit: "10:30 到场排队，11:00 准时开始；周六人最多。",
    routeSuggestion:
      "与长颈鹿中心、内罗毕国家公园半日游串联：09:00 长颈鹿中心 → 11:00 大象孤儿院 → 13:00 午餐。",
    historicalBackground:
      "由 Daphne Sheldrick 于 1977 年创立，最初为救助察沃国家公园的孤儿大象。她研发了以椰奶为基础的配方奶粉，让失去母亲的小象存活率大幅提高。孤儿院也是反盗猎与社区教育的前线：每头小象背后，通常是一起母亲被猎杀的案件。2018 年中国全面禁止象牙贸易后，非法市场仍在东南亚运转。",
    precautions:
      "必须提前官网预约，现场不售票；不要触摸小象、不要用闪光灯。围栏边人多，看好随身物品。",
    highlights: ["11 点喂奶", "孤儿小象", "反盗猎", "预约制"],
    rating: 4.8,
    tags: ["大象", "公益", "亲子", "预约"],
    wiki: "Sheldrick_Elephant_Orphanage.jpg",
    theme: "safari",
  },
];

const kenyaRestaurants: RestaurantSeed[] = [
  {
    name: "Talisman Restaurant",
    nameEn: "Talisman",
    city: "内罗毕",
    lat: -1.2906,
    lng: 36.7755,
    address: "320 Ngong Rd, Nairobi",
    categoryLabel: "花园庭院 · 非洲融合菜",
    summary:
      "内罗毕最稳的花园餐厅：非洲香料、地中海做法与一块安静的院子，适合抵达当晚倒时差。",
    googleRating: 4.6,
    overallScore: 91,
    priceLevel: "¥¥¥",
    cuisine: "非洲融合菜",
    signatureDish: "慢烤羊腿、香料烤鸡",
    sentimentTags: [
      { tag: "花园氛围", countText: "700+", sentiment: "positive" },
      { tag: "菜品稳定", countText: "600+", sentiment: "positive" },
      { tag: "价格偏高", countText: "250+", sentiment: "negative" },
      { tag: "周末上菜慢", countText: "180+", sentiment: "negative" },
    ],
    summaryEvaluation:
      "不是最“非洲”的一顿，却是最不容易出错的一顿；院子里的火炉与绿植值回票价。",
    openingHours: "每日 12:00–23:00。",
    durationHours: 1.5,
    tags: ["花园", "融合菜", "内罗毕", "晚餐"],
  },
  {
    name: "Carnivore Restaurant",
    nameEn: "Carnivore",
    city: "内罗毕",
    lat: -1.3306,
    lng: 36.7833,
    address: "Langata Rd, Nairobi",
    categoryLabel: "炭火烤肉自助 · 野味体验",
    summary:
      "服务员举着肉串轮桌切肉，直到你放下旗子；鳄鱼、鸵鸟与 camel 肉串是游客的“非洲初体验”。",
    googleRating: 4.4,
    overallScore: 86,
    priceLevel: "¥¥¥",
    cuisine: "烤肉 / 野味",
    signatureDish: "鸵鸟肉串、鳄鱼肉串、烤羊腿",
    sentimentTags: [
      { tag: "肉食者天堂", countText: "1500+", sentiment: "positive" },
      { tag: "体验独特", countText: "900+", sentiment: "positive" },
      { tag: "游客化", countText: "400+", sentiment: "negative" },
      { tag: "素食选择少", countText: "250+", sentiment: "negative" },
    ],
    summaryEvaluation:
      "把它当一场表演而不是美食朝圣：肉量惊人，味道中上，适合一群人。",
    openingHours: "每日 12:00–22:30。",
    durationHours: 2,
    tags: ["烤肉", "自助", "野味", "游客热门"],
  },
  {
    name: "The Tamarind",
    nameEn: "The Tamarind",
    city: "内罗毕",
    lat: -1.2686,
    lng: 36.8035,
    address: "Ngong Rd, Nairobi",
    categoryLabel: "海鲜餐厅 · 内罗毕老牌",
    summary:
      "从 1970 年代开到今天的海鲜老店，蒜香龙虾与烤鱼稳定；装修旧，但服务与食材仍在状态。",
    googleRating: 4.5,
    overallScore: 89,
    priceLevel: "¥¥¥",
    cuisine: "海鲜",
    signatureDish: "蒜香龙虾、炭烤鱼",
    sentimentTags: [
      { tag: "海鲜新鲜", countText: "800+", sentiment: "positive" },
      { tag: "服务专业", countText: "500+", sentiment: "positive" },
      { tag: "价格贵", countText: "300+", sentiment: "negative" },
      { tag: "装修老旧", countText: "150+", sentiment: "negative" },
    ],
    summaryEvaluation:
      "内罗毕少数“贵但值得”的海鲜桌；点当日鲜鱼比点龙虾更聪明。",
    openingHours: "每日 12:00–22:30。",
    durationHours: 1.5,
    tags: ["海鲜", "老牌", "商务", "晚餐"],
  },
  {
    name: "Mama Oliech",
    nameEn: "Mama Oliech Restaurant",
    city: "内罗毕",
    lat: -1.2676,
    lng: 36.8065,
    address: "Ndungu Ln, Nairobi",
    categoryLabel: "肯尼亚炸鱼 · 本地人气",
    summary:
      "整条罗非鱼炸到外脆里嫩，配 ugali 与 kachumbari；环境简陋，但这是内罗毕最诚实的本地味。",
    googleRating: 4.3,
    overallScore: 82,
    priceLevel: "¥",
    cuisine: "肯尼亚本地菜",
    signatureDish: "整条炸罗非鱼、Ugali",
    sentimentTags: [
      { tag: "本地味道", countText: "900+", sentiment: "positive" },
      { tag: "价格实惠", countText: "700+", sentiment: "positive" },
      { tag: "环境简陋", countText: "300+", sentiment: "negative" },
      { tag: "等位久", countText: "250+", sentiment: "negative" },
    ],
    summaryEvaluation:
      "别穿白衣服来；用手吃、挤柠檬、配 ugali，是理解内罗毕日常最快的一顿。",
    openingHours: "每日 11:00–21:00。",
    durationHours: 1,
    tags: ["本地菜", "炸鱼", "平价", "市井"],
  },
  {
    name: "About Thyme",
    nameEn: "About Thyme",
    city: "内罗毕",
    lat: -1.297,
    lng: 36.764,
    address: "Kabarnet Rd, Nairobi",
    categoryLabel: "花园洋房 · 地中海融合",
    summary:
      "藏在别墅区的花园餐厅，海鲜烩饭与烤肉都稳；适合商务午餐或安静的二人晚餐。",
    googleRating: 4.5,
    overallScore: 88,
    priceLevel: "¥¥¥",
    cuisine: "地中海 / 融合菜",
    signatureDish: "海鲜烩饭、慢烤羊排",
    sentimentTags: [
      { tag: "环境安静", countText: "500+", sentiment: "positive" },
      { tag: "出品精致", countText: "450+", sentiment: "positive" },
      { tag: "上菜慢", countText: "200+", sentiment: "negative" },
      { tag: "份量小", countText: "150+", sentiment: "negative" },
    ],
    summaryEvaluation:
      "内罗毕的“体面饭局”选项：环境与服务优于味道，适合谈事而不是专程打卡。",
    openingHours: "周二至周日 12:00–22:00。",
    durationHours: 1.5,
    tags: ["花园", "地中海", "商务", "安静"],
  },
  {
    name: "Mara Bush Dinner",
    nameEn: "Mara Bush Dinner",
    city: "马赛马拉",
    lat: -1.49,
    lng: 35.15,
    address: "Maasai Mara conservancies",
    categoryLabel: "草原丛林晚餐 · 营地限定",
    summary:
      "在远离营地的空地上摆桌，篝火、星空与远处鬣狗叫声；吃什么变得次要，位置本身才是主菜。",
    googleRating: 4.7,
    overallScore: 93,
    priceLevel: "¥¥¥¥",
    cuisine: "营地料理 / 烤肉",
    signatureDish: "篝火烤肉、营地套餐",
    sentimentTags: [
      { tag: "氛围难忘", countText: "400+", sentiment: "positive" },
      { tag: "星空体验", countText: "350+", sentiment: "positive" },
      { tag: "价格昂贵", countText: "200+", sentiment: "negative" },
      { tag: "需营地预订", countText: "150+", sentiment: "negative" },
    ],
    summaryEvaluation:
      "不是一顿饭，是一次“在草原上吃饭”的布景；预算够、且营地愿意安排时再选。",
    openingHours: "仅营地住客预约，通常 19:00–22:00。",
    durationHours: 2,
    tags: ["丛林晚餐", "星空", "营地", "高端"],
  },
  {
    name: "Java House",
    nameEn: "Java House",
    city: "内罗毕",
    lat: -1.2921,
    lng: 36.8219,
    address: "Multiple locations, Nairobi",
    categoryLabel: "内罗毕连锁咖啡 · 早餐稳定",
    summary:
      "肯尼亚最稳的连锁咖啡：本地豆、免费 Wi-Fi、早餐拼盘，是长途 Safari 前后最可靠的补给点。",
    googleRating: 4.2,
    overallScore: 80,
    priceLevel: "¥",
    cuisine: "咖啡馆 / 早餐",
    signatureDish: "肯尼亚 AA 咖啡、早餐拼盘",
    sentimentTags: [
      { tag: "稳定方便", countText: "1200+", sentiment: "positive" },
      { tag: "咖啡好喝", countText: "600+", sentiment: "positive" },
      { tag: "高峰排队", countText: "400+", sentiment: "negative" },
      { tag: "菜单普通", countText: "200+", sentiment: "negative" },
    ],
    summaryEvaluation:
      "不惊艳，但你知道会得到什么；赶飞机前的早餐与咖啡，靠它兜底。",
    openingHours: "每日 06:30–22:00。",
    durationHours: 0.5,
    tags: ["咖啡", "连锁", "早餐", "Wi-Fi"],
  },
];

/* ------------------------------------------------------------------ */
/* 04 · Japan — Kyoto                                                  */
/* ------------------------------------------------------------------ */

const JAPAN: EntryMeta = {
  key: "japan",
  aliases: [
    "日本",
    "japan",
    "京都",
    "kyoto",
    "东京",
    "tokyo",
    "大阪",
    "osaka",
    "奈良",
    "nara",
    "关西",
    "kansai",
  ],
  destination: "日本",
  country: "日本",
  countryCode: "JP",
  center: { lat: 35.0116, lng: 135.7681 },
};

const japanAttractions: AttractionSeed[] = [
  {
    name: "伏见稻荷大社",
    nameEn: "Fushimi Inari Taisha",
    city: "京都",
    lat: 34.9671,
    lng: 135.7727,
    address: "68 Fukakusa Yabunouchicho, Fushimi Ward, Kyoto",
    categoryLabel: "千本鸟居 · 稻荷信仰总本社",
    summary:
      "一万多座朱红鸟居沿稻荷山铺开，越往上人越少；山顶不是目的，半山腰的安静才是。",
    ticketInfo: "免费参拜；不需要预约。山顶往返约 2–3 小时，量力而行。",
    openingHours: "全天开放；社务所 09:00–16:30，御守与朱印在此时间办理。",
    durationHours: 2,
    bestTimeToVisit:
      "07:00 前到千本鸟居，几乎没人；17:00 后光线变暖但石阶暗，带灯。",
    routeSuggestion:
      "JR 稻荷站下车即到，先走千本鸟居到四辻看京都盆地，再原路下山；与东福寺串成半天，避开清水寺的人潮。",
    historicalBackground:
      "稻荷信仰以狐狸为神使，伏见稻荷大社是日本约三万座稻荷神社的总本社，起源可追溯到 8 世纪。今天看到的千本鸟居，是江户时代以来个人与企业还愿捐赠的结果——每座鸟居背面都刻着捐赠者与年份。稻荷山本身被视为神体，山上的每一处小祠、每一块石头都有名字。它不是一个“拍照点”，而是一整套仍在运转的民间信仰经济。",
    precautions:
      "石阶多且连续，穿好走的鞋；不要触碰鸟居、不要逆行。山上没有垃圾桶，垃圾带走。夏季闷热，带水。",
    highlights: ["千本鸟居", "四辻展望", "稻荷山", "狐狸御守"],
    rating: 4.8,
    tags: ["神社", "鸟居", "徒步", "免费"],
    wiki: "Fushimi_Inari_Taisha_Senbon_Torii.jpg",
    theme: "kyoto",
  },
  {
    name: "清水寺",
    nameEn: "Kiyomizu-dera",
    city: "京都",
    lat: 34.9949,
    lng: 135.785,
    address: "1-294 Kiyomizu, Higashiyama Ward, Kyoto",
    categoryLabel: "悬造舞台 · 世界遗产",
    summary:
      "不用一根钉子的悬造舞台伸向山谷，春天樱花、秋天红叶；从舞台看出去的京都，比照片更有层次。",
    ticketInfo: "本堂参观约 400–500 日元，夜间特别拝观另收；现场购票即可。",
    openingHours: "每日 06:00–18:00；春季/秋季夜间特别拝观至 21:30。",
    durationHours: 1.5,
    bestTimeToVisit:
      "06:00 开门即入，或 16:30 后；11:00–15:00 团队与修学旅行最多。",
    routeSuggestion:
      "从二年坂、三年坂步行上山，参拜后沿茶碗坂下到祇园；把清水寺放在清晨，接着走东山路线，避免正午爬坡。",
    historicalBackground:
      "778 年由延镇上人创建，现存本堂为 1633 年德川家光重建。本堂前的舞台由 168 根木柱支撑，采用“悬造”工法，不用一根钉子，高度约 13 米。日本谚语“从清水舞台跳下去”形容破釜沉舟的决心，江户时代确有跳舞台的记录。寺内的音羽瀑布三股水分别象征健康、学业与姻缘，但排队喝水的人往往比看建筑的人多。",
    precautions:
      "舞台与石阶湿滑时很危险，雨天慢行；音羽瀑布排队要 20 分钟以上，不必执念。周边坂道商铺价格偏高。",
    highlights: ["悬造舞台", "音羽瀑布", "二年坂三年坂", "夜间拝观"],
    rating: 4.7,
    tags: ["世界遗产", "寺院", "东山", "樱花红叶"],
    wiki: "Kiyomizu-dera_Stage_Kyoto.jpg",
    theme: "kyoto",
  },
  {
    name: "金阁寺",
    nameEn: "Kinkaku-ji",
    city: "京都",
    lat: 35.0394,
    lng: 135.7292,
    address: "1 Kinkakujicho, Kita Ward, Kyoto",
    categoryLabel: "金箔舍利殿 · 世界遗产",
    summary:
      "两层金箔贴在镜湖池边，晴天时水面会再复制一座；它美得很直接，也很拥挤。",
    ticketInfo: "约 500 日元，现场购票；门票本身是一张写有祝福的御札。",
    openingHours: "每日 09:00–17:00。",
    durationHours: 1,
    bestTimeToVisit:
      "09:00 开门第一批，或雪后清晨；10:30 后旅行团几乎占满池边。",
    routeSuggestion:
      "与龙安寺、仁和寺串成西北半日；从京都站乘巴士约 40 分钟，建议 08:30 出发。",
    historicalBackground:
      "原为室町幕府三代将军足利义满的山庄，义满死后改为禅寺。舍利殿上下两层贴金箔，融合公家与武家建筑风格。1950 年，一名见习僧人纵火自焚，舍利殿与义满木像被烧毁；今天的金阁是 1955 年按原样重建，1987 年重新贴金。三岛由纪夫以这场纵火写成《金阁寺》，让“美到令人想毁灭”成为这座建筑最著名的注脚。",
    precautions:
      "参观路线单向、不能走回头路；池边栏杆窄，拍照不要久占。冬季雪后地面结冰，注意防滑。",
    highlights: ["金箔舍利殿", "镜湖池倒影", "义满山庄", "三岛由纪夫"],
    rating: 4.6,
    tags: ["世界遗产", "寺院", "金阁", "西北线"],
    wiki: "Kinkaku-ji_Kyoto.jpg",
    theme: "kyoto",
  },
  {
    name: "岚山竹林与天龙寺",
    nameEn: "Arashiyama Bamboo Grove & Tenryu-ji",
    city: "京都",
    lat: 35.017,
    lng: 135.6718,
    address: "Ukyo Ward, Kyoto",
    categoryLabel: "竹林小径 · 世界遗产庭院",
    summary:
      "竹林在风里发出沙沙声，天龙寺的曹源池庭园把借景做成教科书；两处步行 5 分钟，气质完全不同。",
    ticketInfo:
      "竹林免费；天龙寺庭园约 500 日元，法堂云龙图另加 500 日元。",
    openingHours: "竹林全天；天龙寺 08:30–17:00（最后入场 16:50）。",
    durationHours: 2.5,
    bestTimeToVisit:
      "07:00–08:30 竹林几乎无人；天龙寺开门即入，庭园顺光。",
    routeSuggestion:
      "JR 嵯峨岚山站 → 竹林 → 天龙寺 → 渡月桥 → 岚电返回；与金阁寺不同方向，不要硬塞同一天。",
    historicalBackground:
      "天龙寺建于 1339 年，是足利尊氏为后醍醐天皇祈冥福而建，位列京都五山之首。曹源池庭园由梦窗疏石设计，是日本最早的“借景”庭园之一，把岚山与龟山纳入构图。竹林小径原本是通往大河内山庄的私人道路，后来开放。竹林不是“野生森林”，而是长期人工管理的孟宗竹——每年秋天砍伐、春天留笋，才有今天的密度与笔直。",
    precautions:
      "竹林禁止无人机与进入竹丛；人力车与游客多，靠左行走。天龙寺堂内禁止拍摄，庭园可以。",
    highlights: ["曹源池庭园", "梦窗疏石", "竹林小径", "渡月桥"],
    rating: 4.7,
    tags: ["世界遗产", "竹林", "庭园", "岚山"],
    wiki: "Arashiyama_Bamboo_Grove_Kyoto.jpg",
    theme: "kyoto",
  },
  {
    name: "银阁寺",
    nameEn: "Ginkaku-ji",
    city: "京都",
    lat: 35.027,
    lng: 135.7982,
    address: "2 Ginkakujicho, Sakyo Ward, Kyoto",
    categoryLabel: "东山殿 · 侘寂美学",
    summary:
      "没有银箔的“银阁”，却用白砂、苔藓与月待台把“侘寂”讲得比金阁更清楚。",
    ticketInfo: "约 500 日元，现场购票；含庭园与展望所。",
    openingHours: "每日 08:30–17:00（冬季至 16:30）。",
    durationHours: 1,
    bestTimeToVisit:
      "08:30 开门，或 15:30 后；苔藓在雨后最绿，但石径湿滑。",
    routeSuggestion:
      "与哲学之道、南禅寺串成东山北段半日；从银阁寺沿哲学之道步行 30 分钟到南禅寺，春天樱花隧道。",
    historicalBackground:
      "1482 年，足利义政在此建东山殿，作为退隐后的山庄；他死后改为禅寺。银阁（观音殿）并未贴银箔，名字更多是后世的想象与对比。义政在此推动了东山文化：茶道、花道、书院造与庭园美学。向月台与银沙滩两座白砂造型，被解释为向月与月影；庭园的上层枯山水与下层池泉园并列，是室町美学的典型。",
    precautions:
      "参观路线单向、坡道多；苔藓区域禁止进入。哲学之道樱花季人很多，自行车需推行。",
    highlights: ["银沙滩", "向月台", "苔藓庭园", "哲学之道"],
    rating: 4.5,
    tags: ["寺院", "侘寂", "庭园", "东山"],
    wiki: "Ginkaku-ji_Kyoto.jpg",
    theme: "kyoto",
  },
  {
    name: "二条城",
    nameEn: "Nijo Castle",
    city: "京都",
    lat: 35.0142,
    lng: 135.7481,
    address: "541 Nijojo-cho, Nijo-dori Horikawa Nishi-iru, Nakagyo Ward, Kyoto",
    categoryLabel: "德川幕府离宫 · 世界遗产",
    summary:
      "二之丸御殿的“莺鸣地板”每一步都响，像在提醒你：权力在这里连脚步声都要被听见。",
    ticketInfo:
      "约 1,300 日元（含二之丸御殿），本丸御殿另收；建议官网确认开放状态。",
    openingHours: "每日 08:45–17:00（最后入场 16:00），周二闭馆（节假日除外）。",
    durationHours: 1.5,
    bestTimeToVisit:
      "08:45 开门即入，先看二之丸御殿再逛庭园；10:30 后团队多。",
    routeSuggestion:
      "与京都御苑、锦市场串成市中心半日；从二条城步行到御苑约 15 分钟，午饭去锦市场。",
    historicalBackground:
      "1603 年由德川家康下令建造，作为上洛时的居所；1867 年第十五代将军德川庆喜在此“大政奉还”，幕府时代结束。二之丸御殿的走廊地板采用“莺鸣”结构，木地板与金属卡扣摩擦发声，被视为防刺客的警报系统。狩野派障壁画、书院造空间与庭园，把武家权力的仪式感压缩进一条参观动线。1994 年列入世界遗产。",
    precautions:
      "御殿内禁止闪光灯与三脚架；地板需要脱鞋，冬天很冷。周二闭馆，别白跑。",
    highlights: ["莺鸣地板", "大政奉还", "狩野派障壁画", "二之丸庭园"],
    rating: 4.5,
    tags: ["世界遗产", "城堡", "德川", "室内"],
    wiki: "Nijo_Castle_Kyoto.jpg",
    theme: "kyoto",
  },
  {
    name: "祇园花见小路",
    nameEn: "Gion Hanamikoji",
    city: "京都",
    lat: 35.0037,
    lng: 135.7752,
    address: "Gion, Higashiyama Ward, Kyoto",
    categoryLabel: "花街 · 茶屋与町家",
    summary:
      "木格窗、红壳墙与茶屋灯笼，是京都最著名也最容易被误解的一条街：它是居民区，不是摄影棚。",
    ticketInfo: "免费步行；私人小径（如石塀小路部分段落）禁止拍摄，留意标识。",
    openingHours: "全天；茶屋与店铺多为 10:00–18:00，夜晚艺伎出勤时段禁止追拍。",
    durationHours: 1,
    bestTimeToVisit:
      "17:30–19:00 灯笼刚亮、艺伎前往茶屋；但此时也是居民最需要安静的时候，保持距离。",
    routeSuggestion:
      "从八坂神社西门出来即到，向南接建仁寺、花见小路，再走到鸭川；与清水寺同一天，傍晚收尾。",
    historicalBackground:
      "祇园是京都最大的花街，起源于 17 世纪八坂神社前的茶屋。花见小路两侧的町家采用“红壳格子”与“犬矢来”，既是防火与防猫的实用设计，也是身份与品味的符号。今天仍有艺伎与舞妓在茶屋工作，但她们不是公共景观：未经允许的追拍、拦路与进入私道，已被当地明确禁止，部分区域甚至罚款。",
    precautions:
      "严禁进入私人小径、追拍艺伎、在店门口长时间停留；部分路段禁止摄影。尊重居民，安静行走。",
    highlights: ["红壳格子", "茶屋灯笼", "八坂神社", "建仁寺"],
    rating: 4.4,
    tags: ["花街", "町家", "夜景", "免费"],
    wiki: "Gion_Hanamikoji_Kyoto.jpg",
    theme: "kyoto",
  },
  {
    name: "京都国立博物馆",
    nameEn: "Kyoto National Museum",
    city: "京都",
    lat: 34.99,
    lng: 135.773,
    address: "527 Chayamachi, Higashiyama Ward, Kyoto",
    categoryLabel: "明治建筑 · 日本文物",
    summary:
      "红砖明治馆与平成知新馆并排，馆藏从平安佛像到禅画；下雨天或看腻寺院时的最佳替代。",
    ticketInfo:
      "常设展约 700 日元，特别展另计（1,500–2,200 日元）；学生优惠。",
    openingHours: "周二至周日 09:30–17:00（最后入场 16:30），周一闭馆。",
    durationHours: 2,
    bestTimeToVisit:
      "工作日 10:00 或 15:00 后；特别展首日与周末上午最挤。",
    routeSuggestion:
      "与三十三间堂、清水寺串成东山半日；从博物馆步行 5 分钟到三十三间堂，再看千尊观音。",
    historicalBackground:
      "1897 年作为帝国京都博物馆开馆，本馆（明治古都馆）由片山东熊设计，是日本最早的国立博物馆之一。2014 年平成知新馆开馆，由谷口吉生设计，用玻璃与水平线条回应旁边的红砖建筑。馆藏约 1.4 万件，涵盖考古、绘画、雕刻、书法与工艺，其中不少国宝与重要文化财。它不追求“网红展”，而是把日本美术史按材质与年代讲清楚。",
    precautions:
      "展厅内禁止闪光灯与触摸；特别展需另购票，别只买常设展。周一闭馆。",
    highlights: ["明治古都馆", "平成知新馆", "国宝佛像", "特别展"],
    rating: 4.5,
    tags: ["博物馆", "室内", "明治建筑", "东山"],
    wiki: "Kyoto_National_Museum.jpg",
    theme: "city",
  },
  {
    name: "贵船神社",
    nameEn: "Kibune Shrine",
    city: "京都",
    lat: 35.1183,
    lng: 135.7628,
    address: "180 Kuramakibunecho, Sakyo Ward, Kyoto",
    categoryLabel: "水神信仰 · 川床料理",
    summary:
      "沿石阶而上的水神神社，夏天川床架在溪流上；从市区 40 分钟车程，气温低 5°C，是京都的避暑后门。",
    ticketInfo: "免费参拜；川床料理需预约（5–9 月），人均 8,000–20,000 日元。",
    openingHours: "每日 06:00–20:00（冬季至 18:00）；川床 5–9 月。",
    durationHours: 2,
    bestTimeToVisit:
      "夏季 11:00–15:00 川床最凉；秋季 11 月中下旬红叶点灯，17:00 后最美但冷。",
    routeSuggestion:
      "叡山电铁贵船口站转巴士 10 分钟；与鞍马寺串成一天，先贵船后鞍马，或反过来避开人流。",
    historicalBackground:
      "贵船神社供奉高龗神，是日本水神信仰的重镇，也是“绘马”习俗的发源地之一。平安时代，朝廷在此求雨；今天的水占（把签纸浸入溪水显字）仍是热门体验。川床料理起源于江户时代，店家在溪流上架设平台，用流水与树荫降温，是京都夏季的独特食俗。2018 年台风后部分川床受损，近年已逐步恢复。",
    precautions:
      "石阶湿滑、蚊虫多；川床需提前预约，临时到店多半没位。溪水边气温低，带薄外套。",
    highlights: ["水占", "川床料理", "绘马发源", "溪谷"],
    rating: 4.6,
    tags: ["神社", "川床", "避暑", "红叶"],
    wiki: "Kibune_Shrine_Kyoto.jpg",
    theme: "kyoto",
  },
];

const japanRestaurants: RestaurantSeed[] = [
  {
    name: "菊乃井 本店",
    nameEn: "Kikunoi Honten",
    city: "京都",
    lat: 35.0,
    lng: 135.78,
    address: "459 Shimokawara-cho, Yasaka Torii-Mae Sagaru, Higashiyama Ward, Kyoto",
    categoryLabel: "米其林三星怀石 · 京料理巅峰",
    summary:
      "主厨村田吉弘把京都的季节感做成一套怀石叙事：不是“贵”，而是每一道都在回答“现在是什么时候”。",
    googleRating: 4.6,
    overallScore: 96,
    priceLevel: "¥¥¥¥",
    cuisine: "京怀石",
    signatureDish: "季节怀石、八寸、椀物",
    sentimentTags: [
      { tag: "食材极致", countText: "500+", sentiment: "positive" },
      { tag: "服务细腻", countText: "400+", sentiment: "positive" },
      { tag: "需提前数月", countText: "300+", sentiment: "negative" },
      { tag: "价格昂贵", countText: "350+", sentiment: "negative" },
    ],
    summaryEvaluation:
      "把它当一次“京都时间”的付费体验：预算要留够，期待值放在季节与手法，而不是吃饱。",
    openingHours: "周二至周日 12:00–14:00、17:00–20:00，需提前预约。",
    durationHours: 2.5,
    tags: ["怀石", "米其林", "预约", "京料理"],
  },
  {
    name: "瓢亭 本店",
    nameEn: "Hyotei",
    city: "京都",
    lat: 35.0058,
    lng: 135.7856,
    address: "35 Nanzenji Kusakawacho, Sakyo Ward, Kyoto",
    categoryLabel: "400 年朝食 · 米其林三星",
    summary:
      "从江户时代茶屋延续至今的朝粥，瓢亭玉子（半熟蛋）是京都早餐的仪式感顶点。",
    googleRating: 4.5,
    overallScore: 93,
    priceLevel: "¥¥¥¥",
    cuisine: "京怀石 / 朝食",
    signatureDish: "瓢亭玉子、朝粥",
    sentimentTags: [
      { tag: "朝粥体验", countText: "300+", sentiment: "positive" },
      { tag: "庭院氛围", countText: "350+", sentiment: "positive" },
      { tag: "价格高", countText: "250+", sentiment: "negative" },
      { tag: "需预约", countText: "200+", sentiment: "negative" },
    ],
    summaryEvaluation:
      "京都最著名的一顿早餐：味道清雅，价格不轻；如果只选一次“仪式感”，选它。",
    openingHours: "周三至周一 08:00–10:00（朝食）、11:00–19:00，需预约。",
    durationHours: 2,
    tags: ["朝食", "米其林", "南禅寺", "预约"],
  },
  {
    name: "一保堂茶舗",
    nameEn: "Ippodo Tea",
    city: "京都",
    lat: 35.0104,
    lng: 135.7665,
    address: "52 Tokiwagicho, Nakagyo Ward, Kyoto",
    categoryLabel: "1717 年茶铺 · 京都煎茶",
    summary:
      "1717 年创业的茶铺，前店后厂；买一包煎茶，或在茶室点一碗现刷抹茶，都比网红咖啡更京都。",
    googleRating: 4.6,
    overallScore: 90,
    priceLevel: "¥",
    cuisine: "茶铺 / 抹茶",
    signatureDish: "玉露、抹茶、煎茶",
    sentimentTags: [
      { tag: "茶香纯正", countText: "800+", sentiment: "positive" },
      { tag: "伴手礼好", countText: "600+", sentiment: "positive" },
      { tag: "店内座位少", countText: "200+", sentiment: "negative" },
      { tag: "说明偏日文", countText: "150+", sentiment: "negative" },
    ],
    summaryEvaluation:
      "不懂茶也能买：告诉店员你平时喝什么、用什么水温，他们会给一个不出错的起点。",
    openingHours: "每日 09:00–18:00（茶室至 17:30）。",
    durationHours: 0.5,
    tags: ["茶", "抹茶", "伴手礼", "老铺"],
  },
  {
    name: "% Arabica 东山店",
    nameEn: "% Arabica Higashiyama",
    city: "京都",
    lat: 34.9982,
    lng: 135.7809,
    address: "87-5 Hoshinocho, Higashiyama Ward, Kyoto",
    categoryLabel: "八坂塔景观咖啡 · 网红打卡",
    summary:
      "门口正对八坂塔，拿铁与 skyline 同框；咖啡不差，但排队 40 分钟买的是那张照片。",
    googleRating: 4.3,
    overallScore: 84,
    priceLevel: "¥¥",
    cuisine: "咖啡馆",
    signatureDish: "拿铁、西班牙拿铁",
    sentimentTags: [
      { tag: "景观绝佳", countText: "1500+", sentiment: "positive" },
      { tag: "咖啡稳定", countText: "700+", sentiment: "positive" },
      { tag: "排队久", countText: "800+", sentiment: "negative" },
      { tag: "座位少", countText: "400+", sentiment: "negative" },
    ],
    summaryEvaluation:
      "要么 08:00 开门就到，要么放弃“无人背景”；咖啡本身合格，景观才是溢价。",
    openingHours: "每日 08:00–18:00。",
    durationHours: 0.5,
    tags: ["咖啡", "八坂塔", "网红", "拍照"],
  },
  {
    name: "锦市场 鱼力",
    nameEn: "Nishiki Market Uoriki",
    city: "京都",
    lat: 35.005,
    lng: 135.7647,
    address: "Nishiki Market, Nakagyo Ward, Kyoto",
    categoryLabel: "锦市场海鲜摊 · 现烤现吃",
    summary:
      "锦市场里的海鲜摊，扇贝、海胆与鳗鱼现烤；站着吃、手上都是酱汁，是“京都的厨房”最直接的味道。",
    googleRating: 4.4,
    overallScore: 86,
    priceLevel: "¥¥",
    cuisine: "海鲜 / 市场小吃",
    signatureDish: "烤扇贝、海胆、鳗鱼串",
    sentimentTags: [
      { tag: "新鲜现烤", countText: "900+", sentiment: "positive" },
      { tag: "选择多", countText: "600+", sentiment: "positive" },
      { tag: "价格游客化", countText: "350+", sentiment: "negative" },
      { tag: "站着吃", countText: "250+", sentiment: "negative" },
    ],
    summaryEvaluation:
      "别把锦市场当正餐：边走边吃三四摊，比在一家店吃饱更接近它的用法。",
    openingHours: "每日 09:00–18:00（部分摊位周三休息）。",
    durationHours: 1,
    tags: ["市场", "海鲜", "小吃", "锦市场"],
  },
  {
    name: "京极 かねよ",
    nameEn: "Kane-yo",
    city: "京都",
    lat: 35.0146,
    lng: 135.7675,
    address: "456 Matsugaecho, Nakagyo Ward, Kyoto",
    categoryLabel: "百年鳗鱼饭 · 京都老铺",
    summary:
      "大正年间开业的鳗鱼老铺，招牌“きんし丼”在鳗鱼饭上盖一层厚蛋皮；甜咸酱汁是京都做法。",
    googleRating: 4.4,
    overallScore: 87,
    priceLevel: "¥¥¥",
    cuisine: "鳗鱼料理",
    signatureDish: "きんし丼、鳗鱼饭",
    sentimentTags: [
      { tag: "鳗鱼香脆", countText: "700+", sentiment: "positive" },
      { tag: "老铺氛围", countText: "500+", sentiment: "positive" },
      { tag: "午市排队", countText: "300+", sentiment: "negative" },
      { tag: "价格小贵", countText: "200+", sentiment: "negative" },
    ],
    summaryEvaluation:
      "京都鳗鱼偏清淡，蛋皮吸汁是亮点；11:30 前到，否则排队会吃掉半个下午。",
    openingHours: "周三至周一 11:30–20:30，周二休息。",
    durationHours: 1,
    tags: ["鳗鱼", "老铺", "京都站", "午市"],
  },
  {
    name: "本家 尾張屋 本店",
    nameEn: "Honke Owariya",
    city: "京都",
    lat: 35.0127,
    lng: 135.7679,
    address: "322 Kurumayacho, Nakagyo Ward, Kyoto",
    categoryLabel: "500 年荞麦面 · 京都名物",
    summary:
      "从 1465 年延续至今的荞麦面老铺，招牌“宝来荞麦”五层叠盒；味道清淡，历史感很重。",
    googleRating: 4.3,
    overallScore: 83,
    priceLevel: "¥¥",
    cuisine: "荞麦面",
    signatureDish: "宝来荞麦、天妇罗荞麦",
    sentimentTags: [
      { tag: "荞麦劲道", countText: "600+", sentiment: "positive" },
      { tag: "历史感", countText: "450+", sentiment: "positive" },
      { tag: "口味清淡", countText: "200+", sentiment: "negative" },
      { tag: "服务一般", countText: "150+", sentiment: "negative" },
    ],
    summaryEvaluation:
      "吃的是 500 年的招牌与一层层荞麦的仪式；重口味者可能会觉得“太素”。",
    openingHours: "每日 11:00–19:00（周三休息）。",
    durationHours: 1,
    tags: ["荞麦", "老铺", "市中心", "平价"],
  },
];

/* ------------------------------------------------------------------ */
/* Registry                                                            */
/* ------------------------------------------------------------------ */

export type AtomArchiveEntry = EntryMeta & {
  attractions: AttractionAtom[];
  restaurants: RestaurantAtom[];
};

export const ATOM_ARCHIVE: AtomArchiveEntry[] = [
  {
    ...TURKEY,
    attractions: buildAttractions(TURKEY, turkeyAttractions),
    restaurants: buildRestaurants(TURKEY, turkeyRestaurants),
  },
  {
    ...CAMBODIA,
    attractions: buildAttractions(CAMBODIA, cambodiaAttractions),
    restaurants: buildRestaurants(CAMBODIA, cambodiaRestaurants),
  },
  {
    ...KENYA,
    attractions: buildAttractions(KENYA, kenyaAttractions),
    restaurants: buildRestaurants(KENYA, kenyaRestaurants),
  },
  {
    ...JAPAN,
    attractions: buildAttractions(JAPAN, japanAttractions),
    restaurants: buildRestaurants(JAPAN, japanRestaurants),
  },
];

function haystack(value: string) {
  return value.trim().toLowerCase();
}

/**
 * Match a free-form destination such as「土耳其 伊斯坦布尔+卡帕多奇亚」or
 * 「Kyoto, Japan」to a curated archive entry. Longest alias wins so
 *「伊斯坦布尔」does not accidentally match a shorter unrelated alias.
 */
export function findArchiveEntry(query: string): AtomArchiveEntry | null {
  const needle = haystack(query);
  if (!needle) return null;
  let best: { entry: AtomArchiveEntry; length: number } | null = null;
  for (const entry of ATOM_ARCHIVE) {
    for (const alias of entry.aliases) {
      const value = alias.toLowerCase();
      if (!needle.includes(value) && !value.includes(needle)) continue;
      if (!best || value.length > best.length) {
        best = { entry, length: value.length };
      }
    }
  }
  return best?.entry ?? null;
}

export function archiveEntryByKey(key: string): AtomArchiveEntry | null {
  return ATOM_ARCHIVE.find((entry) => entry.key === key) ?? null;
}

/** Every known attraction/restaurant name, used by the offline paste parser. */
export const ARCHIVE_NAME_INDEX = ATOM_ARCHIVE.flatMap((entry) => [
  ...entry.attractions.map((atom) => ({
    atom,
    names: [atom.name, atom.nameEn].filter(Boolean) as string[],
  })),
  ...entry.restaurants.map((atom) => ({
    atom,
    names: [atom.name, atom.nameEn].filter(Boolean) as string[],
  })),
]);
