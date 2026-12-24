/*
 * 每日选股数据 · 离线备份与快照导出
 * 用法：node tools/export.js
 * 功能：
 *   1) 按交易日备份 data/data.js 到 snapshots/data_YYYY-MM-DD.js（防丢失）
 *   2) 生成人类可读的 Markdown 复盘快照 snapshots/复盘快照_YYYY-MM-DD.md
 *   3) 生成可筛选的 CSV 明细 snapshots/选股明细_YYYY-MM-DD.csv
 *   4) 维护 snapshots/LATEST.md 指向最新快照
 * 纯本地运行，不依赖网络；可每日自动更新后调用。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const DATA_PATH = path.join(ROOT, 'data', 'data.js');
const SNAP_DIR = path.join(ROOT, 'snapshots');

if (!fs.existsSync(DATA_PATH)) {
  console.error('找不到数据文件:', DATA_PATH);
  process.exit(1);
}
fs.mkdirSync(SNAP_DIR, { recursive: true });

// 用沙箱加载 data.js（文件形如 window.STOCK_DATA = {...}）
const sandbox = { window: {} };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(DATA_PATH, 'utf8'), sandbox, { filename: 'data.js' });
const D = sandbox.window.STOCK_DATA;
if (!D) { console.error('data.js 未导出 window.STOCK_DATA'); process.exit(1); }

// 加载扩展数据（人气榜/竞价/龙虎榜），可选
let EX = { auction: {}, lhb: {}, hotRank: {} };
const EX_PATH = path.join(ROOT, 'data', 'extra.js');
if (fs.existsSync(EX_PATH)) {
  try {
    const sb2 = { window: {} };
    vm.createContext(sb2);
    vm.runInContext(fs.readFileSync(EX_PATH, 'utf8'), sb2, { filename: 'extra.js' });
    EX = sb2.window.STOCK_EXTRA || EX;
  } catch (e) { /* 扩展数据缺失时降级为空 */ }
}

const date = (D.meta && D.meta.tradeDate) || 'unknown';
// 本地时间（UTC+8），避免 toISOString 的 UTC 时区偏差
const _now = new Date(Date.now() + 8 * 3600 * 1000);
const stamp = _now.toISOString().replace('T', ' ').slice(0, 19);

