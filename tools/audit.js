// 每日数据准确性自核对：node tools/audit.js
// 校验 data.js / extra.js / flow.json / fundamentals.json 等口径是否一致，输出 AUDIT_OK 或 AUDIT_FAIL。
// 每日自动更新后必须运行，失败项须修正后再发布链接。
const fs = require('fs');
const path = require('path');
global.window = {};
require('../data/data.js');
require('../data/extra.js');
const D = window.STOCK_DATA, E = window.STOCK_EXTRA;
const F = E.flow || {}, FUND = (E.fundamentals || {}).stocks || {}, MD = (E.maData || {}).stocks || {};

let pass = 0; const fails = [];
function ck(name, ok, detail) { if (ok) pass++; else fails.push(name + (detail ? ' -> ' + detail : '')); }
function num(x) { return typeof x === 'number' && isFinite(x); }
function near(a, b, eps) { return num(a) && num(b) && Math.abs(a - b) <= (eps == null ? 0.011 : eps); }

// 1. 基础结构
ck('meta.tradeDate 与数据日期一致', D.meta.tradeDate === F.date && D.meta.tradeDate === (E.fundamentals || {}).date && D.meta.tradeDate === (E.industryChg || {}).date,
  [D.meta.tradeDate, F.date, (E.fundamentals || {}).date, (E.industryChg || {}).date].join('/'));
ck('extra.js 全字段齐全', ['allStocks','auction','lhb','hotRank','hotDetail','flow','maData','fundamentals','industryChg','history','compliance'].every(k => E[k] != null));
ck('allStocks > 5000', (E.allStocks || []).length > 5000, String((E.allStocks || []).length));
ck('screens 固定4个板块', D.screens.length === 4 && D.screens.map(s => s.key).join(',') === 'ultra,short,mid,long', D.screens.map(s => s.key).join(','));
ck('无 etfBroad/etfIndustry', !D.screens.some(s => /etfBroad|etfIndustry/.test(s.key)));

const pool = {}; let stockCnt = 0;
D.screens.forEach(s => s.stocks.forEach(x => { pool[x.code] = x.name; stockCnt++; }));
const codes = Object.keys(pool);

// 2. 分层选股：收盘价必须与同花顺口径 fundamentals 一致
let pxBad = [], fldBad = [], chgBad = [], ma5Bad = [];
codes.forEach(c => {
  const st = D.screens.reduce((a, s) => a || s.stocks.filter(x => x.code === c)[0], null);
  const f = FUND[c];
  if (!f) { fldBad.push(c + '(缺FUND)'); return; }
  if (!near(st.price, f.close, 0.005)) pxBad.push(c + ':' + st.price + '≠' + f.close);
  ['cap','vol','volMa10','turnAvg5','chg','prevClose','industry','ma5','ma20','ma60'].forEach(k => {
    if (f[k] == null || (typeof f[k] === 'number' && !isFinite(f[k]))) fldBad.push(c + '.' + k);
  });
  if (!near(f.close, f.prevClose * (1 + f.chg / 100), 0.02)) chgBad.push(c + ':' + f.close + '/' + f.prevClose + '/' + f.chg);
  if (MD[c] && !near(MD[c].ma5, f.ma5, 0.005)) ma5Bad.push(c + ':' + MD[c].ma5 + '≠' + f.ma5);
});
ck('选股池现价=同花顺口径收盘价', pxBad.length === 0, pxBad.slice(0, 6).join(' '));
ck('fundamentals 字段齐全', fldBad.length === 0, fldBad.slice(0, 8).join(' '));
ck('涨跌幅=(收盘-前收)/前收', chgBad.length === 0, chgBad.slice(0, 6).join(' '));
ck('MA5 与 maData 一致', ma5Bad.length === 0, ma5Bad.slice(0, 6).join(' '));
ck('fundamentals 覆盖全池', codes.every(c => FUND[c]), 'pool=' + codes.length + ' fund=' + Object.keys(FUND).length);

