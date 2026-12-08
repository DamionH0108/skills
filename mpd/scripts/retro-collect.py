"""MPD 自动复盘的收集脚本：从 Claude 会话记录里挑出「用户纠正 AI」的地方，交给复盘会话归类、写提议。
规则见 ../references/retro.md。只读会话记录和台账目录，不改任何文件（--mark-done 只写自己的状态文件）。

用法：
  python3 -I retro-collect.py --control <mpd-control 目录> --out <摘要 json> [--since <ISO 时间或日期>] [--state <状态文件>]
      --out 里可以写 {until}，换成这轮见到的最后一条消息的日期（UTC），例如 ~/.config/mpd-retro/runs/{until}/digest.json
  python3 -I retro-collect.py --state <状态文件> --mark-done <ISO 时间>     # 复盘写完报告后记下这轮收到哪

--since 不给时用状态文件里的 lastAt（上一轮收到的最后一条消息的时间）。都没有就报错退出：第一轮要手动给起点。
脚本不读本机时钟：时间窗口只由 --since 和会话记录里的时间戳决定，摘要里的 until 是这轮见到的最后一条消息的时间。

挑哪些（都只看用户本人说的话，不看总控之间互发的消息、系统注入的提示、自动模式的拦截）：
  reply      普通回复里带纠正、反问、「写进规则」一类的话
  interrupt  打断 AI 之后的第一句话
  queued     AI 干活时用户插进来的话
  reject     用户拒绝某次工具调用（带理由时记理由）
每条带上前面 AI 最后说的一段话，复盘时才知道纠正的是什么。
"""
import argparse
import collections
import datetime
import json
import os
import re
import sys

ap = argparse.ArgumentParser()
ap.add_argument('--control')
ap.add_argument('--out')
ap.add_argument('--since')
ap.add_argument('--state', default=os.path.expanduser('~/.config/mpd-retro/state.json'))
ap.add_argument('--mark-done')
ap.add_argument('--projects', default=os.path.expanduser('~/.claude/projects'))
ap.add_argument('--all', action='store_true', help='不只 MPD 相关的会话，所有会话都收')
A = ap.parse_args()


def load_state():
    try:
        return json.load(open(A.state, encoding='utf-8'))
    except FileNotFoundError:
        return {}


