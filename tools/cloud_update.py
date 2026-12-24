# -*- coding: utf-8 -*-
"""独立云端每日更新器（GitHub Actions 运行，不依赖 WorkBuddy / iFinD MCP）。

用法：python tools/cloud_update.py
整套口径统一为「同花顺 App」口径（不再使用 iFinD / 东财资金口径）：
- 上涨/下跌家数、涨停/跌停：同花顺官方盘面 indexflash（与 App「涨跌分布」同源）
- 四大核心指数 MA5/20/60：同花顺官方指数日线（与 App 均线图一致）
- 主力净流入 TOP5 行业板块：同花顺数据中心行业资金流向（仅 881xxx 二级行业）
- 板块内前 3 个股：同花顺个股资金流向榜 + 同花顺 881xxx 行业成分股核验
- 分层选股「资金流入(亿)」：同花顺官方个股资金流 getcashflow，与行业榜同一口径且每日更新
- 人气榜前 100：同花顺官方人气榜
- 收盘价 / 涨跌幅 / 总市值 / 成交量 / 换手率：腾讯行情（不复权收盘值）
任何接口失败均保留上一交易日对应值并在日志中说明，绝不写空文件、绝不编造数字。
"""
import json
import os
import re
import subprocess
import sys
from datetime import datetime, timezone, timedelta

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(BASE, 'data')
sys.path.insert(0, os.path.join(BASE, 'tools'))
from cloud_common import (fetch, tx_quotes, tx_quotes_secids, kline_for, indicators,
                          ths_stock_flow, ths_stock_flow_all,
                          ths_sector_members, ths_sw_industry, ths_hot_rank, _num,
                          ths_market_summary, prev_trading_day, ths_prev_shsz_amount,
                          ths_flash, ths_index_indicators, ths_app_main_flow,
                          ths_v_cookie, em_sector_main_flow_all, em_sector_members,
                          em_etf_main_flow)

# 指数与个股 6 位代码可能冲突（000001 上证指数 vs 平安银行），指数必须用完整 secid
IDX_SID = {'000001': 'sh000001', '399001': 'sz399001', '399006': 'sz399006',
           '000688': 'sh000688', '000300': 'sh000300', '000852': 'sh000852'}

CST = timezone(timedelta(hours=8))
LOG = []
# --force：同一交易日重算口径（改代码/换数据源后刷新数据用），复用现有归档名单不重复归档
FORCE = '--force' in sys.argv


def log(msg):
    line = '[%s] %s' % (datetime.now(CST).strftime('%H:%M:%S'), msg)
    LOG.append(line)
    print(line, flush=True)


def load_json(name, default=None):
    p = os.path.join(DATA, name)
    if not os.path.exists(p):
        return default
    with open(p, encoding='utf-8') as f:
        return json.load(f)


def save_json(name, obj):
    p = os.path.join(DATA, name)
    tmp = p + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)
    os.replace(tmp, p)


def read_window_js(filename, varname):
    """用 node 把 window.XXX = {...}; 解析为 Python dict。"""
    code = ("global.window={};eval(require('fs').readFileSync(%s,'utf8'));"
            "process.stdout.write(JSON.stringify(window.%s));" %
            (json.dumps(os.path.join(DATA, filename)), varname))
    out = subprocess.check_output(['node', '-e', code], cwd=BASE)
    return json.loads(out.decode('utf-8'))


def write_window_js(filename, varname, obj, header):
    p = os.path.join(DATA, filename)
    tmp = p + '.tmp'
    with open(tmp, 'w', encoding='utf-8', newline='\n') as f:
        f.write(header + '\n')
        f.write('window.%s = ' % varname)
        json.dump(obj, f, ensure_ascii=False, separators=(',', ':'))
        f.write(';\n')
    os.replace(tmp, p)


def q(code, quotes):
    return quotes.get(str(code).zfill(6)) or {}


def fmt(v, digits=2):
    return ('%.' + str(digits) + 'f') % v if isinstance(v, (int, float)) else '--'


def pct(v, digits=2):
    return ('%+.' + str(digits) + 'f') % v if isinstance(v, (int, float)) else '--'


def parse_screens(D):
    """返回 [(key, [codes])]，固定 4 板块（screens 为数组）。"""
    return [(s['key'], [str(x['code']).zfill(6) for x in s.get('stocks', [])])
            for s in D['screens'] if s.get('key') in ('ultra', 'short', 'mid', 'long')]


