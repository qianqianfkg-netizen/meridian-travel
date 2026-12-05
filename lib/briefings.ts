import { countryProfiles } from "@/lib/countries";
import { curatedCountryImage } from "@/lib/briefing-images";
import { briefingExtraFor } from "@/lib/briefing-extras";
import { HIGHLIGHT_COORDS } from "@/lib/briefing-highlight-coords";
import {
  CountryBriefingSchema,
  type CountryBriefing,
  type PracticalInfo,
  type SignatureFood,
} from "@/types/schema";

/**
 * Offline archive used whenever `LLM_API_KEY` is not configured.
 *
 * The five dossiers that already existed in `lib/countries.ts` are projected
 * into the Module 2 `CountryBriefing` shape, then Turkey / Cambodia / Kenya
 * are added so the offline demo still covers the countries people ask for
 * most often. Content is deliberately editorial rather than encyclopaedic.
 */

type ArchiveMeta = {
  aliases: string[];
  rate: number;
  accent: string;
  practicalInfo: PracticalInfo;
  taboos: string[];
  foods: SignatureFood[];
  stats?: CountryBriefing["stats"];
  summary?: string;
  nameEn?: string;
  capital?: string;
  languages?: string[];
  bestSeason?: string;
  flightFromShanghai?: string;
  /** Which profile section supplies current / history / future. */
  sections?: [number, number, number];
};