if A.mark_done:
    st = load_state()
    st['lastAt'] = A.mark_done
    st.setdefault('runs', []).append(A.mark_done)
    os.makedirs(os.path.dirname(A.state), exist_ok=True)
    json.dump(st, open(A.state, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
    print('已记下：下一轮从', A.mark_done, '之后收')
    sys.exit(0)

if not (A.control and A.out):
    ap.error('需要 --control 和 --out')
SINCE = A.since or load_state().get('lastAt')
if not SINCE:
    sys.exit('没有起点：第一轮要给 --since（例如 2026-12-01）')
if len(SINCE) == 10:
    SINCE += 'T00:00:00Z'
since_dt = datetime.datetime.fromisoformat(SINCE.replace('Z', '+00:00'))
if since_dt.tzinfo is None:
    since_dt = since_dt.replace(tzinfo=datetime.timezone.utc)
SINCE_ISO = since_dt.astimezone(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z')

KEYRX = re.compile(r'(?<![A-Za-z])([A-Z][A-Z0-9]{1,9}-\d{2,6})(?!\d)')
DEMANDS = set()
for name in os.listdir(A.control):
    if KEYRX.fullmatch(name) and os.path.isdir(os.path.join(A.control, name)):
        DEMANDS.add(name)

# 纠正、反问、要求写进规则的说法。只在短消息里算（长消息多半是新任务交代），判断交给复盘会话
CORR = re.compile(
    r'不是|不对|错了|搞错|弄错|搞反|反了|我意思|我的意思|我是说|我说的是|为什么|怎么又|怎么还|又没|还没|还是没|'
    r'不要|不用|不需要|不应该|别再|别把|别给|漏了|少了|你没|没按|没有按|说过|说了|跟你说|之前说|'
    r'重新|改回|撤回|回滚|而不是|并不|其实|看不懂|太长|太多|啰嗦|一句话|简单点|说人话|只给|只有一个|不够'
)
RULE = re.compile(r'(写进|计入|记进|加进|加到|改进).{0,6}(规则|mpd|MPD|技能|skill)|以后都|以后不要|下次|每次都')
ASK = re.compile(r'(吗|呢|么)[？?]?\s*$|[？?]\s*$')
# 反问只在带质疑意味时算：「不是客户端吗」「你自己不能下发吗」算，「这里吗」「接下来是?」不算
ASK_DOUBT = re.compile(r'你|为什么|怎么|难道|是不是|不是|不能|不用|不该|没|还|只|就这么')
# 控制台「回复总控」发来的答复是用户在定待办，不是纠正 AI
SKIP_PREFIX = ('<', '[Request interrupted', 'Caveat:', 'This session is being continued', '【来自控制台】')
SHORT = 300
BATCH = 60


def text_of(content):
    if isinstance(content, str):
        return content
    return '\n'.join(b.get('text', '') for b in (content or []) if isinstance(b, dict) and b.get('type') == 'text')


def human(txt):
    t = (txt or '').strip()
    return bool(t) and not t.startswith(SKIP_PREFIX)


def clip(s, n):
    s = re.sub(r'\s+', ' ', s or '').strip()
    return s if len(s) <= n else s[:n] + '…'


files = []
since_ts = since_dt.timestamp()
for d, _, fs in os.walk(A.projects):
    if '/subagents' in d:
        continue
    for f in fs:
        if f.endswith('.jsonl'):
            p = os.path.join(d, f)
            if os.path.getmtime(p) >= since_ts:
                files.append(p)

S = collections.defaultdict(lambda: dict(title='', cwd=collections.Counter(), br=collections.Counter(), first=None))
cands = []
seen = set()
until = SINCE_ISO
for p in files:
    last_ai = {}          # sessionId -> AI 最后说的一段话
    pending = {}          # sessionId -> 刚被打断 / 拒绝，下一句话要收
    for line in open(p, encoding='utf-8', errors='replace'):
        try:
            d = json.loads(line)
        except Exception:
            continue
        sid = d.get('sessionId')
        if not sid or d.get('isSidechain'):
            continue
        s = S[sid]
        t = d.get('type')
        if t == 'custom-title' and d.get('customTitle'):
            s['title'] = d['customTitle']
        if d.get('cwd'):
            s['cwd'][d['cwd']] += 1
        if d.get('gitBranch'):
            s['br'][d['gitBranch']] += 1
        at = d.get('timestamp') or ''
        m = d.get('message') or {}
        if t == 'assistant':
            x = text_of(m.get('content'))
            if x.strip():
                last_ai[sid] = x
            continue
        hits = []   # (kind, text)
        if t == 'attachment':
            a = d.get('attachment') or {}
            if a.get('type') == 'queued_command' and (a.get('origin') or {}).get('kind') == 'human':
                x = a.get('prompt') if isinstance(a.get('prompt'), str) else text_of(a.get('prompt'))
                if human(x):
                    hits.append(('queued', x))
                    at = a.get('timestamp') or at
        elif t == 'user' and not d.get('isMeta') and not d.get('isCompactSummary'):
            c = m.get('content')
            blocks = c if isinstance(c, list) else []
            for b in blocks:
                if isinstance(b, dict) and b.get('type') == 'tool_result' and b.get('is_error'):
                    x = text_of(b.get('content')) if not isinstance(b.get('content'), str) else b['content']
                    if x.startswith("The user doesn't want to proceed"):
                        why = re.search(r'the user said:\s*(.+)', x, re.S)
                        hits.append(('reject', why.group(1).strip() if why else ''))
                        pending[sid] = 'reject'
            x = text_of(c)
            if '[Request interrupted by user' in x:
                pending[sid] = 'interrupt'
            elif human(x):
                if s['first'] is None:
                    s['first'] = x        # 会话第一句是交代任务，不算纠正
                elif sid in pending:
                    hits.append((pending.pop(sid), x))
                else:
                    hits.append(('reply', x))
        if not hits or at <= SINCE_ISO:
            continue
        for kind, x in hits:
            short = len(x.strip()) <= SHORT
            marks = []
            if CORR.search(x) and short:
                marks.append('纠正')
            if RULE.search(x):
                marks.append('写进规则')
            if ASK.search(x.strip()) and ASK_DOUBT.search(x) and len(x.strip()) <= 80:
                marks.append('反问')
            if kind == 'reply' and not marks:
                continue
            uid = d.get('uuid') or (sid, at, x[:50])
            if (uid, kind) in seen:
                continue
            seen.add((uid, kind))
            until = max(until, at)
            cands.append(dict(sid=sid, at=at, kind=kind, marks=marks, user=clip(x, 500), before=clip(last_ai.get(sid, '')[-400:], 400)))


def keys_in(s):
    return KEYRX.findall(s or '')


def classify(sid):
    s = S[sid]
    title = s['title'] or ''
    cwd = s['cwd'].most_common(1)[0][0] if s['cwd'] else ''
    br = s['br'].most_common(1)[0][0] if s['br'] else ''
    key = None
    for src in (keys_in(title), keys_in(br), keys_in(cwd), keys_in(s['first'] or '')):
        hit = [k for k in src if k in DEMANDS]
        if hit:
            key = collections.Counter(hit).most_common(1)[0][0]
            break
    proj = os.path.basename(cwd.split('/.claude/worktrees/')[0].split('/.codex/worktrees/')[0]) if cwd else ''
    if '复盘' in title:
        return key, '复盘', proj, title
    if '总控' in title:
        role = '总控'
    elif re.search(r'自测|self-?test', title, re.I):
        role = '自测'
    elif re.search(r'读者|导读|复判|code.?tour', title, re.I):
        role = '导读/独立读者'
    elif re.search(r'门卡|上线台|bug-gate|release-desk', title + (s['first'] or '')[:200], re.I):
        role = '门卡/上线台'
    elif proj in ('mpd-skills', 'mpd-desk') or re.search(r'\bmpd\b', title, re.I):
        role = 'MPD 建设'
    elif proj == os.path.basename(os.path.normpath(A.control)):
        role = '总控目录里的其它会话'
    elif key:
        role = '执行'
    else:
        role = '其它'
    return key, role, proj, title


out = []
for c in sorted(cands, key=lambda c: c['at']):
    key, role, proj, title = classify(c['sid'])
    if role == '复盘' or (not A.all and role == '其它'):
        continue
    c.update(key=key, role=role, proj=proj, title=clip(title, 80))
    out.append(c)
for i, c in enumerate(out, 1):
    c['id'] = f'R{i:03d}'

OUT = os.path.abspath(os.path.expanduser(A.out.replace('{until}', until[:10])))
os.makedirs(os.path.dirname(OUT), exist_ok=True)
json.dump(dict(since=SINCE_ISO, until=until, demands=sorted(DEMANDS), items=out), open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

# 分批：同一个会话的放在一起（看得出前后文），每批不超过 BATCH 条，给归类的子代理读
bydoc = collections.OrderedDict()
for c in out:
    bydoc.setdefault(c['sid'], []).append(c)
batches, cur = [], []
for sid, cs in sorted(bydoc.items(), key=lambda kv: kv[1][0]['at']):
    for c in cs:
        if len(cur) >= BATCH:
            batches.append(cur)
            cur = []
        cur.append(c)
if cur:
    batches.append(cur)
bdir = os.path.splitext(OUT)[0] + '-batches'
os.makedirs(bdir, exist_ok=True)
for f in os.listdir(bdir):
    if f.endswith('.txt'):
        os.remove(os.path.join(bdir, f))
for n, b in enumerate(batches, 1):
    lines, last = [], None
    for c in b:
        if c['sid'] != last:
            lines.append(f"\n## 会话：{c['title'] or '(无标题)'}｜{c['role']}｜{c['key'] or '-'}｜{c['proj'] or '-'}｜{c['sid']}")
            last = c['sid']
        lines.append(f"{c['id']}｜{c['at'][:16].replace('T', ' ')}｜{c['kind']}｜{'+'.join(c['marks']) or '-'}")
        if c['before']:
            lines.append(f"  AI 前一段：{c['before']}")
        lines.append(f"  用户：{c['user'] or '(拒绝工具，没写理由)'}")
    open(os.path.join(bdir, f'batch-{n:02d}.txt'), 'w', encoding='utf-8').write('\n'.join(lines).lstrip() + '\n')
by = collections.Counter((c['role'], c['kind']) for c in out)
print(f'扫描 {len(files)} 个会话记录文件；{SINCE_ISO} 之后收到 {len(out)} 条（until {until}）')
for (role, kind), n in sorted(by.items(), key=lambda x: -x[1]):
    print(f'  {role} · {kind}: {n}')
print('涉及会话', len({c["sid"] for c in out}), '个；写进', OUT)
print(f'分成 {len(batches)} 批，在', bdir)
