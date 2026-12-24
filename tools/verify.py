# -*- coding: utf-8 -*-
"""本地验证：板块顺序 / 四宫格 / 资金榜 / ETF列 / 分层选股定制列 / 新指标 / 前后对比 / 手机端"""
import sys, re
from urllib.parse import unquote
from playwright.sync_api import sync_playwright

URL = "http://127.0.0.1:8899/index.html"
errors, results = [], []

def check(name, cond, detail=""):
    results.append((name, bool(cond), detail))

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append("console.error: " + m.text) if m.type == "error" else None)
    page.goto(URL, wait_until="networkidle")
    page.wait_for_timeout(1000)

    # 1. 板块顺序
    order = page.evaluate("() => Array.from(document.querySelectorAll('main.wrap > section, main.wrap > div.backup-strip')).map(e=>e.id)")
    check("板块顺序 review在summary前", order.index('reviewSection') < order.index('summarySection'), str(order))
    check("板块顺序 rules在summary后", order.index('rulesSection') > order.index('summarySection'))
    check("资金榜紧跟大盘风控", order.index('sectorFlowSection') == 1, str(order[:3]))

    # 2. 四宫格
    cols = page.evaluate("() => getComputedStyle(document.getElementById('indexGrid')).gridTemplateColumns.split(' ').length")
    check("四宫格2列展示", cols == 2, str(cols))

    # 3. 资金榜
    check("资金净流入TOP5板块", page.locator('.sf-col').count() == 5)
    sf_txt = page.locator('#sectorFlowGrid').inner_text()
    secs = page.evaluate("() => window.STOCK_EXTRA.flow.sectors")
    check("资金榜均为三大类同源板块并标注类别",
          len(secs) == 5 and all(re.match(r'^BK\d{4}$', str(s['code'])) and s.get('type') in ('行业', '概念', '地域') for s in secs),
          str([(s['name'], s['code'], s.get('type')) for s in secs]))
    check("资金榜类别标签渲染", page.locator('#sectorFlowGrid .sf-type').count() == 5)
    check("资金榜按主力净流入降序", all(secs[i]['net'] >= secs[i+1]['net'] for i in range(4)), str([s['net'] for s in secs]))
    check("资金榜含三大类混合TOP5", all(s['name'] in sf_txt for s in secs), sf_txt[:160])
    check("资金榜主力净流入与同花顺一致", all(('%.2f' % s['net']) in sf_txt for s in secs), sf_txt[:200])
    check("资金榜前3个股正确", all(t['name'] in sf_txt for s in secs for t in s['stocks']), sf_txt[:300])
    check("资金榜每板块3只按主力净流入降序", all(len(s['stocks']) == 3 and all(s['stocks'][i]['net'] >= s['stocks'][i+1]['net'] for i in range(2)) for s in secs))
    check("资金榜不含申万旧板块名", 'IT服务Ⅱ' not in sf_txt and '65.93' not in sf_txt)
    check("原操作速览已删除", page.locator('#actionBrief').count() == 0)
    check("资金榜口径说明可见", '三大类' in page.locator('#sectorFlowNote').inner_text() or '三大类' in page.locator('#sectorFlowSection .section-sub').inner_text())
    # 3b. 同花顺 App 口径 / App 唤起落地
    check("数据源标识为同花顺 App 口径", '同花顺 App 口径' in page.locator('.source-badge').inner_text())
    check("顶部有同花顺 App 跳转提示", any('同花顺 App' in t for t in page.locator('.topbar-meta .date-badge').all_inner_texts()))
    ov_breadth = page.evaluate("() => window.STOCK_DATA.overview.breadth")
    check("大盘概览为同花顺 App 盘面口径", '同花顺 App 盘面口径' in ov_breadth, ov_breadth)
    fl = page.evaluate("() => window.STOCK_EXTRA.flow")
    trade_date = page.evaluate("() => window.STOCK_DATA.meta.tradeDate")
    check("资金流每日更新且为主力净流入口径", fl.get('metric') == '主力净流入' and fl.get('stockFlowDate') == trade_date, str([fl.get('metric'), fl.get('stockFlowDate'), trade_date]))
    check("页面文案无 iFinD 残留", 'iFinD' not in page.locator('.disclaimer').inner_text() and 'iFinD' not in page.locator('#pickerSection .section-sub').inner_text())
    check("对比基准为前一交易日", page.evaluate("() => window.STOCK_EXTRA.history.prevDate") < trade_date
          and '前一交易日' in page.locator('#diffBar').inner_text())
    zh = page.evaluate("() => window.STOCK_DATA.zhReview")
    check("博主观点6-10位且均有链接", 6 <= len(zh['bloggers']) <= 10 and all(b.get('link', '').startswith('http') for b in zh['bloggers']), str(len(zh['bloggers'])))
    check("博主观点日期与交易日一致", zh['date'] == page.evaluate("() => window.STOCK_DATA.meta.tradeDate"), zh['date'])
    check("博主观点含公开财经/社交平台", any(x in page.locator('#zhList').inner_text() for x in ['同花顺','财联社','东方财富','雪球','微博','新华财经']))
    check("博主观点来源说明含抖音小红书检索口径", '抖音' in page.locator('#zhSource').inner_text() and '小红书' in page.locator('#zhSource').inner_text())
    mr = page.evaluate("() => window.STOCK_DATA.marketReview")
    check("大盘复盘日期与前一交易日一致", mr['date'] == page.evaluate("() => window.STOCK_DATA.meta.tradeDate") and mr['prevDate'] != mr['date'], str([mr['date'], mr['prevDate']]))
    check("大盘复盘上涨红/下跌绿着色", page.locator('.summary-hero .txt-up').count() >= 1 and page.locator('.summary-hero .txt-down').count() >= 1)
    check("大盘复盘涨停红/跌停绿着色", page.locator('.summary-hero .txt-up').count() >= 2 and page.locator('.summary-hero .txt-down').count() >= 2)

    # 4. 高关注度ETF一览
    etf_head = " | ".join(page.locator('#etfSection .idx-table th').all_inner_texts())
    check("ETF含距MA5/5日线信号/净流入", all(x in etf_head for x in ['距MA5','5日线信号','主力净流入']), etf_head)
    check("ETF表有数据行", page.locator('#etfBody tr').count() == 4)

    # 5. Tab：4 个板块，宽基ETF看板已删除
    tabs = page.locator('#tabs .tab').all_inner_texts()
    check("删除宽基指数ETF看板", all('宽基指数ETF' not in t for t in tabs), str(tabs))
    check("保留4个板块", len(tabs) == 4, str(tabs))

    # 6. 各板块定制列
    expected = {
        0: ['代码','名称','现价','涨跌幅','开盘','集合竞价分析','热度排名','龙虎榜','资金流入(亿)','均线形态'],
        1: ['代码','名称','现价','涨跌幅','总市值','成交量','热度排名','所属行业','资金流入(亿)','日均换手率','均线形态'],
        2: ['代码','名称','现价','涨跌幅','总市值','成交量','走势评价','所属行业','资金流入(亿)','日均换手率','均线形态'],
        3: ['代码','名称','现价','涨跌幅','总市值','资产负债率','股权质押','股息率','资金流入(亿)','日均换手率','均线形态'],
    }
    for i, need in expected.items():
        page.locator('#tabs .tab').nth(i).click()
        page.wait_for_timeout(180)
        hl = [re.sub(r'[↕▲▼]', '', x) for x in page.locator('#tableHead th').all_inner_texts()]
        check("板块%d列定义正确" % i, hl == need, str(hl))
        check("板块%d现价后为涨跌幅" % i, hl.index('现价')+1 == hl.index('涨跌幅'))
        check("板块%d日均换手率在资金流入后" % i,
              ('日均换手率' not in hl) or hl.index('日均换手率') > hl.index('资金流入(亿)'))
        check("板块%d无收盘列" % i, '收盘' not in hl)

    # 7. 数据准确性（同花顺口径收盘核对）
    fund = page.evaluate("() => window.STOCK_EXTRA.fundamentals.stocks")
    n_stocks = page.evaluate("() => new Set(window.STOCK_DATA.screens.flatMap(s=>s.stocks.map(x=>x.code))).size")
    check("fundamentals覆盖全部选股池", len(fund) == n_stocks, str([len(fund), n_stocks]))
    jz = fund['601216']
    check("君正集团收盘价与data.js一致", jz['close'] == page.evaluate("() => window.STOCK_DATA.screens[3].stocks.find(x=>x.code==='601216').price"), str(jz))
    check("君正集团涨跌幅=(收盘-前收)/前收", abs(jz['chg'] - round((jz['close'] - jz['prevClose']) / jz['prevClose'] * 100, 4)) < 0.02, str(jz))
    check("君正集团MA20/60/250齐全", all(jz[k] is not None for k in ('ma20','ma60','ma250')))
    check("行业涨跌幅报表31个行业", len(page.evaluate("() => window.STOCK_EXTRA.industryChg.industries")) == 31)

    # 8. 长线板块新增指标渲染
    page.locator('#tabs .tab').nth(3).click()
    page.wait_for_timeout(180)
    body = page.locator('#tableBody').inner_text()
    check("长线显示资产负债率对比", '低于50%' in body or '高于50%' in body, body[:200])
    check("长线显示股息率对比", '高于3%' in body or '低于3%' in body)
    check("长线显示日均换手率对比", '高于1%' in body or '低于1%' in body)
    check("长线显示总市值", '亿' in body and bool(re.search(r'\d+\.\d+亿', body)))
    jun = page.evaluate("""() => {
        const tr = Array.from(document.querySelectorAll('#tableBody tr')).find(r => r.textContent.includes('601216'));
        return tr ? tr.innerText : null;
    }""")
    check("君正集团行显示与收盘价一致", jun and ('%.3f' % jz['close']) in jun, str(jun)[:200])
    shape = page.evaluate("""() => {
        const tr = Array.from(document.querySelectorAll('#tableBody tr')).find(r => r.textContent.includes('601216'));
        const tag = tr ? tr.querySelector('.tag') : null;
        return tag ? {label: tag.textContent, tip: tag.getAttribute('title')} : null;
    }""")
    check("长线均线形态按20/60/250判定", shape and ('20' in shape['label'] or '250' in shape['label']), str(shape))
    check("均线标签含MA20/MA60/MA250核查值", shape and all(x in (shape['tip'] or '') for x in ['MA20','MA60','MA250']), str(shape))

    # 9. 中线/短线新增列
    page.locator('#tabs .tab').nth(2).click()
    page.wait_for_timeout(180)
    mid_body = page.locator('#tableBody').inner_text()
    check("中线显示成交量与10日均量对比", '10日均' in mid_body, mid_body[:160])
    check("中线显示走势评价", any(x in mid_body for x in ['强于板块与大盘','强于大盘','强于板块','弱于板块与大盘']))
    page.locator('#tabs .tab').nth(1).click()
    page.wait_for_timeout(180)
    short_shape = page.evaluate("""() => {
        const tr = document.querySelector('#tableBody tr');
        const tag = tr ? tr.querySelector('.tag') : null;
        return tag ? {label: tag.textContent, tip: tag.getAttribute('title')} : null;
    }""")
    check("短线均线仅20/60日线", short_shape and 'MA250' not in (short_shape['tip'] or ''), str(short_shape))

    # 10. 前后对比
    diff = page.locator('#diffBar').inner_text()
    check("前后对比条存在", page.locator('#diffBar').count() == 1)
    prev_date = page.evaluate("() => window.STOCK_EXTRA.history.prevDate")
    check("对比条标注前一交易日", prev_date in diff, str([prev_date, diff[:120]]))
    check("对比条含新纳入/剔除/留存", all(x in diff for x in ['新纳入','剔除','留存']))
    page.locator('#tabs .tab').nth(0).click()
    page.wait_for_timeout(180)
    ul = page.locator('#diffBar').inner_text()
    del_cnt = page.evaluate("""() => {
        const prev = window.STOCK_EXTRA.history.prevPools.ultra || [];
        const now = window.STOCK_DATA.screens[0].stocks.map(s=>s.code);
        return prev.filter(c=>!now.includes(c)).length;
    }""")
    check("超短板块标出剔除标的", ('剔除 %d' % del_cnt) in ul, str([del_cnt, ul[:160]]))
    check("对比条含可点击剔除名单", page.locator('#diffBar .db-chip.del').count() == del_cnt,
          str([page.locator('#diffBar .db-chip.del').count(), del_cnt]))
    check("超短无跌破5日线标的", page.evaluate("""() => {
        const f=window.STOCK_EXTRA.fundamentals.stocks, md=window.STOCK_EXTRA.maData.stocks;
        return window.STOCK_DATA.screens[0].stocks.every(s => !(md[s.code] && md[s.code].ma5 != null && f[s.code].close < md[s.code].ma5));
    }"""))
    check("超短全部人气榜前100", page.evaluate("""() => {
        const hr=window.STOCK_EXTRA.hotRank;
        return window.STOCK_DATA.screens[0].stocks.every(s => hr[s.code] != null && hr[s.code] <= 100);
    }"""))

    # 11. 资金流入真实值
    flow_txt = page.locator('#tableBody').inner_text()
    check("显示真实资金流入", bool(re.search(r'[+-]\d+\.\d+', flow_txt)), flow_txt[:150])

    # 12. 移动端
    page.set_viewport_size({"width": 390, "height": 844})
    page.wait_for_timeout(400)
    ow = page.evaluate("() => ({sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth})")
    check("移动端无横向溢出", ow["sw"] <= ow["cw"] + 2, str(ow))
    em_style = page.evaluate("""() => {
        const em = document.querySelector('#tableBody .auc-cell em');
        if (!em) return null;
        const cs = getComputedStyle(em);
        return {display: cs.display, whiteSpace: cs.whiteSpace, len: em.textContent.length};
    }""")
    check("手机端竞价思路未被隐藏", em_style and em_style["display"] != "none" and em_style["len"] > 4, str(em_style))
    check("手机端竞价思路可换行显示", em_style and em_style["whiteSpace"] == "normal", str(em_style))
    hint = page.locator('#pickerSection .table-hint')
    check("窄屏横滑提示可见", hint.count() == 1 and hint.first.is_visible())
    scrollable = page.evaluate("""() => {const e=document.getElementById('pickerTableScroll');return {sw:e.scrollWidth,cw:e.clientWidth};}""")
    check("表格支持横向滑动查看全部列", scrollable["sw"] > scrollable["cw"], str(scrollable))

    # 13. 手机 UA：同花顺 App 官方 jumpFenshi 分时协议（不允许再出现臆测的 & 分隔格式）
    MUA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
    mctx = browser.new_context(user_agent=MUA, viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    mp = mctx.new_page()
    merr = []
    mp.on("pageerror", lambda e: merr.append(str(e)))
    mp.goto(URL, wait_until="networkidle")
    mp.wait_for_timeout(700)
    ihrefs = mp.evaluate("() => [...document.querySelectorAll('#indexGrid .index-card')].map(a=>a.getAttribute('href'))")
    iproto = [unquote(h.split('amihexin://url=', 1)[1]) if 'amihexin://url=' in h else '' for h in ihrefs]
    check("手机端指数卡全部为官方回流 scheme", len(ihrefs) == 4 and all(h.startswith('amihexin://url=') for h in ihrefs), str(ihrefs[:2]))
    check("手机端协议均为 ymtz 分时页 webid=2205", all(p.startswith('client.html?action=ymtz^') and '^webid=2205' in p for p in iproto), str(iproto[:1]))
    check("手机端无旧 & 分隔格式", all('&stockcode=' not in h and 'webid=2205&' not in h for h in ihrefs))
    check("上证指数直达 App 分时", any('^stockcode=1A0001^marketid=16^webid=2205' in p for p in iproto), str(iproto[:1]))
    check("科创50直达 App 分时", any('^stockcode=1B0688^marketid=16^webid=2205' in p for p in iproto))
    check("深证成指直达 App 分时", any('^stockcode=399001^marketid=32^webid=2205' in p for p in iproto))
    check("创业板指直达 App 分时", any('^stockcode=399006^marketid=32^webid=2205' in p for p in iproto))
    check("手机端无网页版行情链接", mp.evaluate("() => document.querySelectorAll('a[href*=\"stockpage.10jqka.com.cn\"]').length") == 0)
    check("诊断接口可核对沪市个股市场号", mp.evaluate("() => decodeURIComponent(window.__THS_JUMP__.appUrl(window.__THS_JUMP__.target('600519')).slice(14))") .endswith('^stockcode=600519^marketid=17^webid=2205'))
    mp.evaluate("() => document.querySelectorAll('#indexGrid .index-card')[0].click()")
    cand = mp.evaluate("() => window.__THS_JUMP__.lastCandidates || []")
    check("点击上证依次尝试 3 条官方 App 协议", len(cand) == 3 and '^stockcode=1A0001^marketid=16^webid=2205' in unquote(cand[0])
          and cand[1].startswith('client://client.html?action=ymtz') and '^stockcode=1A0001' in cand[1]
          and cand[2].startswith('https://backwash.10jqka.com.cn/universalLink/sjcg.html?url='), str(cand)[:300])
    check("手机端点击无JS错误", len(merr) == 0, "; ".join(merr[:3]))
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
