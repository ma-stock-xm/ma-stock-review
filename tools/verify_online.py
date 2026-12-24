# -*- coding: utf-8 -*-
"""线上验证：固定 GitHub Pages 看板的动态一致性断言（不硬编码具体交易日数字）。"""
import sys, re
from urllib.parse import unquote
from playwright.sync_api import sync_playwright

URL = "https://ma-stock-xm.github.io/ma-stock-review/"
errors, results = [], []
def check(name, cond, detail=""):
    results.append((name, bool(cond), detail))

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.on("pageerror", lambda e: errors.append(str(e)))
    resp = page.goto(URL, wait_until="networkidle", timeout=60000)
    check("HTTP 200", resp is not None and resp.status == 200, str(resp.status if resp else None))
    page.wait_for_timeout(1200)

    order = page.evaluate("() => Array.from(document.querySelectorAll('main.wrap > section, main.wrap > div.backup-strip')).map(e=>e.id)")
    check("顺序 review在summary前", order.index('reviewSection') < order.index('summarySection'), str(order))
    check("顺序 rules在summary后", order.index('rulesSection') > order.index('summarySection'))
    check("资金榜紧跟大盘", order.index('sectorFlowSection') == 1)

    cols = page.evaluate("() => getComputedStyle(document.getElementById('indexGrid')).gridTemplateColumns.split(' ').length")
    check("四宫格2列", cols == 2, str(cols))
    check("资金榜TOP5", page.locator('.sf-col').count() == 5)
    check("操作速览已删", page.locator('#actionBrief').count() == 0)

    etf_head = " | ".join(page.locator('#etfSection .idx-table th').all_inner_texts())
    check("ETF新列", all(x in etf_head for x in ['距MA5','5日线信号','主力净流入']), etf_head)

    tabs = page.locator('#tabs .tab').all_inner_texts()
    check("删除宽基指数ETF看板", all('宽基指数ETF' not in t for t in tabs), str(tabs))
    check("保留4板块", len(tabs) == 4, str(tabs))

    expected = {
        0: ['代码','名称','现价','涨跌幅','开盘','集合竞价分析','热度排名','龙虎榜','资金流入(亿)','均线形态'],
        1: ['代码','名称','现价','涨跌幅','总市值','成交量','热度排名','所属行业','资金流入(亿)','日均换手率','均线形态'],
        2: ['代码','名称','现价','涨跌幅','总市值','成交量','走势评价','所属行业','资金流入(亿)','日均换手率','均线形态'],
        3: ['代码','名称','现价','涨跌幅','总市值','资产负债率','股权质押','股息率','资金流入(亿)','日均换手率','均线形态'],
    }
    for i, need in expected.items():
        page.locator('#tabs .tab').nth(i).click()
        page.wait_for_timeout(200)
        hl = [re.sub(r'[↕▲▼]', '', x) for x in page.locator('#tableHead th').all_inner_texts()]
        check("线上板块%d列正确" % i, hl == need, str(hl))

    secs = page.evaluate("() => window.STOCK_EXTRA.flow.sectors")
    flow_txt = page.locator('#sectorFlowGrid').inner_text()
    check("线上TOP5为三大类混合并标注类别",
          len(secs) == 5 and all(re.match(r'^BK\d{4}$', str(s['code'])) and s.get('type') in ('行业', '概念', '地域') for s in secs),
          str([(s['name'], s['code'], s.get('type')) for s in secs]))
    check("线上TOP5类别标签渲染", page.locator('#sectorFlowGrid .sf-type').count() == 5)
    check("线上资金榜口径为三大类混合", '三大类' in page.locator('#sectorFlowSection .section-sub').inner_text())
    check("线上TOP5按主力净流入降序且与页面一致", all(secs[i]['net'] >= secs[i+1]['net'] for i in range(4)) and all(('%.2f' % s['net']) in flow_txt for s in secs))
    check("线上TOP5板块与个股均一致", all(s['name'] in flow_txt and all(t['name'] in flow_txt for t in s['stocks']) for s in secs))
    check("线上已剔除旧申万口径", 'IT服务Ⅱ' not in flow_txt and '52.22' not in flow_txt and '65.93' not in flow_txt)
    check("线上资源版本已升级", page.evaluate("() => !!document.querySelector('script[src*=\"app.js?v=\"]')"))
    # 同花顺 App 口径与 App 唤起落地
    check("线上数据源标识为同花顺 App 口径", '同花顺 App 口径' in page.locator('.source-badge').inner_text())
    check("线上顶部有同花顺 App 跳转提示", any('同花顺 App' in t for t in page.locator('.topbar-meta .date-badge').all_inner_texts()))
    ov_breadth = page.evaluate("() => window.STOCK_DATA.overview.breadth")
    check("线上大盘概览为同花顺 App 盘面口径", '同花顺 App 盘面口径' in ov_breadth, ov_breadth)
    fl = page.evaluate("() => window.STOCK_EXTRA.flow")
    trade_date = page.evaluate("() => window.STOCK_DATA.meta.tradeDate")
    check("线上资金流每日更新且为主力净流入口径",
          fl.get('metric') == '主力净流入' and fl.get('stockFlowDate') == trade_date,
          str([fl.get('metric'), fl.get('stockFlowDate'), trade_date]))
    check("线上对比基准为前一交易日",
          page.evaluate("() => window.STOCK_EXTRA.history.prevDate") < trade_date
          and '前一交易日' in page.locator('#diffBar').inner_text())
    check("线上页面无 iFinD 口径标识", 'iFinD' not in page.locator('.disclaimer').inner_text())

    mr = page.evaluate("() => window.STOCK_DATA.marketReview")
    check("线上大盘复盘当日对比前一交易日", mr['date'] == page.evaluate("() => window.STOCK_DATA.meta.tradeDate") and mr['prevDate'] != mr['date'], str([mr['date'], mr['prevDate']]))
    check("线上大盘复盘上涨红/下跌绿", page.locator('.summary-hero .txt-up').count() >= 2 and page.locator('.summary-hero .txt-down').count() >= 2)
    zh = page.evaluate("() => window.STOCK_DATA.zhReview")
    check("线上博主观点日期与交易日一致且6-10位", zh['date'] == mr['date'] and 6 <= len(zh['bloggers']) <= 10 and all(b.get('link', '').startswith('http') for b in zh['bloggers']), zh['date'])
    check("线上博主观点含公开财经/社交平台", any(x in page.locator('#zhList').inner_text() for x in ['同花顺','财联社','东方财富','雪球','微博','新华财经']))

    # 收盘价与均线权威核对
    fund = page.evaluate("() => window.STOCK_EXTRA.fundamentals.stocks")
    n_stocks = page.evaluate("() => new Set(window.STOCK_DATA.screens.flatMap(s=>s.stocks.map(x=>x.code))).size")
    check("线上fundamentals覆盖全部选股池", len(fund) == n_stocks, str([len(fund), n_stocks]))
    jz = fund['601216']
    check("线上君正集团收盘价与data.js一致", jz['close'] == page.evaluate("() => window.STOCK_DATA.screens[3].stocks.find(x=>x.code==='601216').price"), str(jz['close']))
    check("线上行业涨跌幅31项", len(page.evaluate("() => window.STOCK_EXTRA.industryChg.industries")) == 31)

    page.locator('#tabs .tab').nth(3).click()
    page.wait_for_timeout(200)
    body = page.locator('#tableBody').inner_text()
    check("线上长线显示阈值对比", all(x in body for x in ['低于50%', '高于3%']), body[:160])
    shape = page.evaluate("""() => {
        const tr = Array.from(document.querySelectorAll('#tableBody tr')).find(r => r.textContent.includes('601216'));
        const tag = tr && tr.querySelector('.tag');
        return tag ? {label: tag.textContent, tip: tag.getAttribute('title')} : null;
    }""")
    check("线上君正集团均线形态按20/60/250判定", shape and '20' in shape['label'] and '250' in shape['label'], str(shape))
    check("线上标签含MA20/60/250", shape and all(x in (shape['tip'] or '') for x in ['MA20','MA60','MA250']), str(shape))

    # 前后对比
    check("线上前后对比条存在", page.locator('#diffBar').count() == 1)
    page.locator('#tabs .tab').nth(0).click()
    page.wait_for_timeout(200)
    diff = page.locator('#diffBar').inner_text()
    del_cnt = page.evaluate("""() => {
        const prev = window.STOCK_EXTRA.history.prevPools.ultra || [];
        const now = window.STOCK_DATA.screens[0].stocks.map(s=>s.code);
        return prev.filter(c=>!now.includes(c)).length;
    }""")
    check("线上对比条含新纳入/剔除/留存", all(x in diff for x in ['新纳入','剔除','留存']), diff[:120])
    check("线上对比条标注前一交易日", page.evaluate("() => window.STOCK_EXTRA.history.prevDate") in diff)
    check("线上超短剔除数与名单一致", ('剔除 %d' % del_cnt) in diff and page.locator('#diffBar .db-chip.del').count() == del_cnt, str(del_cnt))

    # 手机端
    ow = page.evaluate("() => ({sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth})")
    check("移动端无横向溢出", ow["sw"] <= ow["cw"] + 2, str(ow))
    em = page.evaluate("""() => {
        const e = document.querySelector('#tableBody .auc-cell em');
        if (!e) return null;
        const cs = getComputedStyle(e);
        return {display: cs.display, whiteSpace: cs.whiteSpace, len: e.textContent.length};
    }""")
    check("线上手机竞价思路未隐藏", em and em["display"] != "none" and em["len"] > 4, str(em))
    check("线上手机竞价思路可换行", em and em["whiteSpace"] == "normal", str(em))
    check("线上横滑提示可见", page.locator('#pickerSection .table-hint').first.is_visible())
    sc = page.evaluate("""() => {const e=document.getElementById('pickerTableScroll');return {sw:e.scrollWidth,cw:e.clientWidth};}""")
    check("线上表格可横滑看全列", sc["sw"] > sc["cw"], str(sc))
    check("线上板块标签含前后对比徽标", page.locator("#tabs .tab-diff.del").count() >= 1)
    check("线上合规核查说明可见", "合规核查" in page.locator("#diffBar").inner_text())

    # 手机 UA：官方 jumpFenshi 分时协议直达同花顺 App
    MUA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
    mctx = browser.new_context(user_agent=MUA, viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    mp = mctx.new_page()
    merr = []
    mp.on("pageerror", lambda e: merr.append(str(e)))
    mp.goto(URL, wait_until="networkidle", timeout=60000)
    mp.wait_for_timeout(900)
    ihrefs = mp.evaluate("() => [...document.querySelectorAll('#indexGrid .index-card')].map(a=>a.getAttribute('href'))")
    iproto = [unquote(h.split('amihexin://url=', 1)[1]) if 'amihexin://url=' in h else '' for h in ihrefs]
    check("线上手机端指数卡全部为官方回流 scheme", len(ihrefs) == 4 and all(h.startswith('amihexin://url=') for h in ihrefs), str(ihrefs[:1]))
    check("线上手机端协议均为 ymtz 分时页 webid=2205", all(p.startswith('client.html?action=ymtz^') and '^webid=2205' in p for p in iproto))
    check("线上无旧 & 分隔格式", all('&stockcode=' not in h for h in ihrefs))
    check("线上上证指数直达 App 分时", any('^stockcode=1A0001^marketid=16^webid=2205' in p for p in iproto), str(iproto[:1]))
    check("线上科创50直达 App 分时", any('^stockcode=1B0688^marketid=16^webid=2205' in p for p in iproto))
    check("线上深证成指直达 App 分时", any('^stockcode=399001^marketid=32^webid=2205' in p for p in iproto))
    check("线上创业板指直达 App 分时", any('^stockcode=399006^marketid=32^webid=2205' in p for p in iproto))
    check("线上手机端无网页版行情链接", mp.evaluate("() => document.querySelectorAll('a[href*=\"stockpage.10jqka.com.cn\"]').length") == 0)
    nm = mp.evaluate("""() => {document.querySelectorAll('#tabs .tab')[1].click(); return [...document.querySelectorAll('#tableBody .stock-name-link')].slice(0,3).map(a=>a.getAttribute('href'));}""")
    check("线上分层选股名称均为 App 分时协议", len(nm) == 3 and all(h.startswith('amihexin://url=') and '^webid=2205' in unquote(h.split('amihexin://url=',1)[1]) for h in nm), str(nm[:1]))
    mp.evaluate("() => document.querySelectorAll('#indexGrid .index-card')[0].click()")
    cand = mp.evaluate("() => window.__THS_JUMP__.lastCandidates || []")
    check("线上点击上证依次尝试 3 条官方 App 协议", len(cand) == 3 and '^stockcode=1A0001^marketid=16^webid=2205' in unquote(cand[0])
          and cand[1].startswith('client://client.html?action=ymtz') and cand[2].startswith('https://backwash.10jqka.com.cn/universalLink/sjcg.html?url='), str(cand)[:300])
    check("线上手机端点击无JS错误", len(merr) == 0, "; ".join(merr[:3]))
    mctx.close()

    check("无JS错误", len(errors) == 0, "; ".join(errors[:5]))
    browser.close()

print("=" * 60)
ok = 0
for name, passed, detail in results:
    flag = "PASS" if passed else "FAIL"
    if passed: ok += 1
    print(f"[{flag}] {name}" + (f"  -> {detail}" if detail else ""))
print("=" * 60)
print(f"通过 {ok}/{len(results)}")
sys.exit(0 if ok == len(results) else 1)
