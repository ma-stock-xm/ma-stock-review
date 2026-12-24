# -*- coding: utf-8 -*-
"""云端公开数据采集公共模块（纯 Python 标准库，不依赖 WorkBuddy / iFinD MCP）。

整套口径统一为「同花顺 App」口径：
- 同花顺官方盘面 q.10jqka.com.cn/api.php?t=indexflash：上涨/下跌家数、涨停/跌停家数（hexin-v 鉴权）
- 同花顺行情 K 线 d.10jqka.com.cn：不复权日线（MA5/20/60/250、四大指数 MA，与 App 均线图一致）
- 同花顺数据中心 data.10jqka.com.cn：881xxx 行业分类、行业成分股、个股资金流、人气榜
- 主力净流入：超大单+大单净额（同花顺 App「板块主力净流入」榜单口径），行业/概念/地域三大类混合取 TOP5
- 腾讯行情 qt.gtimg.cn：收盘价、前收、开盘、涨跌幅、换手率、总市值、成交量、量比、时间
所有数字均来自真实查询，查询失败抛出异常由上层保留旧值，绝不编造。
"""
import json
import os
import re
import subprocess
import sys
import time
import urllib.parse
import urllib.request

UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36'


def fetch(url, encoding='utf-8', referer=None, retries=3, timeout=18):
    """带重试的 HTTP GET，返回解码后的文本。"""
    last = None
    for i in range(retries):
        try:
            headers = {'User-Agent': UA, 'Accept': '*/*'}
            if referer:
                headers['Referer'] = referer
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                raw = resp.read()
            return raw.decode(encoding, 'ignore')
        except Exception as e:
            last = e
            if i < retries - 1:
                time.sleep(1.2 * (i + 1))
    raise RuntimeError('fetch failed: %s -> %s' % (url[:120], last))


def _num(v, default=None):
    try:
        if v is None or v == '' or v == '-':
            return default
        return float(v)
    except (TypeError, ValueError):
        return default


def tx_secid(code):
    """把 6 位代码转为腾讯行情 secid（sh/sz/bj）。北交所 92/4/8 必须优先判断。"""
    code = str(code).zfill(6)
    if code.startswith(('4', '8', '92')):
        return 'bj' + code
    if code.startswith(('5', '6', '9', '1')) and not code.startswith(('15', '16', '18')):
        return 'sh' + code
    return 'sz' + code


def em_secid(code):
    """把 6 位代码转为东方财富 secid（0=深/北, 1=沪）。"""
    code = str(code).zfill(6)
    if code.startswith(('6', '5', '9')) or code in ('000001',):
        return '1.' + code
    return '0.' + code


def tx_quotes_secids(secids, batch=25):
    """腾讯批量行情，入参为带市场前缀的 secid，返回 {secid: {...}}。"""
    out = {}
    secids = list(dict.fromkeys(secids))
    for i in range(0, len(secids), batch):
        part = secids[i:i + batch]
        text = fetch('https://qt.gtimg.cn/q=' + ','.join(part), encoding='gbk')
        for line in text.strip().split('\n'):
            m = re.match(r'v_([a-z]{2}\d{6})="([^"]*)"', line.strip())
            if not m:
                continue
            sid, body = m.group(1), m.group(2)
            p = body.split('~')
            if len(p) < 46:
                continue
            ts = p[30] if len(p) > 30 else ''
            out[sid] = {
                'secid': sid, 'name': p[1], 'code': p[2],
                'close': _num(p[3]),
                'prevClose': _num(p[4]),
                'open': _num(p[5]),
                'volHand': _num(p[36]) or _num(p[6]),          # 手
                'amountWan': _num(p[37]),                       # 万元
                'turn': _num(p[38]),                            # 换手率 %
                'circCap': _num(p[44]),                         # 流通市值 亿
                'cap': _num(p[45]),                             # 总市值 亿
                'volRatio': _num(p[49]) if len(p) > 49 else None,
                'chg': _num(p[32]),                             # 涨跌幅 %
                'high': _num(p[33]) if len(p) > 33 else None,
                'low': _num(p[34]) if len(p) > 34 else None,
                'time': ts,
                'tradeDate': (ts[:4] + '-' + ts[4:6] + '-' + ts[6:8]) if len(ts) >= 8 else None,
            }
    return out


