# Retro (自动复盘)

Part of the `mpd` skill (`../SKILL.md`). Read this when the scheduled task `mpd-retro` starts a round, when the user asks for one (「复盘一下」「跑一轮复盘」), or when the user answers a retro report (「采纳 P1」「P2 不要」).

User decision 2026-12-08. The company asked everyone for AI 自迭代 (self-iteration), not just AI-assisted development. Going over MPD, most of the 79 rule changes in `CHANGELOG.md` up to then had started the same way: the user noticed a problem, corrected the AI, and said 「写进规则」. The user chose 「先做自动复盘」. The goal is that the system finds the problems and drafts the fix, and the user only approves. After that the change takes effect and its effect is checked automatically.

The loop:

1. Collect what the user corrected.
2. Group it into patterns.
3. Check each pattern against the rules.
4. Propose at most five changes.
5. The user approves.
6. Apply the changes and notify the running control threads.
7. Next round, check whether the same pattern came back.

## Files

Everything stays on this machine under `~/.config/mpd-retro/`. Transcripts quote colleagues, Jira keys and code, so never copy any of it into a repo or the public export.

| File | What |
| --- | --- |
| `state.json` | `lastAt`: the last message the previous round covered. Written only by `retro-collect.py --mark-done`. |
| `runs/<date>/digest.json`, `digest-batches/batch-NN.txt` | One round's collected items (`R001`…) and the batches the classifiers read. `<date>` is the UTC date of the last collected message. |
| `runs/<date>/findings-NN.json` | Each classifier's answer. |
| `runs/<date>/report.md` | The round's report: what the user reads. |
| `proposals.json` | Every proposal of every round, with its status. This is how adopted proposals are watched and rejected ones are not proposed again. |

`proposals.json` entries: `{"id": "<date>-P1", "pattern", "kind": "新规则|没做到|说了没写", "where", "change", "evidence": ["R012", …], "status": "待定|采纳|不采纳|已生效", "reason", "commit", "watch", "recurrences": [{"round", "ids"}]}`.

## One round

Never run commands that read the machine's clock, time zone or system settings. Dates come from the digest (`until`) and from transcript timestamps.

1. **Session title.** Set this session's title to 「【复盘】MPD」 (`mcp__ccd_session_mgmt__set_session_title`, own session id from `get_session self`). After step 2 add the date: 「【复盘】MPD <date>」.

2. **Collect.**

   ```bash
   python3 -I ~/.claude/skills/mpd/scripts/retro-collect.py --control ~/projects/mpd-control --out '~/.config/mpd-retro/runs/{until}/digest.json'
   ```

   - It starts after `state.json`'s `lastAt`. On the very first round there is no state: pass `--since` with the date the user gives (default: seven days before the newest transcript you can see).
   - It keeps only the user's own words in MPD sessions: control threads, execution threads, self-test, gate and release desk, and MPD building sessions. Four kinds:
     - `reply`: a reply with a correction, a doubting question or 「写进规则」;
     - `interrupt`: the first line after the user stopped the AI;
     - `queued`: a line the user typed while the AI was working;
     - `reject`: a refused tool call.
   - Messages from other sessions, console quick replies (【来自控制台】), system text and auto-mode denials are left out.
   - **0 items:**
     1. The last line is 「没有新的纠正（<since> 之后）」.
     2. Run `--mark-done <until>`.
     3. Archive this session (`mcp__ccd_session_mgmt__archive_session`).
     4. Stop.

3. **Classify, one Sonnet subagent per batch.** Batches are independent, so start them all in one message (`Agent`, `model: "sonnet"`). Give each the batch path, the output path `findings-NN.json`, and this brief, word for word:

   > 读 `<batch 文件>`。每条是用户在 MPD 相关会话里对 AI 说的话（R 编号），前面附了 AI 上一段话。找出「AI 做法有问题、被用户纠正或质疑」的地方，归纳成问题模式。
   > 不算：用户正常提问、提新需求、对业务内容（需求本身、页面文案、产品方案）的决定、只是催进度。算：AI 理解错意思、做多了或做少了、答非所问、太长太啰嗦、该主动做的没做、违反已说过的要求、流程顺序不对、问了不该问的、该问的没问、给的信息不全（比如只给一个链接）、反复犯同一个错。
   > 同一个会话里同一件事的几条合成一个；不同会话里同类的问题，用同一种说法写 pattern，方便合并。
   > 只写 JSON 数组到 `<findings 文件>`，每个元素：{"pattern": "一句话写 AI 的问题，泛化到以后同类场景，不写具体需求名", "who": "总控|执行线程|自测|门卡|上线台|控制台|MPD 建设会话", "ids": ["R012", …], "quotes": ["用户原话，每条不超过 30 字"], "session": "会话标题", "first_at": "最早一条的时间", "user_asked_rule": true/false（用户说了写进规则、以后都这样一类的话）, "severity": "高|中|低"（高=导致返工、做错、要用户再说一遍；低=措辞、格式小问题）}。
   > 不改任何文件，只写这一个 JSON。最后回复一行：找到几个模式、涉及几条。

   If a subagent fails or writes invalid JSON, run that batch once more. If it fails again, say so in the report and carry on with the rest.