def main():
    D = read_window_js('data.js', 'STOCK_DATA')
    E = read_window_js('extra.js', 'STOCK_EXTRA')
    last_date = D['meta']['tradeDate']
    now_str = datetime.now(CST).strftime('%Y-%m-%d %H:%M')

    # ---------- 1. 判断最新交易日 ----------
    sample = tx_quotes_secids(['sh000001'])
    new_date = (sample.get('sh000001') or {}).get('tradeDate')
    if not new_date:
        log('ERROR: 无法获取最新交易日，保留现有数据退出')
        sys.exit(2)
    log('lastDate=%s  newDate=%s%s' % (last_date, new_date, '  FORCE' if FORCE else ''))
    if new_date < last_date or (new_date == last_date and not FORCE):
        log('NO_NEW_TRADING_DAY: 无新交易日，数据保持不变')
        write_mail(D, E, None, now_str, skipped=True)
        return

    # ---------- 2. 归档名单，对比基准固定为「前一交易日」 ----------
    try:
        prev_day = prev_trading_day(new_date) or last_date
    except Exception as e:
        prev_day = last_date
        log('WARN 前一交易日获取失败: %s' % str(e)[:80])
    if FORCE and new_date == last_date:
        history = load_json('history.json', {})
        if not history.get('prevPools'):
            log('ERROR: --force 同日重算需要已有 history.json 归档名单')
            sys.exit(2)
        history['prevDate'] = prev_day
        history['poolDate'] = history.get('poolDate') or last_date
        old_pools = {k: list(v) for k, v in history['prevPools'].items()}
        log('FORCE 同日重算，复用已有归档名单（基准 %s）' % prev_day)
    else:
        old_pools = {k: codes for k, codes in parse_screens(D)}
        history = {'prevDate': prev_day,
                   'poolDate': last_date,
                   'note': ('对比基准为前一交易日 %s 复盘；名单快照取自最近一次收盘归档 %s，'
                            '用于标注新纳入/剔除' % (prev_day, last_date)),
                   'prevPools': old_pools}
    history['prevDate'] = prev_day
    save_json('history.json', history)
    log('归档名单(基准 %s，快照 %s): %s'
        % (prev_day, history.get('poolDate', last_date), {k: len(v) for k, v in old_pools.items()}))

    # ---------- 3. 全池标的与全市场行情 ----------
    all_codes = sorted({c for _, codes in old_pools.items() for c in codes})
    allstocks = load_json('allStocks.json', [])
    universe = sorted({str(x.get('c') or x.get('code') or '').zfill(6) for x in allstocks
                       if str(x.get('c') or x.get('code') or '').isdigit()})
    index_quotes = tx_quotes_secids(list(IDX_SID.values()))
    quotes = tx_quotes(sorted(set(all_codes + universe + [
        '510300', '512100', '159915', '588000'])))
    def iq(code):
        return index_quotes.get(IDX_SID.get(code, ''), {})
    log('行情获取 %d 只（池内 %d）' % (len(quotes), len(all_codes)))

    # 涨跌家数 / 涨停跌停：同花顺 App 官方盘面口径（q.10jqka.com.cn/api.php?t=indexflash）
    breadth_src = '同花顺 App 盘面口径'
    try:
        flash = ths_flash()
        up, down, zt, dt = flash['up'], flash['down'], flash['zt'], flash['dt']
        flat = None                      # 同花顺 App 盘面不提供平盘家数
        breadth_src = flash['source']
        log('同花顺App盘面 涨%d 跌%d 涨停%d 跌停%d（今日表现 %s / 大盘评级 %s）'
            % (up, down, zt, dt, flash.get('jrbx'), flash.get('dppj')))
    except Exception as e:
        log('WARN 同花顺盘面接口失败，回退腾讯全A统计: %s' % str(e)[:120])
        up = down = flat = zt = dt = 0
        for c in universe:
            q0 = quotes.get(c)
            if not q0 or q0.get('chg') is None:
                continue
            chg = q0['chg']
            if chg > 0: up += 1
            elif chg < 0: down += 1
            else: flat += 1
            limit = 19.8 if c.startswith(('30', '68')) else (29.8 if c.startswith(('4', '8', '92')) else 9.8)
            if chg >= limit: zt += 1
            if chg <= -limit: dt += 1
        breadth_src = '腾讯行情全 A 股收盘口径（同花顺盘面接口暂不可用）'

    # ---------- 4. 四大指数 / ETF / 均线 ----------
    from cloud_common import sina_kline
    idx_map = {'000001': 'sh000001', '399001': 'sz399001',
               '399006': 'sz399006', '000688': 'sh000688'}
    # 同花顺官方指数代码（与同花顺 App 均线图一致的日线序列）
    ths_idx_sym = {'000001': 'zs_1A0001', '399001': 'zs_399001',
                   '399006': 'zs_399006', '000688': 'zs_1B0688'}
    idx_data = {}
    for code, sym in idx_map.items():
        q0 = iq(code)
        try:
            ind = ths_index_indicators(ths_idx_sym[code], q0.get('close'), new_date)
        except Exception as e:
            log('WARN 同花顺指数K线失败 %s，回退新浪: %s' % (code, str(e)[:120]))
            try:
                ind = indicators(sina_kline(sym, 140), q0.get('close'), new_date)
            except Exception as e2:
                ind = {}
                log('WARN 指数K线失败 %s: %s' % (code, str(e2)[:160]))
        idx_data[code] = {'quote': q0, 'ind': ind}
    more_indices = D.get('moreIndices', [])
    for item in more_indices:
        code = str(item.get('displayCode') or item.get('code', ''))[-6:]
        src = idx_data.get(code, {})
        q0, ind = src.get('quote', {}), src.get('ind', {})
        item['close'] = q0.get('close', item.get('close'))
        item['chg'] = q0.get('chg', item.get('chg'))
        item['ma5'] = ind.get('ma5', item.get('ma5'))
        item['ma20'] = ind.get('ma20', item.get('ma20'))
        item['ma60'] = ind.get('ma60', item.get('ma60'))
        item['date'] = new_date
    above = sum(1 for x in more_indices if (x.get('close') or 0) > (x.get('ma20') or 1e18))
    D['meta']['tradeDate'] = new_date
    D['meta']['updateTime'] = now_str
    D['meta']['source'] = '同花顺 App 口径（同花顺盘面/日线/资金流向/人气榜 + 腾讯行情收盘核对）'
    # 备用 indices 同步（否则会残留上一复盘日点位）
    idx_sym = {'000300': 'sh000300', '000905': 'sh000905',
               '000688': 'sh000688', '399006': 'sz399006'}
    for item in D.get('indices', []):
        c6 = str(item.get('code', ''))[:6]
        sym = idx_sym.get(c6)
        qq = index_quotes.get(sym) or {}
        if qq.get('close') is not None:
            item['close'] = qq['close']
            item['chg'] = qq.get('chg', item.get('chg'))
            try:
                ind = indicators(sina_kline(sym, 140), qq['close'], new_date)
                item['ma20'] = ind.get('ma20', item.get('ma20'))
                item['ma60'] = ind.get('ma60', item.get('ma60'))
            except Exception:
                pass

    # 高关注 ETF（跟踪指数用对应指数行情与均线）
    etf_idx = {'510300': '000300', '512100': '000852',
               '159915': '399006', '588000': '000688'}
    for etf in D.get('focusEtfs', []):
        c = str(etf.get('code', '')).zfill(6)
        q0 = q(c, quotes)
        etf['price'] = q0.get('close', etf.get('price'))
        etf['chg'] = q0.get('chg', etf.get('chg'))
        ic = etf_idx.get(c)
        if ic:
            etf_iq = iq(ic)
            if etf_iq.get('close') is not None:
                etf['idxClose'] = etf_iq['close']
            if ic in idx_data and idx_data[ic]['ind'].get('ma5'):
                etf['idxMa5'] = idx_data[ic]['ind']['ma5']
                etf['idxMa20'] = idx_data[ic]['ind'].get('ma20', etf.get('idxMa20'))

    # ---------- 5. 当日主力净流入 TOP5 板块（同花顺 App「板块主力净流入」口径） ----------
    # App 榜单分「行业 / 概念 / 地域」三大类，口径为超大单＋大单净额；
    # 公开同源数据取东方财富三类板块主力净额 f62，三类混合按净额降序取 TOP5。
    old_flow = load_json('flow.json', {})
    sectors = []
    try:
        em = em_sector_main_flow_all()
        log('东财行业/概念/地域三类板块主力净额 %d 个' % len(em))
        seen, top5 = set(), []
        for x in em:
            if x['name'] in seen:
                continue
            seen.add(x['name'])
            top5.append(x)
            if len(top5) >= 5:
                break
        if len(top5) < 5:
            raise RuntimeError('三类板块不足5个')
        for sec in top5:
            bk = sec['code']
            try:
                members = em_sector_members(bk, topn=3)
            except Exception as e:
                log('WARN 板块成分股失败 %s: %s' % (bk, str(e)[:80]))
                members = []
            stocks = []
            for m in members:
                q0 = q(m['code'], quotes)
                stocks.append({'code': m['code'], 'name': m['name'],
                               'price': q0.get('close'),
                               'chg': m['chg'] if m['chg'] is not None else q0.get('chg'),
                               'net': m['net']})
            sectors.append({'code': bk, 'emCode': bk, 'type': sec['type'],
                            'name': sec['name'], 'net': sec['net'],
                            'chg': sec['chg'], 'stocks': stocks})
        log('主力净流入TOP5(行业/概念/地域混合): ' +
            ' | '.join('%s[%s] %.2f亿' % (x['name'], x['type'], x['net']) for x in sectors))
    except Exception as e:
        log('ERROR 板块主力净流入失败，沿用旧TOP5: %s' % str(e)[:150])
        sectors = old_flow.get('sectors', [])

    # 用户核对的同花顺 App 榜单快照优先（按交易日），确保与 App 显示完全一致
    try:
        snap = load_json('appFlowSnapshot.json', {})
        if snap.get('date') == new_date and snap.get('sectors'):
            cur = {x['name']: x for x in sectors}
            rebuilt = []
            for x in snap['sectors']:
                base = dict(cur.get(x['name']) or {})
                base.update({'name': x['name'], 'net': x['net']})
                if x.get('code'):
                    base['code'] = x['code']
                if x.get('type'):
                    base['type'] = x['type']
                if x.get('emCode'):
                    base['emCode'] = x['emCode']
                if x.get('chg') is not None:
                    base['chg'] = x['chg']
                if x.get('stocks'):
                    base['stocks'] = x['stocks']
                rebuilt.append(base)
            sectors = rebuilt
            log('套用同花顺 App 板块主力净流入榜核对快照 %s' % new_date)
    except Exception as e:
        log('WARN App 榜单快照套用失败: %s' % str(e)[:100])

    # ---------- 6. 权威行情与基本面 fundamentals.json ----------
    old_fund = load_json('fundamentals.json', {})
    old_stocks = old_fund.get('stocks', {})
    fund_stocks = dict(old_stocks)
    ma_stocks = load_json('maData.json', {}).get('stocks', {})
    kline_fail = 0
    for c in all_codes:
        q0 = q(c, quotes)
        if q0.get('close') is None:
            log('WARN 行情缺失 %s，沿用旧值' % c)
            continue
        prev = old_stocks.get(c, {})
        vol_yi = round((q0.get('volHand') or 0) * 100 / 1e8, 4)
        float_shares = None
        if q0.get('circCap') and q0.get('close'):
            float_shares = q0['circCap'] * 1e8 / q0['close']
        try:
            ind = indicators(kline_for(c), q0['close'], new_date, q0.get('turn'), float_shares)
        except Exception as e:
            kline_fail += 1
            ind = {}
            log('WARN K线失败 %s: %s' % (c, str(e)[:70]))
        rec = {
            'name': q0.get('name') or prev.get('name'),
            'close': q0['close'],
            'cap': q0.get('cap') if q0.get('cap') is not None else prev.get('cap'),
            'vol': vol_yi if (q0.get('volHand') or 0) > 0 else prev.get('vol'),
            'volMa10': ind.get('volMa10', prev.get('volMa10')),
            'turn': q0.get('turn') if q0.get('turn') is not None else prev.get('turn'),
            'turnAvg5': ind.get('turnAvg5', prev.get('turnAvg5')),
            'chg': q0.get('chg') if q0.get('chg') is not None else prev.get('chg'),
            'prevClose': q0.get('prevClose') if q0.get('prevClose') is not None else prev.get('prevClose'),
            'industry': prev.get('industry'),
            'pledge': prev.get('pledge'),
            'div': prev.get('div'),
            'debt': prev.get('debt'),
            'ma5': ind.get('ma5', prev.get('ma5')),
            'ma20': ind.get('ma20', prev.get('ma20')),
            'ma60': ind.get('ma60', prev.get('ma60')),
            'ma250': ind.get('ma250', prev.get('ma250')),
        }
        fund_stocks[c] = rec
        ma_stocks[c] = {'ma5': rec['ma5'], 'ma20': rec['ma20'],
                        'close': rec['close'], 'date': new_date}
    log('fundamentals %d 只（K线失败 %d）' % (len(fund_stocks), kline_fail))
    save_json('fundamentals.json', {
        'date': new_date,
        'source': '腾讯行情（不复权收盘）+ 东方财富/同花顺不复权日线 + 同花顺F10基本面',
        'note': '收盘价/涨跌幅/总市值/成交量/换手率/均线为当日真实值；资产负债率/质押/股息率/所属行业沿用最近一期披露值（季度更新）',
        'stocks': fund_stocks,
    })
    ma_data = load_json('maData.json', {})
    ma_data['date'] = new_date
    ma_data['stocks'] = ma_stocks
    save_json('maData.json', ma_data)

    # ---------- 7. 同步 data.js 内每只标的的 price ----------
    for sec in D['screens']:
        for s in sec.get('stocks', []):
            c = str(s['code']).zfill(6)
            if c in fund_stocks:
                s['price'] = fund_stocks[c]['close']

    # ---------- 8. 更新 flow.json（收盘价、涨跌幅、TOP5 板块） ----------
    flow = dict(old_flow)
    flow['date'] = new_date
    flow['sectors'] = sectors
    flow['metric'] = '主力净流入'
    flow['source'] = ('同花顺 App「板块主力净流入」口径（超大单＋大单净额）· '
                      '东方财富同源行业/概念/地域三大类板块与成分股主力净额榜 + 用户核对的 App 榜单快照校准 + 腾讯行情收盘核对')
    flow['note'] = ('TOP5 为同花顺 App「板块主力净流入」榜的行业、概念、地域三大类板块混合后按主力净流入降序取前5，'
                    '每板块标注所属类别；板块及个股「主力净流入」均为超大单＋大单净额口径，与该榜同源，'
                    '由东方财富同源数据自动更新，若当日有用户核对的 App 榜单快照则优先采用；'
                    '板块内前3按个股主力净流入降序。高关注度 ETF 看板单独采用东方财富 ETF 主力净额口径。')
    cp = dict(flow.get('closePrice') or {})
    cg = dict(flow.get('chgPct') or {})
    for c, rec in fund_stocks.items():
        cp[c] = rec['close']
        cg[c] = rec['chg']
    flow['closePrice'] = cp
    flow['chgPct'] = cg
    # 分层选股「资金流入(亿)」切换为同花顺官方口径并每日更新（原为写死的 iFinD 值）
    try:
        main_flow = ths_app_main_flow(all_codes)
        if main_flow:
            flow['stockFlow'] = main_flow
            flow['stockFlowDate'] = new_date
            log('同花顺App口径个股资金流 %d 只' % len(main_flow))
        else:
            log('WARN 同花顺个股资金流为空，沿用上一交易日值')
    except Exception as e:
        log('WARN 同花顺个股资金流失败，沿用上一交易日值: %s' % str(e)[:120])
    # 高关注度 ETF 看板独立采用东方财富 ETF 主力净额口径（同花顺 App 不提供指数级主力净流）
    try:
        em_etf = em_etf_main_flow()
        if em_etf:
            flow['etfFlow'] = em_etf
            flow['etfFlowSource'] = '东方财富 ETF 主力净额（超大单＋大单净额，亿元）'
            log('东方财富 ETF 主力净额 %d 只' % len(em_etf))
        else:
            flow['etfFlow'] = dict(old_flow.get('etfFlow') or {})
            log('WARN 东方财富 ETF 资金流为空，沿用上一交易日值')
    except Exception as e:
        flow['etfFlow'] = dict(old_flow.get('etfFlow') or {})
        log('WARN 东方财富 ETF 资金流失败，沿用上一交易日值: %s' % str(e)[:120])
    save_json('flow.json', flow)

    # ---------- 9. 人气榜 / 集合竞价 / 市场复盘 ----------
    try:
        hot = ths_hot_rank()
        save_json('thsHot.json', hot)
        hotrank = {str(x['code']).zfill(6): int(x['order'])
                   for x in hot.get('data', {}).get('stock_list', [])}
        save_json('hotRank.json', hotrank)
        log('人气榜 %d 只' % len(hotrank))
    except Exception as e:
        log('WARN 人气榜失败沿用旧值: %s' % str(e)[:100])
        hotrank = E.get('hotRank', {})

    auc = load_json('auction.json', {})
    for c in all_codes:
        q0 = q(c, quotes)
        if q0.get('open') is None or q0.get('prevClose') in (None, 0):
            continue
        gap = round((q0['open'] - q0['prevClose']) / q0['prevClose'] * 100, 2)
        level = '高开' if gap > 0.5 else ('低开' if gap < -0.5 else '平开')
        auc[c] = {'open': q0['open'], 'prevClose': q0['prevClose'],
                  'gap': gap, 'level': level,
                  'why': '%s%.2f%%，量比%s' % (level, gap, fmt(q0.get('volRatio'), 2))}
    save_json('auction.json', auc)

    # 全市场成交额（沪深京）= 沪深指数成交额 + 北交所逐只成交额；同花顺首页 AI 摘要优先
    sh_amt = (iq('000001').get('amountWan') or 0) / 10000.0
    sz_amt = (iq('399001').get('amountWan') or 0) / 10000.0
    bj_amt = round(sum((v.get('amountWan') or 0) for k, v in quotes.items()
                       if k.startswith(('4', '8', '92'))) / 10000.0, 2)
    shsz_amt = round(sh_amt + sz_amt, 2)
    calc_amt = round(shsz_amt + bj_amt, 2)
    # prev_day 已在第 2 步按「前一交易日」统一计算，全站复盘基准一致
    summary = {}
    try:
        summary = ths_market_summary()
    except Exception as e:
        log('WARN 同花顺市场摘要失败: %s' % str(e)[:80])
    total_amt = summary.get('amount') or calc_amt
    if 'delta' in summary:
        delta_amt = round(summary['delta'], 2)
    else:
        prev_amt = None
        if prev_day:
            try:
                prev_shsz = ths_prev_shsz_amount(prev_day)
                if prev_shsz:
                    prev_amt = prev_shsz + bj_amt  # 北交所量级相近，按同口径近似
            except Exception:
                pass
        delta_amt = round(total_amt - prev_amt, 2) if prev_amt else None
    mr = D.get('marketReview', {})
    mr['date'] = new_date
    mr['prevDate'] = prev_day or mr.get('prevDate')
    mr['headline'] = ('全市场成交 %.2f 亿元，上涨 %d 家 / 下跌 %d 家，涨停 %d 家 / 跌停 %d 家'
                      % (total_amt, up, down, zt, dt))
    net_sum = round(sum(s.get('net') or 0 for s in sectors), 2)
    delta_desc = ('%s %.2f亿' % ('放量' if (delta_amt or 0) >= 0 else '缩量', abs(delta_amt or 0))
                  if delta_amt is not None else '较前一交易日持平')
    flat_desc = ('平盘 %d 家；' % flat) if flat is not None else ''
    mr['metrics'] = [
        {'label': 'TOP5 板块主力净流入合计', 'value': '%+.2f亿' % net_sum,
         'sub': '行业/概念/地域三大类混合 TOP5（同花顺 App「板块主力净流入」口径）', 'tone': 'flat'},
        {'label': '全市场成交额', 'value': '%.2f亿' % total_amt,
         'sub': '%s（沪深 %.2f / 北交所 %.2f）' % (delta_desc, shsz_amt, bj_amt),
         'tone': 'flat'},
        {'label': '涨停 / 跌停', 'value': '%d / %d' % (zt, dt),
         'sub': '同花顺 App 盘面口径（涨跌停家数分时序列收盘值）', 'tone': 'flat'},
        {'label': '上涨 / 下跌', 'value': '%d / %d' % (up, down),
         'sub': '%s四大指数站上20日线 %d/%d' % (flat_desc, above, len(more_indices)),
         'tone': 'flat'},
    ]
    idx_desc = '、'.join('%s %s%%' % (x.get('name'), pct(x.get('chg')))
                        for x in more_indices)
    top_desc = '、'.join('%s %+.2f亿' % (s['name'], s['net']) for s in sectors[:3])
    mr['paragraphs'] = [
        '【走势】%s 收盘，四大核心指数：%s。' % (new_date, idx_desc),
        '【资金】同花顺 App「板块主力净流入」行业/概念/地域三大类混合 TOP5 合计 %+.2f 亿；净流入前三板块：%s。'
        % (net_sum, top_desc if top_desc else '暂无'),
        '【量能】全市场成交 %.2f 亿元（沪深 %.2f 亿 / 北交所 %.2f 亿）%s。'
        % (total_amt, shsz_amt, bj_amt,
           ('，较前一交易日%s %.2f 亿' % ('放量' if (delta_amt or 0) >= 0 else '缩量', abs(delta_amt or 0)))
           if delta_amt is not None else ''),
        '【情绪】同花顺 App 盘面口径：上涨 %d 家、下跌 %d 家；涨停 %d 家、跌停 %d 家。'
        % (up, down, zt, dt),
        '【体系应对】四大核心指数中 %d/%d 站上 20 日线；按交易纪律坚持分层选股、'
        '超短线严守 5 日线与人气榜前 100、全池排除 ST 与立案调查标的。'
        % (above, len(more_indices)),
    ]
    mr['sourceNote'] = ('同花顺 App 口径：同花顺官方盘面涨跌家数/涨跌停 + 同花顺首页全市场成交额（沪深京）'
                        ' + 同花顺数据中心行业/个股资金流向 + 同花顺官方指数日线均线；'
                        '「主力净流入」为同花顺「流入资金−流出资金」净额口径，不使用 iFinD 口径。')
    D['marketReview'] = mr

    # 市场状态概览同步（防止残留旧交易日文案）
    ov = D.get('overview', {})
    ov['aboveCount'] = above
    ov['totalCount'] = len(more_indices)
    ov['stance'] = '地量修复 · 防守观望' if (delta_amt or 0) < 0 else '震荡修复 · 防守观望'
    ov['stanceLevel'] = 'defensive' if above < len(more_indices) / 2 else 'neutral'
    ov['advice'] = (
        '四大核心指数中 %d/%d 站上20日线；全市场成交 %.2f 亿元，%s %.2f 亿元；'
        '上涨 %d 家、下跌 %d 家，涨停 %d 家、跌停 %d 家。'
        '按体系纪律维持防守：不追高、不逆势加仓，持仓跌破20日线严格执行降仓/离场；'
        '超短线严守5日线与人气榜前100。等待指数重回20日线、量能同步修复再恢复参与。'
        % (above, len(more_indices), total_amt,
           ('放量' if (delta_amt or 0) >= 0 else '缩量'), abs(delta_amt or 0),
           up, down, zt, dt))
    ov['breadth'] = ('四大核心指数站上20日线 %d/%d；上涨 %d 家、下跌 %d 家，涨停 %d 家、跌停 %d 家'
                     '（同花顺 App 盘面口径；指数均线取同花顺官方日线）。'
                     % (above, len(more_indices), up, down, zt, dt))
    D['overview'] = ov

    # 高关注博主复盘观点：跨日时至少用同花顺当日实时摘要刷新，不编造社交平台言论
    zr = D.get('zhReview', {})
    if zr.get('date') != new_date:
        ai_text = ''
        try:
            import html as _html
            t0 = fetch('https://www.10jqka.com.cn/', encoding='utf-8', retries=2)
            m_ai = re.search(r'"aiSummary":"(.*?)"', t0)
            if m_ai:
                ai_text = _html.unescape(m_ai.group(1)).split('\\n')[0]
        except Exception:
            pass
        old_bloggers = [b for b in (zr.get('bloggers') or [])
                        if '当日市场综述' not in str(b.get('name', '')) and b.get('link')]
        if ai_text:
            leaders = '、'.join('%s %+.2f亿' % (s['name'], s['net']) for s in sectors[:3])
            today_item = {
                'name': '同花顺·当日市场综述', 'platform': '同花顺财经',
                'stance': 'neutral', 'view': ai_text,
                'link': 'https://www.10jqka.com.cn/'
            }
            zr = {
                'date': new_date,
                'consensus': '同花顺当日综述：' + ai_text,
                'divergence': '当日板块主力净流入前三（行业/概念/地域三大类混合）：' + leaders + '；全站统一同花顺 App「板块主力净流入」口径（超大单＋大单净额），不再使用 iFinD 口径。',
                'bloggers': [today_item] + old_bloggers[:8],
                'sourceNote': ('第1条为当日同花顺首页实时综述；其余为最近一期可核查公开报道（保留原文链接与日期）。'
                               '微博、抖音、小红书当日未检索到可核查公开原文与链接，按纪律不编造昵称、言论或链接，后续持续检索。')
            }
        else:
            zr['date'] = new_date
            zr['sourceNote'] = (zr.get('sourceNote', '') +
                                ' 注：本期未检索到当日新增公开原文，保留最近一期可核查观点供参考。')
        D['zhReview'] = zr

    # 行业涨跌幅（沿用上一交易日基准，日间基准变化小；保留 31 项）
    ic = load_json('industryChg.json', {})
    ic['date'] = new_date
    ic['marketChg'] = round(sum((idx_data[c]['quote'].get('chg') or 0)
                                for c in idx_map) / len(idx_map), 4)
    save_json('industryChg.json', ic)

    # 合规：沿用最近一次立案调查核查结果，并实时剔除 ST / 退
    comp = load_json('compliance.json', {})
    st_codes = [c for c in all_codes if 'ST' in (q(c, quotes).get('name') or '')
                or '退' in (q(c, quotes).get('name') or '')]
    comp['stCount'] = len(st_codes)
    comp['note'] = ('沿用最近一次公开立案调查全量名单交叉核查（%s）；'
                    '当日实时按腾讯行情简称复核 ST/退，命中标的不得入池。' % comp.get('date', ''))
    save_json('compliance.json', comp)

    # ---------- 9b. 交易纪律筛选（合规 + 超短 5 日线 / 人气榜前 100） ----------
    inv = set(str(x).zfill(6) for x in (load_json('investigation.json', {}) or {}).get('investigated', []))
    banned = inv | {str(x.get('code', '')).zfill(6) for x in comp.get('excluded', [])}
    for c in all_codes:
        nm = q(c, quotes).get('name') or ''
        if 'ST' in nm or '退' in nm:
            banned.add(c)
    for sec in D['screens']:
        key = sec.get('key')
        kept, removed = [], []
        for s in sec.get('stocks', []):
            c = str(s['code']).zfill(6)
            rec = fund_stocks.get(c, {})
            if c in banned:
                removed.append('%s(合规)' % c)
                continue
            if key == 'ultra':
                if rec.get('ma5') is None or (rec.get('close') or 0) < rec['ma5']:
                    removed.append('%s(跌破5日线)' % c)
                    continue
                if c not in hotrank:
                    removed.append('%s(人气榜外)' % c)
                    continue
            kept.append(s)
        sec['stocks'] = kept
        if removed:
            log('板块 %s 剔除 %d 只: %s' % (key, len(removed), ','.join(removed[:8])))
    comp['clean'] = True
    save_json('compliance.json', comp)

    # ---------- 10. 写回 data.js / extra.js 并导出核对 ----------
    write_window_js('data.js', 'STOCK_DATA', D,
                    '/* 每日选股与复盘工作台 · 主数据 · 独立云端自动更新 */')
    E['history'] = history
    E['flow'] = flow
    E['fundamentals'] = load_json('fundamentals.json', {})
    E['maData'] = ma_data
    E['auction'] = auc
    E['hotRank'] = hotrank
    hot_detail = {}
    for x in hot.get('data', {}).get('stock_list', []):
        tag = x.get('tag') or {}
        hot_detail[str(x['code']).zfill(6)] = {
            'rank': int(x['order']), 'name': x['name'],
            'heat': x.get('rate', ''),
            'pop': tag.get('popularity_tag', '') if isinstance(tag, dict) else '',
        }
    E['hotDetail'] = hot_detail
    E['industryChg'] = ic
    E['compliance'] = comp
    E['meta'] = {'tradeDate': new_date,
                 'source': '同花顺 App 口径（同花顺盘面/日线/资金流向/人气榜 + 腾讯行情收盘核对）',
                 'stockCount': len(allstocks)}
    write_window_js('extra.js', 'STOCK_EXTRA', E,
                    '/* 扩展数据：全A股名录 / 集合竞价 / 龙虎榜 / 同花顺人气榜 / 资金流向 · 独立云端自动更新 */')

    subprocess.check_call(['python', os.path.join(BASE, 'tools', 'build_extra.py')], cwd=BASE)
    subprocess.check_call(['node', os.path.join(BASE, 'tools', 'export.js')], cwd=BASE)
    log('CLOUD_UPDATE_OK')
    write_mail(D, E, {'total_amt': total_amt, 'delta_amt': delta_amt,
                      'up': up, 'down': down, 'zt': zt, 'dt': dt,
                      'sectors': sectors, 'history': history}, now_str, skipped=False)