def tx_quotes(codes, batch=25):
    """腾讯批量个股行情，返回 {6位代码: {...}}。"""
    codes = [str(c).zfill(6) for c in dict.fromkeys(codes)]
    raw = tx_quotes_secids([tx_secid(c) for c in codes], batch=batch)
    return {sid[2:]: v for sid, v in raw.items()}


def ths_kline(code, kind='hs', path='last.js'):
    """同花顺不复权日线，返回 [{date, open, high, low, close, vol, amount, turn}]。

    path 可取 last.js / last140.js / last1200.js / 2026.js；指数用 'zs_399001' 等符号。
    """
    sym = ('%s_%s' % (kind, code)) if not str(code).startswith(('hs_', 'zs_')) else code
    url = 'https://d.10jqka.com.cn/v6/line/%s/01/%s' % (sym, path)
    text = fetch(url, encoding='utf-8', referer='https://stockpage.10jqka.com.cn/')
    m = re.search(r'"data":"([^"]+)"', text)
    if not m:
        raise RuntimeError('no kline data: %s' % sym)
    rows = []
    for line in m.group(1).split(';'):
        p = line.split(',')
        if len(p) < 6:
            continue
        d = p[0]
        rows.append({
            'date': ('%s-%s-%s' % (d[:4], d[4:6], d[6:8])) if len(d) == 8 else d,
            'open': _num(p[1]), 'high': _num(p[2]), 'low': _num(p[3]),
            'close': _num(p[4]), 'vol': _num(p[5]),
            'amount': _num(p[6]) if len(p) > 6 else None,
            'turn': _num(p[7]) if len(p) > 7 else None,
        })
    return rows


def em_kline(code, lmt=300):
    """东方财富不复权日线（lmt 300 可覆盖 MA250），字段同 ths_kline。"""
    url = ('https://push2his.eastmoney.com/api/qt/stock/kline/get'
           '?secid=%s&fields1=f1,f2,f3&fields2=f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61'
           '&klt=101&fqt=0&end=20500101&lmt=%d' % (em_secid(code), lmt))
    data = json.loads(fetch(url, encoding='utf-8')).get('data') or {}
    rows = []
    for line in data.get('klines') or []:
        p = line.split(',')
        if len(p) < 6:
            continue
        rows.append({
            'date': p[0], 'open': _num(p[1]), 'close': _num(p[2]),
            'high': _num(p[3]), 'low': _num(p[4]), 'vol': _num(p[5]),
            'amount': _num(p[6]) if len(p) > 6 else None,
            'turn': _num(p[8]) if len(p) > 8 else None,
        })
    return rows


def sina_kline(code, lmt=300):
    """新浪 300 日不复权日线，字段与 ths_kline 一致。"""
    sym = code if str(code).startswith(('sh', 'sz', 'bj')) else tx_secid(code)
    url = ('https://money.finance.sina.com.cn/quotes_service/api/json_v2.php/'
           'CN_MarketData.getKLineData?symbol=%s&scale=240&ma=no&datalen=%d'
           % (sym, lmt))
    arr = json.loads(fetch(url, encoding='utf-8'))
    rows = []
    for x in arr:
        rows.append({
            'date': x.get('day'), 'open': _num(x.get('open')),
            'close': _num(x.get('close')), 'high': _num(x.get('high')),
            'low': _num(x.get('low')), 'vol': _num(x.get('volume')),
            'amount': None, 'turn': None,
        })
    return rows


def kline_for(code, prefer_em=False):
    """优先新浪 300 日（稳定不限流），失败回退同花顺 140 日 / 东财 300 日。"""
    try:
        rows = sina_kline(code)
        if len(rows) >= 30:
            return rows
    except Exception:
        pass
    try:
        return ths_kline(code)
    except Exception:
        return em_kline(code)


def _mean(vals):
    vals = [v for v in vals if v is not None]
    return round(sum(vals) / len(vals), 4) if vals else None