4. **Merge and check against the rules.** Read all `findings-NN.json`.
   1. **Merge** patterns that describe the same problem. Count the items and the sessions behind each one.
   2. **Search the rules** for every merged pattern, by its key words, not by reading whole files:
      - `~/projects/mpd-skills` → `*/SKILL.md`, `*/references/*.md`, `*/CHANGELOG.md`;
      - `~/.claude/CLAUDE.md` (reply style, commit messages and the like live there).
   3. **Put each pattern in one place:**
      - **已经改了**: a rule covers it, and its `CHANGELOG` date is the same as or later than the pattern's last item. The loop already closed by hand. List it with the commit; no proposal.
      - **没做到**: a rule covers it, but the items came after the rule. Propose making it hold, not a duplicate rule. For example: sharpen the wording; move it to where it is read at that moment (a prompt template, a step list); add a script check; or add it to rule 10's notice if running threads missed it.
      - **说了没写**: `user_asked_rule` is true but no rule or `CHANGELOG` entry has it. Propose it first; the user already approved the idea.
      - **新规则**: nothing covers it, and it happened in at least two sessions, or once with severity 高.
      - **观察中**: everything else that is real but seen once. One line each in the report; no proposal.
   4. **Rejected patterns.** If `proposals.json` has one with status 不采纳 and the same pattern, propose it again only when it came back 3 or more times since. Then say 「之前不采纳（理由），之后又出现 N 次」.

5. **Watch adopted proposals.** For every `proposals.json` entry with status 已生效, look for its `watch` pattern in this round's merged patterns.
   - **Seen:** append to `recurrences` and list it under 复发.
   - **Seen in two rounds after it took effect:** propose a stronger fix as 没做到.
   - **Not seen:** count it as holding.
   - **Self-test lessons** (`test-issues.md` rule 11, read-only): run `python3 -I ~/.claude/skills/mpd/scripts/selftest-lessons.py --control ~/projects/mpd-control stats`. Report its first line and every 又漏 line under 复发. A lesson that came back twice after it entered the list is a 没做到 pattern: look at whether the round read the list, and at how `check` is worded, and propose the fix.

6. **Write the report** to `runs/<date>/report.md`, in Chinese, in this order:
   1. 概况: the window, how many items and sessions, how many patterns, and how they split over 已经改了 / 没做到 / 说了没写 / 新规则 / 观察中.
   2. 提议 P1–P5 at most, ranked by 说了没写 first, then items × severity. Each one:
      - 问题: one sentence;
      - 证据: two or three quotes with R ids, session title and date;
      - 改哪里: file and section;
      - 改成什么: the new or changed rule in two or three sentences, written so it can be pasted;
      - 怎么看效果: what the next round should no longer see.
   3. 复发: adopted proposals that came back, with ids. 「已生效的 N 条都没再出现」 when none did.
   4. 已经改了: one line each, with the commit.
   5. 观察中: one line each.

   Append the proposals to `proposals.json` with status 待定.

7. **Mark the round done**, only after the report is written: `python3 -I ~/.claude/skills/mpd/scripts/retro-collect.py --mark-done <until>`.

8. **Finish.**
   - **With proposals:** the last message is the report's 概况 and 提议 as they are, then 「回复「采纳 P1、P3」「P2 不要（理由）」「P4 改成…」即可」. Send one notification (`PushNotification`, if available): 「MPD 复盘：N 条提议待你批」. Do not archive.
   - **With no proposals:** the last message is the 概况 and the 复发 line. Archive this session.

## When the user answers

Only the user's own words in this session count. A proposal never takes effect on its own, from a later round, or from another session.

For each proposal the user adopts (采纳, or adopted with changes):

1. Edit the rule in `~/projects/mpd-skills`, the source that `~/.claude/skills/mpd` links to. Follow the style of the file you change.
2. Add a `CHANGELOG.md` entry under today's date, in that file's format, ending with a 「Why:」 line:
   - two quotes from the evidence;
   - 「复盘 <date> P<n>」;
   - the user's reply quoted (「采纳」, or their change).
3. Commit in `mpd-skills` with a Chinese message (`【Feature】` for a new rule, `【Optimize】` for 没做到, plus `+Docs` if useful). Do not push: pushing GitLab and the public export waits for the user's word, as for any other rule change.
4. Notify the running control threads as `SKILL.md` → `Claude Code Session Rules` rule 10 says, one message each.
5. Set the entry to 已生效 with `commit`. Write `watch` as one sentence describing what a recurrence would look like.

For each proposal the user rejects: set it to 不采纳 with the user's reason, word for word.

Proposals the user does not answer stay 待定. The next round lists them again under 提议, marked 「上轮待定」, and they count toward the five.

## Never

- Change a rule, commit or notify anyone before the user adopts a proposal in this session.
- Edit `CLAUDE.md` or memory files. When a pattern belongs there (reply style, commit format), the proposal says so and the user edits it or tells you to.
- Message execution threads, or contact anyone on the user's behalf.
- Copy transcript text into a repo, a Jira comment or the public export. Quotes stay in `~/.config/mpd-retro/` and in the `CHANGELOG` Why line, two short quotes at most, as for any other rule.
