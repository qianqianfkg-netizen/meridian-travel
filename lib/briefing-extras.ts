import type {
  GeographyProfile,
  IconicHighlight,
} from "@/types/schema";

/**
 * Editorial extras for the ten built-in dossiers: religion, a geography-first
 * opening chapter, structured geography data for the frontiers card, and the
 * iconic-highlight gallery.
 *
 * All photographs are real Wikimedia Commons assets. Highlights without
 * coordinates fall back to the country capital when seeded into Studio.
 */
export type BriefingExtra = {
  religion: string;
  geographyAndEndowment: string;
  geography: GeographyProfile;
  iconicHighlights: IconicHighlight[];
};

export const BRIEFING_EXTRAS: Record<string, BriefingExtra> = {
  JP: {
    religion: "神道教 70% · 佛教 67%",
    geographyAndEndowment:
      "日本位于亚欧大陆东缘、太平洋西岸，是一条从东北向西南弯曲的岛弧。国土约 37.8 万平方公里，大致相当于云南省；人口约 1.24 亿，七成以上集中在太平洋沿岸的狭长平原。北海道、本州、四国、九州四岛构成骨架，本州中部的飞驒、赤石、木曾山脉被称为「日本阿尔卑斯」，把日本海侧与太平洋侧切成两种气候。东临太平洋，西隔日本海与朝鲜半岛、俄罗斯远东相望，南接东海与菲律宾海，北望鄂霍次克海。没有陆上邻国，却拥有漫长的海岸线与天然良港，这既让日本在明治维新后迅速成为海洋贸易国家，也让它必须把粮食、能源与安全押在海上通道。",
    geography: {
      bounds: { north: 45.6, south: 24.0, west: 122.0, east: 146.0 },
      capital: { name: "东京", lat: 35.6762, lng: 139.6503 },
      neighbors: {
        north: "俄罗斯 · 鄂霍次克海",
        south: "菲律宾海",
        east: "太平洋",
        west: "朝鲜半岛 · 东海",
      },
      areaKm2: 377975,
      areaComparison: "约等于云南省",
      population: "1.24 亿",
      region: "东亚 · 西北太平洋岛弧",
      terrainSummary: "四岛弧链与「日本阿尔卑斯」纵贯的火山岛国",
      highestPoint: { name: "富士山", elevationM: 3776 },
      lowestPoint: { name: "太平洋", elevationM: 0 },
      coreRivers: ["信浓川", "利根川"],
      coreRanges: ["日本阿尔卑斯", "富士山"],
      climateZones: ["温带季风", "亚寒带（北海道）", "亚热带（冲绳）"],
      features: [
        { label: "富士山", kind: "mountain", x: 47, y: 54 },
        { label: "日本阿尔卑斯", kind: "mountain", x: 54, y: 46 },
        { label: "关东平原", kind: "plain", x: 62, y: 54 },
        { label: "濑户内海", kind: "sea", x: 38, y: 62 },
        { label: "日本海", kind: "sea", x: 25, y: 44 },
      ],
    },
    iconicHighlights: [
      {
        name: "富士山",
        city: "静冈 · 山梨",
        oneLiner: "一顶终年不化的雪冠，把火山、湖泊与樱花收进同一张明信片。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/36/Lake_Kawaguchiko_Sakura_Mount_Fuji_4.JPG/1920px-Lake_Kawaguchiko_Sakura_Mount_Fuji_4.JPG",
      },
      {
        name: "清水寺",
        city: "京都",
        oneLiner: "悬在崖上的木舞台，春天被樱花淹没，秋天被红叶点燃。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/83/Kiyomizu-dera%2C_Kyoto%2C_November_2016_-01.jpg/1920px-Kiyomizu-dera%2C_Kyoto%2C_November_2016_-01.jpg",
      },
      {
        name: "伏见稻荷大社",
        city: "京都",
        oneLiner: "上千座朱红鸟居沿着稻荷山脊排成一条通往神域的隧道。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/16/KyotoFushimiInariLarge.jpg/1920px-KyotoFushimiInariLarge.jpg",
      },
      {
        name: "涩谷十字路口",
        city: "东京",
        oneLiner: "一次绿灯吞下三千人，霓虹与秩序在东京最吵的十字路口同时成立。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c5/Tokyo_Shibuya_Scramble_Crossing_2018-10-09.jpg/1920px-Tokyo_Shibuya_Scramble_Crossing_2018-10-09.jpg",
      },
      {
        name: "东大寺",
        city: "奈良",
        oneLiner: "木结构大殿里坐着一尊巨大的卢舍那佛，鹿群在门外等仙贝。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/61/T%C5%8Ddai-ji_Mar_2025_03.jpg/1920px-T%C5%8Ddai-ji_Mar_2025_03.jpg",
      },
    ],
  },
  TR: {
    religion: "伊斯兰教 99%（逊尼派为主）",
    geographyAndEndowment:
      "土耳其横跨欧亚，像一座桥把巴尔干、安纳托利亚高原、高加索与中东缝在一起。国土约 78.4 万平方公里，约等于青海加甘肃；人口约 8,500 万。北临黑海，南濒地中海并接叙利亚、伊拉克，西接爱琴海与希腊、保加利亚，东邻格鲁吉亚、亚美尼亚、阿塞拜疆与伊朗。安纳托利亚高原占国土大头，北侧本都山脉、南侧托罗斯山脉夹出干燥的内陆盆地，沿海则是狭长的湿润平原。博斯普鲁斯与达达尼尔两条海峡把黑海与地中海连起来，使伊斯坦布尔成为世界上少有的「一城守两海」之地。地理给了土耳其枢纽地位，也给了它永远被大国盯上的焦虑。",
    geography: {
      bounds: { north: 42.1, south: 35.8, west: 25.6, east: 44.8 },
      capital: { name: "安卡拉", lat: 39.9334, lng: 32.8597 },
      neighbors: {
        north: "黑海 · 俄罗斯",
        south: "叙利亚 · 地中海",
        east: "格鲁吉亚 · 伊朗",
        west: "爱琴海 · 希腊",
      },
      areaKm2: 783562,
      areaComparison: "约等于青海 + 甘肃",
      population: "约 8,530 万",
      region: "安纳托利亚 · 欧亚交界",
      terrainSummary: "高原为主体、被托罗斯与庞廷山脉环抱的半岛",
      highestPoint: { name: "亚拉拉特山", elevationM: 5137 },
      lowestPoint: { name: "地中海", elevationM: 0 },
      coreRivers: ["幼发拉底河", "底格里斯河", "克孜勒河"],
      coreRanges: ["托罗斯山脉", "庞廷山脉"],
      climateZones: ["地中海气候", "大陆性高原气候", "黑海沿岸湿润气候"],
      features: [
        { label: "安纳托利亚高原", kind: "plateau", x: 52, y: 55 },
        { label: "托罗斯山脉", kind: "mountain", x: 55, y: 76 },
        { label: "本都山脉", kind: "mountain", x: 58, y: 28 },
        { label: "博斯普鲁斯海峡", kind: "sea", x: 20, y: 42 },
        { label: "幼发拉底河", kind: "river", x: 78, y: 58 },
        { label: "卡帕多奇亚", kind: "mountain", x: 48, y: 52 },
      ],
    },
    iconicHighlights: [
      {
        name: "圣索菲亚大教堂",
        city: "伊斯坦布尔",
        oneLiner: "一座建筑先后做过教堂、清真寺与博物馆，穹顶下叠着拜占庭与奥斯曼。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/22/Hagia_Sophia_Mars_2013.jpg/1920px-Hagia_Sophia_Mars_2013.jpg",
      },
      {
        name: "卡帕多奇亚",
        city: "格雷梅",
        oneLiner: "热气球在仙人烟囱之间升起，整个天空像一张缓慢展开的波斯地毯。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/41/Balloon_Flight_In_Cappadocia_%28163971081%29.jpeg/1920px-Balloon_Flight_In_Cappadocia_%28163971081%29.jpeg",
      },
      {
        name: "棉花堡",
        city: "代尼兹利",
        oneLiner: "富含碳酸钙的温泉水把山坡刷成一层层白色梯田，像凝固的云。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9f/Pamukkale_01.jpg/1920px-Pamukkale_01.jpg",
      },
      {
        name: "以弗所古城",
        city: "塞尔丘克",
        oneLiner: "大理石街道尽头立着塞尔苏斯图书馆，罗马的体面在海风里保存了两千年。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c3/Ephesus_-_Celsus_Library.jpg/1920px-Ephesus_-_Celsus_Library.jpg",
      },
      {
        name: "加拉塔",
        city: "伊斯坦布尔",
        oneLiner: "从热那亚人留下的石塔往下看，金角湾的渡轮把欧亚两岸缝在一起。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/21/20101106_Galata_Tower_Istanbul_Turkey_Panorama.jpg/1920px-20101106_Galata_Tower_Istanbul_Turkey_Panorama.jpg",
      },
    ],
  },
  KH: {
    religion: "上座部佛教 97%",
    geographyAndEndowment:
      "柬埔寨位于中南半岛南部，国土约 18.1 万平方公里，约等于广东省；人口约 1,700 万。西接泰国，北邻老挝，东接越南，南临泰国湾。湄公河从北向南贯穿全境，洞里萨湖像一块巨大的季节调节器，雨季扩张、旱季收缩，养活了东南亚最古老的稻作文明之一。西部豆蔻山脉与北部扁担山脉把国土围成一个向东南开口的盆地，中央平原因此成为人口与农业的核心。唯一的海岸线与内陆腹地，让柬埔寨的贸易与安全长期依赖邻国；而湄公河的水量与上游大坝，则决定了洞里萨湖渔业与下游三角洲的命运。",
    geography: {
      bounds: { north: 14.7, south: 10.4, west: 102.3, east: 107.6 },
      capital: { name: "金边", lat: 11.5564, lng: 104.9282 },
      neighbors: {
        north: "老挝 · 泰国",
        south: "泰国湾",
        east: "越南",
        west: "泰国",
      },
      areaKm2: 181035,
      areaComparison: "约等于广东省",
      population: "约 1,720 万",
      region: "中南半岛 · 湄公河下游",
      terrainSummary: "湄公河冲积平原与洞里萨湖环绕的低地王国",
      highestPoint: { name: "奥拉尔山", elevationM: 1813 },
      lowestPoint: { name: "湄公河三角洲", elevationM: 0 },
      coreRivers: ["湄公河", "洞里萨河"],
      coreRanges: ["豆蔻山脉", "象山山脉"],
      climateZones: ["热带季风气候"],
      features: [
        { label: "湄公河", kind: "river", x: 56, y: 52 },
        { label: "洞里萨湖", kind: "lake", x: 40, y: 55 },
        { label: "豆蔻山脉", kind: "mountain", x: 20, y: 72 },
        { label: "扁担山脉", kind: "mountain", x: 55, y: 24 },
        { label: "泰国湾", kind: "sea", x: 48, y: 92 },
      ],
    },
    iconicHighlights: [
      {
        name: "吴哥窟",
        city: "暹粒",
        oneLiner: "五座莲花塔从热带雨林里升起，护城河把一座宇宙模型围成正方形。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a1/Angkor_Wat%2C_Camboya%2C_2013-08-16%2C_DD_107.JPG/1920px-Angkor_Wat%2C_Camboya%2C_2013-08-16%2C_DD_107.JPG",
      },
      {
        name: "巴戎寺",
        city: "暹粒",
        oneLiner: "四十九座石塔上刻着两百多张微笑的脸，安静地看着每个走进来的人。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4b/Faces_Of_Bayon_%2821538245%29.jpeg/1920px-Faces_Of_Bayon_%2821538245%29.jpeg",
      },
      {
        name: "塔布茏寺",
        city: "暹粒",
        oneLiner: "巨大的绞杀榕从石缝里长出，把神庙抱住，也被神庙记住。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cb/Angkor_Wat_Ta_Prohm_Temple_doorway_overgrown_with_tree_roots.jpg/1920px-Angkor_Wat_Ta_Prohm_Temple_doorway_overgrown_with_tree_roots.jpg",
      },
      {
        name: "洞里萨湖",
        city: "暹粒",
        oneLiner: "雨季湖面膨胀六倍，水上村庄随水位搬家，学校与篮球场都漂着走。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/df/The_floating_village-Tonle_Sap_lake.jpg/1920px-The_floating_village-Tonle_Sap_lake.jpg",
      },
      {
        name: "金边王宫",
        city: "金边",
        oneLiner: "金顶与黄墙在湄公河边排开，银殿的地砖是五千多块纯银。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b1/Royal_Palace%2C_Phnom_Penh_Cambodia_1.jpg/1920px-Royal_Palace%2C_Phnom_Penh_Cambodia_1.jpg",
      },
    ],
  },
  KE: {
    religion: "基督新教 48%",
    geographyAndEndowment:
      "肯尼亚位于东非高原，赤道从国土中部穿过，国土约 58 万平方公里，约等于四川加重庆；人口约 5,600 万。东临印度洋，南接坦桑尼亚，西邻乌干达与维多利亚湖，北接南苏丹、埃塞俄比亚，东北与索马里接壤。东非大裂谷从北向南纵切国土，谷底分布着一串湖泊；肯尼亚山、阿伯德尔山脉与茅山把高原抬到 1,500–2,500 米，形成相对凉爽的气候。海拔与降雨的差异，决定了咖啡、茶叶、花卉与游牧业的空间分布。印度洋海岸的蒙巴萨是东非最重要的港口之一，而北部干旱区则长期被边缘化。肯尼亚的地理由此同时写着两件事：高原上的农业繁荣，与干旱地带的脆弱。",
    geography: {
      bounds: { north: 5.0, south: -4.7, west: 33.9, east: 41.9 },
      capital: { name: "内罗毕", lat: -1.2921, lng: 36.8219 },
      neighbors: {
        north: "埃塞俄比亚 · 南苏丹",
        south: "坦桑尼亚",
        east: "索马里 · 印度洋",
        west: "乌干达 · 维多利亚湖",
      },
      areaKm2: 580367,
      areaComparison: "约等于四川 + 重庆",
      population: "约 5,600 万",
      region: "东非 · 赤道高原",
      terrainSummary: "东非大裂谷纵切、从印度洋海岸抬升至雪山的赤道高原",
      highestPoint: { name: "肯尼亚山", elevationM: 5199 },
      lowestPoint: { name: "印度洋", elevationM: 0 },
      coreRivers: ["塔纳河", "阿西河"],
      coreRanges: ["肯尼亚山", "阿伯德尔山脉"],
      climateZones: ["热带草原气候", "高原山地气候", "热带干旱气候"],
      features: [
        { label: "东非大裂谷", kind: "plateau", x: 42, y: 48 },
        { label: "肯尼亚山", kind: "mountain", x: 56, y: 44 },
        { label: "图尔卡纳湖", kind: "lake", x: 36, y: 22 },
        { label: "维多利亚湖", kind: "lake", x: 12, y: 60 },
        { label: "印度洋", kind: "sea", x: 86, y: 78 },
      ],
    },
    iconicHighlights: [
      {
        name: "马赛马拉",
        city: "纳罗克",
        oneLiner: "角马群在马拉河两岸来回迁徙，狮子与鳄鱼在同一个渡口等晚餐。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/41/Hot_Air_Balloon_Safari_in_Maasai_Mara.jpg/1920px-Hot_Air_Balloon_Safari_in_Maasai_Mara.jpg",
      },
      {
        name: "安博塞利",
        city: "卡吉阿多",
        oneLiner: "象群从干涸的湖床上走过，背景是乞力马扎罗雪顶，像一张非洲明信片。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/35/Amboseli_Park_-_Kilimanjaro_elephant.jpg/1920px-Amboseli_Park_-_Kilimanjaro_elephant.jpg",
      },
      {
        name: "纳库鲁湖",
        city: "纳库鲁",
        oneLiner: "百万只火烈鸟把湖岸染成粉色，湖面像一块会呼吸的晚霞。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a5/Large_number_of_flamingos_at_Lake_Nakuru.jpg/1920px-Large_number_of_flamingos_at_Lake_Nakuru.jpg",
      },
      {
        name: "迪亚尼海滩",
        city: "蒙巴萨",
        oneLiner: "白沙、椰林与印度洋的暖水，潜水员在珊瑚礁外等一条鲸鲨。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/39/Diani_Beach_02.jpg/1920px-Diani_Beach_02.jpg",
      },
    ],
  },
  LA: {
    religion: "上座部佛教 64%",
    geographyAndEndowment:
      "老挝是东南亚唯一的内陆国，国土约 23.7 万平方公里，约等于广西；人口约 760 万。北接中国，南邻柬埔寨，东接越南，西接泰国与缅甸。国土像一条被湄公河拉长的丝带，从北向南蜿蜒 1,700 多公里。北部山地与安南山脉把国土切成狭窄的河谷，湄公河及其支流提供了农业、渔业与运输的生命线；南部波罗芬高原以咖啡与火山土著称。没有出海口，意味着老挝的每一次对外贸易都要经过邻国港口，这让泰国、越南与中国成为它无法回避的经济伙伴。中老铁路通车后，地理第一次从诅咒变成了筹码。",
    geography: {
      bounds: { north: 22.5, south: 13.9, west: 100.1, east: 107.7 },
      capital: { name: "万象", lat: 17.9757, lng: 102.6331 },
      neighbors: {
        north: "中国 · 云南",
        south: "柬埔寨",
        east: "越南 · 安南山脉",
        west: "泰国 · 缅甸",
      },
      areaKm2: 236800,
      areaComparison: "约等于广西",
      population: "约 760 万",
      region: "中南半岛 · 湄公河上游",
      terrainSummary: "湄公河纵贯、山地高原占七成的内陆国",
      highestPoint: { name: "普比亚山", elevationM: 2819 },
      lowestPoint: { name: "湄公河", elevationM: 70 },
      coreRivers: ["湄公河", "南乌江"],
      coreRanges: ["安南山脉", "会芬高原"],
      climateZones: ["热带季风气候", "高原山地气候"],
      features: [
        { label: "湄公河", kind: "river", x: 42, y: 55 },
        { label: "安南山脉", kind: "mountain", x: 76, y: 55 },
        { label: "琅勃拉邦山地", kind: "mountain", x: 46, y: 26 },
        { label: "波罗芬高原", kind: "plateau", x: 62, y: 80 },
        { label: "湄公河平原", kind: "plain", x: 36, y: 60 },
      ],
    },
    iconicHighlights: [
      {
        name: "香通寺",
        city: "琅勃拉邦",
        oneLiner: "低垂的金色屋檐几乎碰到地面，墙上嵌着一棵用彩色玻璃拼成的生命之树。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e9/Temple_Wat_Xieng_Thong_-_Luang_Prabang_-_Laos.jpg/1920px-Temple_Wat_Xieng_Thong_-_Luang_Prabang_-_Laos.jpg",
      },
      {
        name: "光西瀑布",
        city: "琅勃拉邦",
        oneLiner: "乳白色的钙华水池一层层落下，游客在翡翠色的水潭里游泳。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/85/Kuang_Si_Falls_and_its_emerald_tiered_water_pools_in_Luang_Prabang_province_Laos.jpg/1920px-Kuang_Si_Falls_and_its_emerald_tiered_water_pools_in_Luang_Prabang_province_Laos.jpg",
      },
      {
        name: "塔銮",
        city: "万象",
        oneLiner: "鎏金佛塔在阳光下像一团火，是老挝的国家象征与朝圣中心。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5a/Pha_That_Luang_Vientiane_Laos_Wikimedia_Commons.jpg/1920px-Pha_That_Luang_Vientiane_Laos_Wikimedia_Commons.jpg",
      },
      {
        name: "万荣",
        city: "万象省",
        oneLiner: "喀斯特山峰从稻田里拔起，热气球与皮划艇在同一条河上共享清晨。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a0/Water_reflection_of_the_mountains_of_Vang_Vieng_with_crepuscular_rays.jpg/1920px-Water_reflection_of_the_mountains_of_Vang_Vieng_with_crepuscular_rays.jpg",
      },
    ],
  },
  PE: {
    religion: "天主教 76%",
    geographyAndEndowment:
      "秘鲁位于南美洲西部，国土约 128.5 万平方公里，约等于西藏加四川；人口约 3,400 万。西临太平洋，北接厄瓜多尔与哥伦比亚，东邻巴西，东南接玻利维亚，南接智利。安第斯山脉像脊梁一样纵贯全境，把国土切成三个世界：沿海沙漠、山地高原与亚马逊雨林。海岸线长达 2,400 多公里，但降水极少，利马因此成为建在沙漠边缘的首都；高原的的喀喀湖是世界上海拔最高的大型可航行湖泊之一；东部雨林则拥有全球重要的生物多样性。垂直的地理梯度让秘鲁同时拥有渔业、矿业、农业与旅游，也让不同区域之间的交通与政治整合异常困难。",
    geography: {
      bounds: { north: 0.0, south: -18.4, west: -81.3, east: -68.7 },
      capital: { name: "利马", lat: -12.0464, lng: -77.0428 },
      neighbors: {
        north: "厄瓜多尔 · 哥伦比亚",
        south: "智利",
        east: "巴西 · 玻利维亚",
        west: "太平洋",
      },
      areaKm2: 1285216,
      areaComparison: "约等于西藏 + 四川",
      population: "约 3,400 万",
      region: "南美洲西部 · 安第斯中央",
      terrainSummary: "安第斯山脉纵贯的三重垂直地理",
      highestPoint: { name: "瓦斯卡兰山", elevationM: 6768 },
      lowestPoint: { name: "太平洋", elevationM: 0 },
      coreRivers: ["亚马逊河", "马拉尼翁河", "乌卡亚利河"],
      coreRanges: ["安第斯山脉"],
      climateZones: ["沿海沙漠气候", "高原山地气候", "热带雨林气候"],
      features: [
        { label: "安第斯山脉", kind: "mountain", x: 55, y: 52 },
        { label: "亚马逊雨林", kind: "forest", x: 80, y: 55 },
        { label: "沿海沙漠", kind: "desert", x: 22, y: 55 },
        { label: "的的喀喀湖", kind: "lake", x: 67, y: 80 },
        { label: "太平洋", kind: "sea", x: 10, y: 62 },
      ],
    },
    iconicHighlights: [
      {
        name: "马丘比丘",
        city: "库斯科",
        oneLiner: "云端之上的印加失落之城，安第斯山脊与梯田的千年几何奇迹。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/42/Ruins_of_Machu_Picchu_%28Unsplash%29.jpg/1920px-Ruins_of_Machu_Picchu_%28Unsplash%29.jpg",
      },
      {
        name: "库斯科武器广场",
        city: "库斯科",
        oneLiner: "印加石墙托起巴洛克教堂，殖民城市直接长在旧帝国的地基上。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a6/Catedral%2C_Plaza_de_Armas%2C_Cusco%2C_Per%C3%BA%2C_2015-07-31%2C_DD_57.JPG/1920px-Catedral%2C_Plaza_de_Armas%2C_Cusco%2C_Per%C3%BA%2C_2015-07-31%2C_DD_57.JPG",
      },
      {
        name: "的的喀喀湖",
        city: "普诺",
        oneLiner: "海拔 3,800 米的湖面像海，乌鲁斯人用芦苇编出漂浮的岛。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/35/Amanecer_en_el_lago_Titicaca%2C_Puno%2C_Per%C3%BA%2C_2015-08-01%2C_DD_01.JPG/1920px-Amanecer_en_el_lago_Titicaca%2C_Puno%2C_Per%C3%BA%2C_2015-08-01%2C_DD_01.JPG",
      },
      {
        name: "纳斯卡线条",
        city: "纳斯卡",
        oneLiner: "荒漠地面上刻着蜂鸟、猴子和几何线，只有从空中才看得懂。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1a/L%C3%ADneas_de_Nazca%2C_Nazca%2C_Per%C3%BA%2C_2015-07-29%2C_DD_44.JPG/1920px-L%C3%ADneas_de_Nazca%2C_Nazca%2C_Per%C3%BA%2C_2015-07-29%2C_DD_44.JPG",
      },
      {
        name: "利马老城",
        city: "利马",
        oneLiner: "太平洋边的殖民首都，木阳台、黄教堂与南美最会做饭的厨房。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/da/Plaza_de_Armas%2C_Lima%2C_Peru.jpg/1920px-Plaza_de_Armas%2C_Lima%2C_Peru.jpg",
      },
    ],
  },
  IS: {
    religion: "冰岛国家教会（路德宗）58%",
    geographyAndEndowment:
      "冰岛位于北大西洋中部、北极圈南缘，国土约 10.3 万平方公里，约等于江苏省；人口不到 40 万。西隔丹麦海峡与格陵兰相望，东临挪威海，北接格陵兰海，南面是开阔的北大西洋。它骑在大西洋中脊上，火山、冰川、地热与地震是日常；瓦特纳冰川、中央高地与峡湾海岸构成了国土的骨架。墨西哥湾暖流让纬度如此之高的岛屿冬季不至于完全冰封，也带来了不稳定的天气。没有常备军、渔业资源丰富、地热与水能充足，这些地理条件共同塑造了冰岛「小而开放」的经济与政治选择。",
    geography: {
      bounds: { north: 66.6, south: 63.3, west: -24.5, east: -13.5 },
      capital: { name: "雷克雅未克", lat: 64.1466, lng: -21.9426 },
      neighbors: {
        north: "格陵兰海",
        south: "北大西洋",
        east: "挪威海",
        west: "丹麦海峡 · 格陵兰",
      },
      areaKm2: 103000,
      areaComparison: "约等于江苏省",
      population: "约 39 万",
      region: "北大西洋 · 中洋脊",
      terrainSummary: "火山、冰川与裂谷共生的北大西洋岛国",
      highestPoint: { name: "华纳达尔斯赫努克火山", elevationM: 2110 },
      lowestPoint: { name: "大西洋", elevationM: 0 },
      coreRivers: ["肖尔索河", "厄尔菲萨河"],
      coreRanges: ["中洋脊", "冰岛高地"],
      climateZones: ["温带海洋性气候", "苔原气候"],
      features: [
        { label: "瓦特纳冰川", kind: "mountain", x: 62, y: 74 },
        { label: "中央高地", kind: "plateau", x: 52, y: 52 },
        { label: "大西洋中脊", kind: "mountain", x: 45, y: 45 },
        { label: "地热区", kind: "plain", x: 36, y: 58 },
        { label: "北大西洋", kind: "sea", x: 82, y: 52 },
      ],
    },
    iconicHighlights: [
      {
        name: "黄金瀑布",
        city: "黄金圈",
        oneLiner: "冰川河在断层上折成两级，水雾在阳光下反复架起彩虹。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/81/Gullfoss%2C_Su%C3%B0urland%2C_Islandia%2C_2014-08-16%2C_DD_119.JPG/1920px-Gullfoss%2C_Su%C3%B0urland%2C_Islandia%2C_2014-08-16%2C_DD_119.JPG",
      },
      {
        name: "蓝湖",
        city: "格林达维克",
        oneLiner: "黑色熔岩场中间的一池乳蓝色地热水，蒸汽把地平线擦成柔焦。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/38/17-08-04-Blaue-Lagune-RalfR-DSC_2422.jpg/1920px-17-08-04-Blaue-Lagune-RalfR-DSC_2422.jpg",
      },
      {
        name: "雷尼斯黑沙滩",
        city: "维克",
        oneLiner: "玄武岩柱像管风琴立在黑沙上，大西洋的疯狗浪永远不按剧本走。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/52/Reynisfjara_and_Reynisdrangar%2C_Iceland.jpg/1920px-Reynisfjara_and_Reynisdrangar%2C_Iceland.jpg",
      },
      {
        name: "教会山",
        city: "斯奈山半岛",
        oneLiner: "一座像教堂尖顶的山落在海岸边，极光季它会被绿色天空重新描边。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f0/Kirkjufell_with_its_reflection.jpg/1920px-Kirkjufell_with_its_reflection.jpg",
      },
    ],
  },
  FR: {
    religion: "天主教 47% · 无宗教 40%",
    geographyAndEndowment:
      "法国本土位于西欧，国土约 55 万平方公里，约等于四川加重庆；人口约 6,800 万。它三面临海：北面英吉利海峡，西面大西洋，南面地中海；东北与比利时、卢森堡、德国接壤，东邻瑞士、意大利，西南接西班牙，西北隔海与英国相望。阿尔卑斯山与比利牛斯山构成东南与西南的天然边界，中央高原把国土抬成一块巨大的屋顶，塞纳河、卢瓦尔河、罗讷河与加龙河则切出通向海洋的走廊。这种「三面海、两面山、东北一马平川」的形状，让法国既有大西洋与地中海的出海口，又有一个无险可守的东北门户。法国的国家能力与安全焦虑，都从这个形状里长出来。",
    geography: {
      bounds: { north: 51.1, south: 41.3, west: -5.1, east: 9.6 },
      capital: { name: "巴黎", lat: 48.8566, lng: 2.3522 },
      neighbors: {
        north: "英吉利海峡 · 比利时",
        south: "西班牙 · 地中海",
        east: "德国 · 瑞士 · 意大利",
        west: "大西洋",
      },
      areaKm2: 551695,
      areaComparison: "约等于四川 + 重庆",
      population: "约 6,840 万",
      region: "西欧 · 大西洋与地中海之间",
      terrainSummary: "从阿尔卑斯到比斯开湾的六边形国土",
      highestPoint: { name: "勃朗峰", elevationM: 4808 },
      lowestPoint: { name: "罗讷河三角洲", elevationM: -2 },
      coreRivers: ["塞纳河", "卢瓦尔河", "罗讷河", "加龙河"],
      coreRanges: ["阿尔卑斯山脉", "比利牛斯山脉"],
      climateZones: ["温带海洋性气候", "地中海气候", "大陆性气候"],
      features: [
        { label: "阿尔卑斯山", kind: "mountain", x: 78, y: 68 },
        { label: "比利牛斯山", kind: "mountain", x: 44, y: 86 },
        { label: "中央高原", kind: "plateau", x: 52, y: 62 },
        { label: "塞纳河", kind: "river", x: 48, y: 28 },
        { label: "大西洋", kind: "sea", x: 18, y: 54 },
      ],
    },
    iconicHighlights: [
      {
        name: "埃菲尔铁塔",
        city: "巴黎",
        oneLiner: "从特罗卡德罗广场看过去，铁塔把整条战神广场钉进巴黎的天际线。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/53/Eiffel_tower_from_trocadero.jpg/1920px-Eiffel_tower_from_trocadero.jpg",
      },
      {
        name: "卢浮宫",
        city: "巴黎",
        oneLiner: "玻璃金字塔浮在拿破仑庭院里，地下是八百年法国权力的收藏室。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/28/Cour_Napol%C3%A9on_at_night_-_Louvre.jpg/1920px-Cour_Napol%C3%A9on_at_night_-_Louvre.jpg",
      },
      {
        name: "圣米歇尔山",
        city: "诺曼底",
        oneLiner: "潮水退去时，修道院像一座孤岛浮在沙洲上，涨潮后只剩一条堤道。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c5/MSM_sunset_02.JPG/1920px-MSM_sunset_02.JPG",
      },
      {
        name: "凡尔赛宫",
        city: "凡尔赛",
        oneLiner: "镜厅把花园的光反射三次，法式园林用几何证明君主的秩序。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/76/Palace_of_Versailles_June_2010.jpg/1920px-Palace_of_Versailles_June_2010.jpg",
      },
      {
        name: "瓦朗索勒薰衣草",
        city: "普罗旺斯",
        oneLiner: "六月末的紫色田垄一路铺到地平线，空气里都是蜂蜜与晒热的石头味。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b3/Lavender_field_in_Valensole.jpg/1920px-Lavender_field_in_Valensole.jpg",
      },
    ],
  },
  IT: {
    religion: "天主教 74%",
    geographyAndEndowment:
      "意大利位于南欧，像一只伸进地中海的长靴，国土约 30.1 万平方公里，约等于云南省；人口约 5,900 万。北接瑞士、奥地利，东邻斯洛文尼亚，西接法国，南面与西面是地中海，东面是亚得里亚海。亚平宁山脉从北向南贯穿半岛，阿尔卑斯山在北部形成屏障，波河平原是唯一的大平原，也是工业与农业的核心。西西里岛与撒丁岛把国土延伸进地中海中部。山脉把半岛切成无数河谷与城邦，海岸线又把它们连向海洋；这种「山与海互相打断」的地理，解释了意大利为何长期是一个由城市国家组成的拼图，而不是一个中央集权的民族国家。",
    geography: {
      bounds: { north: 47.1, south: 36.6, west: 6.6, east: 18.5 },
      capital: { name: "罗马", lat: 41.9028, lng: 12.4964 },
      neighbors: {
        north: "瑞士 · 奥地利",
        south: "地中海 · 马耳他",
        east: "斯洛文尼亚 · 亚得里亚海",
        west: "法国 · 第勒尼安海",
      },
      areaKm2: 301340,
      areaComparison: "约等于云南省",
      population: "约 5,890 万",
      region: "南欧 · 地中海中央",
      terrainSummary: "亚平宁山脉纵贯的靴形半岛与岛屿",
      highestPoint: { name: "勃朗峰", elevationM: 4808 },
      lowestPoint: { name: "地中海", elevationM: 0 },
      coreRivers: ["波河", "台伯河"],
      coreRanges: ["亚平宁山脉", "阿尔卑斯山脉"],
      climateZones: ["地中海气候", "大陆性气候", "高山气候"],
      features: [
        { label: "阿尔卑斯山", kind: "mountain", x: 44, y: 14 },
        { label: "亚平宁山脉", kind: "mountain", x: 56, y: 55 },
        { label: "波河平原", kind: "plain", x: 40, y: 26 },
        { label: "西西里岛", kind: "mountain", x: 55, y: 90 },
        { label: "亚得里亚海", kind: "sea", x: 78, y: 50 },
      ],
    },
    iconicHighlights: [
      {
        name: "罗马斗兽场",
        city: "罗马",
        oneLiner: "四层拱券围住一个椭圆，五万人的欢呼与血腥都被石头记住了。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/10/Rome_Colosseum_exterior_1.jpg/1920px-Rome_Colosseum_exterior_1.jpg",
      },
      {
        name: "威尼斯大运河",
        city: "威尼斯",
        oneLiner: "贡多拉从安康圣母堂前划过，一座没有汽车的城市靠水过日子。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a3/Canal_Grande_Chiesa_della_Salute_e_Dogana_dal_ponte_dell_Accademia.jpg/1920px-Canal_Grande_Chiesa_della_Salute_e_Dogana_dal_ponte_dell_Accademia.jpg",
      },
      {
        name: "圣母百花大教堂",
        city: "佛罗伦萨",
        oneLiner: "布鲁内莱斯基的红色穹顶压住整座老城，文艺复兴从这里抬头看天。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/77/Florence_Duomo_from_Michelangelo_hill.jpg/1920px-Florence_Duomo_from_Michelangelo_hill.jpg",
      },
      {
        name: "阿马尔菲海岸",
        city: "阿马尔菲",
        oneLiner: "柠檬树、彩色房子与悬崖公路叠在一起，地中海把最陡的坡留给这里。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/12/Atrani_%28Costiera_Amalfitana%2C_23-8-2011%29.jpg/1920px-Atrani_%28Costiera_Amalfitana%2C_23-8-2011%29.jpg",
      },
    ],
  },
  MA: {
    religion: "伊斯兰教 99%（逊尼派为主）",
    geographyAndEndowment:
      "摩洛哥位于非洲西北角，国土约 44.7 万平方公里，约等于甘肃加宁夏；人口约 3,800 万。西临大西洋，北濒地中海，隔直布罗陀海峡与西班牙相望，东与阿尔及利亚接壤，南接西撒哈拉与毛里塔尼亚。阿特拉斯山脉从西南向东北斜贯全境，把国土分成沿海平原、山地与撒哈拉沙漠三部分；里夫山脉在北部沿海再度隆起。大西洋与地中海带来降水，但山脉背风侧迅速转干，马拉喀什以南很快就进入沙漠边缘。直布罗陀海峡让摩洛哥成为欧洲与非洲之间的门闩，也让它在历史上反复被腓尼基人、罗马人、阿拉伯人与法国人争夺。",
    geography: {
      bounds: { north: 35.9, south: 27.7, west: -13.2, east: -1.0 },
      capital: { name: "拉巴特", lat: 34.0209, lng: -6.8416 },
      neighbors: {
        north: "地中海 · 西班牙",
        south: "西撒哈拉 · 毛里塔尼亚",
        east: "阿尔及利亚",
        west: "大西洋",
      },
      areaKm2: 446550,
      areaComparison: "约等于甘肃 + 宁夏",
      population: "约 3,800 万",
      region: "北非 · 马格里布西端",
      terrainSummary: "阿特拉斯山脉分隔海洋与撒哈拉的西北非门户",
      highestPoint: { name: "图卜卡勒山", elevationM: 4167 },
      lowestPoint: { name: "塔赫盐沼", elevationM: -55 },
      coreRivers: ["德拉河", "乌姆赖比阿河"],
      coreRanges: ["阿特拉斯山脉", "里夫山脉"],
      climateZones: ["地中海气候", "半干旱气候", "沙漠气候"],
      features: [
        { label: "阿特拉斯山脉", kind: "mountain", x: 52, y: 50 },
        { label: "里夫山脉", kind: "mountain", x: 48, y: 20 },
        { label: "撒哈拉沙漠", kind: "desert", x: 66, y: 78 },
        { label: "大西洋", kind: "sea", x: 16, y: 50 },
        { label: "直布罗陀海峡", kind: "sea", x: 44, y: 8 },
      ],
    },
    iconicHighlights: [
      {
        name: "德吉玛广场",
        city: "马拉喀什",
        oneLiner: "白天是果汁摊与香料堆，夜里变成说书人、鼓手与烟火气的露天剧场。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d2/Jemaa_el-Fnaa_at_night.jpg/1920px-Jemaa_el-Fnaa_at_night.jpg",
      },
      {
        name: "梅尔祖卡沙丘",
        city: "撒哈拉",
        oneLiner: "骆驼队翻过一道又一道沙脊，日落把整片撒哈拉染成铜红色。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/50/Dunes_de_Merzouga_003.jpg/1920px-Dunes_de_Merzouga_003.jpg",
      },
      {
        name: "舍夫沙万",
        city: "舍夫沙万",
        oneLiner: "整座山城被刷成深浅不一的蓝，猫在台阶上打盹，游客自动放轻脚步。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/29/Chefchaouen_%28Blue_City%29.jpg/1920px-Chefchaouen_%28Blue_City%29.jpg",
      },
      {
        name: "非斯皮革染坊",
        city: "非斯",
        oneLiner: "一格格石灰池像调色盘，皮革在鸽粪与靛蓝里完成最古老的鞣制。",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d9/Leather_tanning%2C_Fes.jpg/1920px-Leather_tanning%2C_Fes.jpg",
      },
    ],
  },
};

export function briefingExtraFor(code: string) {
  return BRIEFING_EXTRAS[code.toUpperCase()];
}
