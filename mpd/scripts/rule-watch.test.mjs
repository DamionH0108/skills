// rule-watch.mjs 的用例：node --test mpd/scripts/rule-watch.test.mjs
// 每条用例用自己的临时状态目录和临时 git 仓库，不碰 ~/.claude/mpd-rule-watch/。
// RULE_WATCH_SCRIPT 可指到旧版脚本，用来确认用例在修之前会失败。
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const SCRIPT = process.env.RULE_WATCH_SCRIPT || path.join(path.dirname(fileURLToPath(import.meta.url)), 'rule-watch.mjs');
const CONTROL = 'P2【DEMO-234】【总控】示例需求';
const RENAMED = '⏳ DEMO-234 mpd-control';
const RULE = '【MPD 规则更新】';
const SIZE = '【MPD 换班提醒】';
const COMPACT = '【MPD 压缩提醒】';

let dir, repo, state;
const git = (...a) => execFileSync('git', ['-C', repo, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
function changeRule(text) {
  fs.writeFileSync(path.join(repo, 'mpd', 'SKILL.md'), text);
  git('add', '.');
  git('commit', '-qm', text);
}
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rule-watch-'));
  repo = path.join(dir, 'repo');
  state = path.join(dir, 'state');
  fs.mkdirSync(path.join(repo, 'mpd'), { recursive: true });
  fs.mkdirSync(state);
  execFileSync('git', ['init', '-q', repo]);
  changeRule('规则一');
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

function run({ sid = 's1', host, title, ctx, cwd = '/w/mpd-control', event = 'UserPromptSubmit', ...rest }) {
  const input = { session_id: sid, hook_event_name: event, cwd, prompt: 'x', ...rest };
  if (title !== undefined) input.session_title = title;
  if (ctx) {
    input.transcript_path = path.join(dir, 'transcript.jsonl');
    fs.writeFileSync(input.transcript_path, JSON.stringify({ type: 'assistant', message: { usage: { input_tokens: ctx } } }) + '\n');
  }
  const env = { ...process.env, MPD_RULE_WATCH_REPO: repo, MPD_RULE_WATCH_DIR: state };
  delete env.CLAUDE_CODE_HOST_SESSION_ID;
  if (host) env.CLAUDE_CODE_HOST_SESSION_ID = host;
  const out = execFileSync(process.execPath, [SCRIPT], { input: JSON.stringify(input), encoding: 'utf8', env });
  return out ? JSON.parse(out).hookSpecificOutput.additionalContext : '';
}
const saved = (sid = 's1') => {
  try {
    return JSON.parse(fs.readFileSync(path.join(state, `${sid}.json`), 'utf8'));
  } catch {
    return null;
  }
};

test('总控：标题带【总控】时三种提醒都给', () => {
  assert.equal(run({ title: CONTROL }), '');
  changeRule('规则二');
  const out = run({ title: CONTROL, ctx: 310_000 });
  assert.match(out, new RegExp(RULE));
  assert.match(out, new RegExp(SIZE));
  assert.match(run({ title: CONTROL, event: 'SessionStart', source: 'compact' }), new RegExp(COMPACT));
});

for (const renamed of [RENAMED, '⚡ DEMO-234 mpd-control', '🚧 45% DEMO-234 mpd-control', '📋 DEMO-234 示例需求', '✅ DEMO-234 mpd-control'])
  test(`总控：标题被需求工具改成「${renamed}」后仍给规则更新和换班提醒，记下的标题不变`, () => {
    run({ title: CONTROL });
    changeRule('规则二');
    const out = run({ title: renamed, ctx: 310_000 });
    assert.match(out, new RegExp(RULE));
    assert.match(out, new RegExp(SIZE));
    assert.equal(saved().role, 'control');
    assert.equal(saved().title, CONTROL);
  });

test('总控：换班线 30 万，之后每涨 5 万再提醒；提醒里说清要等很久才提', () => {
  assert.equal(run({ title: CONTROL, ctx: 299_999 }), '');
  const out = run({ title: CONTROL, ctx: 300_000 });
  assert.match(out, new RegExp(SIZE));
  assert.match(out, /30 万/);
  assert.match(out, /等一小时以上/);
  assert.equal(run({ title: CONTROL, ctx: 349_999 }), '');
  assert.match(run({ title: CONTROL, ctx: 350_000 }), new RegExp(SIZE));
});

test('总控：标题被需求工具改掉后仍给压缩提醒（钩子和上下文骤降两条路）', () => {
  run({ title: CONTROL, ctx: 190_000 });
  assert.match(run({ title: RENAMED, ctx: 50_000 }), new RegExp(COMPACT));
  assert.match(run({ title: RENAMED, event: 'SessionStart', source: 'compact' }), new RegExp(COMPACT));
});

test('总控：老状态文件没记 role，遇到需求工具标题也按总控', () => {
  fs.writeFileSync(path.join(state, 's1.json'), JSON.stringify({ title: CONTROL, seen: git('rev-parse', 'HEAD') }));
  changeRule('规则二');
  assert.match(run({ title: RENAMED }), new RegExp(RULE));
});

test('总控清空后 session_id 换新、第一条就是需求工具标题：按宿主会话认回总控，规则从现在算起', () => {
  run({ title: CONTROL, host: 'local_a' });
  changeRule('规则二');
  assert.equal(run({ sid: 's2', title: RENAMED, host: 'local_a' }), '');
  assert.equal(saved('s2').role, 'control');
  assert.equal(saved('s2').title, CONTROL);
  changeRule('规则三');
  const out = run({ sid: 's2', title: RENAMED, host: 'local_a' });
  assert.match(out, /规则三/);
  assert.doesNotMatch(out, /规则二/);
});

test('从没认出过的会话只有需求工具标题：不猜，别的宿主会话的记录也不套用', () => {
  run({ title: CONTROL, host: 'local_a' });
  for (const host of [undefined, 'local_b', '../s1']) {
    assert.equal(run({ sid: 's2', title: RENAMED, host, ctx: 300_000 }), '');
    assert.equal(saved('s2'), null);
  }
});

test('标题明确是别的角色时按标题：执行线程、【已替换】，之后再变成需求工具标题也不变回总控', () => {
  run({ title: CONTROL, host: 'local_a' });
  run({ title: '┆ ↳ 示例｜web', host: 'local_a' });
  assert.equal(saved().role, 'exec');
  run({ title: CONTROL, host: 'local_a' });
  changeRule('规则二');
  for (const title of ['┆ ↳ 【已替换】示例｜web', RENAMED, undefined]) assert.equal(run({ title, host: 'local_a', ctx: 300_000 }), '');
  assert.equal(run({ sid: 's2', title: RENAMED, host: 'local_a', ctx: 300_000 }), '');
  assert.match(run({ title: CONTROL, host: 'local_a' }), new RegExp(RULE));
});

test('清空后标题先明确改成别的、再变成需求工具标题：宿主会话的旧角色作废', () => {
  run({ title: CONTROL, host: 'local_a' });
  for (const title of ['周报定时器', RENAMED]) assert.equal(run({ sid: 's2', title, host: 'local_a', ctx: 300_000 }), '');
  assert.equal(saved('s2'), null);
});

for (const [name, title, line, role] of [
  ['执行线程', '┆ ↳ 示例｜web', 250_000, 'exec'],
  ['自测线程', '┆ ↳ 自测｜web', 200_000, 'selftest'],
])
  test(`${name}：只给换班提醒；标题被需求工具改掉后角色和线不变，清空后也认得回`, () => {
    run({ title, host: 'local_a' });
    assert.equal(saved().role, role);
    changeRule('规则二');
    assert.equal(run({ title, host: 'local_a', ctx: line - 1 }), '');
    const out = run({ title: '🚧 45% DEMO-234 web', host: 'local_a', ctx: line + 1 });
    assert.match(out, new RegExp(SIZE));
    assert.doesNotMatch(out, new RegExp(RULE));
    assert.equal(saved().role, role);
    assert.equal(saved().title, title);
    assert.match(run({ event: 'PostToolUse', ctx: line + 50_001 }), new RegExp(SIZE));
    assert.match(run({ sid: 's2', title: '🚧 45% DEMO-234 web', host: 'local_a', ctx: line + 1 }), new RegExp(SIZE));
    assert.equal(saved('s2').role, role);
  });

test('MPD 建设会话：只在收到消息前给换班提醒', () => {
  for (const [sid, title, cwd] of [['u1', 'MPD 升级改造', '/w/mpd-control'], ['u2', '修提醒钩子', '/w/mpd-skills']]) {
    changeRule(`规则 ${sid}`);
    const out = run({ sid, title, cwd, ctx: 210_000 });
    assert.match(out, /MPD 建设会话/);
    assert.doesNotMatch(out, new RegExp(RULE));
    assert.equal(run({ sid, cwd, event: 'PostToolUse', ctx: 300_000 }), '');
  }
});

test('无关会话：什么都不给，也不记状态', () => {
  for (const title of ['周报定时器', 'DEMO-234', '✅ 收拾桌面', undefined]) {
    assert.equal(run({ title, host: 'local_x', cwd: '/w/web', ctx: 400_000 }), '');
    assert.equal(run({ event: 'PostToolUse', host: 'local_x', cwd: '/w/web', ctx: 400_000 }), '');
  }
  assert.deepEqual(fs.readdirSync(state), ['hook.log']);
});