const META: Record<string, ArchiveMeta> = {
  JP: {
    aliases: ["日本", "japan", "jp", "东京", "tokyo", "京都", "kyoto"],
    rate: 0.0468,
    accent: "#b4472f",
    practicalInfo: {
      visaPolicy: "个人旅游签 / 三年多次往返；以日本外务省最新公告为准。",
      powerPlug: "A 型两脚扁插，100V，50/60Hz；中国电器需确认宽电压。",
      tippingHabit: "基本不收小费；服务费通常已含在账单里，强行留下反而失礼。",
      emergencyNumber: "110 警察 / 119 消防与急救 / 118 海上事故",
    },
    taboos: [
      "不要在电车上打电话或大声交谈，手机调静音。",
      "不要边走边吃，尤其不要在神社、寺庙参道和商店街。",
      "不要用筷子传递食物，也不要把筷子插在米饭上（丧葬意象）。",
      "进入和室、寺庙本堂与部分餐厅需脱鞋，袜子不要有破洞。",
      "泡温泉前必须先在淋浴区洗净身体，毛巾不要带进池中；有纹身需先确认是否允许。",
      "不要给服务人员塞现金小费，也不要在地铁里占座放包。",
    ],
    foods: [
      { name: "江户前寿司", description: "醋饭温度、鱼料熟成与山葵的比例，是一家店的全部自尊。" },
      { name: "博多豚骨拉面", description: "乳白汤底来自长时间熬煮的猪骨，配细直面与溏心蛋。" },
      { name: "天妇罗", description: "用低温油炸锁住水分，外壳薄如纸，讲究上桌后三十秒内吃完。" },
      { name: "怀石料理", description: "按季节与器皿推进的一套叙事，吃的是一年中最准确的那几天。" },
      { name: "大阪烧", description: "卷心菜、面糊与酱汁在铁板上完成，是关西的街头共同体。" },
      { name: "和牛烧肉", description: "按部位分切的霜降牛肉，炭火快烤，先吃原味再蘸酱。" },
    ],
  },
  FR: {
    aliases: ["法国", "france", "fr", "巴黎", "paris"],
    rate: 7.82,
    accent: "#2f4a6b",
    practicalInfo: {
      visaPolicy: "申根短期签证（C 类），90 天内停留；需按领区预约递签。",
      powerPlug: "欧标 C / E 型双圆脚，230V，50Hz；建议带转换头。",
      tippingHabit: "账单通常已含 15% 服务费；满意可另留 1–2 欧元或凑整。",
      emergencyNumber: "112 欧洲统一急救 / 15 医疗急救 / 17 警察 / 18 消防",
    },
    taboos: [
      "进店、进电梯先说法语问候「Bonjour」，直接开口问价会被视为无礼。",
      "不要对陌生人用「tu」（你），默认使用「vous」（您）。",
      "餐厅不要催菜、不要要求打包；用餐节奏本身就是服务的一部分。",
      "不要在餐厅里大声讲电话，也不要自带饮料入内。",
      "博物馆和教堂内不要使用闪光灯、不要触摸展品与壁画。",
      "不要以为小费是义务；服务费已计入，额外小费是礼貌而非规则。",
    ],
    foods: [
      { name: "法棍与黄油", description: "外壳脆、内里湿润，刚出炉时不需要任何配菜。" },
      { name: "可颂", description: "层压黄油的酥皮，考验的是发酵温度与烤箱的脾气。" },
      { name: "勃艮第红酒炖牛肉", description: "用当地黑皮诺慢炖数小时，酱汁比肉更值得用面包擦干净。" },
      { name: "鹅肝", description: "争议与美味并存，通常配无花果酱与烤布里欧修。" },
      { name: "可丽饼", description: "布列塔尼的荞麦咸饼与小麦甜饼，是两种不同的食物。" },
      { name: "奶酪拼盘", description: "从软质到蓝纹，按由淡到浓的顺序吃，配坚果与蜂蜜。" },
    ],
  },
  IS: {
    aliases: ["冰岛", "iceland", "is", "雷克雅未克", "reykjavik"],
    rate: 0.0519,
    accent: "#4f6f78",
    practicalInfo: {
      visaPolicy: "申根短期签证；持有效申根签可入境，注意停留天数合并计算。",
      powerPlug: "欧标 C / F 型双圆脚，230V，50Hz。",
      tippingHabit: "一般不收小费；导游、极光团向导可给 10% 左右表示感谢。",
      emergencyNumber: "112（全国统一，含搜救）",
    },
    taboos: [
      "不要踩踏苔藓与熔岩原，恢复一次需要几十年。",
      "黑沙滩的「疯狗浪」会突然卷人，务必远离浪线。",
      "不要擅自离开标记步道或越过围栏，火山与冰川区域天气变化极快。",
      "公共泳池与温泉入池前必须裸身淋浴，这是卫生规定而非建议。",
      "不要在室内用冷水龙头洗手后直接擦干——热水有硫磺味，属正常现象。",
      "无人机在多数国家公园与保护区禁飞，起飞前先查地图。",
    ],
    foods: [
      { name: "羊肉汤", description: "冰岛羊、根茎蔬菜与香草慢炖，是冬天最直接的热量。" },
      { name: "发酵鲨鱼", description: "格陵兰鲨经发酵风干，味道强烈，通常配黑死酒一口吞下。" },
      { name: "冰岛热狗", description: "羊肉肠、脆洋葱与三种酱，雷克雅未克港边的国民快餐。" },
      { name: "海鲜浓汤", description: "龙虾、鳕鱼与奶油番茄汤底，配黑麦面包。" },
      { name: "黑麦面包", description: "利用地热烘烤，甜味来自长时间低温焦糖化。" },
      { name: "Skyr 酸奶", description: "高蛋白的冰岛乳制品，配浆果与蜂蜜就是一顿早餐。" },
    ],
  },
  IT: {
    aliases: ["意大利", "italy", "it", "罗马", "rome", "roma", "佛罗伦萨", "威尼斯"],
    rate: 7.82,
    accent: "#8a5a2b",
    practicalInfo: {
      visaPolicy: "申根短期签证；入境时可能抽查住宿证明与返程机票。",
      powerPlug: "欧标 C / F / L 型，230V，50Hz；三脚插头较常见。",
      tippingHabit: "账单可能含 coperto（座位费）；满意可留 5–10% 或凑整。",
      emergencyNumber: "112 统一急救 / 118 医疗急救 / 113 警察 / 115 消防",
    },
    taboos: [
      "进入教堂需遮住肩膀与膝盖，大型教堂门口通常有披肩可借。",
      "不要在古迹台阶上坐着吃午餐，也不要进入喷泉戏水。",
      "点咖啡后站着喝与坐下喝价格不同，先看价目表再落座。",
      "正餐后不要点 cappuccino，意大利人认为牛奶不适合饭后。",
      "不要触摸壁画、雕塑与建筑石材，油脂会造成不可逆损伤。",
      "晚餐通常 19:30 之后才开始，太早进餐厅会被视为游客。",
    ],
    foods: [
      { name: "那不勒斯披萨", description: "高筋面团、圣马扎诺番茄与水牛马苏里拉，窑温 450°C 烤 90 秒。" },
      { name: "罗马碳烤面", description: "guanciale、蛋黄、佩科里诺与黑胡椒，不加奶油。" },
      { name: "米兰烩饭", description: "藏红花与骨髓慢搅，米芯保留一点硬度才算对。" },
      { name: "手工意面", description: "从 orecchiette 到 tagliatelle，形状由酱汁决定。" },
      { name: "提拉米苏", description: "马斯卡彭、浓缩咖啡与可可粉，威尼托的现代发明。" },
      { name: "浓缩咖啡", description: "站着三十秒喝完，是一天里最小的仪式。" },
    ],
  },
  MA: {
    aliases: ["摩洛哥", "morocco", "ma", "马拉喀什", "marrakech", "卡萨布兰卡"],
    rate: 0.735,
    accent: "#a8542f",
    practicalInfo: {
      visaPolicy: "对中国公民免签，停留不超过 90 天；入境需出示住宿与返程信息。",
      powerPlug: "欧标 C / E 型双圆脚，220V，50Hz。",
      tippingHabit: "餐厅可留 10% 左右；先确认账单是否已含服务费。",
      emergencyNumber: "19 警察 / 15 急救 / 15 或 177 消防",
    },
    taboos: [
      "非穆斯林进入清真寺前需确认是否开放；多数清真寺不对游客开放。",
      "不要用左手递食物、钱或礼物，左手被视为不洁。",
      "斋月期间白天在公共场合饮食、吸烟需谨慎，尊重当地作息。",
      "拍摄人物（尤其柏柏尔妇女与手工艺人）前先征得同意，拍完可适当付费。",
      "不要随意给街头儿童钱或糖果，这会鼓励辍学与乞讨。",
      "砍价是社交而非羞辱，笑着还价、谈不拢就道谢离开。",
    ],
    foods: [
      { name: "塔吉锅", description: "锥形陶盖让蒸汽回流，羊肉、李子与香料在低温里慢慢融合。" },
      { name: "库斯库斯", description: "周五的家族主食，蒸三次的粗麦粒配蔬菜与肉汤。" },
      { name: "薄荷茶", description: "绿茶、鲜薄荷与大量糖，从高处倒入杯中才算完成。" },
      { name: "哈里拉汤", description: "斋月开斋的第一口，番茄、鹰嘴豆与细面条。" },
      { name: "巴司提拉", description: "酥皮包裹鸽子肉、杏仁与肉桂，咸甜交界的非斯名菜。" },
      { name: "橄榄油面包", description: "早餐的 khobz 圆面包蘸橄榄油与蜂蜜，配薄荷茶。" },
    ],
  },
  TR: {
    aliases: ["土耳其", "turkey", "türkiye", "turkiye", "tr", "伊斯坦布尔", "istanbul", "安卡拉"],
    rate: 0.171,
    accent: "#a83e32",
    summary: "一个把帝国记忆、海峡地缘与高通胀日常同时揣在口袋里的国家。",
    nameEn: "Türkiye",
    capital: "安卡拉",
    languages: ["土耳其语", "库尔德语"],
    bestSeason: "4–6 月 / 9–10 月",
    flightFromShanghai: "约 11h · 经伊斯坦布尔直飞或转机",
    stats: [
      { label: "GDP", value: "≈ $1.3T", note: "新兴市场前 20" },
      { label: "人口", value: "8,530 万", note: "中位年龄约 33 岁" },
      { label: "游客", value: "6,000 万", note: "2024 年" },
      { label: "通胀", value: "约 45%", note: "近年高位回落中" },
    ],
    practicalInfo: {
      visaPolicy: "中国公民需电子签（e-Visa）或贴纸签，通常可停留 30 天；以土耳其外交部公告为准。",
      powerPlug: "欧标 C / F 型双圆脚，230V，50Hz。",
      tippingHabit: "餐厅 5–10%；出租车可凑整；酒店行李员按件给小额。",
      emergencyNumber: "112 统一急救 / 155 警察 / 156 宪兵",
    },
    taboos: [
      "进入清真寺需脱鞋，女性遮住头发、肩膀与膝盖；礼拜时间不要挡在门口。",
      "不要用左手递食物或握手，左手在当地被视为不洁。",
      "斋月期间白天在公共场合饮食、吸烟要低调，尊重 fasting 的人。",
      "不要公开嘲讽阿塔图尔克、军队或国旗，这可能触犯法律。",
      "拍摄陌生人，尤其是保守社区的女性，先征得同意。",
      "浴场与桑拿按当地习惯围浴巾，不要穿泳裤进土耳其浴。",
    ],
    foods: [
      { name: "烤肉 Kebap", description: "阿达纳的辣羊肉串与伊斯坎德尔的酸奶铺底，是两种流派。" },
      { name: "Lahmacun", description: "薄如纸的肉末薄饼，挤柠檬、卷生菜与欧芹一起吃。" },
      { name: "Börek", description: "酥皮卷奶酪或菠菜，早餐配红茶，层层都是黄油。" },
      { name: "巴克拉瓦", description: "四十层酥皮夹开心果，糖浆要热、酥皮要冷。" },
      { name: "土耳其咖啡", description: "细粉在铜壶里煮，连渣一起上桌，喝完可以占卜。" },
      { name: "Meze 小盘", description: "酸奶、茄子、鹰嘴豆泥与橄榄油蔬菜，是 rakı 的配角也是主角。" },
    ],
    sections: [1, 0, 2],
  },
  KH: {
    aliases: ["柬埔寨", "cambodia", "kh", "金边", "phnom penh", "暹粒", "siem reap", "吴哥"],
    rate: 0.00176,
    accent: "#8a6a2f",
    summary: "在吴哥的石头与成衣厂的缝纫机之间，一个年轻国家正在重新学习如何长大。",
    nameEn: "Cambodia",
    capital: "金边",
    languages: ["高棉语", "英语"],
    bestSeason: "11–2 月凉季",
    flightFromShanghai: "约 5h · 经广州/昆明/曼谷转机",
    stats: [
      { label: "GDP", value: "≈ $460 亿", note: "最不发达国家之一" },
      { label: "人口", value: "1,720 万", note: "中位年龄约 26 岁" },
      { label: "服装出口", value: "≈ $120 亿", note: "最大外汇来源" },
      { label: "游客", value: "670 万", note: "2024 年恢复中" },
    ],
    practicalInfo: {
      visaPolicy: "可申请电子签或落地签，通常停留 30 天；护照需至少 6 个月有效期。",
      powerPlug: "A / C 型，230V，50Hz；欧美插头多可直插，建议带万能转换头。",
      tippingHabit: "小费文化普遍；餐厅可留 5–10%，导游与司机按天另计。",
      emergencyNumber: "117 警察 / 119 急救 / 118 消防",
    },
    taboos: [
      "不要触摸别人的头，头被视为身体最神圣的部位。",
      "不要用脚指人、指物或移动椅子，脚被视为最低贱的部位。",
      "进入寺庙需脱鞋，遮住肩膀与膝盖；不要背对佛像自拍。",
      "不要公开批评王室；柬埔寨有冒犯君主的相关法律。",
      "给僧侣递食物时用右手，女性不要直接触碰僧侣。",
      "不要用左手递钱或礼物；双手递接更显尊重。",
    ],
    foods: [
      { name: "Amok 鱼", description: "椰浆、柠檬草与高良姜蒸鱼，用香蕉叶盛装，是高棉菜的签名。" },
      { name: "高棉红咖喱", description: "比泰式咖喱更温和，椰奶与烤米香是底味。" },
      { name: "Lok Lak 牛肉", description: "快炒牛肉配黑胡椒青柠汁，通常配米饭与煎蛋。" },
      { name: "Kuy Teav 米粉汤", description: "猪骨汤底、米粉、炸蒜与香草，是金边人的早餐。" },
      { name: "法棍三明治", description: "法国殖民留下的面包，夹肉酱、腌菜与辣椒。" },
      { name: "棕榈糖甜点", description: "用棕榈糖、糯米与椰浆做的街头甜品，甜得很直接。" },
    ],
  },
  KE: {
    aliases: ["肯尼亚", "kenya", "ke", "内罗毕", "nairobi", "马赛马拉", "masai mara"],
    rate: 0.0555,
    accent: "#b05a2a",
    summary: "东非的物流与金融枢纽，也是一部关于土地、债务与年轻人耐心的长篇。",
    nameEn: "Kenya",
    capital: "内罗毕",
    languages: ["斯瓦希里语", "英语"],
    bestSeason: "6–10 月旱季 / 1–2 月",
    flightFromShanghai: "约 14h · 经亚的斯亚贝巴/多哈/迪拜转机",
    stats: [
      { label: "GDP", value: "≈ $1,200 亿", note: "东非最大经济体之一" },
      { label: "人口", value: "5,600 万", note: "中位年龄约 20 岁" },
      { label: "债务/GDP", value: "≈ 70%", note: "财政空间紧张" },
      { label: "游客", value: "约 200 万", note: "2024 年" },
    ],
    practicalInfo: {
      visaPolicy: "需申请电子旅行授权（ETA）或签证，通常可停留 90 天；以肯尼亚移民局公告为准。",
      powerPlug: "G 型三脚方插，240V，50Hz；务必带转换头。",
      tippingHabit: "餐厅 10% 左右；游猎向导与营地员工按天另计，通常 10–20 美元/天。",
      emergencyNumber: "999 或 112 统一急救 / 报警",
    },
    taboos: [
      "不要用左手递食物、钱或礼物，左手在当地被视为不洁。",
      "拍摄人物（尤其马赛人、游牧社区）前先征得同意，必要时付费。",
      "不要公开评论族群政治或总统家族，尤其在小镇与乡村。",
      "进入清真寺与保守社区需遮肩膝；女性避免穿过于暴露的衣物。",
      "游猎时不要下车、不要大声喊叫、不要靠近野生动物。",
      "不要随意拍摄军事设施、边境口岸与警察检查站。",
    ],
    foods: [
      { name: "Nyama Choma", description: "炭火烤山羊肉或牛肉，配 kachumbari 番茄洋葱沙拉。" },
      { name: "Ugali", description: "玉米面主食，手捏成团蘸蔬菜或肉汁，是每顿饭的底座。" },
      { name: "Sukuma Wiki", description: "羽衣甘蓝与洋葱快炒，名字的意思是「把一周撑过去」。" },
      { name: "Githeri", description: "玉米与豆子同煮，是学校与工地的日常能量。" },
      { name: "Chapati", description: "受印度影响的层压薄饼，配炖菜或直接卷着吃。" },
      { name: "Mandazi", description: "椰香炸面团，配一杯加奶加糖的肯尼亚红茶。" },
    ],
  },
  LA: {
    aliases: ["老挝", "laos", "la", "万象", "vientiane", "琅勃拉邦", "luang prabang"],
    rate: 0.000328,
    accent: "#9a6b3f",
    summary: "一个把「陆锁」改写成「陆联」的内陆国家，速度没有宣传得快，方向却已经改变。",
    nameEn: "Laos",
    capital: "万象",
    languages: ["老挝语", "法语"],
    bestSeason: "11–2 月凉季",
    flightFromShanghai: "约 5h · 经昆明/曼谷/河内转机",
    stats: [
      { label: "GDP", value: "≈ $150 亿", note: "东南亚最小之一" },
      { label: "人口", value: "760 万", note: "多民族内陆国" },
      { label: "对华债务", value: "≈ 40% GDP", note: "偿债压力显著" },
      { label: "游客", value: "约 400 万", note: "2024 年恢复中" },
    ],
    practicalInfo: {
      visaPolicy: "可申请电子签或落地签，通常停留 30 天；护照需至少 6 个月有效期。",
      powerPlug: "A / C 型，230V，50Hz；建议带万能转换头。",
      tippingHabit: "小费不强制；餐厅可留 5–10%，导游与司机按天另计。",
      emergencyNumber: "1191 警察 / 1195 急救 / 1190 消防",
    },
    taboos: [
      "不要触摸别人的头，也不要从别人头顶递东西。",
      "不要用脚指人、指物或移动椅子；坐姿避免脚底朝向他人。",
      "进入寺庙需脱鞋、遮肩膝；女性不要直接触碰僧侣。",
      "不要公开批评执政党、政府或王室象征，言论空间有限。",
      "给僧侣布施时用右手或双手，食物要高于地面。",
      "不要用左手递钱或礼物；双手递接更显尊重。",
    ],
    foods: [
      { name: "糯米饭", description: "老挝人的主食，用手捏成团蘸酱或配烤肉。" },
      { name: "Larb 肉末沙拉", description: "碎肉、鱼露、青柠、薄荷与烤米粉，酸辣清醒。" },
      { name: "青木瓜沙拉", description: "未熟木瓜舂碎，配鱼露、辣椒与花生，街头随处可见。" },
      { name: "Khao Piak Sen", description: "手工米线配鸡汤与香草，是老挝人的早餐。" },
      { name: "法棍三明治", description: "法国殖民留下的面包，夹肉酱、腌菜与辣椒。" },
      { name: "老挝咖啡", description: "波罗芬高原的罗布斯塔，炼乳冰咖啡甜得直接。" },
    ],
  },
  PE: {
    aliases: ["秘鲁", "peru", "pe", "利马", "lima", "库斯科", "cusco", "马丘比丘"],
    rate: 1.897,
    accent: "#b45a3c",
    summary: "被矿业撑起、被政治反复撕扯的安第斯国家，资源很多，共识很少。",
    nameEn: "Peru",
    capital: "利马",
    languages: ["西班牙语", "克丘亚语", "艾马拉语"],
    bestSeason: "5–10 月旱季",
    flightFromShanghai: "约 30h · 经北美/欧洲/中东转机",
    stats: [
      { label: "GDP", value: "≈ $2,700 亿", note: "拉美中大型经济体" },
      { label: "人口", value: "3,400 万", note: "约 1/3 在利马" },
      { label: "铜产量", value: "全球第二", note: "能源转型关键矿产" },
      { label: "贫困率", value: "约 29%", note: "近年回升" },
    ],
    practicalInfo: {
      visaPolicy: "持有效美/英/加/澳/申根签证或永久居留可免签入境；否则需申请，以秘鲁移民局为准。",
      powerPlug: "A / C 型，220V，60Hz；双扁脚与双圆脚混用。",
      tippingHabit: "餐厅可留 10% 左右；导游与司机按天另计。",
      emergencyNumber: "105 警察 / 116 消防 / 106 急救",
    },
    taboos: [
      "不要用「Indio」称呼原住民，使用「campesino」或「indígena」更尊重。",
      "高海拔地区不要逞强，先喝古柯茶、慢走、给身体适应时间。",
      "进入教堂需遮肩膝，弥撒期间不要拍照或走动。",
      "拍摄人物（尤其穿着传统服饰的妇女）前先征得同意，拍照后可适当付费。",
      "不要公开调侃光辉道路或政治暴力受害者，这是许多家庭的创伤。",
      "用餐时不要用左手递面包或酒；正式场合等主人先动筷。",
    ],
    foods: [
      { name: "Ceviche", description: "生鱼用青柠汁、辣椒与红洋葱腌熟，配玉米与红薯。" },
      { name: "Lomo Saltado", description: "牛肉、番茄与洋葱大火快炒，配薯条与米饭，是中式炒锅的秘鲁变体。" },
      { name: "Causa", description: "黄土豆泥夹鸡肉或牛油果，冷盘前菜，颜色来自黄辣椒。" },
      { name: "Anticuchos", description: "牛心串炭烤，刷上 ají panca 酱，是利马街头的深夜食物。" },
      { name: "Ají de Gallina", description: "鸡肉丝配黄辣椒、核桃与奶油酱，浇在米饭与土豆上。" },
      { name: "Chicha Morada", description: "紫玉米、菠萝皮与香料煮成的酸甜饮料，配任何一餐都合适。" },
    ],
  },
};