def indicators(rows, today_close=None, today_date=None, today_turn=None, float_shares=None):
    """用历史日线 + 当日收盘合成指标（含当日，与原 iFinD 口径一致）。
    float_shares 为流通股本（股），当日 K 线无换手率字段时按 vol/流通股本 计算。
    """
    rows = [r for r in rows if r.get('close') is not None]
    if today_close is not None:
        if rows and rows[-1]['date'] == today_date:
            rows = rows[:-1]
        rows = rows + [{'date': today_date, 'close': today_close,
                        'vol': None, 'turn': today_turn}]
    norm = []
    for r in rows:
        turn = r.get('turn')
        if turn is None and float_shares and r.get('vol'):
            turn = round(r['vol'] / float_shares * 100, 4)
        norm.append({'close': r.get('close'), 'vol': r.get('vol'), 'turn': turn})
    closes = [r['close'] for r in norm]
    vols = [r['vol'] for r in norm if r['vol'] is not None]
    turns = [r['turn'] for r in norm if r['turn'] is not None]
    res = {}
    for n in (5, 20, 60, 250):
        res['ma%d' % n] = _mean(closes[-n:]) if len(closes) >= n else None
    res['volMa10'] = _mean(vols[-10:]) if len(vols) >= 10 else None
    res['turnAvg5'] = _mean(turns[-5:]) if len(turns) >= 5 else None
    return res


def _parse_table(html):
    """解析同花顺资金流 HTML 表格，返回列表（单元格文本二维数组）。"""
    out = []
    for tr in re.findall(r'<tr[^>]*>(.*?)</tr>', html, re.S):
        cells = [re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', c)).strip()
                 for c in re.findall(r'<t[dh][^>]*>(.*?)</t[dh]>', tr, re.S)]
        if cells:
            out.append(cells)
    return out


def ths_sector_flow(pages=2):
    """同花顺行业资金流向排行（仅 881xxx 二级行业），按页面净额降序。"""
    out = []
    for page in range(1, pages + 1):
        url = 'https://data.10jqka.com.cn/funds/hyzjl/field/je/order/desc/page/%d/' % page
        html = fetch(url, encoding='gbk', referer='https://data.10jqka.com.cn/funds/hyzjl/')
        for tr in re.findall(r'<tr[^>]*>(.*?)</tr>', html, re.S):
            code_m = re.search(r'(881\d{3})', tr)
            cells = [re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', c)).strip()
                     for c in re.findall(r'<t[dh][^>]*>(.*?)</t[dh]>', tr, re.S)]
            if not code_m or len(cells) < 7:
                continue
            try:
                net = round(float(cells[6]), 2)
                chg = round(float(cells[3].replace('%', '')), 2)
            except ValueError:
                continue
            out.append({'code': code_m.group(1), 'name': cells[1],
                        'chg': chg, 'net': net,
                        'inflow': _num(cells[4]), 'outflow': _num(cells[5])})
    out.sort(key=lambda x: x['net'], reverse=True)
    return out


def _parse_money(s):
    """把同花顺资金额 '8.67亿' / '-8260.93万' 转为亿元。"""
    s = (s or '').replace(',', '').strip()
    if not s or s == '--':
        return None
    m = re.match(r'^(-?[\d.]+)(亿|万|元)?$', s)
    if not m:
        return None
    v = float(m.group(1))
    unit = m.group(2) or '元'
    return round(v if unit == '亿' else (v / 10000.0 if unit == '万' else v / 1e8), 4)


def ths_stock_flow(pages=4):
    """同花顺个股资金流向排行（按净额降序），返回 [(code,name,price,chg,net)]。"""
    out = []
    for page in range(1, pages + 1):
        url = 'https://data.10jqka.com.cn/funds/ggzjl/field/zjjlr/order/desc/page/%d/' % page
        html = fetch(url, encoding='gbk', referer='https://data.10jqka.com.cn/funds/ggzjl/')
        for cells in _parse_table(html):
            if len(cells) < 9 or not re.match(r'^\d{6}$', cells[1]):
                continue
            net = _parse_money(cells[8])
            if net is None:
                continue
            out.append({
                'code': cells[1], 'name': cells[2],
                'price': _num(cells[3]), 'chg': _num(cells[4].replace('%', '')),
                'net': net,
            })
    out.sort(key=lambda x: x['net'], reverse=True)
    return out