function n(v, d) { return v == null ? '—' : Number(v).toFixed(d == null ? 2 : d); }
function p(v) { return v == null ? '—' : (v >= 0 ? '+' : '') + Number(v).toFixed(2) + '%'; }
function gap(price, ma) { return (price == null || ma == null || ma === 0) ? null : (price - ma) / ma * 100; }
function gapTxt(price, ma) {
  const g = gap(price, ma);
  return g == null ? '—' : p(g);
}
// 距均线强度分级（A股：站上为强/红，跌破为弱/绿，这里用文字）
function strength(price, ma) {
  const g = gap(price, ma);
  if (g == null) return '待补充';
  if (g >= 3) return '强势站上';
  if (g > 0) return '站上';
  if (g > -2) return '刚跌破';
  return '深度跌破';
}
const FU = (EX.fundamentals || {}).stocks || {};
const IC = EX.industryChg || {};
const HIST = EX.history || {};
function fOf(code) { return FU[code] || null; }
function stockAbove(st, s) {
  const f = fOf(st.code);
  const line = s.key === 'ultra' ? 'ma5' : 'ma20';
  const mav = f ? f[line] : null;
  const price = f && f.close != null ? f.close : st.price;
  if (mav == null || price == null) return null;
  return price > mav;
}
function maLineSpec(s) {
  if (s.key === 'ultra') return [['ma5', '5'], ['ma20', '20']];
  if (s.key === 'short') return [['ma20', '20'], ['ma60', '60']];
  return [['ma20', '20'], ['ma60', '60'], ['ma250', '250']];
}
function trendEvalTxt(st) {
  const f = fOf(st.code), cv = chgPctOf(st);
  const ic = f ? (IC.industries || {})[f.industry] : null;
  const mc = IC.marketChg;
  if (cv == null || ic == null || mc == null) return '—';
  const bi = cv > ic, bm = cv > mc;
  return bi && bm ? '强于板块与大盘' : (bm ? '强于大盘' : (bi ? '强于板块' : '弱于板块与大盘'));
}
function diffOf(s) {
  const prev = (HIST.prevPools || {})[s.key] || [];
  const cur = (s.stocks || []).map(x => x.code);
  return {
    added: cur.filter(c => prev.indexOf(c) < 0),
    removed: prev.filter(c => cur.indexOf(c) < 0)
  };
}
// 扩展数据读取：同花顺人气榜真实排名 / 集合竞价分析 / 龙虎榜
function rankTxt(code) {
  const rk = (EX.hotRank || {})[code];
  return rk == null ? '榜外' : ('第' + rk + '名');
}
function auctionOf(code) {
  return (EX.auction || {})[code] || null;
}
function lhbTxt(code) {
  const reason = (EX.lhb || {})[code];
  return reason ? ('上榜·' + reason) : '—';
}
const FLOW = EX.flow || {};
function chgPctOf(st) { const c = (FLOW.chgPct || {})[st.code]; return c != null ? c : st.chg; }
function pctTxt(v) { return v == null ? '—' : ((v > 0 ? '+' : '') + Number(v).toFixed(2) + '%'); }
function flowOf(st, s) {
  if (s && s.key === 'etfBroad') return (FLOW.etfFlow || {})[st.code];
  return (FLOW.stockFlow || {})[st.code];
}
function flowTxt(v) { return v == null ? '—' : ((v > 0 ? '+' : '') + Number(v).toFixed(2)); }
// 均线形态：按周期指定均线组，用同花顺口径权威 MA 与收盘价逐条比较
function maShapeOf(st, s) {
  const f = fOf(st.code);
  const p = f && f.close != null ? f.close : ((FLOW.closePrice || {})[st.code] != null ? FLOW.closePrice[st.code] : st.price);
  const lines = [];
  maLineSpec(s).forEach(function (x) {
    const v = f ? f[x[0]] : null;
    if (v != null) lines.push({ short: x[1], v: v });
  });
  if (p == null || !lines.length) return '待补充';
  const up = lines.filter(l => p > l.v), down = lines.filter(l => p <= l.v);
  const shorts = arr => arr.map(l => l.short).join('/') + '日线';
  const ordered = lines.length >= 2 && lines.every((l, i) => i === 0 || lines[i - 1].v > l.v);
  if (!down.length && ordered && s.key === 'ultra') return '多头排列·站上' + shorts(up);
  if (!down.length) return '站上' + shorts(up);
  if (!up.length) return '跌破' + shorts(down);
  return '站上' + shorts(up) + '·跌破' + shorts(down);
}

// ---------- 1) 备份 data.js ----------
const bakName = 'data_' + date + '.js';
fs.copyFileSync(DATA_PATH, path.join(SNAP_DIR, bakName));

// ---------- 2) Markdown 快照 ----------
const L = [];
L.push('# 每日选股 · 复盘快照');
L.push('');
L.push('> **交易日**：' + date + '　|　**导出时间**：' + stamp + '　|　**数据源**：同花顺 App 口径');
L.push('');
L.push('> 本文件由本地脚本自动生成，为收盘数据的离线留存副本；与网站 `index.html` 同源。仅用于交易规则可视化与复盘，不构成投资建议。');
L.push('');
L.push('---');
L.push('');

// 大盘环境
const ov = D.overview || {};
L.push('## 一、大盘环境');
L.push('');
L.push('- **定性**：' + (ov.stance || '—') + '（' + (ov.aboveCount || 0) + '/' + (ov.totalCount || 4) + ' 核心指数站上20日线）');
L.push('- **仓位建议**：' + (ov.advice || '—'));
L.push('- **市场广度**：' + (ov.breadth || '—'));
L.push('');

// 复盘总结
const m = D.marketReview;
if (m) {
  L.push('## 二、大盘复盘总结（' + m.date + ' 对比 ' + m.prevDate + '）');
  L.push('');
  L.push('### ' + (m.headline || ''));
  L.push('');
  L.push('| 指标 | 数值 | 说明 |');
  L.push('|---|---|---|');
  (m.metrics || []).forEach(function (x) {
    L.push('| ' + x.label + ' | **' + x.value + '** | ' + x.sub + ' |');
  });
  L.push('');
  (m.paragraphs || []).forEach(function (p) { L.push(p + ''); L.push(''); });
  L.push('> ' + (m.sourceNote || ''));
  L.push('');
}

