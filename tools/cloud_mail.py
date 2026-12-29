# -*- coding: utf-8 -*-
"""把当日复盘摘要通过 SMTP 邮件推送（纯标准库，供 GitHub Actions 调用）。

所需环境变量（在 GitHub 仓库 Settings → Secrets and variables → Actions 中配置）：
  SMTP_HOST  例如 smtp.qq.com / smtp.163.com / smtp.gmail.com
  SMTP_PORT  例如 465（SSL）或 587（STARTTLS）
  SMTP_USER  发件邮箱地址
  SMTP_PASS  邮箱授权码（不是登录密码）
  MAIL_TO    收件邮箱地址（可与 SMTP_USER 相同，多个用英文逗号分隔）
  SITE_URL   可选，看板在线链接；默认读 data/data.js 的 meta.dataLinks.onlineUrl
"""
import os
import smtplib
import sys
from datetime import datetime, timezone, timedelta
from email.mime.text import MIMEText
from email.utils import formataddr

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CST = timezone(timedelta(hours=8))
# --alert：工作流任一前置步骤失败时发送告警邮件，避免自动更新静默失败无人察觉
ALERT = '--alert' in sys.argv


def main():
    host = os.environ.get('SMTP_HOST', '').strip()
    port = int(os.environ.get('SMTP_PORT', '465') or 465)
    user = os.environ.get('SMTP_USER', '').strip()
    pwd = os.environ.get('SMTP_PASS', '').strip()
    to = os.environ.get('MAIL_TO', '').strip()
    if not all([host, user, pwd, to]):
        print('MAIL_SKIPPED: 未配置 SMTP_HOST / SMTP_USER / SMTP_PASS / MAIL_TO')
        sys.exit(0)

    date = datetime.now(CST).strftime('%Y-%m-%d')
    body_file = os.path.join(BASE, 'snapshots', 'mail_%s.md' % date)
    if ALERT:
        repo = os.environ.get('GITHUB_REPOSITORY', '').strip()
        rid = os.environ.get('GITHUB_RUN_ID', '').strip()
        url = ('https://github.com/%s/actions/runs/%s' % (repo, rid)
               if repo and rid else '见 GitHub Actions 运行记录')
        body = ('每日选股复盘自动更新失败：本次运行未完成提交与摘要推送，线上看板保持上一次更新结果。\n\n'
                '时间：%s（北京时间）\n运行记录：%s\n\n'
                '请查看该次运行日志中的 [FAIL] 项或 cloud-run-log 产物定位原因。'
                % (datetime.now(CST).strftime('%Y-%m-%d %H:%M'), url))
    elif not os.path.exists(body_file):
        print('MAIL_SKIPPED: 未找到当日摘要 %s' % body_file)
        sys.exit(0)
    else:
        with open(body_file, encoding='utf-8') as f:
            body = f.read()
    site = os.environ.get('SITE_URL', '').strip()
    fallback = 'https://ma-stock-review.app.workbuddy.host/?sharecode=IFWNWQWBZQ'
    repo = os.environ.get('GITHUB_REPOSITORY', '').strip()
    if not site and repo and '/' in repo:
        owner, name = repo.split('/', 1)
        pages = 'https://%s.github.io/%s/' % (owner, name)
        # Pages 尚未开启时回退到已上线看板，避免邮件里给出 404 链接
        import urllib.request
        try:
            req = urllib.request.Request(pages, headers={'User-Agent': 'workbuddy'})
            with urllib.request.urlopen(req, timeout=5) as resp:
                site = pages if resp.status == 200 else fallback
        except Exception:
            site = fallback
    if not site:
        site = fallback
    old = '在线看板：https://ma-stock-review.app.workbuddy.host/?sharecode=IFWNWQWBZQ'
    if old in body:
        body = body.replace(old, '在线看板：' + site)
    elif '在线看板：' in body and 'https://' not in body.split('在线看板：')[-1][:40]:
        body = body.replace('在线看板：', '在线看板：' + site)
    subject = ('[告警] 每日选股复盘 · 自动更新失败 %s' % date) if ALERT else ('每日选股复盘 · %s 收盘数据已更新' % date)
    msg = MIMEText(body, 'plain', 'utf-8')
    msg['Subject'] = subject
    msg['From'] = formataddr(('每日选股复盘', user))
    msg['To'] = to
    recipients = [x.strip() for x in to.split(',') if x.strip()]

    if port == 465:
        srv = smtplib.SMTP_SSL(host, port, timeout=30)
    else:
        srv = smtplib.SMTP(host, port, timeout=30)
        srv.starttls()
    with srv:
        srv.login(user, pwd)
        srv.sendmail(user, recipients, msg.as_string())
    print('MAIL_OK', subject, '->', ','.join(recipients))


if __name__ == '__main__':
    main()