def ths_sector_members(code881, max_pages=15):
    """同花顺 881xxx 行业完整成分股代码集合（必须分页抓全，否则漏掉涨幅靠后的龙头股）。"""
    codes = set()
    for page in range(1, max_pages + 1):
        url = ('https://q.10jqka.com.cn/thshy/detail/code/%s/'
               'field/199112/order/desc/page/%d/' % (code881, page))
        rows = _parse_table(fetch(url, encoding='gbk',
                                  referer='https://q.10jqka.com.cn/thshy/detail/code/%s/' % code881,
                                  retries=4))
        page_codes = []
        for cells in rows:
            if len(cells) >= 3 and re.match(r'^\d{6}$', cells[1]):
                page_codes.append(cells[1])
        if not page_codes:
            break
        codes.update(page_codes)
        if len(page_codes) < 20:
            break
    return codes


def ths_sw_industry(code):
    """同花顺 F10「所属申万行业」二级名（用于成分股前100之外的兜底归属核验）。"""
    t = fetch('https://basic.10jqka.com.cn/%s/index.html' % str(code).zfill(6),
              encoding='gbk', retries=2)
    m = re.search(r'所属申万行业：\s*([^<\s]+)', t)
    return (m.group(1) if m else '').replace('Ⅱ', '').replace('Ⅲ', '')


def ths_market_summary():
    """同花顺首页 AI 摘要：全市场成交额（沪深京）、较上日增减、上涨家数。"""
    try:
        t = fetch('https://www.10jqka.com.cn/', encoding='utf-8', retries=2)
    except Exception:
        return {}
    m_amt = re.search(r'全市场成交额\s*([\d.]+)\s*亿元', t)
    m_delta = re.search(r'较上日(缩量|放量)\s*([\d.]+)\s*亿元', t)
    m_up = re.search(r'全市场超\s*(\d+)\s*只个股上涨', t)
    res = {}
    if m_amt:
        res['amount'] = float(m_amt.group(1))
    if m_delta:
        res['delta'] = float(m_delta.group(2)) * (-1 if m_delta.group(1) == '缩量' else 1)
    if m_up:
        res['upOver'] = int(m_up.group(1))
    return res


def prev_trading_day(today_date):
    """用新浪上证指数日线取 today_date 的前一交易日。"""
    rows = sina_kline('sh000001', 20)
    days = [r['date'] for r in rows if r.get('date') and r['date'] < today_date]
    return days[-1] if days else None


def ths_prev_shsz_amount(prev_date):
    """同花顺指数日线取前一交易日沪深两市成交额（元 -> 亿元）。"""
    total = 0.0
    got = 0
    for sym in ('zs_1A0001', 'zs_399001'):
        t = fetch('https://d.10jqka.com.cn/v6/line/%s/01/last.js' % sym,
                  encoding='utf-8', referer='https://stockpage.10jqka.com.cn/', retries=2)
        m = re.search(r'"data":"([^"]+)"', t)
        if not m:
            continue
        for line in m.group(1).split(';'):
            p = line.split(',')
            if len(p) >= 7 and p[0].replace('-', '') == prev_date.replace('-', ''):
                total += float(p[6]) / 1e8
                got += 1
                break
    return round(total, 2) if got == 2 else None


def ths_hot_rank():
    """同花顺官方人气榜原始返回。"""
    url = ('https://dq.10jqka.com.cn/fuyao/hot_list_data/out/hot_list/v1/stock'
           '?stock_type=a&type=day&list_type=normal')
    return json.loads(fetch(url, encoding='utf-8'))


# ---------------------------------------------------------------------------
# 同花顺 App 口径：盘面统计 / 指数均线 / 主力净流入
# ---------------------------------------------------------------------------

_V_COOKIE = None