// 高关注博主复盘观点
const z = D.zhReview;
if (z && (z.bloggers || []).length) {
  L.push('## 二·附、高关注博主复盘观点（' + z.date + '）');
  L.push('');
  if (z.consensus) { L.push('**观点共识**：' + z.consensus); L.push(''); }
  const stanceMap = { bearish: '偏空', neutral: '中性', bullish: '偏多' };
  (z.bloggers || []).forEach(function (b) {
    L.push('- **' + b.name + '**（' + (b.platform || '') + ' · ' + (stanceMap[b.stance] || '中性') + '）：' + b.view + (b.link ? ' [原文](' + b.link + ')' : ''));
  });
  L.push('');
  if (z.divergence) { L.push('**分歧与启示**：' + z.divergence); L.push(''); }
  L.push('> ' + (z.sourceNote || ''));
  L.push('');
}

// 核心指数
L.push('## 三、核心指数（大盘风控仪表盘）');
L.push('');
L.push('| 指数 | 收盘 | 涨跌幅 | MA20 | 距MA20 | 信号 |');
L.push('|---|---:|---:|---:|---:|---|');
(D.moreIndices || []).forEach(function (x) {
  const above = x.close > x.ma20;
  L.push('| ' + x.name + ' | ' + n(x.close) + ' | ' + p(x.chg) + ' | ' + n(x.ma20) + ' | ' + gapTxt(x.close, x.ma20) + ' | ' + (above ? '站上·多头' : '跌破·空头') + ' |');
});
L.push('');

// 当日资金净流入 TOP5 板块
if ((FLOW.sectors || []).length) {
  L.push('## 三·附、当日主力净流入 TOP5 板块');
  L.push('');
  L.push('_' + (FLOW.date || date) + ' 收盘 · 同花顺 App「板块主力净流入」榜行业 / 概念 / 地域三大类板块混合按主力净流入(亿)降序前五；每板块标注类别并列出前3个股_');
  L.push('');
  L.push('_来源：同花顺 App「板块主力净流入」口径（超大单＋大单净额）· 东方财富同源三类板块/成分股主力净额榜 + 腾讯行情收盘核对_');
  L.push('');
  FLOW.sectors.forEach(function (sec, i) {
    L.push('**TOP ' + (i + 1) + ' · ' + sec.name + (sec.type ? '（' + sec.type + '）' : '') + '（主力净流入 +' + n(sec.net, 2) + ' 亿 · 板块涨跌幅 ' + p(sec.chg) + '）**');
    L.push('');
    L.push('| 个股 | 代码 | 收盘 | 涨跌幅 | 主力净流入(亿) |');
    L.push('|---|---|---:|---:|---:|');
    (sec.stocks || []).forEach(function (st) {
      L.push('| ' + st.name + ' | ' + st.code + ' | ' + n(st.price, 2) + ' | ' + p(st.chg) + ' | ' + (st.net >= 0 ? '+' : '') + n(st.net, 2) + ' |');
    });
    L.push('');
  });
  L.push('> ' + (FLOW.note || ''));
  L.push('');
}

// 高关注度ETF
L.push('## 四、高关注度ETF');
L.push('');
L.push('| ETF | 现价 | 涨跌幅 | 距MA5 | 5日线信号 | 距MA20 | 20日线信号 | 净流入资金(亿) |');
L.push('|---|---:|---:|---:|---|---:|---|---:|');
(D.focusEtfs || []).forEach(function (x) {
  const above = x.idxClose != null && x.idxMa20 != null && x.idxClose > x.idxMa20;
  const above5 = x.idxClose != null && x.idxMa5 != null && x.idxClose > x.idxMa5;
  const fl = (FLOW.etfFlow || {})[x.code];
  L.push('| ' + x.name + ' | ' + n(x.price, 3) + ' | ' + p(x.chg) + ' | ' + gapTxt(x.idxClose, x.idxMa5) + ' | ' + (above5 ? '站上MA5' : '跌破MA5') + ' | ' + gapTxt(x.idxClose, x.idxMa20) + ' | ' + (above ? '站上·多头' : '跌破·空头') + ' | ' + flowTxt(fl) + ' |');
});
L.push('');