function profileFor(code: string) {
  return countryProfiles.find((profile) => profile.code === code);
}

function paragraphs(text: string) {
  return text
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}

function fromProfile(code: string): CountryBriefing {
  const profile = profileFor(code);
  const meta = META[code];
  if (!profile || !meta) throw new Error(`Missing archive source for ${code}`);
  const order = meta.sections ?? [1, 0, 2];
  const pick = (index: number) => paragraphs(profile.sections[index]?.paragraphs.join("\n\n") ?? "").join("\n\n");
  const briefing = {
    id: `archive-${code.toLowerCase()}`,
    countryName: profile.name,
    countryCode: profile.code,
    timezone: profile.timeZone,
    currencyCode: profile.currency,
    exchangeRateToCNY: meta.rate,
    practicalInfo: meta.practicalInfo,
    customsAndTaboos: meta.taboos,
    signatureFoods: meta.foods,
    deepDive: {
      currentStatus: pick(order[0]!),
      historicalEvolution: pick(order[1]!),
      futureOutlook: pick(order[2]!),
    },
    updatedAt: "2026-10-20T02:00:00.000Z",
    nameEn: profile.nameEn,
    capital: profile.capital,
    summary: profile.summary,
    accent: profile.accent,
    image: curatedCountryImage(profile.code) ?? profile.image,
    imageCredit: curatedCountryImage(profile.code)
      ? "Wikimedia Commons"
      : undefined,
    languages: profile.languages,
    bestSeason: profile.bestSeason,
    flightFromShanghai: profile.flightFromShanghai,
    stats: profile.stats,
  };
  return CountryBriefingSchema.parse(briefing);
}

