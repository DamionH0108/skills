#!/usr/bin/env python3
"""漏测清单：别人找到、我们自测没拦住的问题，留给以后的自测看。

用法（只读，不改任何文件，不读系统时间）：
  python3 -I selftest-lessons.py --control <台账仓库目录> list
  python3 -I selftest-lessons.py --control <台账仓库目录> check [需求号 ...]
  python3 -I selftest-lessons.py --control <台账仓库目录> stats

list   写自测用例前读：每条什么时候适用、怎么测、漏过几次。
check  台账里哪些测试问题修好了还没补用例，哪些记录对不上。
stats  每条进清单以后又漏了几次，漏测的原因各有多少。

清单是 <台账仓库>/selftest-lessons/<编号>.md：头部写 name / when / check / since，
下面每行一次漏测：- <日期> <需求号>/<测试问题编号> <原因>：<一句话>
规则见 references/test-issues.md 第 11 条。
"""
import argparse
import glob
import json
import os
import re
import sys
from collections import Counter

START = '2026-12-14'  # 这天起收到的测试问题才要求写 missed
WHY = ('没写用例', '用例太窄', '跑法不对', '没跑', '修复带出', '不算漏测')
FIXED = ('待你审', '已进 test', '已构建', '已通知测试', '测试通过')
# 我们自己的检查找到的，不算漏给别人
OURS = re.compile(r'^\s*(自测|执行线程|独立读者|总控|需求主线|合并前|预审|交叉审查|服务端契约)')
DAY = re.compile(r'\d{4}-\d{2}-\d{2}')
SEEN = re.compile(r'^- (\d{4}-\d{2}-\d{2}) (\S+?)/(\S+) ([^：]+)：(.+)$')


def load_lessons(root):
    """返回 (清单, 写坏的文件说明)。"""
    lessons, bad = {}, []
    for path in sorted(glob.glob(os.path.join(root, 'selftest-lessons', '*.md'))):
        key = os.path.basename(path)[:-3]
        with open(path, encoding='utf-8') as fh:
            m = re.match(r'---\n(.*?)\n---\n(.*)', fh.read(), re.S)
        if not m:
            bad.append(f'{key}：没有头部')
            continue
        head = dict(re.findall(r'^(\w+):[ \t]*(.*)$', m[1], re.M))
        lack = [k for k in ('name', 'when', 'check', 'since') if not head.get(k)]
        if lack:
            bad.append(f'{key}：头部缺 {"、".join(lack)}')
        seen = []
        for line in filter(str.strip, m[2].split('\n')):
            hit = SEEN.match(line)
            if hit:
                seen.append(dict(zip(('date', 'jira', 'id', 'why', 'how'), hit.groups())))
            else:
                bad.append(f'{key}：这行格式不对「{line[:40]}」')
        lessons[key] = {**head, 'seen': seen}
    return lessons, bad


def load_issues(root, only=(), unread=None):
    """逐条给出 (需求号, 需求目录, 测试问题)；读不了的台账记进 unread。"""
    for path in sorted(glob.glob(os.path.join(root, '*', '*-control.json'))):
        jira = os.path.basename(os.path.dirname(path))
        if only and jira not in only:
            continue
        try:
            with open(path, encoding='utf-8') as fh:
                issues = json.load(fh).get('testIssues')
        except (OSError, ValueError, AttributeError) as err:
            print(f'{jira}：台账读不了（{err}）', file=sys.stderr)
            if unread is not None:
                unread.append(jira)
            continue
        for issue in issues if isinstance(issues, list) else []:
            if isinstance(issue, dict) and issue.get('id'):
                yield jira, os.path.dirname(path), issue


def received(issue):
    for field in ('receivedAt', 'date', 'progressAt'):
        hit = DAY.search(str(issue.get(field) or ''))
        if hit:
            return hit[0]
    return ''


def case_text(folder):
    text = []
    for path in glob.glob(os.path.join(folder, 'selftest', '**', '*'), recursive=True):
        if os.path.isfile(path) and os.path.getsize(path) < 2_000_000:
            with open(path, encoding='utf-8', errors='ignore') as fh:
                text.append(fh.read())
    return '\n'.join(text)