// 各板块定制复盘列 + 名单前后对比
function capTxt(st) {
  const f = fOf(st.code);
  return f && f.cap != null ? (f.cap >= 10000 ? n(f.cap / 10000, 2) + '万亿' : n(f.cap, 2) + '亿') : '—';
}
function volTxt(st) {
  const f = fOf(st.code);
  if (!f || f.vol == null || f.volMa10 == null || f.volMa10 === 0) return '—';
  const r = (f.vol - f.volMa10) / f.volMa10 * 100;
  return n(f.vol, 2) + '亿（' + (r >= 0 ? '放量 +' : '缩量 ') + n(r, 1) + '% / 10日均 ' + n(f.volMa10, 2) + '亿）';
}
function metricTxt(st, key, threshold, mode) {
  const f = fOf(st.code);
  let v = f ? f[key] : null;
  if (v == null && (key === 'pledge' || key === 'div')) v = 0;
  if (v == null) return '—';
  const ok = mode === 'below' ? v < threshold : v > threshold;
  return n(v, 2) + '%（' + (mode === 'below'
    ? (ok ? '低于' : '高于') + threshold + '% · ' + (ok ? '达标' : '超标')
    : (ok ? '高于' : '低于') + threshold + '% · ' + (ok ? '达标' : '不达标')) + '）';
}
function indTxt(st) { const f = fOf(st.code); return f && f.industry ? f.industry : '—'; }
function aucTxtOf(st) { const a = auctionOf(st.code); return a ? (a.level + '（' + a.why + '）') : '—'; }
function nameOf(code) {
  for (const s of (D.screens || [])) for (const st of (s.stocks || [])) if (st.code === code) return st.name;
  const all = EX.allStocks || [];
  for (const x of all) if (x.c === code) return x.n;
  return code;
}
function colSpec(s) {
  const base = [
    ['代码', st => st.code], ['名称', st => st.name],
    ['现价', st => n(st.price, 3)], ['涨跌幅', st => pctTxt(chgPctOf(st))]
  ];
  const cap = ['总市值', capTxt];
  const vol = ['成交量', volTxt];
  const flow = ['资金流入(亿)', st => flowTxt(flowOf(st, s))];
  const ma = ['均线形态', st => maShapeOf(st, s)];
  const rank = ['热度排名', st => rankTxt(st.code)];
  const ind = ['所属行业', indTxt];
  const turn = ['日均换手率', st => metricTxt(st, 'turnAvg5', s.key === 'long' ? 1 : 5, 'above')];
  if (s.key === 'ultra') return base.concat([
    ['开盘涨幅', st => { const a = auctionOf(st.code); return a && a.gap != null ? p(a.gap) : '—'; }],
    ['集合竞价分析', aucTxtOf], rank, ['龙虎榜', st => lhbTxt(st.code)], flow, ma
  ]);
  if (s.key === 'short') return base.concat([cap, vol, rank, ind, flow, turn, ma]);
  if (s.key === 'mid') return base.concat([cap, vol, ['走势评价', st => trendEvalTxt(st)], ind, flow, turn, ma]);
  return base.concat([
    cap, ['资产负债率', st => metricTxt(st, 'debt', 50, 'below')],
    ['股权质押', st => metricTxt(st, 'pledge', 50, 'below')],
    ['股息率', st => metricTxt(st, 'div', 3, 'above')], flow, turn, ma
  ]);
}
L.push('## 五、分层选股（按周期定制复盘列 · 现价与均线均为同花顺口径收盘核对值）');
L.push('');
(D.screens || []).forEach(function (s) {
  const d = diffOf(s);
  const above = (s.stocks || []).filter(function (st) { return stockAbove(st, s) === true; });
  L.push('### ' + s.name + '（' + s.level + ' · ' + s.period + '）— 多头 ' + above.length + '/' + s.stocks.length);
  L.push('');
  L.push('> ' + s.logic);
  L.push('');
  L.push('**名单前后对比**（较 ' + (HIST.prevDate || '上一复盘日') + ' 复盘）：新纳入 ' + d.added.length + ' 只 · 剔除 ' + d.removed.length + ' 只 · 留存 ' + (s.stocks.length - d.added.length) + ' 只');
  L.push('');
  if (d.added.length) L.push('> ＋ 新纳入：' + d.added.map(c => nameOf(c) + '(' + c + ')').join('、'));
  if (d.removed.length) L.push('> － 已剔除：' + d.removed.map(c => nameOf(c) + '(' + c + ')').join('、'));
  if (d.added.length || d.removed.length) L.push('');
  const spec = colSpec(s);
  L.push('| ' + spec.map(x => x[0]).join(' | ') + ' |');
  L.push('|' + spec.map(() => '---').join('|') + '|');
  (s.stocks || []).forEach(function (st) {
    L.push('| ' + spec.map(x => x[1](st)).join(' | ') + ' |');
  });
  L.push('');
  L.push('**风控**：' + s.risk);
  L.push('');
});