const TR_BRIEFING: CountryBriefing = CountryBriefingSchema.parse({
  id: "archive-tr",
  countryName: "土耳其",
  countryCode: "TR",
  timezone: "Europe/Istanbul",
  currencyCode: "TRY",
  exchangeRateToCNY: META.TR!.rate,
  practicalInfo: META.TR!.practicalInfo,
  customsAndTaboos: META.TR!.taboos,
  signatureFoods: META.TR!.foods,
  updatedAt: "2026-10-20T02:00:00.000Z",
  nameEn: META.TR!.nameEn,
  capital: META.TR!.capital,
  summary: META.TR!.summary,
  accent: META.TR!.accent,
  languages: META.TR!.languages,
  bestSeason: META.TR!.bestSeason,
  flightFromShanghai: META.TR!.flightFromShanghai,
  stats: META.TR!.stats,
  deepDive: {
    currentStatus: [
      "今天的土耳其，是一个把「脆弱」写进制度里的国家。2023 年大选之后，埃尔多安继续执政，总统制把行政权、预算权和高级人事权高度集中，议会与司法的制衡被压缩，媒体与大学的多元空间也随之收窄。但土耳其并不是一个封闭的威权样本：2024 年地方选举中，共和人民党拿下伊斯坦布尔、安卡拉等大城市，说明选票仍然能惩罚执政者。中央与大城市之间的拉锯，构成了今天土耳其政治最真实的地形。",
      "经济上，它靠三样东西换外汇：制造业出口（汽车、家电、纺织与军工）、旅游业（每年约 6,000 万国际游客）和侨汇。但真正的软肋是能源与资本账户——石油天然气高度依赖进口，里拉在「低利率 + 高通胀」的实验里贬值了八成以上。2023 年之后政策急转弯，利率被大幅上调，通胀从高位回落，但普通人的体感仍是：工资涨了，购买力没有回来。",
      "社会切面更像两张叠在一起的地图。伊斯坦布尔的金融区、精品咖啡馆与大学城，和安纳托利亚中部依赖小麦、羊群与政府补贴的小镇，过着两种时间。2023 年大地震造成五万多人死亡、上百亿美元重建缺口，把东南部的结构性贫困暴露在所有人面前；同时，约 350 万叙利亚难民的存在，又让就业、房租与身份政治变得更加紧绷。理解土耳其，不能只看博斯普鲁斯海峡的日落，也要看震区临时板房里的冬天。",
    ].join("\n\n"),
    historicalEvolution: [
      "土耳其的今天，首先由地图决定。博斯普鲁斯海峡把欧洲与亚洲钉在一起，也让这片土地先后成为拜占庭、奥斯曼与共和国的首都所在。奥斯曼帝国曾经横跨三洲，用米勒特制度（按宗教社群自治）管理差异，用蒂玛尔制度分配土地与兵役。它的强大来自「把不同的人装进同一个帝国」，它的衰落也来自同一套结构：当民族主义在 19 世纪传入，帝国找不到一个能把所有人重新粘合的叙事。",
      "19 世纪的坦志麦特改革试图用「奥斯曼公民」取代宗教身份，修宪、设议会、办现代学校，但改革始终被宫廷、军队与地方精英的拉锯消耗。一战站错阵营，帝国解体，《色佛尔条约》几乎把安纳托利亚切成碎片。凯末尔在 1919–1923 年的独立战争中翻盘，用《洛桑条约》换来了现代边界，然后以近乎暴烈的方式推行世俗化：废除哈里发、关闭宗教学校、改用拉丁字母、给女性选举权。共和国不是从帝国里自然长出来的，而是被战争和意志硬生生剪出来的。",
      "1950 年多党制开启后，土耳其进入一种循环：经济增长—社会分化—军队干预—重新选举。1960、1971、1980 三次政变，1997 年的「 postmodern coup」，每一次都把政治拉回军队可以接受的区间。1980 年代厄扎尔推动出口导向与私有化，让安纳托利亚的新兴中产（所谓「安纳托利亚之虎」）崛起，这批人后来成为 AKP 的基本盘。2002 年 AKP 上台，靠经济增长、欧盟入盟进程与福利扩张连续执政；2013 年加济公园抗议、2016 年未遂政变之后，权力迅速集中，2017 年公投把体制改成总统制。",
      "所以「土耳其为什么会变成今天这样」，答案不是某一个人的野心，而是三条线拧在一起：一个始终担心被外部瓜分的地缘焦虑，一个始终在世俗与宗教之间摆动的国家认同，以及一个靠建筑业、信贷与外部资本驱动的增长模式。当增长还在，这三条线可以被利益掩盖；当里拉开始贬值，它们就同时浮出水面。",
    ].join("\n\n"),
    futureOutlook: [
      "未来五年，土耳其的第一道关口是 2028 年大选。反对派能否把大城市的地方执政转化为全国性的替代方案，取决于它是否能在库尔德问题、世俗主义与经济政策上形成最小共识。埃尔多安之后的政治安排同样不确定：总统制高度依赖个人，继任者未必能复制他的动员能力。",
      "第二道关口是经济。高利率能否真正把通胀压到可持续区间，外资是否愿意回来，欧盟关税同盟能否现代化，都会决定里拉的信誉。土耳其还有一个被低估的筹码：无人机与国防工业。Baykar 等企业已经把土耳其变成全球军用无人机的重要供应国，这既是外汇来源，也是外交杠杆。",
      "第三道关口是震区重建与人口结构。2023 年地震的重建成本可能超过 1,000 亿美元，而土耳其的年轻人口正在放缓增长、城市房租持续上涨。叙利亚局势若继续变化，难民回流的速度也会影响社会情绪。土耳其会继续在俄罗斯、欧洲、中东与美国之间做平衡术——它的地理位置是诅咒，也是它唯一无法被替代的资产。",
    ].join("\n\n"),
  },
});