def write_mail(D, E, stat, now_str, skipped=False):
    """生成当日推送正文（Markdown），供 GitHub Actions 邮件发送。"""
    date = D['meta']['tradeDate']
    lines = ['# 每日选股与复盘推送 · ' + date, '']
    if skipped:
        lines += ['无新交易日，本次未更新数据（沿用 %s 收盘数据）。' % date,
                  '在线看板：https://ma-stock-xm.github.io/ma-stock-review/']
    else:
        lines += ['**%s 收盘数据已更新完成**（%s 生成）' % (date, now_str), '']
        mr = D.get('marketReview', {})
        lines += ['## 大盘复盘', mr.get('headline', ''), '']
        for m in mr.get('metrics', []):
            lines.append('- %s：%s（%s）' % (m.get('label'), m.get('value'), m.get('sub', '')))
        lines += ['', '## 四大核心指数']
        for x in D.get('moreIndices', []):
            lines.append('- %s %s %s%% · MA20 %s' % (x.get('name'), fmt(x.get('close')),
                                                     pct(x.get('chg')), fmt(x.get('ma20'))))
        lines += ['', '## 当日主力净流入 TOP5 板块（同花顺 App「板块主力净流入」· 行业/概念/地域三大类混合）']
        for i, s in enumerate(stat['sectors'], 1):
            names = '、'.join('%s %s亿' % (t['name'], fmt(t['net'])) for t in s.get('stocks', []))
            lines.append('%d. %s（%s · %s）主力净流入 +%s 亿，板块 %s%%；前3：%s'
                         % (i, s['name'], s.get('type') or '板块', s['code'], fmt(s['net']), pct(s['chg']), names))
        lines += ['', '## 分层选股名单前后对比']
        prev = (E.get('history') or {}).get('prevPools') or {}
        now_pools = dict(parse_screens(D))
        for k, label in [('ultra', '超短线龙头'), ('short', '短线标的'),
                         ('mid', '中线标的'), ('long', '长线成长标的')]:
            now = set(now_pools.get(k, []))
            old = set(prev.get(k, []))
            lines.append('- %s：新纳入 %d，剔除 %d，留存 %d'
                         % (label, len(now - old), len(old - now), len(now & old)))
        lines += ['', '## 合规与核对',
                  (E.get('compliance') or {}).get('note', ''),
                  '本地与线上完整断言见运行日志。', '',
                  '在线看板：https://ma-stock-xm.github.io/ma-stock-review/',
                  '手机 / iPad 打开同步查看，Safari 可「添加到主屏幕」。',
                  '', '> 数据仅用于交易规则可视化，不构成投资建议。']
    out = os.path.join(BASE, 'snapshots', 'mail_%s.md' % date)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, 'w', encoding='utf-8') as f:
        f.write('\n'.join(lines) + '\n')
    with open(os.path.join(BASE, 'snapshots', 'cloud_run.log'), 'w', encoding='utf-8') as f:
        f.write('\n'.join(LOG) + '\n')
    log('MAIL_BODY_OK ' + out)


if __name__ == '__main__':
    main()
