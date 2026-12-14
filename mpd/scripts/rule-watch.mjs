#!/usr/bin/env node
// MPD 提醒钩子，登记在 ~/.claude/settings.json。认四种会话：
//   总控（标题带【总控】，或之前已按总控记过状态）：下面三种提醒都给；
//   执行线程、自测线程（标题以「┆ ↳」开头，带「自测」的是自测；【已替换】的不管）：只给换班提醒，内容按各自的做法写；
//   MPD 建设会话（改 MPD 规则、控制台本身的会话：标题带 MPD 字样且没有需求单号，或工作目录在 mpd-skills、mpd-desk 里）：
//     只在收到消息前给换班提醒，线 20 万，内容是这件事做完时提议清空（2026-12-11 加；这类会话本周占总量 17%，从没被提醒过）。
// 标题会被需求工具插件改成「⏳ DEMO-234 mpd-control」这种（图标、进度、单号、项目），看不出角色：这时沿用这个会话上次认出的角色；
// 清空后 session_id 换新、还没有状态，就按宿主会话 id（清空前后不变）找上次的角色；两样都没有就不管，不猜（2026-12-13 加）。
// 1) UserPromptSubmit（每条消息前，包括别的会话发来的）：
//    - 规则更新（只总控）：比对 mpd-skills 本地 HEAD 和这个会话上次看到的提交，其间改过 mpd/SKILL.md、references/、templates/ 的提交列出来；
//      第一次见到的会话只记下当前提交、不列；
//    - 换班：读会话记录末尾最近一次调用的上下文大小，过了这个角色的线（总控 30 万、执行 25 万、自测 20 万）提醒一次，
//      之后每涨 5 万再提醒一次，降回去就重新计；
//      （2026-12-10 加上执行、自测线程。线按本周记录回放定的：执行线程接班要重读代码，接班后上下文就有十万出头，
//       15 万换班省下的和接班多花的差不多抵消；三个角色分开定线，比一律 15 万省得差不多，换班次数少一半；
//       2026-12-14 总控提到 30 万：核算 23 次总控换班，接班重读的花费多数没赚回来，见 SKILL.md 的 When to offer it）
//    - 压缩（只总控）：上下文比上次小了一大截、而压缩钩子没提醒过，就补一次压缩提醒。
// 2) SessionStart（matcher compact，压缩之后，只总控）：提醒重读 MPD 的两节规则。
// 没有要说的就什么都不输出。状态和日志在 ~/.claude/mpd-rule-watch/（MPD_RULE_WATCH_DIR 可改）；
// 日志只记会话 id 前 8 位、是不是总控、标题是不是需求工具改过的、是不是跨会话消息、上下文大小、提示了什么，不记消息内容。
// 用例：node --test mpd/scripts/rule-watch.test.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = process.env.MPD_RULE_WATCH_REPO || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const STATE = process.env.MPD_RULE_WATCH_DIR || path.join(os.homedir(), '.claude', 'mpd-rule-watch');
const WATCH = ['mpd/SKILL.md', 'mpd/references', 'mpd/templates'];
const MAX_LINES = 8;
// 各角色第一次提醒的线
const CTX_FIRST = { control: 300_000, exec: 250_000, selftest: 200_000, upkeep: 200_000 };
const CTX_STEP = 50_000;
const DROP = 0.6; // 上下文降到上次的 60% 以下，当作压缩过（或清过）
const MPD = '<mpd> = ~/.claude/skills/mpd';

const git = (args) => execFileSync('git', ['-C', REPO, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 2000 }).trim();
const wan = (n) => `${Math.round(n / 10_000)} 万`;

function log(entry) {
  try {
    fs.mkdirSync(STATE, { recursive: true });
    const file = path.join(STATE, 'hook.log');
    if (fs.existsSync(file) && fs.statSync(file).size > 200_000) fs.renameSync(file, `${file}.1`);
    fs.appendFileSync(file, JSON.stringify({ at: new Date().toISOString(), ...entry }) + '\n');
  } catch {}
}