def ths_v_cookie():
    """用同花顺官方 chameleon 算法生成 hexin-v（依赖同目录 ths.js 与 node）。

    同一次更新进程内只生成一次并复用，避免逐只查询时反复启动 node。
    """
    global _V_COOKIE
    if _V_COOKIE is not None:
        return _V_COOKIE
    js = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'ths.js')
    if not os.path.exists(js):
        _V_COOKIE = ''
        return ''
    try:
        _V_COOKIE = subprocess.check_output(
            ['node', '-e',
             "eval(require('fs').readFileSync(process.argv[1],'utf8'));process.stdout.write(v())",
             js], stderr=subprocess.DEVNULL, timeout=25).decode('utf-8', 'ignore').strip()
    except Exception:
        _V_COOKIE = ''
    return _V_COOKIE


def ths_flash(retries=3):
    """同花顺官方盘面统计（与同花顺 App「涨跌分布/涨跌停」同源）。

    返回 up / down / zt / dt（家数）、zdfb（涨跌分布 10 档）、jrbx（今日表现）、dppj（大盘评级）。
    """
    v = ths_v_cookie()
    headers = {'User-Agent': UA, 'Accept': '*/*', 'Referer': 'https://q.10jqka.com.cn/'}
    if v:
        headers['Cookie'] = 'v=' + v
        headers['hexin-v'] = v
    url = 'https://q.10jqka.com.cn/api.php?t=indexflash'
    last = None
    for i in range(retries):
        try:
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=18) as r:
                d = json.loads(r.read().decode('utf-8', 'ignore'))
            break
        except Exception as e:
            last = e
            time.sleep(1.0 * (i + 1))
    else:
        raise RuntimeError('ths_flash failed: %s' % last)
    zdt = d.get('zdt_data') or {}
    lastz = zdt.get('last_zdt') or {}
    zdfb = d.get('zdfb_data') or {}
    ztzs = zdt.get('ztzs') or []
    dtzs = zdt.get('dtzs') or []
    return {
        'up': int(zdfb.get('znum') or 0),
        'down': int(zdfb.get('dnum') or 0),
        'flat': None,                       # 同花顺 App 盘面不提供平盘家数
        'zt': int(lastz.get('ztzs') if lastz.get('ztzs') is not None else (ztzs[-1] if ztzs else 0)),
        'dt': int(lastz.get('dtzs') if lastz.get('dtzs') is not None else (dtzs[-1] if dtzs else 0)),
        'zdfb': zdfb.get('zdfb'),
        'jrbx': (d.get('jrbx_data') or {}).get('last_zdf'),
        'dppj': d.get('dppj_data'),
        'source': '同花顺 App 盘面口径（q.10jqka.com.cn/api.php?t=indexflash）',
    }


def ths_index_indicators(sym, today_close=None, today_date=None):
    """四大核心指数 MA5/20/60，用同花顺官方指数日线计算（与同花顺 App 均线图一致）。"""
    rows = ths_kline(sym, path='last140.js')
    return indicators(rows, today_close, today_date)


def ths_stock_cashflow(code, retries=2):
    """同花顺官方单只个股资金流（与同花顺 App「资金流向」同源）。

    返回 {'date','net'(亿元，净额=流入资金−流出资金),'in','out','chg'}；
    接口 pop.10jqka.com.cn/getcashflow.php 为同花顺个股行情页实际调用的数据源。
    """
    v = ths_v_cookie()
    url = 'https://pop.10jqka.com.cn/getcashflow.php?jsonp=showStockData&code=%s' % str(code).zfill(6)
    headers = {'User-Agent': UA, 'Referer': 'https://stockpage.10jqka.com.cn/'}
    if v:
        headers['Cookie'] = 'v=' + v
        headers['hexin-v'] = v
    last = None
    for i in range(retries):
        try:
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=12) as r:
                t = r.read().decode('utf-8', 'ignore')
            m = re.search(r'showStockData\((.*)\)\s*;?\s*$', t.strip(), re.S)
            if not m:
                raise RuntimeError('bad cashflow payload')
            d = json.loads(m.group(1))
            if isinstance(d, dict) and d.get('list'):
                x = d['list'][0]
                return {'date': d.get('date'), 'net': round(_num(x.get('je')) / 1e8, 4)
                        if _num(x.get('je')) is not None else _num(x.get('pure')),
                        'in': _num(x.get('inrmb')), 'out': _num(x.get('outrmb')),
                        'chg': _num(x.get('zdf'))}
            return {}
        except Exception as e:
            last = e
            time.sleep(0.6 * (i + 1))
    raise RuntimeError('ths_stock_cashflow failed %s: %s' % (code, last))