def has_case(text, case):
    return re.search(rf'(?<![A-Za-z0-9_-]){re.escape(case)}(?![A-Za-z0-9_-])', text) is not None


def due(issue):
    """这条要不要写 missed：前端的、别人找到的、已经修好的。"""
    return (
        received(issue) >= START
        and '前端' in (issue.get('owner') or '前端')
        and issue.get('progress') in FIXED
        and not OURS.match(str(issue.get('source') or issue.get('from') or ''))
    )


def cmd_list(lessons, bad):
    for key, one in sorted(lessons.items(), key=lambda kv: (-len(kv[1]['seen']), kv[0])):
        print(f"{key}｜{one.get('name', '')}（漏过 {len(one['seen'])} 次）")
        print(f"  适用：{one.get('when', '')}")
        print(f"  怎么测：{one.get('check', '')}")
    print(f'共 {len(lessons)} 条。适用的各写一条用例，来源写「漏测清单 <编号>」；不适用的列一行「不适用：<编号>」。')
    for line in bad:
        print(f'写坏了：{line}', file=sys.stderr)


def problems(jira, folder, issue, lessons):
    missed = issue.get('missed')
    if missed is None:
        return ['没写 missed'] if due(issue) else []
    if not isinstance(missed, dict) or missed.get('why') not in WHY:
        return [f'why 要用这几个之一：{" / ".join(WHY)}']
    out = [] if missed.get('how') else ['没写 how']
    if missed['why'] == '不算漏测':
        return out
    cases = [c for c in re.split(r'[、,，\s]+', str(missed.get('case') or '')) if c]
    if not cases:
        out.append('没写补的用例 case')
    text = case_text(folder) if cases else ''
    out += [f'用例清单里没有 {c}' for c in cases if not has_case(text, c)]
    key = missed.get('lesson')
    if key and key not in lessons:
        out.append(f'漏测清单里没有 {key}')
    elif key and not any(s['jira'] == jira and s['id'] == issue['id'] for s in lessons[key]['seen']):
        out.append(f'{key} 里没记这一次')
    return out


def cmd_check(root, lessons, bad, only):
    count, unread = 0, []
    for jira, folder, issue in load_issues(root, only, unread):
        for text in problems(jira, folder, issue, lessons):
            print(f"{jira}/{issue['id']}：{text}")
            count += 1
    for line in bad:
        print(f'漏测清单 {line}')
    total = count + len(bad) + len(unread)
    print('RESULT 正常' if not total else f'RESULT 有 {total} 处要补')


def cmd_stats(root, lessons):
    again = {k: [s for s in one['seen'] if s['date'] > one.get('since', '')] for k, one in lessons.items()}
    print(f"清单 {len(lessons)} 条，共漏过 {sum(len(o['seen']) for o in lessons.values())} 次；"
          f"进清单以后又漏的 {sum(map(len, again.values()))} 次")
    for key, hits in sorted(again.items(), key=lambda kv: -len(kv[1])):
        if hits:
            print(f"  又漏 {len(hits)} 次｜{key}｜{lessons[key].get('name', '')}："
                  + '、'.join(f"{s['date']} {s['jira']}/{s['id']}" for s in hits))
    why = Counter(i['missed'].get('why') for _, _, i in load_issues(root) if isinstance(i.get('missed'), dict))
    print('台账里记的原因：' + ('、'.join(f'{k} {n}' for k, n in why.most_common()) or '还没有'))


def main():
    ap = argparse.ArgumentParser(description='漏测清单')
    ap.add_argument('--control', required=True, help='台账仓库目录')
    ap.add_argument('command', choices=('list', 'check', 'stats'))
    ap.add_argument('jira', nargs='*', help='check 只看这些需求')
    args = ap.parse_args()
    root = os.path.expanduser(args.control)
    if not os.path.isdir(root):
        sys.exit(f'目录不存在：{root}')
    lessons, bad = load_lessons(root)
    if args.command == 'list':
        cmd_list(lessons, bad)
    elif args.command == 'check':
        cmd_check(root, lessons, bad, args.jira)
    else:
        cmd_stats(root, lessons)


if __name__ == '__main__':
    main()