const KH_BRIEFING: CountryBriefing = CountryBriefingSchema.parse({
  id: "archive-kh",
  countryName: "柬埔寨",
  countryCode: "KH",
  timezone: "Asia/Phnom_Penh",
  currencyCode: "KHR",
  exchangeRateToCNY: META.KH!.rate,
  practicalInfo: META.KH!.practicalInfo,
  customsAndTaboos: META.KH!.taboos,
  signatureFoods: META.KH!.foods,
  updatedAt: "2026-10-20T02:00:00.000Z",
  nameEn: META.KH!.nameEn,
  capital: META.KH!.capital,
  summary: META.KH!.summary,
  accent: META.KH!.accent,
  languages: META.KH!.languages,
  bestSeason: META.KH!.bestSeason,
  flightFromShanghai: META.KH!.flightFromShanghai,
  stats: META.KH!.stats,
  deepDive: {
    currentStatus: [
      "柬埔寨表面上是一个君主立宪制国家，实际上由柬埔寨人民党（CPP）长期一党主导。2023 年，执政近四十年的洪森把首相位子交给长子洪马内，完成了一次精心编排的权力交接：国王、军队、警察与地方官僚体系都在这场交接中被重新确认。反对党救国党早在 2017 年就被解散，独立媒体与工会的空间持续收窄。选举仍然举行，但竞争性被大幅压缩。",
      "经济上，柬埔寨是一个高度美元化的开放经济体。成衣、鞋类与旅行用品出口每年带来约 120 亿美元，是最大的外汇来源；旅游业、建筑业与农业紧随其后。西哈努克港的经济特区、金边的公寓塔吊和中国人经营的赌场，构成了过去十年最醒目的增长景观。但增长的质量并不均衡：土地特许经营把大量农村人口挤出耕地，微额贷款让家庭债务层层叠加，服装工人的最低工资虽然逐年上调，仍难以覆盖城市生活成本。",
      "社会结构非常年轻，中位年龄只有二十六七岁。这意味着大量年轻人同时进入劳动力市场，而正规部门能提供的岗位有限，许多人前往泰国、韩国、日本打工，侨汇成为乡村家庭的重要现金流。与此同时，红色高棉的记忆仍在代际之间传递：几乎每个家庭都有失踪或死于饥饿的亲人，但学校里对那段历史的讲述并不完整。柬埔寨的当下，是一个在高速增长与历史创伤之间寻找平衡的年轻国家。",
    ].join("\n\n"),
    historicalEvolution: [
      "要理解柬埔寨，必须先看吴哥。9 到 15 世纪，高棉帝国以吴哥为中心，控制了今天柬埔寨、泰国东部、老挝南部与越南南部的广大区域。它用庞大的水利系统支撑稻作农业，用印度教与佛教建造了吴哥窟、巴戎寺这样的国家工程。吴哥的衰落没有单一原因：气候变化导致的水利失灵、泰族阿瑜陀耶的崛起、贸易路线转移，以及宫廷内部的反复政变，共同把一个超级工程拖垮。",
      "1863 年，柬埔寨国王在泰国与越南的双重压力下接受法国保护，成为法属印度支那的一部分。法国人带来了橡胶园、公路、殖民行政与一套新的教育体系，也把柬埔寨的经济结构锁定为原料出口。1941 年西哈努克登基，1953 年通过外交与军事压力赢得独立。他试图在冷战里保持中立，但越南战争的扩大让柬埔寨东部成为北越的补给通道，美国从 1969 年开始大规模轰炸，把乡村社会炸出一个巨大的政治真空。",
      "1970 年朗诺政变推翻西哈努克，1975 年红色高棉进入金边。接下来三年多，波尔布特政权试图把柬埔寨改造成一个无阶级的农业乌托邦：城市被清空，货币被废除，知识分子、僧侣、教师与前政府人员被系统性处决。约 170 万到 200 万人死于饥饿、疾病与屠杀，占全国人口的四分之一。1979 年越南入侵推翻红色高棉，但柬埔寨随后陷入长达十年的内战与国际孤立。",
      "1991 年《巴黎和平协定》签署，1993 年联合国驻柬临时权力机构（UNTAC）组织了选举，君主制在形式上恢复。但和平并没有带来真正的权力分享：1997 年洪森发动武力冲突清除拉那烈派系，随后 CPP 长期执政。2010 年代，反对党一度在 2013 年大选中逼近半数席位，2017 年救国党被解散，2023 年洪马内接任。柬埔寨的现代史，是一部「外部干预—内部强人—脆弱制度」反复循环的历史。",
    ].join("\n\n"),
    futureOutlook: [
      "柬埔寨最近的一个确定性，是即将从「最不发达国家」毕业。这会带来关税优惠的重新谈判，尤其是欧盟「除武器外全部商品」计划（EBA）的审查。成衣业仍然吸纳大量女性劳动力，但自动化与订单波动正在压缩利润；若不能向设计、面料与品牌端升级，柬埔寨会一直停留在价值链的最低端。",
      "基础设施是另一条主线。金边到西哈努克港的高速公路已经通车，由中国企业承建；备受争议的德崇扶南运河若按计划推进，将改变湄公河下游的航运与水资源分配，也会让越南与美国更加警惕。中国投资、债务与政治影响力，是柬埔寨未来十年无法回避的结构性变量。西哈努克港的赌场与电信诈骗园区，则在 2020 年代成为国际舆论的负面标签，迫使金边在执法与旅游形象之间做取舍。",
      "社会层面，土地、教育与气候是三个慢变量。土地纠纷与森林流失仍在继续，湄公河的渔业与洞里萨湖的洪泛系统受到上游水坝与气候变化的双重挤压。年轻人口的就业期待与有限的正规岗位之间，存在一个可能被政治化的缺口。柬埔寨的未来不会由某一座新机场或某一条运河单独决定，而取决于它能否把增长收益转化为教育、法治与更公平的土地制度。",
    ].join("\n\n"),
  },
});

