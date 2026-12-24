# -*- coding: utf-8 -*-
"""把各数据源 JSON 打包为前端可直接读取的 window.STOCK_EXTRA 全局变量。"""
import json, os

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D = os.path.join(BASE, 'data')

def load(name):
    with open(os.path.join(D, name), encoding='utf-8') as f:
        return json.load(f)

allstocks = load('allStocks.json')
auction = load('auction.json')
lhb = load('lhb.json')
hotrank = load('hotRank.json')
hot = load('thsHot.json')['data']['stock_list']
flow = load('flow.json') if os.path.exists(os.path.join(D, 'flow.json')) else {}
madata = load('maData.json') if os.path.exists(os.path.join(D, 'maData.json')) else {}
fundamentals = load('fundamentals.json') if os.path.exists(os.path.join(D, 'fundamentals.json')) else {}
industry_chg = load('industryChg.json') if os.path.exists(os.path.join(D, 'industryChg.json')) else {}
history = load('history.json') if os.path.exists(os.path.join(D, 'history.json')) else {}
compliance = load('compliance.json') if os.path.exists(os.path.join(D, 'compliance.json')) else {}

hot_detail = {}
for x in hot:
    tag = x.get('tag', {})
    pop = ''
    if isinstance(tag, dict):
        pop = tag.get('popularity_tag', '') or ''
    hot_detail[x['code']] = {
        'rank': int(x['order']), 'name': x['name'],
        'heat': x.get('rate', ''), 'pop': pop,
    }

extra = {
    'allStocks': allstocks,
    'auction': auction,
    'lhb': lhb,
    'hotRank': hotrank,
    'hotDetail': hot_detail,
    'flow': flow,
    'maData': madata,
    'fundamentals': fundamentals,
    'industryChg': industry_chg,
    'history': history,
    'compliance': compliance,
    'meta': {
        'tradeDate': flow.get('date') or '2026-12-22',
        'source': '同花顺 App 口径（同花顺盘面 / 官方日线 / 资金流向 / 人气榜 + 收盘行情核对）',
        'stockCount': len(allstocks),
    },
}

out = os.path.join(D, 'extra.js')
with open(out, 'w', encoding='utf-8') as f:
    f.write('/* 扩展数据：全A股名录 / 集合竞价 / 龙虎榜 / 同花顺人气榜 / 资金流向 · 每日自动更新 */\n')
    f.write('window.STOCK_EXTRA = ')
    json.dump(extra, f, ensure_ascii=False, separators=(',', ':'))
    f.write(';\n')

print('EXTRA_OK', os.path.getsize(out), 'bytes', len(allstocks), 'stocks')