// 会话记录末尾最近一次主线调用的上下文大小（输入 + 缓存读 + 缓存写）；只读文件末尾，找不到就返回 null
function lastContext(file) {
  if (!file) return null;
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const size = fs.fstatSync(fd).size;
    for (const want of [1 << 20, 4 << 20]) {
      const len = Math.min(size, want);
      const buf = Buffer.alloc(len);
      fs.readSync(fd, buf, 0, len, size - len);
      const lines = buf.toString('utf8').split('\n');
      if (len < size) lines.shift();
      for (let i = lines.length - 1; i >= 0; i--) {
        if (!lines[i].includes('"usage"')) continue;
        let r;
        try {
          r = JSON.parse(lines[i]);
        } catch {
          continue;
        }
        const u = r?.type === 'assistant' && !r.isSidechain && r.message?.usage;
        const n = u ? (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0) : 0;
        if (n > 0) return n;
      }
      if (len === size) break;
    }
  } catch {
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
  return null;
}

function ruleNote(seen, head) {
  let raw;
  try {
    raw = git(['log', '--no-merges', '--name-only', '--format=@@%h%x09%s', `${seen}..${head}`, '--', ...WATCH]);
  } catch {
    return { text: '', n: 0, reset: true }; // 记下的提交不在历史里（改写过历史）：从现在算起，不提示
  }
  const commits = [];
  for (const line of raw.split('\n')) {
    if (line.startsWith('@@')) {
      const [h, ...s] = line.slice(2).split('\t');
      commits.push({ h, s: s.join('\t'), files: [] });
    } else if (line.trim() && commits.length) commits[commits.length - 1].files.push(line.trim().replace(/^mpd\//, ''));
  }
  if (!commits.length) return { text: '', n: 0 };
  const shown = commits.slice(0, MAX_LINES).map((c) => `- ${c.h} ${c.s}（${[...new Set(c.files)].join('、')}）`);
  const more = commits.length > MAX_LINES ? [`- 另有 ${commits.length - MAX_LINES} 个更早的提交，见 <mpd>/CHANGELOG.md 顶部`] : [];
  const text = [
    `【MPD 规则更新】（钩子自动附上，不是用户写的）你上次看到之后，MPD 规则有 ${commits.length} 个提交（mpd-skills 本地，最新 ${head.slice(0, 7)}）：`,
    ...shown,
    ...more,
    `先重读上面这些文件里相关的节（${MPD}），对照 <mpd>/CHANGELOG.md 顶部的说明，按新规则核对一次自己的状态；有要改的照常提交台账，再接着处理这条消息。`,
  ].join('\n');
  return { text, n: commits.length };
}

// 需求工具插件改的标题：开头是它的阶段图标（后面可能有进度），并且带需求单号
const RENAMED_TITLE = /^(?:📋|⏳|🚧|⚡|✅|🧪)\uFE0F?(?:\s*\d{1,3}%)?\s.*[A-Z][A-Z0-9]*-\d+/iu;

// 会话是谁：control 总控 / exec 执行线程 / selftest 自测线程 / upkeep MPD 建设会话 / '' 不管。known 是上次记的（role、title）
function roleOf(title, known, cwd = '') {
  if (title.includes('【总控】')) return 'control';
  // 拿不到标题，或者是需求工具改的标题：按上次记的；老状态文件没记 role，都是总控；none 是后来改成了别的标题
  const last = known ? known.role || 'control' : '';
  if (!title) return last === 'none' ? '' : last;
  if (title.includes('【已替换】')) return '';
  if (title.startsWith('┆ ↳')) return title.includes('自测') ? 'selftest' : 'exec';
  if (RENAMED_TITLE.test(title)) return last === 'none' ? '' : last;
  // 带需求单号的不算 MPD 建设
  if (/[A-Z][A-Z0-9]*-\d+/.test(title)) return '';
  if (/\bmpd\b/i.test(title) || /\/(mpd-skills|mpd-desk)(\/|$)/.test(cwd)) return 'upkeep';
  return '';
}

const SIZE_HEAD = (who, role, ctx) => `【MPD 换班提醒】（钩子自动附上，不是用户写的）这个${who}的上下文已经到 ${wan(ctx)}（超过 ${wan(CTX_FIRST[role])}提醒一次，之后每涨 5 万再提醒）。`;
function sizeNote(role, ctx) {
  if (role === 'exec')
    return [
      SIZE_HEAD('执行线程', role, ctx),
      `换班由总控来办，你不要自己清，也不要为这事专门给总控发消息（少叫醒总控）。下一次你本来就要发给总控的消息（Handoff Report、代码合进 test 之后、两轮修复之间、卡住要问）末尾，单独加一行「上下文 ${wan(ctx)}，可以换班」，总控会按 <mpd>/references/execution-threads.md 的 Execution Thread Clear 来办（${MPD}）。只剩一点小活就不用提。`,
    ].join('\n');
  if (role === 'selftest')
    return [
      SIZE_HEAD('自测线程', role, ctx),
      `自测每轮本来就开新会话，上下文长了就该分轮：跑完手上这一条用例就停，把已跑的结果写进用例清单和结果文件，给总控发一条：跑到哪了、还剩哪些用例、建议开新一轮接着跑（<mpd>/references/self-test.md 的 Rounds and usage，${MPD}）。不要在这个会话里接着往下跑。`,
    ].join('\n');
  if (role === 'upkeep')
    return [
      SIZE_HEAD('MPD 建设会话', role, ctx),
      `这类会话没有台账可接班，靠清空来省（<mpd>/SKILL.md 的 \`Context Budget (省 token)\`，${MPD}）：先把这条消息要做的事做完；做完、而且没有子会话或后台任务在跑时，在结尾用 AskUserQuestion 弹「清空 / 先不清」两个按钮，用户点了「清空」再清；不要写成一行文案让用户回复。弹之前，以后还用得着、又不在仓库和提交记录里的结论写进记忆，没提交的改动说清在哪个仓库。事情没做完就不提，等做完的那一轮再提。`,
    ].join('\n');
  return [
    SIZE_HEAD('总控', role, ctx),
    `按 <mpd>/SKILL.md 的 \`Context Budget (省 token)\` → 换班（${MPD}；那一节不在你上下文里就先只读那一节）：只有这轮收尾后要等一小时以上（等测试、等同事或产品回复、等用户拍板、等下个工作日），而且没有子会话在干活、也没有后台等待，才提换班：先写好台账，再用 AskUserQuestion 弹「换班 / 先不换」两个按钮，可以连同到线的空闲执行线程一起；不要写成一行文案让用户回复。用户点「换班」就照那一节的步骤做，不再问第二遍。这一轮不是用户发起的，就改用 wrap_up 的按钮。还要接着干活就不提，也不用跟用户说；等条件都满足的那一轮再提。`,
  ].join('\n');
}

const COMPACT_NOTE = [
  '【MPD 压缩提醒】（钩子自动附上，不是用户写的）这个总控刚被压缩，之前读过的 MPD 规则不一定还在上下文里。',
  `接着干活前，先重读 <mpd>/SKILL.md 的 \`Claude Code Session Rules\` 和 \`Context Budget (省 token)\` 两节（${MPD}），再按台账的 brief、needsYou 核对状态。压缩不等于换班：上下文还会再涨，到了换班时机照样提议。`,
].join('\n');

// 换班：过了这个角色的线提醒一次，之后每涨 5 万再提醒；降到线以下重新计。该提醒就返回 true，顺手更新 st.ctxBand、st.lastCtx
function sizeCheck(st, ctx) {
  if (!ctx) return false;
  const first = CTX_FIRST[st.role] || CTX_FIRST.control;
  let hit = false;
  if (ctx < first) st.ctxBand = 0;
  else {
    const band = first + Math.floor((ctx - first) / CTX_STEP) * CTX_STEP;
    if (band > (st.ctxBand || 0)) {
      st.ctxBand = band;
      hit = true;
    }
  }
  st.lastCtx = ctx;
  return hit;
}

function readState(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) || {};
  } catch {
    return null;
  }
}