const KE_BRIEFING: CountryBriefing = CountryBriefingSchema.parse({
  id: "archive-ke",
  countryName: "肯尼亚",
  countryCode: "KE",
  timezone: "Africa/Nairobi",
  currencyCode: "KES",
  exchangeRateToCNY: META.KE!.rate,
  practicalInfo: META.KE!.practicalInfo,
  customsAndTaboos: META.KE!.taboos,
  signatureFoods: META.KE!.foods,
  updatedAt: "2026-10-20T02:00:00.000Z",
  nameEn: META.KE!.nameEn,
  capital: META.KE!.capital,
  summary: META.KE!.summary,
  accent: META.KE!.accent,
  languages: META.KE!.languages,
  bestSeason: META.KE!.bestSeason,
  flightFromShanghai: META.KE!.flightFromShanghai,
  stats: META.KE!.stats,
  deepDive: {
    currentStatus: [
      "肯尼亚是东非的经济与物流枢纽：内罗毕聚集了区域银行、科技公司与联合国机构，蒙巴萨港服务着乌干达、卢旺达、南苏丹等内陆邻国。2022 年威廉·鲁托以「底层经济」（bottom-up economy）为口号当选总统，承诺把资源从精英网络转向小商贩、农机手与青年。但执政后的现实很快被债务、税收与生活成本占据：2024 年财政法案引发全国性抗议，议会一度被冲击，政府被迫撤回加税方案。",
      "经济结构上，农业仍然是最大的就业部门：茶叶、咖啡、鲜花、蔬菜出口到欧洲与中东，其中鲜花产业让肯尼亚成为全球重要的切花供应国。旅游业以马赛马拉、安博塞利与印度洋海岸为核心，每年带来约 20 亿美元收入。ICT 是过去十五年的亮点，M-Pesa 让移动支付渗透到乡村小摊，内罗毕的「硅谷草原」聚集了一批金融科技与物流创业公司。地热与风电让肯尼亚的电力结构在非洲相对清洁。",
      "但肯尼亚的宏观脆弱性也很明显：公共债务约占 GDP 的七成，税收占 GDP 比重偏低，青年失业与非正规就业并存。内罗毕的基贝拉与高档购物中心只隔一条路，土地所有权高度集中，族群政治仍然在选举中扮演动员工具。2010 年宪法建立的郡级分权（devolution）把资源下放到 47 个郡，改善了偏远地区的医疗与道路，也制造了新的地方寡头。肯尼亚的真实生活，是在一个高增长的叙事与一个高负债的账本之间来回拉扯。",
    ].join("\n\n"),
    historicalEvolution: [
      "肯尼亚的历史从印度洋开始。斯瓦希里海岸的蒙巴萨、马林迪与拉穆，早在公元第一个千年就与阿拉伯、波斯、印度和中国进行贸易，斯瓦希里语与伊斯兰文化在港口城市扎根。19 世纪末，英国为了控制尼罗河源头与东非贸易，修建了从蒙巴萨到维多利亚湖的铁路（1895–1901）。铁路不仅运走了咖啡与象牙，也把英国定居者带进了气候宜人的「白人高地」，土地掠夺由此开始。",
      "1920 年代，肯尼亚成为英国直辖殖民地，定居者占据了最肥沃的高地，非洲人被限制在保留地，并被要求缴纳人头税以迫使劳动力进入农场。1952 年茅茅起义（Mau Mau）爆发，基库尤人用游击战反抗殖民土地制度。英国宣布紧急状态，把约 150 万人关进集中营，镇压持续到 1960 年。茅茅运动没有赢得军事胜利，但它迫使伦敦加速去殖民化。",
      "1963 年肯尼亚独立，乔莫·肯雅塔成为首任总统。独立后的土地再分配并没有打破不平等，只是把大农场从白人手里转给了非洲政治精英。1978 年丹尼尔·阿拉普·莫伊接任，把国家带入一党制与裙带资本主义，经济在 1980 年代后期开始停滞。1991 年在国际压力下恢复多党制，2002 年反对党联合推举齐贝吉赢得大选，被视为一次真正的权力更替。",
      "2007 年大选争议引发全国性族群暴力，约 1,100 人死亡、60 万人流离失所。这场危机催生了 2010 年新宪法：设立 47 个郡、强化最高法院、引入权利法案。2013 年肯雅塔与鲁托以「 Jubilee」联盟当选，2018 年两人握手和解，2022 年鲁托反过来击败肯雅塔支持的候选人。肯尼亚的民主制度比多数邻国更稳固，但每一次选举仍然沿着族群与土地的断层线震动。",
    ].join("\n\n"),
    futureOutlook: [
      "肯尼亚未来五年的首要问题是财政。债务偿还挤压了发展支出，政府必须在扩大税基、削减补贴与吸引私人投资之间找平衡。2023 年发行的欧洲债券暂时缓解了流动性压力，但评级与汇率仍然敏感。若全球利率下行、旅游与侨汇保持韧性，肯尼亚有机会把财政拉回可持续区间；若农业遭遇干旱或大宗商品价格波动，压力会迅速传导到先令与食品价格。",
      "能源与互联互通是长期筹码。地热、图尔卡纳湖风电与太阳能让肯尼亚具备区域电力出口的潜力；标准轨铁路、蒙巴萨港与拉穆港则争夺东非物流腹地。非洲大陆自由贸易区（AfCFTA）若真正落地，肯尼亚的金融、物流与数字服务可能受益。图尔卡纳地区的石油储量规模有限，但象征意义不小——它让肯尼亚进入产油国名单。",
      "社会层面的挑战更棘手。青年人口每年大量进入劳动力市场，而正规岗位增长缓慢；气候变化的干旱与洪水交替打击牧业与农业；索马里青年党的安全威胁仍然存在；土地与保护区的冲突，在马赛马拉等地区尤为尖锐。肯尼亚的潜力不在于它有多少矿产，而在于它能否把教育、金融与治理能力转化为一种可持续的城市化模式。这需要的不只是增长，而是分配。",
    ].join("\n\n"),
  },
});