// 交易纪律
const r = D.rules || {};
L.push('## 六、交易纪律速查');
L.push('');
L.push('> **核心铁律**：' + (r.core || ''));
L.push('');
(r.breaks || []).forEach(function (b) { L.push('- **' + b.title + '**：' + b.text); });
L.push('');
(r.entry || []).forEach(function (e) { L.push('- ' + e); });
L.push('');
L.push('---');
L.push('');
L.push('_数据来源：同花顺 App 口径（同花顺盘面 / 官方日线 / 资金流向 / 人气榜）· 热度排名取自同花顺官方人气榜（收盘后当日排名，第1名即第1名）· 仅供复盘参考，不构成投资建议_');

const md = L.join('\n');
const mdName = '复盘快照_' + date + '.md';
fs.writeFileSync(path.join(SNAP_DIR, mdName), md, 'utf8');

// ---------- 3) CSV 明细（摊平全部标的） ----------
function csvCell(v) {
  if (v == null) return '';
  const s = String(v);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
const rows = [];
rows.push(['板块', '代码', '名称', '现价', '涨跌幅%', '总市值(亿)', '资产负债率%', '股权质押%', '股息率%',
  '成交量(亿)', '10日均量(亿)', '日均换手率%', '所属行业', '走势评价', '热度排名', '龙虎榜',
  '集合竞价判断', '资金流入(亿)', '均线形态', '对比状态']);
(D.screens || []).forEach(function (s) {
  const d = diffOf(s);
  (s.stocks || []).forEach(function (st) {
    const au = auctionOf(st.code);
    const cv = chgPctOf(st);
    const fl = flowOf(st, s);
    const f = fOf(st.code) || {};
    rows.push([
      s.name, st.code, st.name,
      st.price == null ? '' : Number(st.price).toFixed(3),
      cv == null ? '' : Number(cv).toFixed(2),
      f.cap == null ? '' : Number(f.cap).toFixed(2),
      f.debt == null ? '' : Number(f.debt).toFixed(2),
      f.pledge == null ? 0 : Number(f.pledge).toFixed(2),
      f.div == null ? 0 : Number(f.div).toFixed(2),
      f.vol == null ? '' : Number(f.vol).toFixed(4),
      f.volMa10 == null ? '' : Number(f.volMa10).toFixed(4),
      f.turnAvg5 == null ? '' : Number(f.turnAvg5).toFixed(2),
      f.industry || '',
      s.key === 'mid' ? trendEvalTxt(st) : '',
      rankTxt(st.code),
      lhbTxt(st.code),
      au ? au.level : '',
      fl == null ? '' : Number(fl).toFixed(2),
      maShapeOf(st, s),
      d.added.indexOf(st.code) >= 0 ? '新纳入' : '留存'
    ]);
  });
  // 被剔除的标的也留一行，便于复盘前后对比
  d.removed.forEach(function (code) {
    rows.push([s.name, code, nameOf(code), '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '已剔除']);
  });
});
const csv = '\uFEFF' + rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n');
const csvName = '选股明细_' + date + '.csv';
fs.writeFileSync(path.join(SNAP_DIR, csvName), csv, 'utf8');

// ---------- 4) LATEST 指针 ----------
fs.writeFileSync(path.join(SNAP_DIR, 'LATEST.md'),
  '# 最新快照\n\n交易日：' + date + '\n\n- 复盘快照：[' + mdName + '](' + mdName + ')\n- 选股明细：[' + csvName + '](' + csvName + ')\n- 数据备份：[' + bakName + '](' + bakName + ')\n',
  'utf8');

console.log('EXPORT_OK');
console.log('交易日:', date);
console.log('备份:', bakName);
console.log('快照:', mdName);
console.log('明细:', csvName);
console.log('板块数:', (D.screens || []).length, '标的数:', rows.length - 1);