function writeState(file, st) {
  fs.mkdirSync(STATE, { recursive: true });
  fs.writeFileSync(file, JSON.stringify(st, null, 2));
}

function emit(event, parts) {
  const text = parts.filter(Boolean).join('\n\n');
  if (text) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: event, additionalContext: text } }));
}

function main(input) {
  const sid = String(input.session_id || '');
  const title = String(input.session_title || '');
  const event = String(input.hook_event_name || 'UserPromptSubmit');
  const cross = /<cross-session-message\b/.test(String(input.prompt || ''));
  if (!/^[\w-]+$/.test(sid)) return log({ sid: '', event, out: 'bad-id' });
  const file = path.join(STATE, `${sid}.json`);
  const prev = readState(file);
  const renamed = RENAMED_TITLE.test(title);
  // 同一个宿主会话（桌面端里的那个会话）清空后 session_id 会换，宿主 id 不变：另记一份角色，只在「没有状态、标题又是需求工具改的」时用
  const host = String(process.env.CLAUDE_CODE_HOST_SESSION_ID || '');
  const hostFile = /^[\w-]+$/.test(host) ? path.join(STATE, `host-${host}.json`) : '';
  const known = prev || (renamed && hostFile ? readState(hostFile) : null);
  const role = roleOf(title, known, String(input.cwd || ''));
  const control = role === 'control';
  const base = { sid: sid.slice(0, 8), event, titled: Boolean(title), ...(renamed && { renamed }), control, role, cross };
  // PostToolUse 每次工具调用都跑：没事就安静退出，不写日志，免得日志被刷满
  const tool = event === 'PostToolUse';
  if (!role) {
    // 以前认出过、现在标题明确是别的：记成 none，之后标题再被需求工具改掉也不会又当回原来的角色
    if (title && !renamed) {
      if (prev) writeState(file, { ...prev, role: 'none' });
      if (hostFile && fs.existsSync(hostFile)) writeState(hostFile, { role: 'none' });
    }
    return tool ? undefined : log({ ...base, out: 0 });
  }
  // MPD 建设会话的轮次由用户发起，提议清空也只在一件事做完时，所以只在收到消息前看
  if (role === 'upkeep' && tool) return;
  const now = new Date().toISOString();
  // 记下的标题不用需求工具改的那个盖掉
  const st = { ...(prev || {}), role, title: ((renamed && known?.title) || title || prev?.title || '').slice(0, 80) };
  if (title && hostFile) writeState(hostFile, { role, title: st.title });

  // 执行、自测线程只看上下文大小。它们常常一轮连着调用上百次工具、中途不收消息，
  // 所以除了收到消息时（UserPromptSubmit），每次工具调用后（PostToolUse）也看一次，提醒在这一轮里就能到
  if (!control) {
    if (event !== 'UserPromptSubmit' && !tool) return log({ ...base, out: 0 });
    const ctx = lastContext(input.transcript_path);
    const size = sizeCheck(st, ctx);
    if (!tool) st.lastPromptAt = now;
    writeState(file, st);
    emit(event, [size && sizeNote(role, ctx)]);
    if (tool && !size) return;
    return log({ ...base, ctx, out: 0, ...(size && { size: st.ctxBand }) });
  }
  // 总控只在收到消息时提醒（它的轮次短，规则更新也只该在消息前看）
  if (tool) return;

  if (event === 'SessionStart') {
    // 只登记了 matcher compact；没见过的会话不认（拿不到标题时无从判断是不是总控）
    if (!prev || String(input.source || 'compact') !== 'compact') return log({ ...base, out: 0 });
    writeState(file, { ...st, compactAt: now, ctxBand: 0, lastCtx: 0 });
    emit('SessionStart', [COMPACT_NOTE]);
    return log({ ...base, compact: 'hook' });
  }

  const head = git(['rev-parse', 'HEAD']);
  const ctx = lastContext(input.transcript_path);
  let rule = { text: '', n: 0 };
  if (!prev?.seen) st.seen = head;
  else if (prev.seen !== head) {
    rule = ruleNote(prev.seen, head);
    st.seen = head;
  }

  // 压缩：上下文掉了一大截，而压缩钩子在上一条消息之后没提醒过
  let compact = '';
  if (ctx && prev?.lastCtx && ctx < prev.lastCtx * DROP) {
    st.ctxBand = 0;
    if (!(prev.compactAt && prev.lastPromptAt && prev.compactAt > prev.lastPromptAt)) {
      compact = COMPACT_NOTE;
      st.compactAt = now;
    }
  }

  const size = sizeCheck(st, ctx) ? sizeNote('control', ctx) : '';
  st.lastPromptAt = now;
  writeState(file, st);
  emit('UserPromptSubmit', [rule.text, compact, size]);
  log({ ...base, ctx, out: rule.n, ...(rule.reset && { reset: true }), ...(!prev?.seen && { first: true }), ...(compact && { compact: 'drop' }), ...(size && { size: st.ctxBand }) });
}

let buf = '';
process.stdin.on('data', (c) => (buf += c));
process.stdin.on('end', () => {
  try {
    main(JSON.parse(buf || '{}'));
  } catch {}
  process.exit(0);
});