// 3. flow.json 与 fundamentals 口径一致
let fcBad = [], fpBad = [];
Object.keys(FUND).forEach(c => {
  if (F.chgPct && F.chgPct[c] != null && !near(F.chgPct[c], FUND[c].chg, 0.02)) fcBad.push(c + ':' + F.chgPct[c] + '≠' + FUND[c].chg);
  if (F.closePrice && F.closePrice[c] != null && !near(F.closePrice[c], FUND[c].close, 0.005)) fpBad.push(c + ':' + F.closePrice[c] + '≠' + FUND[c].close);
});
ck('flow.chgPct 与收盘涨跌幅一致', fcBad.length === 0, fcBad.slice(0, 6).join(' '));
ck('flow.closePrice 与收盘价一致', fpBad.length === 0, fpBad.slice(0, 6).join(' '));

// 4. 资金净流入 TOP5 板块（同花顺 App「板块主力净流入」：行业/概念/地域三大类混合）
const secs = F.sectors || [];
const SECTOR_TYPES = ['行业', '概念', '地域'];
ck('TOP5 板块数量=5', secs.length === 5, String(secs.length));
ck('TOP5 均为东财同源 BK 板块且标注类别',
  secs.every(s => /^BK\d{4}$/.test(String(s.code || '')) && SECTOR_TYPES.indexOf(s.type) >= 0),
  secs.map(s => s.name + '/' + s.code + '/' + s.type).join(' '));
ck('TOP5 按净额降序', secs.every((s, i) => i === 0 || secs[i - 1].net >= s.net), secs.map(s => s.net).join(','));
ck('TOP5 为行业/概念/地域三大类混合榜', /三大类/.test(F.note || '') && /三大类/.test(F.source || ''), (F.note || '').slice(0, 80));
ck('TOP5 无申万旧口径名', !secs.some(s => /Ⅱ/.test(s.name)));
ck('每板块3只且按净额降序', secs.every(s => (s.stocks || []).length === 3 && s.stocks.every((t, i) => i === 0 || s.stocks[i - 1].net >= t.net)));
ck('板块个股价格/涨跌幅为收盘值', secs.every(s => s.stocks.every(t => num(t.price) && num(t.chg) && num(t.net))));
ck('板块涨跌幅已填写', secs.every(s => num(s.chg)));

// 5. 行业涨跌幅基准
const ind = (E.industryChg || {}).industries || {};
ck('行业涨跌幅31项', Object.keys(ind).length === 31, String(Object.keys(ind).length));
ck('大盘基准涨跌幅合理', num((E.industryChg || {}).marketChg) && Math.abs((E.industryChg || {}).marketChg) < 10);
let indBad = [];
codes.forEach(c => { if (FUND[c] && FUND[c].industry && !(FUND[c].industry in ind)) indBad.push(c + ':' + FUND[c].industry); });
ck('选股池行业均在基准表中', indBad.length === 0, indBad.slice(0, 8).join(' '));

// 6. 人气榜 / 龙虎榜 / 竞价 / 合规 / 名单快照
const hr = E.hotRank || {};
ck('人气榜前100', Object.keys(hr).length === 100 && Object.keys(hr).every(c => hr[c] >= 1 && hr[c] <= 100), String(Object.keys(hr).length));
ck('龙虎榜数据非空', Object.keys(E.lhb || {}).length > 0);
ck('集合竞价数据非空', Object.keys(E.auction || {}).length > 0);
ck('合规核查 clean', (E.compliance || {}).clean === true);
ck('剔除标的确不在池内', ((E.compliance || {}).excluded || []).every(x => !(x.code in pool)));
ck('超短板块无跌破5日线/人气榜外', D.screens[0].stocks.every(x => {
  const f = FUND[x.code]; return f && f.ma5 != null && f.close >= f.ma5 && hr[x.code] != null;
}));
ck('全池无ST/退', codes.every(c => !/ST|退|\*/i.test(pool[c])));
const hist = E.history || {}, pp = hist.prevPools || {};
ck('名单快照恰4个板块且无已删除ETF板块', ['ultra','short','mid','long'].every(k => Array.isArray(pp[k])) && Object.keys(pp).length === 4 && !pp.etfBroad && !pp.etfIndustry, Object.keys(pp).join(','));
ck('对比基准为前一交易日', hist.prevDate != null && hist.prevDate < D.meta.tradeDate
  && hist.prevDate === D.marketReview.prevDate, String(hist.prevDate));