def ths_app_main_flow(codes):
    """同花顺 App 资金流口径的个股净额映射（亿元）：{6位代码: 净额}。

    优先同花顺 App 私有 specific_data（需 THS_SESS_TK 环境变量，未配置则跳过）；
    主用同花顺官方 getcashflow.php 逐只查询，与行业资金流榜「净额」完全同一口径体系。
    """
    sess = os.environ.get('THS_SESS_TK', '').strip()
    if sess:
        try:
            d = _ths_specific_data_main(sess)
            if isinstance(d, dict) and d.get('data'):
                return d
        except Exception:
            pass
    out = {}
    for c in dict.fromkeys(str(x).zfill(6) for x in codes):
        try:
            r = ths_stock_cashflow(c)
            if r.get('net') is not None:
                out[c] = r['net']
        except Exception:
            continue
    return out


def ths_stock_flow_all(desc_pages=12, asc_pages=8):
    """同花顺个股资金流向榜（双向抓取），返回 {6位代码: 净额(亿元)}。"""
    out = {}
    for order, pages in (('desc', desc_pages), ('asc', asc_pages)):
        for p in range(1, pages + 1):
            url = ('https://data.10jqka.com.cn/funds/ggzjl/field/zjjlr/order/%s/page/%d/'
                   % (order, p))
            try:
                html = fetch(url, encoding='gbk',
                             referer='https://data.10jqka.com.cn/funds/ggzjl/', retries=2)
            except Exception:
                continue
            for cells in _parse_table(html):
                if len(cells) > 8 and re.match(r'^\d{6}$', cells[1]):
                    net = _parse_money(cells[8])
                    if net is not None:
                        out[cells[1]] = net
            time.sleep(0.15)
    return out


def _ths_specific_data_main(sess):
    """同花顺 App 官方榜单：按二级行业聚合主力净流入（需 sess_tk）。"""
    url = 'https://dataq.10jqka.com.cn/fetch-data-server/fetch/v1/specific_data'
    payload = {
        'code_selectors': {'intersection': [{'type': 'tag', 'values': ['industry_l2']}]},
        'indexes': [{'index_id': 'security_name'},
                    {'index_id': 'inr-main_capital_net_inflow-sum', 'time_type': 'DAY_1',
                     'timestamp': '0', 'attribute': {'win_size': 1}},
                    {'index_id': 'price_change_ratio_pct'}],
        'page_info': {'page_begin': 0, 'page_size': 100, 'code_begin': 0},
        'sort': [{'idx': 1, 'type': 'DESC'}],
    }
    v = ths_v_cookie()
    headers = {'Content-Type': 'application/json; charset=utf-8', 'Platform': 'mobileweb',
               'Source-id': 'mainForce', 'User-Agent': 'okhttp/4.9.0',
               'Cookie': 'sess_tk=' + sess + (';v=' + v if v else ''),
               'Origin': 'https://eq.10jqka.com.cn', 'Referer': 'https://eq.10jqka.com.cn/'}
    if v:
        headers['hexin-v'] = v
    req = urllib.request.Request(url, data=json.dumps(payload).encode(), headers=headers)
    with urllib.request.urlopen(req, timeout=18) as r:
        return json.loads(r.read().decode('utf-8', 'ignore'))