const LA_BRIEFING: CountryBriefing = CountryBriefingSchema.parse({
  id: "archive-la",
  countryName: "老挝",
  countryCode: "LA",
  timezone: "Asia/Vientiane",
  currencyCode: "LAK",
  exchangeRateToCNY: META.LA!.rate,
  practicalInfo: META.LA!.practicalInfo,
  customsAndTaboos: META.LA!.taboos,
  signatureFoods: META.LA!.foods,
  updatedAt: "2026-10-20T02:00:00.000Z",
  nameEn: META.LA!.nameEn,
  capital: META.LA!.capital,
  summary: META.LA!.summary,
  accent: META.LA!.accent,
  languages: META.LA!.languages,
  bestSeason: META.LA!.bestSeason,
  flightFromShanghai: META.LA!.flightFromShanghai,
  stats: META.LA!.stats,
  deepDive: {
    currentStatus: [
      "老挝是一个把「陆锁」改写成「陆联」的内陆国家，但改写速度远没有宣传得快。政治上，老挝人民革命党是唯一执政党，2021 年通伦·西苏里接任总书记与国家主席，2022 年宋赛·西潘敦出任总理。决策高度集中，媒体与社团空间有限，但党内技术官僚在推动一种谨慎的开放。理解老挝的关键，是把它看成一个由党、军队与大型项目共同治理的国家，而不是一个普通的东南亚民主国家。",
      "经济上，老挝靠三样东西换取外汇：向泰国和越南卖水电、铜金矿与农产品出口，以及旅游业。2021 年中老铁路通车后，万象到磨丁的货运时间大幅缩短，中国资本、商品与游客沿着铁路涌入。但这条铁路也把老挝的债务结构暴露出来：对华债务约占 GDP 的四成，基普持续贬值，2022 年以来通胀一度超过 40%，燃油与药品短缺成为日常。世界银行与国际货币基金组织多次提示外汇储备与外债偿付风险。",
      "社会切面是分裂的。琅勃拉邦的清晨布施、万荣的网红秋千与万象的凯旋门并存，而北部山区的村庄仍在处理越战遗留的未爆弹。约七成人口依赖农业，年轻人则大量前往泰国打工，侨汇支撑着许多家庭。土地特许经营把村庄的林地变成橡胶园与香蕉园，收益却未必留在本地。老挝的日常，是在一个缓慢的国家机器与一个快速变化的地缘经济之间找缝隙。",
    ].join("\n\n"),
    historicalEvolution: [
      "老挝的历史是一部被邻国反复挤压的历史。14 世纪法昂建立澜沧王国，以佛教与稻作为基础，一度控制今天老挝与泰国东北部的大片区域。18 世纪澜沧分裂为琅勃拉邦、万象与占巴塞三个王国，随后被暹罗、越南与法国轮番控制。1893 年法国把老挝纳入法属印度支那，殖民政府保留王室、扶植越南籍官僚，经济则被锁定为木材、锡矿与稻米出口。",
      "1945 年日本投降后，老挝短暂独立，1953 年正式脱离法国。冷战把老挝变成越南战争的侧翼：美国从 1964 年到 1973 年向老挝投下超过 200 万吨炸弹，使老挝成为历史上人均被轰炸最严重的国家。这段历史没有随着战争结束而结束——至今仍有大量未爆弹埋在农田与学校下面，每年造成平民伤亡。",
      "1975 年巴特寮在越南支持下夺取政权，建立人民民主共和国，随后推行农业集体化，经济一度濒临崩溃。1986 年党引入「新经济机制」，放开市场、吸引外资，1997 年加入东盟。2016 年老挝首次担任东盟轮值主席国，试图把自己定位为「东南亚的蓄电池」。但「蓄电池」的代价是大量外债与对单一债权国的依赖，这也是今天老挝经济困境的历史根源。",
    ].join("\n\n"),
    futureOutlook: [
      "未来五年，老挝最大的约束是债务。中老铁路、水库大坝与机场等大型项目的贷款进入偿还期，而外汇储备薄弱、基普贬值与通胀让偿债更加困难。政府正在推动「变陆锁为陆联」的物流走廊，希望把中老铁路延伸为连接泰国、越南与中国的枢纽，但过境贸易的收益能否留在本地，取决于口岸、仓储与海关效率，而不是铁路本身。",
      "水电仍是王牌，也仍是争议。湄公河干流大坝影响渔业与下游泥沙，琅勃拉邦大坝尤其受到邻国与国际组织质疑。旅游是更轻的筹码，琅勃拉邦、万荣与四千美岛有能力承接中老铁路带来的客流，但基础设施、服务标准与签证便利度仍待补课。",
      "社会层面，年轻人外流、未爆弹清除、土地特许经营与气候灾害，是四个不会自动消失的慢变量。老挝不会成为下一个越南，但它可能成为一个被铁路重新定价的内陆节点。它真正的考验，是如何在依赖中国的同时保留一点议价空间——这对一个人口不到 800 万的国家来说，几乎是一道没有标准答案的题。",
    ].join("\n\n"),
  },
});

const PE_BRIEFING: CountryBriefing = CountryBriefingSchema.parse({
  id: "archive-pe",
  countryName: "秘鲁",
  countryCode: "PE",
  timezone: "America/Lima",
  currencyCode: "PEN",
  exchangeRateToCNY: META.PE!.rate,
  practicalInfo: META.PE!.practicalInfo,
  customsAndTaboos: META.PE!.taboos,
  signatureFoods: META.PE!.foods,
  updatedAt: "2026-10-20T02:00:00.000Z",
  nameEn: META.PE!.nameEn,
  capital: META.PE!.capital,
  summary: META.PE!.summary,
  accent: META.PE!.accent,
  languages: META.PE!.languages,
  bestSeason: META.PE!.bestSeason,
  flightFromShanghai: META.PE!.flightFromShanghai,
  stats: META.PE!.stats,
  deepDive: {
    currentStatus: [
      "秘鲁是一个被矿业撑起、也被政治反复撕扯的国家。2022 年 12 月，时任总统卡斯蒂略试图解散国会，随后被弹劾逮捕，副总统博卢阿特接任，引发南部大规模抗议与伤亡。此后国会与总统的支持率长期在个位数徘徊，2026 年大选前的政治重组充满不确定性。政党碎片化让任何改革都难以形成稳定多数，而腐败丑闻几乎贯穿每一届政府。",
      "经济上，秘鲁是全球重要的铜、金、银与锌出口国，矿业占出口的一半以上；农业出口（牛油果、蓝莓、葡萄、芦笋）在过去二十年快速增长，渔业与旅游也是重要支柱。但秘鲁的经济结构高度二元：利马的金融区与沿海农业带连接全球市场，安第斯山区的许多社区仍依赖自给农业与非正规就业。约七成劳动力在非正规部门工作，贫富差距与地区差距长期存在。",
      "社会冲突往往围绕采矿用水、土地与环境污染展开。2022 年拉斯邦巴斯铜矿的停摆、南部抗议中的伤亡，都说明「资源丰富」并不自动等于「社会安稳」。这些冲突既是经济问题，也是国家能力的试金石：一个连基本公共品都无法覆盖山区社区的国家，很难说服当地人相信下一座矿会带来更好的生活。",
    ].join("\n\n"),
    historicalEvolution: [
      "秘鲁的历史从安第斯开始。卡拉尔、查文、莫切、蒂亚瓦纳科与印加，在这片土地上叠出了世界上最密集的古代文明层。1532 年皮萨罗在卡哈马卡俘获印加皇帝阿塔瓦尔帕，西班牙殖民者用疾病、马匹与内部分裂摧毁了印加帝国。殖民经济以波托西银矿为核心，利马成为南美西岸的行政与宗教中心。",
      "1821 年圣马丁宣布独立，但真正的独立战争直到 1824 年阿亚库乔战役才结束。19 世纪中期，鸟粪出口让秘鲁短暂富裕，也埋下了财政依赖与债务的种子；1879–1883 年的太平洋战争，秘鲁败给智利，失去硝石产区与南部领土。这段「资源—债务—战争」的循环，后来在铜与石油时代反复出现。",
      "20 世纪，寡头政治、军政府、阿普拉党与游击运动交替登场。1980 年代「光辉道路」的暴力与 1990 年代藤森的铁腕，让约七万人丧生。2000 年藤森倒台后，秘鲁靠大宗商品超级周期实现增长，贫困率大幅下降，但政治腐败与制度脆弱从未真正解决。2016 年之后的总统更替频率，几乎是这段未完成转型的直接症状。",
    ].join("\n\n"),
    futureOutlook: [
      "秘鲁的未来首先押在铜上。全球能源转型需要更多铜，而秘鲁拥有世界第二大铜储量，若能把新项目从社区冲突与许可拖延中解放出来，矿业可以继续为财政与外汇提供支撑。但「资源诅咒」的教训也很清楚：若收益不能转化为教育、医疗与基础设施，采矿只会制造更多冲突。",
      "农业出口是第二条腿。蓝莓与牛油果让秘鲁成为全球果蔬供应链的重要一环，但水资源短缺与气候变化正在挤压沿海农业，尤其是伊卡与拉利伯塔德的地下水位。第三条腿是旅游，马丘比丘与库斯科具备世界级吸引力，但过度集中与季节性波动让收益分配极不均衡。",
      "政治改革是最短的一块板。政党碎片化、国会与总统的互相弹劾、地方腐败，让任何长期政策都难以延续。社会层面，非正规就业、教育与医疗的不平等、原住民社区的承认，是必须面对的结构问题。秘鲁不会缺资源，它缺的是把资源变成公共品的政治能力；而这恰恰是单靠一场选举无法解决的。",
    ].join("\n\n"),
  },
});