// 6b. 同花顺 App 口径落地核对
ck('主数据源标注为同花顺 App 口径', /同花顺 App 口径/.test(D.meta.source || ''), D.meta.source);
ck('资金榜指标为主力净流入', F.metric === '主力净流入', String(F.metric));
ck('资金流说明无 iFinD 残留', !/iFinD/.test(F.note || '') && !/iFinD/.test(F.source || ''), (F.note || '').slice(0, 80));
ck('分层选股资金流入每日更新', F.stockFlowDate === D.meta.tradeDate && Object.keys(F.stockFlow || {}).length > 20,
  String(F.stockFlowDate) + '/' + Object.keys(F.stockFlow || {}).length);
ck('大盘概览为同花顺 App 盘面口径', /同花顺 App 盘面口径/.test((D.overview || {}).breadth || ''), (D.overview || {}).breadth);
ck('大盘复盘注明同花顺 App 口径', /同花顺 App 口径/.test((D.marketReview || {}).sourceNote || ''), (D.marketReview || {}).sourceNote);
ck('ETF 采用东方财富主力净额', Object.keys(F.etfFlow || {}).length >= 3 && /东方财富/.test(F.etfFlowSource || ''), String(Object.keys(F.etfFlow || {}).length));
// App 榜单快照是「用户按交易日核对」的校准数据，只在快照日期 == 当前交易日时才强制比对。
// 历史快照（如 2026-12-24）不能阻塞后续交易日的自动更新，否则每天 AUDIT_FAIL → 不提交、不发邮件。
var appSnap = require('../data/appFlowSnapshot.json');
if (appSnap.date === D.meta.tradeDate) {
  ck('资金榜与 App 快照数值一致', (function(){
    var a = appSnap.sectors || [], b = F.sectors || [];
    return a.length === 5 && b.length === 5 && a.every(function(x,i){ return x.name === b[i].name && x.type === b[i].type && Math.abs(x.net - b[i].net) < 0.005; });
  })(), appSnap.date);
} else {
  console.log('NOTE 当日无 App 榜单核对快照（最近快照 ' + appSnap.date + '），跳过快照数值比对，按同源数据正常核对');
}

// 7. 复盘内容完整性
ck('大盘复盘 metrics4/paragraphs5', (D.marketReview.metrics || []).length === 4 && (D.marketReview.paragraphs || []).length === 5);
ck('博主观点6-10位且均有链接', (D.zhReview.bloggers || []).length >= 6 && (D.zhReview.bloggers || []).every(b => b.name && b.view && /^https?:\/\//.test(b.link || '')), String((D.zhReview.bloggers || []).length));
ck('博主观点含社交平台', (D.zhReview.bloggers || []).some(b => /微博|雪球|股吧|财富号|抖音|小红书/.test(b.platform || '')));
ck('四大指数/四宫格数据齐全', (D.moreIndices || []).length === 4 && D.moreIndices.every(x => num(x.close) && num(x.chg) && num(x.ma20)));
ck('高关注ETF 4只', (D.focusEtfs || []).length === 4);

console.log('通过 ' + pass + '/' + (pass + fails.length));
if (fails.length) { console.log('AUDIT_FAIL'); fails.forEach(f => console.log('  [FAIL] ' + f)); process.exit(1); }
console.log('AUDIT_OK  交易日=' + D.meta.tradeDate + '  标的=' + codes.length + '  快照=' + stockCnt + '  TOP5=' + secs.map(s => s.name + '+' + s.net).join(' | '));