def ths_sector_main_flow(sector_codes, main_flow):
    """按同花顺 881xxx 行业成分股聚合「主力净流入」，返回 {板块代码: 亿元}。

    sector_codes 为 881xxx 列表；main_flow 为个股主力净流入映射（亿元）。
    仅当覆盖到成分股 60% 以上才返回该板块，避免成分股抓取不全导致数值失真。
    """
    out = {}
    for code in sector_codes:
        try:
            members = ths_sector_members(code)
        except Exception:
            continue
        if not members:
            continue
        hit = sum(1 for c in members if c in main_flow)
        if hit < max(1, int(len(members) * 0.6)):
            continue
        out[code] = round(sum(main_flow.get(c, 0) for c in members), 2)
    return out


# ---------------------------------------------------------------------------
# 东方财富「主力净流入」口径（超大单＋大单净额，f62）——与同花顺 App
# 「板块主力净流入」榜同一算法体系。用于 ETF 看板独立数据源与板块榜同源校验。
# ---------------------------------------------------------------------------
def _em_clist(fs, pz=100, pn=1):
    url = ('https://push2.eastmoney.com/api/qt/clist/get?pn=%d&pz=%d&po=1&np=1'
           '&fltt=2&invt=2&fid=f62&fs=%s&fields=f12,f14,f3,f62' % (pn, pz, fs))
    txt = fetch(url, encoding='utf-8', referer='https://data.eastmoney.com/', retries=2)
    d = json.loads(txt).get('data') or {}
    return d.get('diff') or []


def em_sector_main_flow(pz=500):
    """东财行业板块主力净额榜，按主力净流入降序返回 [{code:'BKxxxx',name,chg,net(亿)}]。"""
    out = []
    for x in _em_clist('m:90+t:2', pz=pz):
        if x.get('f62') is None:
            continue
        out.append({'code': x.get('f12'), 'name': x.get('f14'),
                    'chg': _num(x.get('f3')),
                    'net': round(float(x['f62']) / 1e8, 4)})
    out.sort(key=lambda x: x['net'], reverse=True)
    return out


# 东财板块分类与同花顺 App「板块主力净流入」的三大分类一一对应：
# t:2 行业板块 / t:3 概念板块 / t:1 地域板块。
EM_SECTOR_TYPES = (('行业', 'm:90+t:2'), ('概念', 'm:90+t:3'), ('地域', 'm:90+t:1'))


def em_sector_main_flow_all(pz=100):
    """东财行业/概念/地域三大类板块主力净额榜，混合后按净额降序返回
    [{code:'BKxxxx',name,type:'行业|概念|地域',chg,net(亿)}]。

    单个分类失败时跳过该类（不阻断其余两类），全部失败则抛异常。
    """
    out, ok = [], 0
    for type_name, fs in EM_SECTOR_TYPES:
        try:
            rows = _em_clist(fs, pz=pz)
        except Exception as e:
            print('WARN 东财%s板块采集失败: %s' % (type_name, str(e)[:100]), file=sys.stderr)
            continue
        ok += 1
        for x in rows:
            if x.get('f62') is None:
                continue
            out.append({'code': x.get('f12'), 'name': x.get('f14'),
                        'type': type_name, 'chg': _num(x.get('f3')),
                        'net': round(float(x['f62']) / 1e8, 4)})
    if not ok:
        raise RuntimeError('东财三大类板块全部采集失败')
    out.sort(key=lambda x: x['net'], reverse=True)
    return out


def em_sector_members(bk, topn=3):
    """东财板块成分股主力净额前 topn，返回 [{code,name,chg,net(亿)}]。"""
    out = []
    for x in _em_clist('b:' + str(bk), pz=topn):
        if x.get('f62') is None:
            continue
        out.append({'code': str(x.get('f12')).zfill(6), 'name': x.get('f14'),
                    'chg': _num(x.get('f3')),
                    'net': round(float(x['f62']) / 1e8, 4)})
    out.sort(key=lambda x: x['net'], reverse=True)
    return out[:topn]


def em_etf_main_flow(pz=1500):
    """东财 ETF 主力净额映射 {6位ETF代码: 亿元}（超大单＋大单净额）。"""
    out = {}
    for x in _em_clist('b:MK0021', pz=pz):
        if x.get('f62') is None:
            continue
        out[str(x.get('f12')).zfill(6)] = round(float(x['f62']) / 1e8, 4)
    return out