const ARCHIVE_SEED: CountryBriefing[] = [
  fromProfile("JP"),
  TR_BRIEFING,
  KH_BRIEFING,
  KE_BRIEFING,
  LA_BRIEFING,
  PE_BRIEFING,
  fromProfile("IS"),
  fromProfile("FR"),
  fromProfile("IT"),
  fromProfile("MA"),
];

/**
 * Normalise every archived dossier:
 * - swap the old SVG / Unsplash cover for a real Wikimedia Commons photo
 * - project the legacy `stats` into the new `heroStats` shape
 */
export const archiveBriefings: CountryBriefing[] = ARCHIVE_SEED.map(
  (briefing) => {
    const curated = curatedCountryImage(briefing.countryCode);
    const extra = briefingExtraFor(briefing.countryCode);
    const heroStats =
      briefing.heroStats ??
      (briefing.stats?.length === 4
        ? briefing.stats.map((stat) => ({
            label: stat.label,
            value: stat.value,
            detail: stat.note ?? "",
          }))
        : undefined);
    return CountryBriefingSchema.parse({
      ...briefing,
      image: curated ?? briefing.image,
      imageCredit: curated ? "Wikimedia Commons" : briefing.imageCredit,
      heroStats,
      religion: briefing.religion ?? extra?.religion,
      geography: briefing.geography ?? extra?.geography,
      iconicHighlights: (
        briefing.iconicHighlights ?? extra?.iconicHighlights
      )
        ?.map((highlight) => ({
          ...highlight,
          coordinates: highlight.coordinates ?? HIGHLIGHT_COORDS[highlight.name],
        }))
        // The gallery renders a single row of four cards.
        .slice(0, 4),
      deepDive: {
        ...briefing.deepDive,
        geographyAndEndowment:
          briefing.deepDive.geographyAndEndowment ??
          extra?.geographyAndEndowment,
      },
    });
  },
);

const ART_BY_CODE: Record<string, string> = {
  JP: "/art/kyoto-cover.svg",
  FR: "/art/paris-cover.svg",
  IS: "/art/iceland-cover.svg",
  IT: "/art/kyoto-alt.svg",
  MA: "/art/globe-cover.svg",
  TR: "/art/turkey-cover.svg",
  KH: "/art/cambodia-cover.svg",
  KE: "/art/kenya-cover.svg",
  LA: "/art/laos-cover.svg",
  PE: "/art/peru-cover.svg",
};

export function briefingCover(code: string, accent = "#8a6b4f") {
  const known = ART_BY_CODE[code.toUpperCase()];
  if (known) return known;
  // Unknown country: a generated topographic silhouette beats a generic
  // globe when the remote Wikimedia photo fails mid-flight.
  const safeAccent = /^#[0-9a-fA-F]{6}$/.test(accent) ? accent : "#8a6b4f";
  const label = code.toUpperCase().slice(0, 2) || "XX";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#151a18"/>
      <stop offset=".55" stop-color="${safeAccent}"/>
      <stop offset="1" stop-color="#0f1210"/>
    </linearGradient>
    <radialGradient id="sun" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="#f6d8a6" stop-opacity=".8"/>
      <stop offset="1" stop-color="#f6d8a6" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1600" height="1000" fill="url(#g)"/>
  <circle cx="1180" cy="430" r="260" fill="url(#sun)" opacity=".35"/>
  <g fill="none" stroke="#f7ead8" stroke-opacity=".16" stroke-width="2">
    <path d="M-40 810 Q180 620 380 760 T780 700 T1180 790 T1660 690"/>
    <path d="M-40 740 Q200 560 420 690 T820 630 T1220 720 T1660 620"/>
    <path d="M-40 670 Q220 500 460 620 T860 560 T1260 650 T1660 550"/>
    <path d="M-40 900 Q240 720 520 840 T960 790 T1400 880 T1660 800"/>
    <path d="M-40 960 Q280 800 600 900 T1060 860 T1500 940 T1660 880"/>
  </g>
  <path d="M0 720 L180 560 L340 650 L520 500 L700 660 L900 560 L1100 700 L1320 580 L1600 720 L1600 1000 L0 1000Z" fill="#0e1210" opacity=".68"/>
  <g font-family="Georgia, 'Songti SC', serif" fill="#f7ead8">
    <text x="90" y="190" font-size="26" letter-spacing="14" opacity=".55">TERRAIN STUDY</text>
    <text x="90" y="300" font-size="120" letter-spacing="10" opacity=".9">${label}</text>
    <text x="92" y="350" font-size="18" letter-spacing="6" opacity=".5">OFFLINE ART · WIKIMEDIA PHOTO UNAVAILABLE</text>
  </g>
  <rect x="70" y="140" width="2" height="170" fill="#f7ead8" opacity=".35"/>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function flagEmoji(code: string) {
  const upper = code.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(upper)) return "🌍";
  const base = 0x1f1e6;
  return String.fromCodePoint(
    base + (upper.charCodeAt(0) - 65),
    base + (upper.charCodeAt(1) - 65),
  );
}

const CURRENCY_SYMBOLS: Record<string, string> = {
  CNY: "¥",
  JPY: "¥",
  EUR: "€",
  USD: "$",
  GBP: "£",
  ISK: "kr",
  MAD: "DH",
  TRY: "₺",
  KHR: "៛",
  KES: "KSh",
  THB: "฿",
  KRW: "₩",
};

export function currencySymbol(code: string) {
  return CURRENCY_SYMBOLS[code.toUpperCase()] ?? code.toUpperCase();
}

export function currencyDigits(code: string) {
  const upper = code.toUpperCase();
  if (["JPY", "ISK", "KHR", "KRW", "VND", "IDR", "CLP"].includes(upper)) {
    return 0;
  }
  return 2;
}

export function normalise(value: string) {
  return value
    .toLowerCase()
    .replace(/[\s·・,，.。'’"“”\-_/\\()（）]/g, "")
    .trim();
}

export function normaliseCountryKey(value: string) {
  return normalise(value);
}

/**
 * Match a free-form query against the archive. Accepts Chinese names,
 * English names, two-letter codes and common city aliases.
 */
export function findArchiveBriefing(query: string): CountryBriefing | null {
  const needle = normalise(query);
  if (!needle) return null;
  const exact = archiveBriefings.find(
    (item) =>
      normalise(item.countryCode) === needle ||
      normalise(item.countryName) === needle ||
      normalise(item.nameEn ?? "") === needle,
  );
  if (exact) return exact;
  for (const [code, meta] of Object.entries(META)) {
    if (needle === code.toLowerCase()) {
      return archiveBriefings.find((item) => item.countryCode === code) ?? null;
    }
    if (
      meta.aliases.some((alias) => {
        const candidate = normalise(alias);
        if (candidate === needle) return true;
        const cjk = /[\u4e00-\u9fff]/.test(candidate);
        // Short Latin aliases ("is", "it") would otherwise match inside
        // words like "istanbul", so only allow containment for longer ones.
        if (cjk) {
          return needle.includes(candidate) || candidate.includes(needle);
        }
        return (
          candidate.length >= 4 &&
          (needle.includes(candidate) || candidate.includes(needle))
        );
      })
    ) {
      return archiveBriefings.find((item) => item.countryCode === code) ?? null;
    }
  }
  return null;
}

export function isArchiveBriefing(briefing: CountryBriefing) {
  return briefing.id.startsWith("archive-");
}
