(function () {
  'use strict';

  var D = window.STOCK_DATA;
  if (!D) { document.body.innerHTML = '<p style="padding:40px">数据加载失败，请确认 data/data.js 存在。</p>'; return; }

  var E = window.STOCK_EXTRA || { allStocks: [], auction: {}, lhb: {}, hotRank: {}, hotDetail: {}, flow: {} };
  var F = E.flow || {};
  var FU = (E.fundamentals || {}).stocks || {};   // 同花顺口径核对后的基本面/量能/均线权威数据
  var IC = E.industryChg || {};                    // 申万一级行业当日涨跌幅 + 大盘基准
  var HIST = E.history || {};                      // 前一交易日名单（用于新纳入/剔除对比）
  var fu = function (code) { return FU[code] || null; };

  var $ = function (id) { return document.getElementById(id); };
  var fmt = function (n, d) { return n == null ? '—' : Number(n).toFixed(d == null ? 2 : d); };
  var pct = function (n) { return (n == null ? '—' : (n >= 0 ? '+' : '') + fmt(n, 2) + '%'); };
  var cls = function (n) { return n == null ? 'flat' : (n >= 0 ? 'up' : 'down'); };
  // 同花顺官方移动端库 mobileweb-lib 的 jumpFenshi(stockcode, marketid) 实现：
  //   client://client.html?action=ymtz^stockcode=<code>^marketid=<market>^webid=2205
  // 即参数用 ^ 分隔、webid 2205 = 分时页（2216 = K线页）。
  // 市场号：16=沪市指数(1A0001/1B0688)，32=深市指数(399001/399006)，
  //         17=沪市A股，33=深市A股，151=北交所。指数必须用同花顺指数代码，
  //         不能把 1A0001 简化成 000001（那是平安银行）。
  function thsTarget(code) {
    var c = String(code == null ? '' : code).trim().toUpperCase();
    if (/^1[AB]\d{4}$/.test(c)) {
      return { code: c, market: '16', web: 'https://stockpage.10jqka.com.cn/' + c + '/' };
    }
    if (/^(399|899)\d{3}$/.test(c)) {
      return { code: c, market: '32', web: 'https://stockpage.10jqka.com.cn/' + c + '/' };
    }
    c = c.replace(/\D/g, '').slice(-6);
    var m = /^6\d{5}$/.test(c) ? '17' : (/^(4|8|92)/.test(c) ? '151' : '33');
    return { code: c, market: m, web: 'https://stockpage.10jqka.com.cn/' + c + '/' };
  }
  // ---------- 同花顺 App 唤起：手机 / iPad 点击直达对应分时走势图 ----------
  // 官方外部唤起（backWash 回流机制）格式为 amihexin://url=<urlencoded client 协议>：
  // backWash_v5.1.js 中 open() 把 http_build_query({url:'client.html?...^...'}) 拼到
  // scheme 后，并通过应用宝 android_scheme/ios_scheme 传给 App，App 取出 url 参数
  // 按 client 协议执行。旧版 amihexin://webid=2205&stockcode=... 不在官方协议里，
  // 只会被 App 当成无参数 scheme 打开首页。
  function thsClientProto(t) {
    return 'client.html?action=ymtz^stockcode=' + t.code + '^marketid=' + t.market + '^webid=2205';
  }
  function thsAppUrl(t) {
    return 'amihexin://url=' + encodeURIComponent(thsClientProto(t));
  }
  var THS_MOBILE = /iPhone|iPad|iPod|Android|HarmonyOS/i.test(navigator.userAgent);
  var THS_IOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
  // 手机 / iPad：站内所有链接的 href 本身就是同花顺 App 分时图协议，不产生网页版行情跳转；
  // 电脑端：保留同花顺网页版走势图作为兜底（用户确认口径）。
  var thsq = function (code) {
    var t = thsTarget(code);
    return THS_MOBILE ? thsAppUrl(t) : t.web;
  };
  // 只读诊断接口，便于手机环境实测核对每个标的最终构造的协议串
  window.__THS_JUMP__ = { target: thsTarget, proto: thsClientProto, appUrl: thsAppUrl };
  document.addEventListener('click', function (ev) {
    if (!THS_MOBILE || ev.defaultPrevented || ev.metaKey || ev.ctrlKey) return;
    var node = ev.target;
    var a = node && node.closest ? node.closest('a[href^="amihexin://"]') : null;
    if (!a) return;
    var href = a.getAttribute('href') || '';
    ev.preventDefault();
    var proto = '';
    var m = href.match(/^amihexin:\/\/url=(.+)$/);
    if (m) { try { proto = decodeURIComponent(m[1]); } catch (err) { proto = m[1]; } }
    if (!proto) { try { window.location.href = href; } catch (err) { /* 忽略 */ } return; }
    // 依次尝试官方 App 协议，全部只指向同花顺 App（不打开网页版分时图）：
    // 1) 官方回流 scheme  2) 官方 jumpFenshi 原生协议  3) iOS 官方 Universal Link
    var candidates = [href, 'client://' + proto];
    if (THS_IOS) {
      candidates.push('https://backwash.10jqka.com.cn/universalLink/sjcg.html?url=' + encodeURIComponent(proto));
    }
    window.__THS_JUMP__.lastCandidates = candidates;
    var i = 0;
    function tryNext() {
      if (document.hidden || i >= candidates.length) return;
      try { window.location.href = candidates[i++]; } catch (err) { /* 忽略 */ }
      if (i < candidates.length) setTimeout(tryNext, 1100);
    }
    tryNext();
  }, true);

  // ---------- 顶部信息 ----------
  $('tradeDate').textContent = D.meta.tradeDate;
  $('footDate').textContent = D.meta.tradeDate;
  $('footTime').textContent = D.meta.updateTime;
  $('footRankNote').textContent = D.meta.rankNote;
  $('coreRule').textContent = D.rules.core;

  // ---------- 数据新鲜度警示 ----------
  function dayDiff(tradeDate) {
    var t = new Date(tradeDate + 'T00:00:00+08:00');
    var now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((today - t) / 86400000);
  }
  function renderFreshness() {
    var bar = $('freshnessBar');
    var diff = dayDiff(D.meta.tradeDate);
    var warn = diff >= 1;
    bar.className = 'freshness-bar ' + (warn ? 'stale' : 'fresh');
    var icon = warn ? '⚠' : '✓';
    var title = warn
      ? '数据为最近交易日 ' + D.meta.tradeDate + ' 的收盘快照，距今 ' + diff + ' 天'
      : '数据为今日 ' + D.meta.tradeDate + ' 收盘快照';
    var tip = warn
      ? '盘中行情未落库，请勿用旧数据做当日实时决策；开盘前请以同花顺实时行情为准，收盘后 17:00 本页自动更新。'
      : '数据已同步至最新交易日，可据此做收盘复盘；盘中实时行情仍以同花顺终端为准。';
    bar.innerHTML = '<span class="fb-icon">' + icon + '</span>' +
      '<span class="fb-title">' + title + '</span>' +
      '<span class="fb-tip">' + tip + '</span>' +
      '<span class=" fb-date">数据日 ' + D.meta.tradeDate + '</span>';
  }

  // ---------- 距均线幅度（信号强度） ----------
  function gapPct(price, ma) {
    if (price == null || ma == null || ma === 0) return null;
    return (price - ma) / ma * 100;
  }
  function gapLabel(price, ma) {
    var g = gapPct(price, ma);
    if (g == null) return '—';
    return (g >= 0 ? '+' : '') + g.toFixed(2) + '%';
  }
  function gapStrength(price, ma) {
    var g = gapPct(price, ma);
    if (g == null) return '';
    if (g >= 3) return '强势';
    if (g > 0) return '偏强';
    if (g > -2) return '临界';
    return '弱势';
  }

  // ---------- 大盘风控 ----------
  function renderMarket() {
    var grid = $('indexGrid');
    grid.innerHTML = '';
    (D.moreIndices || []).forEach(function (idx) {
      var above = idx.close > idx.ma20;
      var card = document.createElement('a');
      card.className = 'index-card ' + (idx.chg >= 0 ? 'up' : 'down');
      card.href = thsq(idx.code);
      card.target = '_blank';
      card.rel = 'noopener';
      card.title = '在同花顺查看 ' + idx.name + ' 走势图';
      card.innerHTML =
        '<div class="idx-top"><span class="idx-name">' + idx.name + '</span><span class="idx-code">' + (idx.displayCode || idx.code) + '</span></div>' +
        '<div class="idx-close ' + cls(idx.chg) + '">' + fmt(idx.close) + '</div>' +
        '<div class="idx-chg ' + cls(idx.chg) + '">' + pct(idx.chg) + '</div>' +
        '<div class="idx-ma"><span>MA20 <b class="num">' + fmt(idx.ma20) + '</b></span><span>MA60 <b class="num">' + fmt(idx.ma60) + '</b></span></div>' +
        '<div class="idx-gap"><span class="gap-label">距MA20</span><b class="' + cls(gapPct(idx.close, idx.ma20)) + '">' + gapLabel(idx.close, idx.ma20) + '</b><span class="gap-strength ' + (above ? 'above' : 'below') + '">' + gapStrength(idx.close, idx.ma20) + '</span></div>' +
        '<span class="idx-signal ' + (above ? 'above' : 'below') + '">' + (above ? '● 站上20日线' : '● 跌破20日线') + '</span>' +
        '<span class="idx-goto">看走势 ↗</span>';
      grid.appendChild(card);
    });

    var pill = $('stancePill');
    pill.textContent = D.overview.stance;
    pill.className = 'stance-pill ' + (D.overview.stanceLevel || 'caution');

    // 原「仓位建议 · N/4 核心指数站上20日线」内容已移除，此框现承载「今日环境判定」
    renderEnvVerdict();
  }

  // ---------- 当日资金净流入 TOP5 板块（替代原今日操作速览） ----------
  function renderSectorFlow() {
    var grid = $('sectorFlowGrid');
    if (!grid) return;
    var date = F.date || D.meta.tradeDate;
    $('sectorFlowDate').textContent = date + ' 收盘';
    var sectors = F.sectors || [];
    if (!sectors.length) { grid.innerHTML = '<div class="num-muted">资金流向数据待更新</div>'; return; }

    grid.innerHTML = sectors.map(function (sec, i) {
      var stocksHtml = (sec.stocks || []).map(function (st) {
        var netCls = st.net >= 0 ? '' : ' neg';
        var netTxt = (st.net >= 0 ? '+' : '') + fmt(st.net, 2);
        var chgHtml = st.chg != null
          ? '<span class="sf-chg ' + (st.chg >= 0 ? 'up' : 'down') + '">' + pct(st.chg) + '</span>'
          : '';
        return '<div class="sf-stock">' +
          '<span class="sfs-name"><a href="' + thsq(st.code) + '" target="_blank" rel="noopener" title="同花顺查看">' + st.name + '</a>' + chgHtml + '</span>' +
          '<span class="sfs-net' + netCls + '">' + netTxt + '亿</span>' +
          '</div>';
      }).join('');
      var typeCls = { '行业': 'ty-industry', '概念': 'ty-concept', '地域': 'ty-region' };
      return '<div class="sf-col">' +
        '<div class="sf-head">' +
        '<span class="sf-rank r' + (i + 1) + '">TOP ' + (i + 1) + '</span>' +
        '<div class="sf-title"><span class="sf-name">' + sec.name + '</span>' +
        (sec.type ? '<span class="sf-type ' + (typeCls[sec.type] || '') + '">' + sec.type + '</span>' : '') +
        '</div>' +
        '<span class="sf-net">' + (sec.net >= 0 ? '+' : '') + fmt(sec.net, 2) + '<small>亿</small></span>' +
        '</div>' +
        '<div class="sf-stocks">' + stocksHtml + '</div>' +
        '</div>';
    }).join('');
    $('sectorFlowNote').textContent = F.note || '';
  }

  // ---------- 每日复盘工作台 ----------
  function renderReview() {
    // 今日环境判定已迁移至大盘风控仪表盘（adviceBox）
    renderSummary();
    renderZhReview();
  }

  function renderEnvVerdict() {
    var idxs = D.moreIndices || D.indices;
    var above = idxs.filter(function (x) { return x.close > x.ma20; }).length;
    var total = idxs.length;
    var ups = idxs.filter(function (x) { return x.chg >= 0; }).length;
    var ratio = above / total;
    var level, verdict, note;

    if (ratio >= 0.75) {
      level = 'positive';
      verdict = '强势 · 顺势参与';
      note = '多数宽基站上20日线，趋势偏多。可择优布局站上20日线且5/20日线金叉向上的标的，仍严格执行个股止损。';
    } else if (ratio >= 0.5) {
      level = 'caution';
      verdict = '分化 · 谨慎参与';
      note = '指数多空参半，结构性行情。只做站上20日线的强势方向，控制仓位，不逆势补跌破的品种。';
    } else if (ratio >= 0.25) {
      level = 'caution';
      verdict = '偏弱 · 防守为主';
      note = '多数宽基在20日线下方，按纪律应降低仓位。轻仓者可持有观察，严禁加仓；等待金叉或走平信号。';
    } else {
      level = 'defensive';
      verdict = '弱势 · 空仓规避';
      note = '四大指数全面跌破20日线，空头行情。按体系应空仓或极低仓位，停止逆势操作，等待趋势修复。';
    }

    var box = $('adviceBox');
    box.className = 'advice-box env-card';
    box.innerHTML =
      '<div class="ab-title">今日环境判定 <span class="rc-auto">自动</span></div>' +
      '<div class="env-verdict ' + level + '" id="envVerdict">' + verdict + '</div>' +
      '<div class="env-metrics" id="envMetrics">' +
        '<div class="env-metric"><div class="em-val">' + above + '/' + total + '</div><div class="em-label">站上20日线</div></div>' +
        '<div class="env-metric"><div class="em-val ' + (ups >= total / 2 ? 'up' : 'down') + '">' + ups + '/' + total + '</div><div class="em-label">今日上涨</div></div>' +
        '<div class="env-metric"><div class="em-val flat">' + fmt(ratio * 100, 0) + '%</div><div class="em-label">多头占比</div></div>' +
      '</div>' +
      '<div class="env-note" id="envNote">' + note + '</div>';
  }

  function escHtml(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function richSummaryText(s) {
    var h = escHtml(s);
    h = h.replace(/(上涨\s*\d+\s*家|涨停\s*\d+\s*家)/g, '<span class="txt-up">$1</span>');
    h = h.replace(/(下跌\s*\d+\s*家|跌停\s*\d+\s*家)/g, '<span class="txt-down">$1</span>');
    return h;
  }
  function richMetricValue(label, value) {
    var v = escHtml(value);
    if (/涨停\s*\/\s*跌停|上涨\s*\/\s*下跌/.test(label || '')) {
      var parts = String(value || '').split('/');
      if (parts.length === 2) {
        return '<span class="txt-up">' + escHtml(parts[0].trim()) + '</span> / ' +
               '<span class="txt-down">' + escHtml(parts[1].trim()) + '</span>';
      }
    }
    return v;
  }

  function renderSummary() {
    var m = D.marketReview;
    if (!m) { $('summaryCard').style.display = 'none'; return; }
    $('reviewDateRange').textContent = m.date + ' 对比 ' + m.prevDate;

    var hero = $('summaryHero');
    hero.className = 'summary-hero ' + (m.tone || 'neutral');
    hero.innerHTML = richSummaryText(m.headline);

    $('summaryMetrics').innerHTML = (m.metrics || []).map(function (x) {
      return '<div class="sm-card">' +
        '<div class="sm-label">' + escHtml(x.label) + '</div>' +
        '<div class="sm-value ' + (x.tone || 'flat') + '">' + richMetricValue(x.label, x.value) + '</div>' +
        '<div class="sm-sub">' + escHtml(x.sub) + '</div>' +
        '</div>';
    }).join('');

    $('summaryBody').innerHTML = (m.paragraphs || []).map(function (p) {
      return '<div class="sb-line">' + richSummaryText(p) + '</div>';
    }).join('');

    $('summarySource').textContent = m.sourceNote || '';
  }

  // ---------- 高关注博主复盘观点 ----------
  function renderZhReview() {
    var z = D.zhReview;
    if (!z || !(z.bloggers || []).length) { $('zhReviewCard').style.display = 'none'; return; }
    $('zhReviewDate').textContent = z.date + ' 复盘';

    $('zhConsensus').innerHTML = z.consensus
      ? '<span class="zc-tag">观点共识</span><span class="zc-text">' + z.consensus + '</span>'
      : '';

    var stanceLabel = { bearish: '偏空', neutral: '中性', bullish: '偏多' };
    $('zhList').innerHTML = z.bloggers.map(function (b) {
      var st = stanceLabel[b.stance] || '中性';
      var stCls = b.stance || 'neutral';
      var nameHtml = b.link
        ? '<a class="zb-name" href="' + b.link + '" target="_blank" rel="noopener" title="查看原文">' + b.name + ' ↗</a>'
        : '<span class="zb-name">' + b.name + '</span>';
      return '<div class="zh-blogger">' +
        '<div class="zb-head">' + nameHtml +
        '<span class="zb-platform">' + (b.platform || '') + '</span>' +
        '<span class="zb-stance ' + stCls + '">' + st + '</span></div>' +
        '<p class="zb-view">' + b.view + '</p>' +
        '</div>';
    }).join('');

    $('zhDivergence').innerHTML = z.divergence
      ? '<span class="zd-tag">分歧与启示</span><span class="zd-text">' + z.divergence + '</span>'
      : '';
    $('zhSource').textContent = z.sourceNote || '';
  }

  $('copyReviewBtn').addEventListener('click', function () {
    var idxs = D.moreIndices || D.indices;
    var above = idxs.filter(function (x) { return x.close > x.ma20; }).length;
    var lines = [];
    lines.push('【每日复盘 · ' + D.meta.tradeDate + '】');
    lines.push('环境：' + $('envVerdict').textContent + '（' + above + '/' + idxs.length + ' 核心指数站上20日线）');
    lines.push('');
    var m = D.marketReview;
    if (m) {
      lines.push('大盘复盘：' + m.headline);
      (m.metrics || []).forEach(function (x) {
        lines.push('  · ' + x.label + ' ' + x.value + '（' + x.sub + '）');
      });
      (m.paragraphs || []).forEach(function (p) { lines.push(p); });
      lines.push('');
    }
    var z = D.zhReview;
    if (z && (z.bloggers || []).length) {
      lines.push('');
      lines.push('高关注博主复盘观点（' + z.date + '）：');
      if (z.consensus) lines.push('  共识：' + z.consensus);
      z.bloggers.forEach(function (b) {
        lines.push('  · ' + b.name + '（' + b.platform + '）：' + b.view);
      });
      if (z.divergence) lines.push('  分歧与启示：' + z.divergence);
    }
    lines.push('');
    lines.push('核心铁律：' + D.rules.core);
    lines.push('');
    lines.push('（数据来源：同花顺 App 口径 · 博主观点来自公开财经平台复盘 · 仅规则可视化，不构成投资建议）');
    var text = lines.join('\n');
    var done = function () {
      var btn = $('copyReviewBtn');
      var old = btn.textContent;
      btn.textContent = '✓ 已复制';
      setTimeout(function () { btn.textContent = old; }, 1800);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text, done); });
    } else { fallbackCopy(text, done); }
  });

  function fallbackCopy(text, cb) {
    var ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); cb(); } catch (e) {}
    document.body.removeChild(ta);
  }

  // ---------- 高关注度ETF一览 ----------
  var etfSort = { key: 'chg', dir: -1 };
  function etfAbove(x) { return x.idxClose != null && x.idxMa20 != null && x.idxClose > x.idxMa20; }
  function etfAboveMa5(x) { return x.idxClose != null && x.idxMa5 != null && x.idxClose > x.idxMa5; }
  function etfFlowOf(x) { return (F.etfFlow || {})[x.code]; }
  function fundFlowHtml(v) {
    if (v == null) return '<span class="fund-in zero">—</span>';
    var c = v > 0 ? 'pos' : (v < 0 ? 'neg' : 'zero');
    return '<span class="fund-in ' + c + '">' + (v > 0 ? '+' : '') + fmt(v, 2) + '</span>';
  }
  function renderFocusEtfs() {
    var list = D.focusEtfs || [];
    if (!list.length) { $('etfSection').style.display = 'none'; return; }
    var aboveN = list.filter(etfAbove).length;
    $('etfStat').innerHTML = '指数站上20日线 <b>' + aboveN + '</b> / ' + list.length;

    var sorted = list.slice().sort(function (a, b) {
      var k = etfSort.key;
      var av, bv;
      if (k === 'signal') { av = etfAbove(a) ? 1 : 0; bv = etfAbove(b) ? 1 : 0; }
      else if (k === 'signalMa5') { av = etfAboveMa5(a) ? 1 : 0; bv = etfAboveMa5(b) ? 1 : 0; }
      else if (k === 'gap') { av = gapPct(a.idxClose, a.idxMa20); bv = gapPct(b.idxClose, b.idxMa20); }
      else if (k === 'gapMa5') { av = gapPct(a.idxClose, a.idxMa5); bv = gapPct(b.idxClose, b.idxMa5); }
      else if (k === 'flow') { av = etfFlowOf(a); bv = etfFlowOf(b); }
      else { av = a[k]; bv = b[k]; }
      if (typeof av === 'string') return av.localeCompare(bv) * etfSort.dir;
      if (av == null) return 1;
      if (bv == null) return -1;
      return (av - bv) * etfSort.dir;
    });

    var body = $('etfBody');
    body.innerHTML = '';
    sorted.forEach(function (x) {
      var above = etfAbove(x);
      var above5 = etfAboveMa5(x);
      var tr = document.createElement('tr');
      tr.innerHTML =
        '<td class="iname"><a href="' + thsq(x.code) + '" target="_blank" rel="noopener" title="' + (x.full || x.name) + '">' + x.name + ' ↗</a></td>' +
        '<td class="num">' + fmt(x.price, 3) + '</td>' +
        '<td class="num ' + cls(x.chg) + '">' + pct(x.chg) + '</td>' +
        '<td class="num ' + cls(gapPct(x.idxClose, x.idxMa5)) + '">' + gapLabel(x.idxClose, x.idxMa5) + '</td>' +
        '<td><span class="sig-ma5 ' + (above5 ? 'above' : 'below') + '">' + (above5 ? '站上MA5' : '跌破MA5') + '</span></td>' +
        '<td class="num ' + cls(gapPct(x.idxClose, x.idxMa20)) + '">' + gapLabel(x.idxClose, x.idxMa20) + '</td>' +
        '<td><span class="tag ' + (above ? 'tag-above' : 'tag-below') + '">' + (above ? '站上 · 多头' : '跌破 · 空头') + '</span></td>' +
        '<td class="num">' + fundFlowHtml(etfFlowOf(x)) + '</td>';
      body.appendChild(tr);
    });

    Array.prototype.forEach.call(document.querySelectorAll('#etfSection .idx-table th'), function (th) {
      th.addEventListener('click', function () {
        var k = th.getAttribute('data-key');
        if (etfSort.key === k) etfSort.dir *= -1;
        else etfSort = { key: k, dir: k === 'name' ? 1 : -1 };
        renderFocusEtfs();
      });
    });
  }

  // ---------- 数据备份与同步（小字提醒条） ----------
  function renderBackup() {
    var l = D.meta.dataLinks || {};
    var link = $('backupOnlineLink');
    if (link) {
      if (l.onlineUrl) { link.href = l.onlineUrl; link.style.display = ''; }
      else { link.style.display = 'none'; }
    }
  }

  $('exportBtn').addEventListener('click', function () {
    var payload = JSON.stringify(D, null, 2);
    var blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = '每日选股数据_' + D.meta.tradeDate + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    var btn = $('exportBtn');
    var old = btn.textContent;
    btn.textContent = '✓ 已导出';
    setTimeout(function () { btn.textContent = old; }, 1800);
  });

  // ---------- Tabs ----------
  var currentKey = D.screens[0].key;
  var sortState = { key: null, dir: 1 };

  function renderTabs() {
    var box = $('tabs');
    box.innerHTML = '';
    D.screens.forEach(function (s) {
      var btn = document.createElement('button');
      btn.className = 'tab' + (s.key === currentKey ? ' active' : '');
      btn.setAttribute('role', 'tab');
      var d = diffOf(s);
      var marks = (d.added.length ? '<span class="tab-diff add" title="较前一交易日新纳入 ' + d.added.length + ' 只">+' + d.added.length + '</span>' : '') +
        (d.removed.length ? '<span class="tab-diff del" title="较前一交易日剔除 ' + d.removed.length + ' 只">-' + d.removed.length + '</span>' : '');
      btn.innerHTML =
        '<span class="tab-dot" style="background:' + s.color + '"></span>' +
        s.name + '<span class="tab-num">' + s.stocks.length + '</span>' +
        (marks ? '<span class="tab-diffs">' + marks + '</span>' : '');
      btn.addEventListener('click', function () {
        currentKey = s.key;
        sortState = { key: null, dir: 1 };
        renderTabs();
        renderPanel();
      });
      box.appendChild(btn);
    });
  }

  function currentScreen() {
    return D.screens.filter(function (s) { return s.key === currentKey; })[0];
  }

  // 多头判定同样改用 同花顺 权威均线，避免 data.js 里的旧均线造成误判
  function isAbove(stock, s) {
    var f = fu(stock.code);
    var line = s.key === 'ultra' ? 'ma5' : 'ma20';
    var mav = f ? f[line] : null;
    var p = f && f.close != null ? f.close : stock.price;
    if (mav == null || p == null) return null;
    return p > mav;
  }

  function isStockPanel(s) {
    return s.key !== 'etfBroad' && s.key !== 'etfIndustry';
  }

  // 按周期定制列：超短/短线/中线/长线各自的复盘视角不同
  function columnsFor(s) {
    var base = [
      { key: 'code', label: '代码', cls: 'cell-code' },
      { key: 'name', label: '名称', cls: 'cell-name' },
      { key: 'price', label: '现价', num: true },
      { key: 'chg', label: '涨跌幅', num: true }
    ];
    var flow = { key: 'flow', label: '资金流入(亿)', num: true };
    var ma = { key: 'maShape', label: '均线形态', tag: true };
    var turnShort = { key: 'turnAvg', label: '日均换手率', num: true, threshold: 5 };
    var turnLong = { key: 'turnAvg', label: '日均换手率', num: true, threshold: 1 };

    if (s.key === 'ultra') return base.concat([
      { key: 'gap', label: '开盘', num: true },
      { key: 'auction', label: '集合竞价分析' },
      { key: 'rank', label: '热度排名', num: true },
      { key: 'lhb', label: '龙虎榜' },
      flow, ma
    ]);
    if (s.key === 'short') return base.concat([
      { key: 'cap', label: '总市值', num: true },
      { key: 'vol', label: '成交量', num: true },
      { key: 'rank', label: '热度排名', num: true },
      { key: 'industry', label: '所属行业' },
      flow, turnShort, ma
    ]);
    if (s.key === 'mid') return base.concat([
      { key: 'cap', label: '总市值', num: true },
      { key: 'vol', label: '成交量', num: true },
      { key: 'trendEval', label: '走势评价' },
      { key: 'industry', label: '所属行业' },
      flow, turnShort, ma
    ]);
    return base.concat([
      { key: 'cap', label: '总市值', num: true },
      { key: 'debt', label: '资产负债率', num: true },
      { key: 'pledge', label: '股权质押', num: true },
      { key: 'div', label: '股息率', num: true },
      flow, turnLong, ma
    ]);
  }

  function trendTag(trend) {
    var map = { perfect: ['tag-perfect', '多头排列'], partial: ['tag-partial', '站上三线'], weak: ['tag-weak', '跌破均线'], unknown: ['tag-unknown', '待补充'] };
    var m = map[trend] || map.unknown;
    return '<span class="tag ' + m[0] + '">' + m[1] + '</span>';
  }

  // 收盘价：优先 同花顺 查询的收盘价映射，回退到现价
  function closeOf(st) {
    var c = (F.closePrice || {})[st.code];
    return c != null ? c : st.price;
  }
  // 当日涨跌幅：优先 flow.json 的 chgPct（个股取集合竞价当日涨跌幅，ETF 为 同花顺 查询值）
  function chgOf(st) {
    if (F.chgPct && F.chgPct[st.code] != null) return F.chgPct[st.code];
    return st.chg;
  }
  // 资金流入：个股用 stockFlow；宽基ETF用 etfFlow（指数代理）
  function flowOf(st, s) {
    if (s && s.key === 'etfBroad') return (F.etfFlow || {})[st.code];
    return (F.stockFlow || {})[st.code];
  }
  // 均线形态：按各周期指定均线组，用 同花顺 权威 MA 与收盘价逐条比较
  // 超短：5/20日线；短线：20/60日线；中线与长线：20/60/250日线
  function maLineSpec(s) {
    if (s.key === 'ultra') return [['ma5', '5日线', '5'], ['ma20', '20日线', '20']];
    if (s.key === 'short') return [['ma20', '20日线', '20'], ['ma60', '60日线', '60']];
    return [['ma20', '20日线', '20'], ['ma60', '60日线', '60'], ['ma250', '250日线', '250']];
  }
  function maShapeOf(st, s) {
    var f = fu(st.code);
    var p = f && f.close != null ? f.close : closeOf(st);
    var lines = [];
    maLineSpec(s).forEach(function (x) {
      var v = f ? f[x[0]] : null;
      if (v != null) lines.push({ label: x[1], short: x[2], v: v });
    });
    if (p == null || !lines.length) return { label: '待补充', trend: 'unknown', tip: '暂无均线数据' };
    var up = [], down = [];
    lines.forEach(function (l) { (p > l.v ? up : down).push(l); });
    var tip = '收盘 ' + fmt(p, 3) + '；' + lines.map(function (l) { return 'MA' + l.short + '=' + fmt(l.v, 3); }).join('，');
    var shorts = function (arr) { return arr.map(function (l) { return l.short; }).join('/') + '日线'; };
    var ordered = lines.length >= 2 && lines.every(function (l, i) { return i === 0 || lines[i - 1].v > l.v; });
    if (!down.length && ordered && s.key === 'ultra') return { label: '多头排列 · 站上' + shorts(up), trend: 'perfect', tip: tip };
    if (!down.length) return { label: '站上' + shorts(up), trend: 'perfect', tip: tip };
    if (!up.length) return { label: '跌破' + shorts(down), trend: 'weak', tip: tip };
    return { label: '站上' + shorts(up) + ' · 跌破' + shorts(down), trend: 'partial', tip: tip };
  }
  function maShapeTag(st, s) {
    var m = maShapeOf(st, s);
    var cls = { perfect: 'tag-perfect', partial: 'tag-partial', weak: 'tag-weak', unknown: 'tag-unknown' }[m.trend] || 'tag-unknown';
    return '<span class="tag ' + cls + '" title="' + m.tip + '">' + m.label + '</span>';
  }

  function maSignal(stock, s) {
    var above = isAbove(stock, s);
    if (above == null) return '<span class="tag tag-unknown">—</span>';
    return '<span class="tag ' + (above ? 'tag-above' : 'tag-below') + '">' + (above ? '站上' : '跌破') + '</span>';
  }

  function auctionLevelClass(level) {
    if (!level) return 'auc-none';
    if (/强势|偏强|放量|弱转强/.test(level)) return 'auc-strong';
    if (/虚高|偏弱/.test(level)) return 'auc-weak';
    return 'auc-flat';
  }

  // ---------- 新增指标单元格 ----------
  // 阈值对比：mode='below' 低于阈值达标（负债/质押）；'above' 高于阈值达标（股息率/换手率）
  function metricCell(v, threshold, okText, badText, mode) {
    if (v == null) return '<span class="num-muted">—</span>';
    var ok = mode === 'below' ? v < threshold : v > threshold;
    return '<span class="metric-cell ' + (ok ? 'ok' : 'warn') + '" title="对比阈值 ' + threshold + '%">' +
      '<b>' + fmt(v, 2) + '%</b><em>' + (ok ? okText : badText) + '</em></span>';
  }
  function capCell(v) {
    if (v == null) return '<span class="num-muted">—</span>';
    return '<span class="num cap-cell">' +
      (v >= 10000 ? fmt(v / 10000, 2) + '万亿' : fmt(v, 2) + '亿') + '</span>';
  }
  // 成交量：与 10 日均量对比
  function volCell(code) {
    var f = fu(code);
    if (!f || f.vol == null || f.volMa10 == null || f.volMa10 === 0) return '<span class="num-muted">—</span>';
    var ratio = (f.vol - f.volMa10) / f.volMa10 * 100;
    var up = ratio >= 0;
    return '<span class="vol-cell ' + (up ? 'vol-up' : 'vol-down') +
      '" title="成交量 ' + fmt(f.vol, 4) + '亿股；10日均量 ' + fmt(f.volMa10, 4) + '亿股">' +
      '<b>' + fmt(f.vol, 2) + '亿</b><em>' + (up ? '放量 +' : '缩量 ') + fmt(ratio, 1) +
      '% / 10日均 ' + fmt(f.volMa10, 2) + '亿</em></span>';
  }
  // 走势评价：个股涨跌幅对比所属行业（申万一级）与大盘（四大核心指数均值）
  function trendEvalCell(st) {
    var f = fu(st.code), chg = chgOf(st);
    var ind = f && f.industry;
    var ic = ind != null ? (IC.industries || {})[ind] : null;
    var mc = IC.marketChg;
    if (chg == null || ic == null || mc == null) return '<span class="num-muted">—</span>';
    var beatInd = chg > ic, beatMkt = chg > mc;
    var label = beatInd && beatMkt ? '强于板块与大盘' : (beatMkt ? '强于大盘' : (beatInd ? '强于板块' : '弱于板块与大盘'));
    var tone = beatInd && beatMkt ? 'te-strong' : (beatMkt ? 'te-mid' : 'te-weak');
    return '<span class="trend-eval ' + tone + '" title="个股涨跌幅对比所属申万一级行业与四大核心指数均值">' +
      '<b>' + label + '</b><em>个股 ' + pct(chg) + ' · ' + ind + ' ' + pct(ic) + ' · 大盘 ' + pct(mc) + '</em></span>';
  }

  function cellValue(stock, col, s) {
    if (col.key === 'code') {
      return '<span class="' + col.cls + '">' + stock.code + '</span>' +
        '<a class="stock-link" href="' + thsq(stock.code) + '" target="_blank" rel="noopener" title="在同花顺查看">同花顺↗</a>';
    }
    if (col.key === 'name') {
      var tag = isNewIn(stock.code, s) ? '<span class="diff-new" title="较前一交易日新纳入">新</span>' : '';
      return '<a class="stock-name-link" href="' + thsq(stock.code) + '" target="_blank" rel="noopener" '
        + 'title="点击跳转同花顺 App 查看 ' + stock.name + ' 分时走势图">'
        + '<span class="' + col.cls + '">' + stock.name + '</span></a>' + tag;
    }
    if (col.key === 'cap') { var fc = fu(stock.code); return capCell(fc ? fc.cap : null); }
    if (col.key === 'debt') {
      var fd = fu(stock.code);
      return metricCell(fd ? fd.debt : null, 50, '低于50% · 达标', '高于50% · 超标', 'below');
    }
    if (col.key === 'pledge') {
      var fp = fu(stock.code);
      // 同花顺 质押比例为空 = 无质押记录，按 0% 计（安全）
      var pv = fp ? (fp.pledge == null ? 0 : fp.pledge) : null;
      return metricCell(pv, 50, '低于50% · 安全', '高于50% · 偏高', 'below');
    }
    if (col.key === 'div') {
      var fv2 = fu(stock.code);
      // 近12月股息率无值 = 无分红，按 0% 计
      var dv = fv2 ? (fv2.div == null ? 0 : fv2.div) : null;
      return metricCell(dv, 3, '高于3% · 达标', '低于3% · 不达标', 'above');
    }
    if (col.key === 'turnAvg') {
      var ft = fu(stock.code);
      var t = col.threshold || 5;
      return metricCell(ft ? ft.turnAvg5 : null, t,
        '高于' + t + '% · 活跃', '低于' + t + '% · 偏低', 'above');
    }
    if (col.key === 'vol') return volCell(stock.code);
    if (col.key === 'trendEval') return trendEvalCell(stock);
    if (col.key === 'industry') {
      var fi = fu(stock.code);
      if (!fi || !fi.industry) return '<span class="num-muted">—</span>';
      return '<span class="industry-tag" title="同花顺一级行业，按主营业务确认">' + fi.industry + '</span>';
    }
    if (col.key === 'trend') return trendTag(stock.trend);
    if (col.key === 'maShape') return maShapeTag(stock, s);
    if (col.key === 'maSignal') return maSignal(stock, s);
    if (col.key === 'chg') {
      var cv = chgOf(stock);
      return cv == null ? '<span class="num-muted">—</span>' : '<span class="num ' + cls(cv) + '">' + pct(cv) + '</span>';
    }
    if (col.key === 'flow') {
      var fv = flowOf(stock, s);
      var fc = fv == null ? 'zero' : (fv > 0 ? 'pos' : (fv < 0 ? 'neg' : 'zero'));
      return '<span class="fund-in ' + fc + '">' + (fv == null ? '—' : (fv > 0 ? '+' : '') + fmt(fv, 2)) + '</span>';
    }
    if (col.key === 'rank') {
      var rk = (E.hotRank && E.hotRank[stock.code]) || null;
      if (rk == null) return '<span class="num-muted">榜外</span>';
      var rkCls = rk <= 10 ? 'rank-top' : (rk <= 50 ? 'rank-high' : 'rank-normal');
      return '<span class="hot-rank ' + rkCls + '">第' + rk + '名</span>';
    }
    if (col.key === 'gap') {
      var au = (E.auction || {})[stock.code];
      if (!au || au.gap == null) return '—';
      var g = au.gap;
      return '<span class="num ' + (g >= 0 ? 'up' : 'down') + '">' + (g >= 0 ? '+' : '') + fmt(g, 2) + '%</span>';
    }
    if (col.key === 'auction') {
      var a = (E.auction || {})[stock.code];
      if (!a) return '<span class="num-muted">—</span>';
      return '<span class="auc-cell ' + auctionLevelClass(a.level) + '"><b>' + a.level + '</b><em>' + a.why + '</em></span>';
    }
    if (col.key === 'lhb') {
      var reason = (E.lhb || {})[stock.code];
      if (!reason) return '<span class="lhb-no">—</span>';
      return '<span class="lhb-yes" title="' + reason + '">上榜 · ' + reason + '</span>';
    }
    var v = stock[col.key];
    if (v == null) return '—';
    var txt = col.pct ? fmt(v, 2) + '%' : fmt(v, col.key === 'price' ? 3 : 2);
    var color = '';
    if (col.key === 'div') color = 'up';
    return '<span class="num ' + color + '">' + txt + '</span>';
  }

  // ---------- 前后对比：与前一交易日名单对照 ----------
  var diffCache = {};
  function diffOf(s) {
    if (diffCache[s.key]) return diffCache[s.key];
    var prev = (HIST.prevPools || {})[s.key] || [];
    var cur = s.stocks.map(function (x) { return x.code; });
    var r = {
      prev: prev, cur: cur,
      added: cur.filter(function (c) { return prev.indexOf(c) < 0; }),
      removed: prev.filter(function (c) { return cur.indexOf(c) < 0; })
    };
    diffCache[s.key] = r;
    return r;
  }
  function isNewIn(code, s) {
    return diffOf(s).added.indexOf(code) >= 0;
  }
  function stockName(code) {
    for (var i = 0; i < sPoolStocks.length; i++) if (sPoolStocks[i].code === code) return sPoolStocks[i].name;
    var all = E.allStocks || [];
    for (var j = 0; j < all.length; j++) if (all[j].c === code) return all[j].n;
    return code;
  }
  var sPoolStocks = [];
  function renderDiff(s) {
    var box = $('diffBar');
    if (!box) return;
    sPoolStocks = [];
    D.screens.forEach(function (x) { sPoolStocks = sPoolStocks.concat(x.stocks); });
    var d = diffOf(s);
    var chip = function (c, cls) {
      return '<a class="db-chip ' + cls + '" href="' + thsq(c) + '" target="_blank" rel="noopener" title="同花顺查看">' + stockName(c) + '</a>';
    };
    var added = d.added.length ? d.added.map(function (c) { return chip(c, 'add'); }).join('') : '<span class="db-none">无</span>';
    var removed = d.removed.length ? d.removed.map(function (c) { return chip(c, 'del'); }).join('') : '<span class="db-none">无</span>';
    var pdate = HIST.prevDate || '前一交易日';
    var poolDate = HIST.poolDate ? '（名单快照 ' + HIST.poolDate + ' 收盘归档）' : '';
    box.className = 'diff-bar';
    box.innerHTML =
      '<div class="db-head"><span class="db-title">名单前后对比 · 较 ' + pdate + ' 复盘（前一交易日）</span>' +
      '<span class="db-count"><b class="db-add">新纳入 ' + d.added.length + '</b>' +
      '<b class="db-del">剔除 ' + d.removed.length + '</b>' +
      '<b class="db-keep">留存 ' + (d.cur.length - d.added.length) + '</b></span></div>' +
      '<div class="db-row"><span class="db-label add">＋ 新纳入</span><span class="db-list">' + added + '</span></div>' +
      '<div class="db-row"><span class="db-label del">－ 已剔除</span><span class="db-list">' + removed + '</span></div>' +
      '<div class="db-note">对比前一交易日（' + pdate + '）复盘' + poolDate + '：名称列带「新」徽标即本次新纳入；每日收盘更新后自动归档旧名单并刷新对比结果。</div>' +
      (E.compliance && E.compliance.note
        ? '<div class="db-compliance"><span class="dbc-tag">合规核查</span>' + E.compliance.note +
          '（已核对 ' + E.compliance.investigatedCount + ' 家立案调查/信披违规名单，剔除 ' +
          (E.compliance.excluded || []).length + ' 只）</div>'
        : '');
  }

  function renderPanel() {
    var s = currentScreen();

    renderDiff(s);
    $('levelBadge').textContent = s.level;
    $('levelBadge').style.background = s.color;
    $('panelName').textContent = s.name;
    $('panelPeriod').textContent = s.period;
    $('panelLogic').textContent = s.logic;
    $('panelCriteria').textContent = s.criteria.join(' · ');
    $('panelRisk').textContent = s.risk;
    $('panelAdvice').innerHTML = '<span class="pf-label">操作提示</span><span>' + s.advice + '</span>';

    var aboveAll = s.stocks.filter(function (st) { return isAbove(st, s) === true; }).length;
    $('aboveChip').textContent = '多头 ' + aboveAll + '/' + s.stocks.length;

    var cols = columnsFor(s);
    $('tableHead').innerHTML = cols.map(function (c) {
      var sorted = sortState.key === c.key;
      return '<th data-key="' + c.key + '" class="' + (sorted ? 'sorted' : '') + '">' + c.label +
        '<span class="sort-ind">' + (sorted ? (sortState.dir > 0 ? '▲' : '▼') : '↕') + '</span></th>';
    }).join('');

    Array.prototype.forEach.call($('tableHead').querySelectorAll('th'), function (th) {
      th.addEventListener('click', function () {
        var k = th.getAttribute('data-key');
        if (sortState.key === k) sortState.dir *= -1;
        else sortState = { key: k, dir: -1 };
        renderPanel();
      });
    });

    var q = ($('searchInput').value || '').trim().toLowerCase();
    var onlyAbove = $('onlyAbove').checked;
    var body = $('tableBody');
    body.innerHTML = '';

    // 有搜索词时：从全A股名录匹配（不限于当前板块），支持代码/名称模糊搜索
    if (q) {
      var all = E.allStocks || [];
      var matched = all.filter(function (x) {
        return x.c.indexOf(q) >= 0 || (x.n || '').toLowerCase().indexOf(q) >= 0;
      });
      // 代码完全匹配优先，其次名称前缀，再其他
      matched.sort(function (a, b) {
        var ao = a.c.indexOf(q) === 0 ? 0 : (a.n.toLowerCase().indexOf(q) === 0 ? 1 : 2);
        var bo = b.c.indexOf(q) === 0 ? 0 : (b.n.toLowerCase().indexOf(q) === 0 ? 1 : 2);
        return ao - bo || a.c.localeCompare(b.c);
      });
      var shown = matched.slice(0, 100);
      $('countBadge').textContent = '全市场 ' + matched.length + ' 只' + (matched.length > 100 ? '（显示前100）' : '');
      $('tableHead').innerHTML = '<th>代码</th><th>名称</th><th class="num">现价</th><th class="num">涨跌幅</th><th>市场</th><th>热度排名</th><th>操作</th>';
      shown.forEach(function (x) {
        var rk = (E.hotRank || {})[x.c];
        var rkHtml = rk ? '<span class="hot-rank ' + (rk <= 10 ? 'rank-top' : (rk <= 50 ? 'rank-high' : 'rank-normal')) + '">第' + rk + '名</span>' : '<span class="num-muted">榜外</span>';
        var inPool = (E.hotDetail || {})[x.c] ? ' · 热榜' : '';
        var tr = document.createElement('tr');
        tr.innerHTML = '<td><span class="cell-code">' + x.c + '</span></td>' +
          '<td><span class="cell-name">' + x.n + '</span></td>' +
          '<td class="num">' + (x.p != null ? fmt(x.p, 2) : '—') + '</td>' +
          '<td class="num ' + (x.g >= 0 ? 'up' : 'down') + '">' + (x.g != null ? (x.g >= 0 ? '+' : '') + fmt(x.g, 2) + '%' : '—') + '</td>' +
          '<td><span class="mkt-tag mkt-' + x.m + '">' + ({ SH: '沪市', SZ: '深市', BJ: '北交所' }[x.m] || x.m) + '</span></td>' +
          '<td>' + rkHtml + '</td>' +
          '<td><a class="stock-link" href="' + thsq(x.c) + '" target="_blank" rel="noopener">同花顺走势↗</a></td>';
        body.appendChild(tr);
      });
      $('emptyState').style.display = matched.length ? 'none' : 'block';
      $('emptyState').textContent = '全市场未找到匹配「' + q + '」的股票';
      return;
    }

    // 无搜索词：按当前板块内标的分层展示
    $('emptyState').textContent = '没有符合条件的标的';
    var list = s.stocks.filter(function (st) {
      if (onlyAbove) return isAbove(st, s) === true;
      return true;
    });

    if (sortState.key) {
      var sortVal = function (st) {
        var k = sortState.key;
        if (k === 'chg') return chgOf(st);
        if (k === 'flow') return flowOf(st, s);
        if (k === 'maShape') { var o = { perfect: 4, partial: 3, weak: 1, unknown: 0 }; return o[maShapeOf(st, s).trend]; }
        if (k === 'rank') return (E.hotRank || {})[st.code] || 99999;
        if (k === 'gap') { var au = (E.auction || {})[st.code]; return au ? au.gap : null; }
        if (k === 'lhb') return (E.lhb || {})[st.code] ? 1 : 0;
        if (k === 'cap' || k === 'debt' || k === 'pledge' || k === 'div' || k === 'turnAvg' || k === 'vol') {
          var f = fu(st.code); if (!f) return null;
          var fmap = { cap: 'cap', debt: 'debt', pledge: 'pledge', div: 'div', turnAvg: 'turnAvg5', vol: 'vol' };
          var v = f[fmap[k]];
          if ((k === 'pledge' || k === 'div') && v == null) return 0;
          return v;
        }
        if (k === 'industry') { var fi = fu(st.code); return fi ? fi.industry : null; }
        if (k === 'trendEval') {
          var fe = fu(st.code), icc = fe ? (IC.industries || {})[fe.industry] : null;
          return chgOf(st) == null || icc == null ? null : chgOf(st) - icc;
        }
        return st[k];
      };
      list = list.slice().sort(function (a, b) {
        var av = sortVal(a), bv = sortVal(b);
        if (av == null) return 1;
        if (bv == null) return -1;
        if (typeof av === 'string') return av.localeCompare(bv) * sortState.dir;
        return (av - bv) * sortState.dir;
      });
    }

    $('countBadge').textContent = list.length + ' 只';
    list.forEach(function (st) {
      var tr = document.createElement('tr');
      tr.innerHTML = cols.map(function (c) { return '<td>' + cellValue(st, c, s) + '</td>'; }).join('');
      body.appendChild(tr);
    });
    $('emptyState').style.display = list.length ? 'none' : 'block';
  }

  // ---------- 规则区 ----------
  function renderRules() {
    var r = D.rules;
    $('breakRules').innerHTML = r.breaks.map(function (b) {
      return '<div class="break-item"><h5>' + b.title + '</h5><p>' + b.text + '</p></div>';
    }).join('');
    $('entryRules').innerHTML = r.entry.map(function (e) { return '<li>' + e + '</li>'; }).join('');
    $('payoffText').textContent = r.payoff;
    $('winrateList').innerHTML = r.winrate.map(function (w) {
      return '<div class="wr-row ' + w.tone + '"><span class="wr-label">' + w.label + '</span><span class="wr-val">' + w.value + '</span></div>';
    }).join('');
  }

  // ---------- 事件 ----------
  $('searchInput').addEventListener('input', renderPanel);
  $('onlyAbove').addEventListener('change', renderPanel);

  // ---------- 启动 ----------
  renderFreshness();
  renderMarket();
  renderSectorFlow();
  renderReview();
  renderFocusEtfs();
  renderTabs();
  renderPanel();
  renderRules();
  renderBackup();

  // ---------- 添加到主屏幕引导（仅 iOS Safari，独立模式不显示，可关闭且不再弹出） ----------
  (function () {
    try {
      var isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      var isSafari = /^((?!CriOS|FxiOS|EdgiOS|OPiOS).)*Safari/i.test(navigator.userAgent);
      var standalone = window.navigator.standalone === true ||
        window.matchMedia('(display-mode: standalone)').matches;
      var dismissed = localStorage.getItem('ma_a2hs_dismissed') === '1';
      if (isIOS && isSafari && !standalone && !dismissed) {
        var tip = $('a2hsTip');
        if (tip) {
          setTimeout(function () { tip.classList.add('show'); }, 1200);
          $('a2hsClose').addEventListener('click', function () {
            tip.classList.remove('show');
            try { localStorage.setItem('ma_a2hs_dismissed', '1'); } catch (e) {}
          });
        }
      }
    } catch (e) {}
  })();
})();
