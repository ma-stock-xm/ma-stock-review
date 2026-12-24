/* 同花顺 iFinD 真实选股数据快照
 * 交易日：2026-12-18（最近交易日）  抓取时间：2026-12-21 09:10
 * 数据来源：同花顺 iFinD MCP 智能选股 / 证券数据指标查询
 * 人气排名口径说明：iFinD 未提供同花顺"人气排名"指标，本快照以"全市场换手率排名"作为资金/人气热度的近似替代。
 */
window.STOCK_DATA = {
  meta: {
    tradeDate: "2026-12-18",
    updateTime: "2026-12-21 09:10",
    source: "同花顺 iFinD",
    totalA: 5587,
    rankNote: "人气热度以「全市场换手率排名」近似替代，非同花顺官方人气榜；请以同花顺终端实时数据为准。",
    /* 数据备份与同步：本地离线快照 + 云盘资料库（每日自动更新时同步） */
    dataLinks: {
      cloudFolder: "https://www.workbuddy.cn/space/d/Yf5emf8GOojzurCgaiFFaG",
      cloudSnapshot: "https://www.workbuddy.cn/space/d/HddIkVuAOIWiC6UxeEvMkY",
      cloudCsv: "https://www.workbuddy.cn/space/d/TJTlcK4xlwpxgdvu4PTEFv",
      localDir: "snapshots/",
      note: "本地快照每日自动备份，云盘资料库同步留存，双保险防丢失；手机上打开云盘链接即可随时查看。"
    }
  },

  overview: {
    stance: "结构性分化 · 谨慎防守",
    stanceLevel: "caution",
    advice: "核心指数中上证、深证、科创50站上20日线，创业板指仍在20日线下方；但全市场个股普跌、主力资金大幅流出，指数与个股背离。按体系纪律：只做站上20日线且5/20日线金叉向上的标的，跌破20日线的降低仓位、绝不逆势加仓。",
    breadth: "全市场换手率>5%且站上20日线的个股约 238 只；符合中线多头排列（站上20/60/250日线）的约 56 只。",
    aboveCount: 3,
    totalCount: 4
  },

  /* 大盘复盘总结：基于同花顺 iFinD 市场统计报表（交易统计 / 市场资金流向 / A股涨跌家数） */
  marketReview: {
    date: "2026-12-18",
    prevDate: "2026-12-17",
    headline: "缩量普跌 · 主力大幅流出",
    tone: "weak",
    metrics: [
      { label: "主力资金净额", value: "-281.48亿", sub: "较前日多流出 262.96亿", tone: "bad" },
      { label: "两市成交额", value: "13563.78亿", sub: "缩量 40.37亿（-0.30%）", tone: "flat" },
      { label: "涨停 / 跌停", value: "51 / 15", sub: "跌停较前日 +4 家", tone: "bad" },
      { label: "上涨 / 下跌", value: "1631 / 3727", sub: "涨跌比约 1:2.3", tone: "bad" }
    ],
    paragraphs: [
      "【走势】沪指微涨 0.10% 收 3619.74 点，深成指跌 0.84%、创业板指跌 1.19%，指数层面分化；但个股是普跌格局——上涨 1631 家、下跌 3727 家，涨跌比约 1:2.3，赚钱效应明显转差。",
      "【资金】主力资金（特大单＋大单）净流出 281.48 亿元，较前一日的 18.52 亿元骤增约 263 亿元。结构上特大单净流出 140.71 亿、大单净流出 140.77 亿，而小单净流入 292.58 亿，呈现典型的机构撤离、散户承接格局。",
      "【量能】两市成交 13563.78 亿元，较前一日缩量 40.37 亿元（-0.30%）。属于缩量调整而非恐慌性抛售，但资金参与意愿在下降。",
      "【情绪】涨停 51 家（前日 50 家）基本持平，跌停 15 家（前日 11 家）增加 4 家，涨停/跌停比由 4.5:1 降至 3.4:1，短线情绪转弱。全 A 站上 20 日线家数从 3860 降至 3277，单日减少 583 家，趋势标的快速收缩。",
      "【体系应对】指数分化 + 主力大幅流出 + 趋势标的收缩，按均线纪律应保持谨慎：只做站上 20 日线且 5/20 日线金叉向上的强势标的；持仓跌破 20 日线的严格按场景处理，绝不逆势加仓。"
    ],
    sourceNote: "数据来源：同花顺 iFinD · 市场交易统计 / 市场资金流向 / A股涨跌家数统计报表（板块=沪深两市，口径=日报）"
  },

  /* 财经博主复盘观点汇总：公开财经平台知名博主/机构在最近交易日的真实复盘，非知乎官方榜单。
   * 因知乎检索接口积分不足，本期改从公开平台汇总，每条均标注真实来源与原文链接。 */
  zhReview: {
    date: "2026-12-18",
    sourceNote: "因知乎检索接口积分不足，本期观点汇总自公开财经平台的知名博主与机构复盘（东方财富股吧、淘股吧、天天基金、同花顺、格隆汇、证券时报等），均为真实来源，点击昵称可查看原文；非知乎官方榜单。",
    consensus: "今日为本周第三次冲高回落，普遍归因于「存量博弈＋借外围高开兑现」——成交缩至 1.35 万亿、增量资金缺席、科技权重高开低走，资金高低切换到红利与低位题材。",
    divergence: "散户与私募博主多认为情绪转弱、需控仓防守；中信证券等机构则强调政策底已明确、稳市资金持续增持宽基 ETF，底部共识正在凝聚。对均线体系的启示：指数与个股背离、量能未放大时，只做站上 20 日线且金叉向上的强势标的，跌破按纪律处理，绝不逆势加仓。",
    bloggers: [
      { name: "顽固蜗牛独关防丢", platform: "东方财富股吧", stance: "bearish",
        view: "指数骗人、账户亏钱：早盘随美股高开，科技权重却一路阴跌，成交 1.35 万亿再缩 40 亿、超 3700 股下跌。策略是控仓不追高，高开冲高先兑现、不加仓。",
        link: "https://guba.eastmoney.com/news,cfhpl,1812091123.html" },
      { name: "墨剑之再战江湖", platform: "东方财富股吧", stance: "bearish",
        view: "极度撕扯的行情：银行、石油每上拉一步，大消费与硬科技便下行一分，反而把指数踹下来；上涨家数从早盘 4000 余锐减至收盘 1600 余，散户躺平弃守。",
        link: "https://guba.eastmoney.com/news,cfhpl,1812047668.html" },
      { name: "云云财略", platform: "天天基金", stance: "bullish",
        view: "每次高开都没性价比、容易冲高回落，但零轴附近仍有承接，双创 K 线斜率向上。周线级别的反弹没结束，日线只是震荡盘整，耐心等变盘。",
        link: "https://fund.eastmoney.com/ba/news,of007491,1811950461.html" },
      { name: "数字经济大师1", platform: "同花顺", stance: "bearish",
        view: "纳指暴涨 4%，A 股依旧高开回落——美股科技涨、A 股科技反跌，说明内资不是顺着产业趋势做多，而是借高开兑现筹码，年末结算叠加美股期权到期，资金转向低位防御。",
        link: "https://t.10jqka.com.cn/m/guba/513300/20" },
      { name: "龙虎老徐", platform: "淘股吧", stance: "neutral",
        view: "最值得研究的不是沪指翻红，而是早盘上涨为何没维持住：本周第三次冲高回落，核心是上涨后没形成广泛接力。下周重点看市场宽度，若个股下跌家数居高不下，指数企稳的参考意义有限。",
        link: "https://www.tgb.cn/a/2xD5iGQb3U5" },
      { name: "格隆汇", platform: "格隆汇", stance: "bearish",
        view: "科技题材集体冲高回落，资金对高估值题材态度转变，低估值板块逆势活跃。新一轮行情窗口更可能落在 2027 下半年，当下不宜对年底行情抱过高期待，重点跟踪沪指 610 日均线。",
        link: "https://www.gelonghui.com/p/7797045" },
      { name: "童第轶（龙赢富泽资产）", platform: "机构观点 · 证券时报", stance: "neutral",
        view: "本质是存量博弈下的高开兑现：隔夜美股大涨带来高开，但盘中量能骤降、科技权重缺乏承接。尾盘宽基 ETF 放量托底，说明护盘力量仍在，但托的是指数而非个股，赚钱效应仅约三成。",
        link: "https://www.stcn.com/article/detail/4387900.html" },
      { name: "中信证券", platform: "机构研报", stance: "bullish",
        view: "10 月中旬以来稳市资金持续增持宽基 ETF，力度、规模与覆盖范围均为历次之最；国常会后「政策底」已明确，市场对底部区域的共识正在凝聚，稳市资金有望由短期托底转化为内在稳定。",
        link: "https://www.nbd.com.cn/articles/2026-12-18/4681823.html" }
    ]
  },

  indices: [
    { code: "000300.SH", qcode: "1B0300", name: "沪深300", close: 3990.6961, ma20: 4005.0443, ma60: 4111.7972, chg: -0.0462, avg52w: 4560.4721 },
    { code: "000905.SH", qcode: "1B0905", name: "中证500", close: 6477.8677, ma20: 6401.8182, ma60: 6696.4706, chg: -0.8927, avg52w: 7768.1708 },
    { code: "000688.SH", qcode: "1B0688", name: "科创50", close: 1343.8960, ma20: 1331.5725, ma60: 1351.1108, chg: 0.2819, avg52w: 1537.8043 },
    { code: "399006.SZ", qcode: "399006", name: "创业板指", close: 2338.3893, ma20: 2350.2042, ma60: 2603.2919, chg: -1.1867, avg52w: 3317.4612 }
  ],

  /* 市场核心指数（同花顺 iFinD，交易日同上）——大盘风控仪表盘展示对象。
   * code 为同花顺走势图跳转代码，displayCode 为交易所展示代码。均线经单指标查询逐一校准。 */
  moreIndices: [
    { code: "1A0001", displayCode: "000001", name: "上证指数", close: 3619.7400, chg: 0.1023, ma5: 3623.6141, ma20: 3610.0250, ma60: 3683.4839 },
    { code: "399001", displayCode: "399001", name: "深证成指", close: 10722.5483, chg: -0.8386, ma5: 10772.5429, ma20: 10709.6659, ma60: 11430.7003 },
    { code: "399006", displayCode: "399006", name: "创业板指", close: 2338.3893, chg: -1.1867, ma5: 2343.1746, ma20: 2350.2042, ma60: 2603.2919 },
    { code: "1B0688", displayCode: "000688", name: "科创50", close: 1343.8960, chg: 0.2819, ma5: 1340.9465, ma20: 1331.5725, ma60: 1351.1108 }
  ],

  /* 高关注度ETF（同花顺 iFinD）。ETF 无均线指标，信号按其跟踪指数的 20 日线位置判定。 */
  focusEtfs: [
    { code: "510300", name: "沪深300ETF", full: "华泰柏瑞沪深300ETF", price: 4.078, chg: 0.2212, idxName: "沪深300", idxClose: 3990.6961, idxMa20: 4005.0443 },
    { code: "512100", name: "中证1000ETF", full: "南方中证1000ETF", price: 2.500, chg: -1.2248, idxName: "中证1000", idxClose: 6130.1591, idxMa20: 6064.3041 },
    { code: "159915", name: "创业板ETF", full: "易方达创业板ETF", price: 2.352, chg: -1.3009, idxName: "创业板指", idxClose: 2338.3893, idxMa20: 2350.2042 },
    { code: "588000", name: "科创50ETF", full: "华夏科创50ETF", price: 1.416, chg: 0, idxName: "科创50", idxClose: 1343.8960, idxMa20: 1331.5725 }
  ],

  screens: [
    {
      key: "ultra",
      name: "超短线龙头",
      period: "1~10天",
      level: "激进",
      color: "#e5484d",
      logic: "不看基本面，只盯资金与市场人气",
      criteria: ["成交量持续大于5日均量", "日均换手率 > 8%", "换手率高于5日均值", "日内人气排名稳定前100（换手率排名近似）"],
      risk: "价格不能跌破5日线，人气排名不可跌出前100",
      advice: "持有期1~10天；不破5日线可持有，跌破5日线或热度跌出前100立即离场。行情顺势单月可翻倍，走弱极易单月腰斩。",
      stocks: [
        { code: "002467", name: "二六三", price: 7.73, ma5: 6.778, turn: 42.39, rank: 3 },
        { code: "301689", name: "电科思仪", price: 47.49, ma5: 44.16, turn: 39.12, rank: 6 },
        { code: "688651", name: "盛邦安全", price: 29.77, ma5: 28.048, turn: 39.03, rank: 7 },
        { code: "301661", name: "猎奇智能", price: 520.00, ma5: 511.656, turn: 38.54, rank: 8 },
        { code: "002197", name: "证通电子", price: 8.93, ma5: 8.866, turn: 36.31, rank: 9 },
        { code: "603400", name: "华之杰", price: 41.73, ma5: 36.356, turn: 35.48, rank: 10 },
        { code: "301210", name: "金杨精密", price: 30.53, ma5: 30.43, turn: 33.08, rank: 11 },
        { code: "300608", name: "思特奇", price: 12.70, ma5: 10.882, turn: 32.53, rank: 12 },
        { code: "600719", name: "大连热电", price: 8.20, ma5: 7.526, turn: 32.51, rank: 13 },
        { code: "000721", name: "西安饮食", price: 10.43, ma5: 9.78, turn: 31.00, rank: 17 },
        { code: "301502", name: "华阳智能", price: 66.11, ma5: 61.414, turn: 30.76, rank: 18 },
        { code: "301513", name: "尚水智能", price: 58.40, ma5: 56.318, turn: 30.70, rank: 19 },
        { code: "000678", name: "襄阳轴承", price: 18.68, ma5: 17.706, turn: 30.60, rank: 20 },
        { code: "002888", name: "惠威科技", price: 16.61, ma5: 16.016, turn: 26.96, rank: 22 },
        { code: "920268", name: "百迈科", price: 23.12, ma5: 21.174, turn: 25.16, rank: 24 },
        { code: "603051", name: "鹿山新材", price: 32.17, ma5: 30.484, turn: 25.16, rank: 25 },
        { code: "000586", name: "汇源通信", price: 12.39, ma5: 10.524, turn: 24.96, rank: 28 },
        { code: "301575", name: "艾芬达", price: 33.41, ma5: 32.958, turn: 24.16, rank: 29 },
        { code: "000710", name: "贝瑞基因", price: 9.01, ma5: 8.372, turn: 23.98, rank: 30 },
        { code: "920876", name: "慧为智能", price: 17.39, ma5: 16.232, turn: 23.77, rank: 31 },
        { code: "300189", name: "神农种业", price: 5.20, ma5: 5.122, turn: 23.63, rank: 33 },
        { code: "300050", name: "世纪鼎利", price: 6.03, ma5: 5.682, turn: 23.42, rank: 34 },
        { code: "603232", name: "格尔软件", price: 20.92, ma5: 20.496, turn: 22.90, rank: 35 },
        { code: "002268", name: "电科网安", price: 27.57, ma5: 25.254, turn: 22.72, rank: 36 },
        { code: "001382", name: "新亚电缆", price: 15.40, ma5: 14.914, turn: 22.29, rank: 37 },
        { code: "003030", name: "祖名股份", price: 25.71, ma5: 24.75, turn: 21.89, rank: 39 },
        { code: "002119", name: "康强电子", price: 21.92, ma5: 20.368, turn: 21.71, rank: 40 },
        { code: "603316", name: "诚邦股份", price: 14.41, ma5: 13.056, turn: 21.30, rank: 42 },
        { code: "600103", name: "青山纸业", price: 3.72, ma5: 3.478, turn: 21.30, rank: 43 }
      ]
    },
    {
      key: "short",
      name: "短线标的",
      period: "10~90天",
      level: "进取",
      color: "#f76808",
      logic: "市值与量能并重，中期均线多头向上",
      criteria: ["总市值 50亿以上，无ST/财务造假", "价格同时站稳20日、60日线", "近10个交易日出现过涨停", "成交量>10日均量，日均换手率>5%", "人气排名稳定前300（换手率排名近似）"],
      risk: "严禁有效跌破20日线，人气排名不能低于500名",
      advice: "持有期10~90天；以20日线为生命线，破位即减仓或清仓，不逆势加仓。",
      stocks: [
        { code: "002467", name: "二六三", price: 7.73, ma20: 4.987, turn: 42.39, cap: 107.09, rank: 3 },
        { code: "002086", name: "东方海洋", price: 6.20, ma20: 5.406, turn: 39.84, cap: 121.45, rank: 4 },
        { code: "301689", name: "电科思仪", price: 47.49, ma20: 42.700, turn: 39.12, cap: 440.66, rank: 6 },
        { code: "603400", name: "华之杰", price: 41.73, ma20: 31.991, turn: 35.48, cap: 54.18, rank: 10 },
        { code: "600797", name: "浙大网新", price: 8.59, ma20: 7.073, turn: 31.59, cap: 88.26, rank: 15 },
        { code: "000721", name: "西安饮食", price: 10.43, ma20: 7.135, turn: 31.00, cap: 59.86, rank: 17 },
        { code: "301513", name: "尚水智能", price: 58.40, ma20: 53.035, turn: 30.70, cap: 58.40, rank: 19 },
        { code: "000678", name: "襄阳轴承", price: 18.68, ma20: 18.634, turn: 30.60, cap: 85.86, rank: 20 },
        { code: "603370", name: "华新精科", price: 34.16, ma20: 26.029, turn: 25.35, cap: 59.76, rank: 23 },
        { code: "603051", name: "鹿山新材", price: 32.17, ma20: 26.443, turn: 25.16, cap: 52.48, rank: 25 },
        { code: "300189", name: "神农种业", price: 5.20, ma20: 5.041, turn: 23.63, cap: 53.25, rank: 33 },
        { code: "002268", name: "电科网安", price: 27.57, ma20: 18.374, turn: 22.72, cap: 233.14, rank: 36 },
        { code: "001382", name: "新亚电缆", price: 15.40, ma20: 14.054, turn: 22.29, cap: 63.45, rank: 37 },
        { code: "002119", name: "康强电子", price: 21.92, ma20: 19.602, turn: 21.71, cap: 82.26, rank: 40 },
        { code: "600103", name: "青山纸业", price: 3.72, ma20: 3.580, turn: 21.30, cap: 82.30, rank: 43 },
        { code: "000555", name: "神州信息", price: 13.22, ma20: 11.550, turn: 20.64, cap: 129.00, rank: 47 },
        { code: "300638", name: "广和通", price: 19.57, ma20: 17.673, turn: 20.60, cap: 156.22, rank: 48 },
        { code: "001208", name: "华菱线缆", price: 12.96, ma20: 11.201, turn: 20.59, cap: 82.73, rank: 49 },
        { code: "600376", name: "首开股份", price: 3.72, ma20: 2.571, turn: 19.66, cap: 95.96, rank: 53 },
        { code: "301120", name: "新特电气", price: 14.07, ma20: 11.428, turn: 19.64, cap: 52.50, rank: 54 }
      ]
    },
    {
      key: "mid",
      name: "中线标的",
      period: "3~6个月",
      level: "稳健",
      color: "#3b82f6",
      logic: "中长期均线多头排列，趋势为王",
      criteria: ["总市值 100亿以上，无ST/财务造假", "站稳20、60、250三条均线", "中长期均线多头排列", "成交量>10日均量，日均换手>5%", "个股人气排名前1000（换手率排名近似）"],
      risk: "所属行业整体位置偏低，个股走势强于板块与大盘；重仓需严格按20日线波段操作",
      advice: "持有期3~6个月；趋势不破继续持有，日线级别跌破20日线减仓，站回再接。",
      stocks: [
        { code: "603893", name: "瑞芯微", price: 235.04, ma20: 219.79, ma60: 208.03, ma250: 187.99, turn: 6.08, cap: 995.15, trend: "perfect" },
        { code: "002472", name: "双环传动", price: 47.66, ma20: 41.75, ma60: 40.13, ma250: 40.04, turn: 5.55, cap: 405.11, trend: "perfect" },
        { code: "603179", name: "新泉股份", price: 49.07, ma20: 46.22, ma60: 42.90, ma250: 47.81, turn: 5.22, cap: 360.74, trend: "partial" },
        { code: "603119", name: "浙江荣泰", price: 65.29, ma20: 56.32, ma60: 55.03, ma250: 63.23, turn: 5.46, cap: 308.73, trend: "partial" },
        { code: "002432", name: "九安医疗", price: 63.50, ma20: 51.84, ma60: 54.61, ma250: 59.69, turn: 13.83, cap: 296.07, trend: "partial" },
        { code: "603728", name: "鸣志电器", price: 62.64, ma20: 53.61, ma60: 53.23, ma250: 58.85, turn: 7.05, cap: 262.39, trend: "partial" },
        { code: "003021", name: "兆威机电", price: 101.84, ma20: 91.52, ma60: 84.79, ma250: 95.70, turn: 8.90, cap: 253.85, trend: "partial" },
        { code: "603009", name: "北特科技", price: 71.87, ma20: 60.22, ma60: 51.64, ma250: 48.42, turn: 8.83, cap: 248.95, trend: "perfect" },
        { code: "002268", name: "电科网安", price: 27.57, ma20: 18.37, ma60: 15.57, ma250: 16.26, turn: 22.72, cap: 233.14, trend: "perfect" },
        { code: "301316", name: "慧博云通", price: 57.43, ma20: 49.87, ma60: 38.78, ma250: 42.40, turn: 11.34, cap: 231.79, trend: "partial" },
        { code: "301529", name: "福赛科技", price: 186.30, ma20: 177.48, ma60: 157.97, ma250: 109.74, turn: 7.04, cap: 220.62, trend: "perfect" },
        { code: "603662", name: "柯力传感", price: 62.48, ma20: 56.53, ma60: 51.60, ma250: 58.19, turn: 6.10, cap: 175.81, trend: "partial" },
        { code: "002979", name: "雷赛智能", price: 55.38, ma20: 49.95, ma60: 51.27, ma250: 48.96, turn: 7.53, cap: 175.04, trend: "partial" },
        { code: "603626", name: "科森科技", price: 29.70, ma20: 28.54, ma60: 26.29, ma250: 22.03, turn: 8.74, cap: 164.80, trend: "perfect" },
        { code: "000700", name: "模塑科技", price: 17.77, ma20: 16.37, ma60: 14.11, ma250: 13.10, turn: 9.82, cap: 163.13, trend: "perfect" },
        { code: "300369", name: "绿盟科技", price: 14.21, ma20: 12.28, ma60: 10.79, ma250: 8.37, turn: 15.76, cap: 116.76, trend: "perfect" },
        { code: "003013", name: "地铁设计", price: 25.03, ma20: 19.86, ma60: 17.41, ma250: 15.54, turn: 5.13, cap: 114.87, trend: "perfect" },
        { code: "002017", name: "东信和平", price: 18.46, ma20: 13.73, ma60: 13.26, ma250: 17.12, turn: 15.58, cap: 107.15, trend: "partial" }
      ]
    },
    {
      key: "long",
      name: "长线成长标的",
      period: "1~3年",
      level: "稳健",
      color: "#0d9488",
      logic: "基本面+技术面双过滤，央国企/高股息优先",
      criteria: ["总市值 200亿以上，无ST/财务造假", "资产负债率、股权质押率均低于50%", "央国企背景，前十大股东含社保/养老基金", "连续三年稳定盈利，股息率>3%", "站稳20/60/250日线，均线多头向上", "日均换手率>1%"],
      risk: "所属行业处于周期底部，个股为板块龙头；重仓布局需依托20日线做波段降本",
      advice: "持有期1~3年；以基本面为锚，利用20日线波段降低成本，跌破20日线不加仓。",
      stocks: [
        { code: "601919", name: "中远海控", price: 17.74, ma20: 17.17, ma60: 17.66, ma250: 15.53, div: 6.59, cap: 2618.35, debt: 41.36, trend: "perfect" },
        { code: "600329", name: "达仁堂", price: 38.39, ma20: 38.68, ma60: 38.58, ma250: 40.37, div: 10.50, cap: 218.86, debt: 28.88, trend: "weak" },
        { code: "600219", name: "南山铝业", price: 4.18, ma20: 4.35, ma60: 4.19, ma250: 5.21, div: 8.07, cap: 474.97, debt: 23.80, trend: "weak" },
        { code: "601216", name: "君正集团", price: 5.01, ma20: 4.69, ma60: 4.82, ma250: 5.06, div: 7.88, cap: 422.74, debt: 35.44, trend: "partial" },
        { code: "600398", name: "海澜之家", price: null, ma20: null, ma60: null, ma250: null, div: 6.78, cap: 332.35, debt: 47.78, trend: "unknown" },
        { code: "600023", name: "浙能电力", price: null, ma20: null, ma60: null, ma250: null, div: 6.67, cap: 730.78, debt: 45.42, trend: "unknown" },
        { code: "600566", name: "济川药业", price: null, ma20: null, ma60: null, ma250: null, div: 6.62, cap: 294.50, debt: 17.50, trend: "unknown" },
        { code: "600177", name: "雅戈尔", price: null, ma20: null, ma60: null, ma250: null, div: 5.79, cap: 439.69, debt: 39.18, trend: "unknown" },
        { code: "600295", name: "鄂尔多斯", price: null, ma20: null, ma60: null, ma250: null, div: 5.66, cap: 370.84, debt: 43.63, trend: "unknown" },
        { code: "000423", name: "东阿阿胶", price: null, ma20: null, ma60: null, ma250: null, div: 5.51, cap: 341.86, debt: 20.59, trend: "unknown" },
        { code: "000895", name: "双汇发展", price: 26.83, ma20: 24.93, ma60: 26.51, ma250: 25.61, div: 5.48, cap: 929.57, debt: 47.49, trend: "partial" },
        { code: "600007", name: "中国国贸", price: null, ma20: null, ma60: null, ma250: null, div: 5.40, cap: 210.52, debt: 13.64, trend: "unknown" },
        { code: "603156", name: "养元饮品", price: null, ma20: null, ma60: null, ma250: null, div: 5.22, cap: 401.78, debt: 23.19, trend: "unknown" },
        { code: "601000", name: "唐山港", price: null, ma20: null, ma60: null, ma250: null, div: 5.21, cap: 309.93, debt: 9.84, trend: "unknown" },
        { code: "600582", name: "天地科技", price: null, ma20: null, ma60: null, ma250: null, div: 5.15, cap: 222.24, debt: 43.99, trend: "unknown" },
        { code: "000429", name: "粤高速A", price: null, ma20: null, ma60: null, ma250: null, div: 5.13, cap: 273.75, debt: 48.65, trend: "unknown" },
        { code: "300628", name: "亿联网络", price: null, ma20: null, ma60: null, ma250: null, div: 5.05, cap: 557.44, debt: 9.62, trend: "unknown" },
        { code: "000568", name: "泸州老窖", price: null, ma20: null, ma60: null, ma250: null, div: 4.97, cap: 1287.91, debt: 20.44, trend: "unknown" },
        { code: "601088", name: "中国神华", price: 50.99, ma20: 49.84, ma60: 50.35, ma250: 45.76, div: 4.96, cap: 10585.83, debt: 40.83, trend: "partial" },
        { code: "600941", name: "中国移动", price: null, ma20: null, ma60: null, ma250: null, div: 4.65, cap: 14824.13, debt: 33.75, trend: "unknown" }
      ]
    },
    {
      key: "etfBroad",
      name: "宽基指数ETF",
      period: "最稳健 · 新手首选",
      level: "保守",
      color: "#0891b2",
      logic: "绑定国家资本市场长期走势，成分股分散，无退市/暴雷风险",
      criteria: ["沪深300、中证500、科创50、科创100、科创200、创业板指等", "长期股息率约3%，底仓配置首选", "走势平缓，适合反复波段做T"],
      risk: "无大牛市时弹性弱于个股；小资金(<20万)做日内T性价比低，仅适合长线波段",
      advice: "以对应指数的20日线为准：站上持有/加仓，跌破减仓。科技类宽基弹性更高但波动大。",
      stocks: [
        { code: "510300", name: "沪深300ETF华泰柏瑞", price: 4.078, index: "沪深300", idxClose: 3990.6961, idxMa20: 4005.0443 },
        { code: "510500", name: "中证500ETF南方", price: 6.517, index: "中证500", idxClose: 6477.8677, idxMa20: 6401.8182 },
        { code: "588000", name: "科创50ETF华夏", price: 1.416, index: "科创50", idxClose: 1343.8960, idxMa20: 1331.5725 },
        { code: "588220", name: "科创100ETF", price: null, index: "科创100", idxClose: null, idxMa20: null },
        { code: "588270", name: "科创200ETF", price: 1.296, index: "科创200", idxClose: null, idxMa20: null },
        { code: "159915", name: "创业板ETF易方达", price: null, index: "创业板指", idxClose: 2338.3893, idxMa20: 2350.2042 }
      ]
    },
    {
      key: "etfIndustry",
      name: "行业板块ETF",
      period: "牛市进攻工具",
      level: "进取",
      color: "#ca8a04",
      logic: "无个股暴雷/退市/ST风险，短期行情爆发力强",
      criteria: ["收盘价站上20日均线（趋势向上）", "无个股风险，板块行情爆发力强"],
      risk: "熊市走势疲软，回撤高于宽基；板块基本都在20日线下压制时应降低仓位甚至空仓",
      advice: "仅在板块指数站上20日线时参与；跌破20日线果断降仓，不恋战。",
      stocks: [
        { code: "589170", name: "鹏华科创板芯片设计主题ETF", price: 0.794, ma20: 0.789 },
        { code: "588990", name: "博时上证科创板芯片ETF", price: 2.880, ma20: 2.840 },
        { code: "512400", name: "南方中证申万有色金属ETF", price: 1.332, ma20: 1.309 },
        { code: "159934", name: "易方达黄金ETF", price: 7.860, ma20: 7.823 },
        { code: "159770", name: "天弘中证机器人ETF", price: 0.911, ma20: 0.881 },
        { code: "159258", name: "南方中证机器人ETF", price: 0.997, ma20: 0.963 },
        { code: "520970", name: "嘉实中证港股通创新药ETF", price: 0.868, ma20: 0.835 },
        { code: "520500", name: "华泰柏瑞恒生创新药ETF", price: 1.283, ma20: 1.248 },
        { code: "562700", name: "华夏中证汽车零部件主题ETF", price: 1.108, ma20: 1.076 },
        { code: "159565", name: "易方达中证汽车零部件主题ETF", price: 1.203, ma20: 1.168 },
        { code: "588270", name: "易方达上证科创板200ETF", price: 1.296, ma20: 1.280 },
        { code: "159361", name: "易方达中证A500ETF", price: 1.054, ma20: 1.053 },
        { code: "512510", name: "华泰柏瑞中证500ETF", price: 1.971, ma20: 1.940 },
        { code: "159922", name: "嘉实中证500ETF", price: 2.645, ma20: 2.615 },
        { code: "588180", name: "国联安科创ETF", price: 0.875, ma20: 0.870 },
        { code: "515480", name: "南方中证红利低波动100ETF", price: 1.133, ma20: 1.124 },
        { code: "159905", name: "工银深证红利ETF", price: 1.509, ma20: 1.499 },
        { code: "512890", name: "华泰柏瑞中证红利低波动ETF", price: 1.208, ma20: 1.201 }
      ]
    }
  ],

  rules: {
    core: "绝对不向跌破20日均线的个股、ETF加仓",
    logic: "20日线是短期趋势分水岭，价格有效跌破20日线代表短期多头趋势终结，正式进入空头行情。",
    breaks: [
      { title: "短线持仓标的", text: "个股跌破20日均线，若2个交易日内无法重新站稳20日线，无条件清仓止损，杜绝深套。" },
      { title: "长线·轻仓持仓", text: "可继续持有，但绝不新增仓位；等待行情修复，出现5日线与20日线金叉向上或两线走平后，再择机加仓。" },
      { title: "长线·重仓持仓", text: "必须减仓或直接清仓，严禁加仓；减持资金保留为现金，等待均线修复(金叉/走平)后再接回或切换标的。" }
    ],
    entry: [
      "标准加仓买点：优先选择5日线、20日线呈45度向上金叉的右侧信号；次选两条均线走平企稳形态。",
      "交易极简原则：整套体系只保留5日线、20日线两个参考指标，其余技术指标全部屏蔽。",
      "交易唯一标准：全程只遵循这套均线纪律，不掺杂主观预判、小道消息干扰操作。"
    ],
    winrate: [
      { label: "纯均线金叉死叉（无过滤）", value: "35%~40%", tone: "bad" },
      { label: "宽基指数 / 长线高股息", value: "62%~75%", tone: "good" },
      { label: "行业ETF / 短线个股", value: "58%~66%", tone: "mid" },
      { label: "超短线龙头（资金人气筛选）", value: "65%~72%", tone: "mid" }
    ],
    payoff: "单笔亏损控制在5%~8%，顺势持仓盈利波段普遍15%~40%。即使六成胜率，盈亏比优势也能带来长期正收益。熊市震荡整体胜率回落，应减少操作、降低仓位。"
  }
};
