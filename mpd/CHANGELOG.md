# MPD changelog

Newest first, one bullet per rule change. `SKILL.md` keeps only the last-updated date; add new changes here.

## 2026-12-04

- Install-agnostic paths (插件安装): execution prompt templates and the gate message no longer hard-code `~/.claude/skills/mpd` or `~/.codex/skills/mpd`. Templates write `<mpd>/…`; `SKILL.md` → `On-demand References` defines `<mpd>` as this skill's folder (`${CLAUDE_SKILL_DIR}` in Claude Code), and the sender writes the absolute path before sending, since the other thread may not have the skill loaded. `bug-gate` and `release-desk` find mpd as their sibling folder. This lets the skills run from a Claude Code plugin install (a cache folder) as well as from symlinks; prompts already sent keep working for symlink installs. Paste-ready lines for the user (`/mpd <Jira> 接班`, a new demand's `/mpd …`, `/release-desk`) use the plugin names `/mpd:mpd`, `/mpd:bug-gate`, `/mpd:release-desk` when the skill runs from a plugin.
- Author credit: each `SKILL.md` (mpd, bug-gate, release-desk) has an author line under its title (DamionH0108, the public repo link, MIT, keep this line when copying or adapting), and the code tour template shows 「由 MPD 生成 · 作者 DamionH0108」 at the bottom of its sidebar; after the user asked that anyone reusing the skills keep crediting the author.
- Hand mechanical work to a small subagent (收尾交子代理): execution threads run pushing, merging into `develop` / `test` (with the preflight and pre-push checks), switching back and TSOps registration, and build / lint / type-check / unit-test runs of more than about five calls in a fresh Sonnet subagent (`general-purpose`, `medium`, never a fork) with a self-contained brief; the thread keeps the commit message and any failure analysis, and the subagent stops and reports on a red check, a conflict, a dirty tree or a failing check. Measured on 53 execution threads (11-01 to 12-04, 1,396 turns): commit-and-merge turns were 32% of execution cost and checks 10%, at about 390k tokens per call; switching the thread itself to Sonnet and back cost about 5% more than staying (the prompt cache is per model), a Sonnet subagent about 70% less. Added to `Context Budget` and to the execution prompt snippet.
- Code tour table widths: in the 主流程 tables the 位置 column kept long paths on one line and took about 674px, squeezing 步骤 to about 155px and overflowing the table; positions now wrap (`overflow-wrap:anywhere` in any table with `.pos`), the 主流程 and 需求编号 tables use fixed column widths (步骤 44%, 章 7em; 需求 28%, 说明 26%), and the 「上次看到这里」 tag stays in its cell; after the user saw DEMO-217's 主流程 and said 「太窄了吧」. DEMO-217's tour and DEMO-220's two tours were rebuilt on the template in place (their `mpd-basis` and `DATA` unchanged).
- Idle clear (空闲换班), quiet version: before a wait likely to pass an hour (prompt cache expiry), the control thread offers to clear itself and every idle execution thread that has worked since its last clear, once per wait, inside the closing question it already ends with, all threads in one question; execution threads are cleared first and the control thread last, after their 接班 turns end. Estimated about 2% of demand cost.
- 接班 checks: the control thread's Resume first checks that the clear happened (nothing before the 接班 line; otherwise say so, keep going, offer again) and that `get_session` self is `claudeThreads.control` (another id → stop and point to the real one; none → record it). An execution thread's 接班 message checks the same and that the resume card exists and names the current branch; a declined or refused clear sends no 接班 message and records no `lastClearedAt`.
- Read less (少读): Jira fields and new comments only, search before reading and read only the lines that matter, no re-reading unchanged files, cut long command output (`--oneline -n 20`, `--stat`, last 40 lines, `jq`); added to `Context Budget` and to the execution prompt snippet. Estimated 2–3% of demand cost.
- Execution thread clear (执行线程换班): execution threads were 52% of the 21 measured demands' cost with a median of 306k tokens per call, and a replay estimated 25–30% savings from clearing them. The control thread offers it after a Handoff Report, after code lands on `test`, or between fix rounds; on the user's yes the thread writes `.mpd-resume.md` (never committed), the control thread clears it with `clear_session` (user approves) and sends a 接班 message that re-sends the prompt's rule lines and the roster. Steps and templates in `references/execution-threads.md` → `Execution Thread Clear (执行线程换班)`; `lastClearedAt` goes into `claudeThreads`.
- Old section names: `On-demand References` lists the full old name of every section moved out on 2026-12-03 (including the 「TSOps 审核常见问题」 checklist) and the file it now lives in, so execution prompts, gate messages and sessions started before the split still find the rule by searching `SKILL.md`.

## 2026-12-03

- Context budget (省 token), after a token review of 39 `/mpd` sessions (81% of the cost was re-reading context, about 355k tokens per call): the control thread offers 换班 at stage boundaries (ledger and a new `controlResume` written first, then `clear_session` on itself and `/mpd <Jira> 接班` to resume in the same session, so the sidebar and children stay as they are).
- Fewer wake-ups: child threads message the control thread only at milestones (START/DESIGN, Handoff, blocker, decision, readiness), the execution-prompt snippet says so, the control thread answers a wake-up that needs nothing in one line without tools, and never polls children with `list_events` / `list_sessions`.
- `SKILL.md` slimmed from 131k to about 48k characters (about 40k → 14k tokens): stage-specific sections moved unchanged to `references/` (execution threads, requirement checklist, changing existing code, self-test, cross review, pre-merge review, code tour, review hub, gate intake, test build and platform, release desk), with an `On-demand References` table saying which file to read before which step. Execution prompts, `bug-gate` and `release-desk` now point to the files by path.
- Independent reader recheck (复判): the reader marks earlier findings with `status` / `fixedAt` / `recheckNote` (新问题 for new ones), gives `reqIds` a `previousStatus`, and rewrites every risk reason with `at` set to the new basis; the template shows a 复判 column and status on finding cards and chips, 「上一版 → 现在」 in the 需求编号 table, and flags a risk reason whose `riskAt` differs from the spine's basis as not rewritten; after DEMO-220's recheck had to put all three into note text and kept pre-fix risk reasons
- Risk `at` is the bare sha; the template also reads `repo@sha` and `{ repo, commit }`, after DEMO-220's reader wrote `repo@sha` and every chapter would have shown 理由没有重写

## 2026-12-02

- Test platform defect follow-up, from TestFlow's own flow guide: it runs automatically only on the main ticket's first entry into 开发完成 and only for demands nobody pulled by hand; it files its own defects to Jira and retests 30 minutes after one is set to 已解决, at most 3 times; it moves the main ticket to 已提测 itself; leaving 开发完成 stops the follow-up for good. MPD marks a platform defect 已解决 only after the fix's test pipeline succeeded, sets false alarms and won't-fixes to 不修 or closed after the user's yes, never moves the main ticket while the platform follows up, and records `mode` (auto / manual), `followUp` and each defect's `jira` key in `testPlatform`; a hand-pulled demand at 开发完成 becomes a `needsYou` item; after the user read the guide with DEMO-218 at 等开发修复缺陷 and DEMO-217 / DEMO-203 pulled by hand
- Independent reader positions always name the repo: every position in `spine.json` is `{ repo, file (path from the repo root), line, key }`, single-repo demands included, never a bare file name or a `文件:行` string; a position without `repo` goes back to the reader before the tour is generated; after DEMO-220, where same-name files in both front ends left seven positions unplaceable
- Sidebar risk bars: 高 / 中 / 低 in red / yellow / light grey with a legend under the progress bar, and the 改动的老功能 group dot moved to blue, after the user saw nearly every chapter with the same orange bar and could not tell what it meant
- Every 需求主线 jump lands on a line: an own-end position mapped to a chapter that does not show its line gets that line added to the chapter as a folded 「需求主线提到的行」 block read from the repo, and is marked shown; a line still missing gets a dashed link and a note in the chapter with the full path; after the user asked what to do when a link opens a chapter without the code (DEMO-220: 30 and 25 such links in the main flows)
- Code tours use one fixed template: `templates/code-tour.html` (DEMO-203's tour, generalised); copy it and fill only `mpd-basis` and `DATA` (fields in `references/code-tour-data.md`), never its CSS or script; existing tours move to it when next updated; after the user saw tours with different layouts in the review hub; same day, after DEMO-220 rebuilt its two tours on it: colour by meaning (risk / 审查 / coverage / reader findings / groups), and room for 字段口径不一致, reader-finding details, requirement status columns, several positions per step, other-repo (另一端) positions and chapter-level 讲解; later the same day, after the user found the new 需求主线 hard to read and its positions not clickable: the 需求主线 chapter is back to the first tours' layout (only this end, tables, a 章 column that jumps to the chapter or line, each link keeping its own ✓, grey 另一端 positions, the rest counted at the end, `meta.peers` links to the other tours), and colours are toned down to one accent per row
- Self-test state cases are forced: every promised message is its own case with its trigger condition; loading, slow, failure, timeout and stale-response cases delay or fail the request in the test's own tab (fetch/XHR wrapper or CDP Fetch), and a state case run only on a fast network counts as 没测; after DEMO-221 (tour X-10 stayed 待测, TestFlow caught it by holding the list request 14.6 s)
- Test-submission note states only verified behaviour: each behaviour, message and limit maps to a passed self-test case or a named unit test; the rest goes into 「研发未验证」 with the reason; the control thread checks the note against the self-test report and the tour's 验证情况 before asking to publish; after DEMO-221, where the DEMO-222 note promised a message nobody had tested
- Self-test report for people: the user does not have to read it; the control thread turns every case that needs the user's judgment into a `selfTest.findings` record and a plain-language `needsYou` item with the key screenshot (`image`, new optional field); the report opens with a plain conclusion grouped by feature and folds the technical details; after the user asked whether they could read it at all
- From a requirements tool, after comparing the two: requirement source changes (control thread keeps `sourceSnapshot`, the sweep reads the Jira changelog and writes `sourceCheck`, the console marks 需求原文改过 until the control thread realigns); `source` on `openQuestions` and `decisions`; the independent reader's `reqIds` carry `status` / `where` / `source` and its `basis` is `{ repo, commit }`, shown as the review hub's 完成度 tab; tour and report pages carry `<meta name="mpd-basis">` so the console marks them 已过期 when the branch moves on
- Brief `updatedAt` from git, not the system clock: commit with a placeholder, read the commit's author time, backfill, `commit --amend --no-edit`; amend only before pushing, otherwise a new commit, never a force-push; from DEMO-203's control thread
- Shared review hub: the MPD console (`http://127.0.0.1:3210/#/<Jira>/review`) is the review hub for every demand, reading the tour, the report, the spine and other notes from fixed paths in the control thread's notes folder; the pages' localStorage marks are saved to `<Jira>-审查/marks.json` (with `marks-log.jsonl`), which the control thread reads directly; relative cross-links switch tabs; no per-demand entry page or port; marks on old ports move only with the user's OK; after DEMO-203 and DEMO-218 each built their own hub
- Stage field: every section move, by the control thread or the sweep, also sets `claudeThreads.control.section` (and any older stage field) to the bare section name in the same ledger commit, and the sweep fixes a field that differs from the actual section; after the MPD console showed three released demands as 待上线
- Brief refs to nested records: `refField` may name a section or a dotted path (`preMergeReview`), and readers search for the id anywhere below it, so a pre-merge finding is referenced directly instead of through a stand-in question; the brief check also falls back to `preMergeReview` and `crossReview`; after DEMO-217's Q25

## 2026-12-01

- Test submission timing, after the team notice that the test platform runs cases automatically once the main ticket reaches 开发完成: run `/jira-sync-test` only after the test pipeline has succeeded for every repo merged into `test` in the round; the Test Build Reminder runs it on the last success when the note is already confirmed
- The user's own development subtask that turns out 无需关注: after one confirmation, set it by hand and, when every development subtask is done, move the main ticket to 开发完成 by hand; the second exception to "the main ticket moves only by linkage"; after the team notice
- Test Platform Auto-Run: wait for TestFlow's automatic run, start no runs and file no defects from it, read the results in the user's Chrome, triage each case (runs before deployment are not findings; defects checked against code; 需求待确认 matched with openQuestions), record them in `testPlatform` with ids
- Brief: every control thread keeps `brief` (now / blocked / next, one plain sentence each) and `needsYou` (the user's next actions, each pointing to an open ledger record by id, `refs` when one message covers several, a ready-to-send `message`) in its ledger, updated in the same commit as the change; ledger records get stable ids; the sweep reports a missing or stale brief and broken refs and never writes it; after the MPD console trial
- Pre-merge check edge cases, after the control threads' receipts: commands only read, lint without `--fix`, and the script flags a command that changes a tracked file; build output deleted before a rerun, never `git clean`; generated files before the type check; the master pass in a separate fresh checkout; branch-only test commands for files the demand adds run at every merge and are not a narrowing

## 2026-11-30

- Pre-merge checks: `scripts/premerge-checks.sh` runs the repo's registered check commands on a clean tree before every merge into develop / test, before the review; only its exit code counts, and the `RESULT` line must name the merged commit; commands picked at START from the repo's scripts, each passing on origin/master, every added unit test run by one, changed only with the user's OK; a failed check blocks the merge unless the user decides otherwise
- Independent reader: a fresh subagent, never the author or the self-test thread, writes the 需求主线, the risk labels, the uncovered combinations and its findings from one fixed commit, alongside tour pass 1 and before the self-test design; scope not answers, no tour, no known-tradeoffs; the user decides finding by finding and reviews the findings and 高 chapters, the uncovered combinations feed the self-test
- TSOps checklist item 9, lists matched by position, after DEMO-203
- Code Tour: chapters grouped by who a failure reaches, with the demand's own API layer first among new code; one-line reasons for risk labels, a confirmed defect never 低; coverage marks from the report; data-entry forms never left uncovered; highlighted lines are explanations, not must-review; a 需求主线 chapter with main flows, a field trace and requirement ids, after DEMO-203
- Reconciled by the MPD upgrade session: pass 2 also fills coverage marks, a defect confirmed later raises the chapter's label, 已测透 vs 要细看 with the reason, existing tours change only by redoing pass 1 with a new reader and the user's OK; code tour must-review = the reader's findings and 高 chapters, the rest optional and never counted as reviewed; the reader's output at a fixed path, its session on Opus 5.5 + high, the sweep skips independent-reader sessions

## 2026-11-27

- Review of DEMO-203's rules: non-execution child sessions (self-test, cross-review, tool) are marked by ledger role and title prefix and excluded from 【完成】, dev-complete, TSOps and branch sweep checks, and get model and effort passed explicitly instead of inheriting xhigh; one report page per demand at a fixed path, evidence in dated folders; give the user the served address, not the file; one port for the whole notes folder from the first page, and copy storage keys before any port change; server prompt and Handoff Report cover Changing Existing Code; the execution thread serves the local baseline; acceptance rows defined; passed cases are checked only by sampling
- Self-test report: the user must mark acceptance rows and non-passing cases, passing cases are optional, shown as a default pass that is not stored as the user's mark, and the progress bar counts only the must-review rows, after DEMO-203
- Review Hub: one local entry with the code tour and the self-test report as two tabs, cross-linked by case id and chapter, the tour's 验证情况 generated from the report's data, after DEMO-203
- Self-test evidence: a key screenshot per case, passes included; recordings only for timing or for others to watch, Playwright for several clips, tab-share with the user's own clicks for one or two, gif_creator never for timing; a self-test report page the user marks per case; the control thread checks every failure and legacy-behaviour case and samples passes, after DEMO-203

## 2026-11-26

- Pre-merge Review: /code-review high plus the TSOps checklist before every merge into develop or test, TSOps AI review recorded as firstPass and a blocker before pre on the release desk
- Changing Existing Code: a current-state list and tests that lock the old behaviour before coding, move first and change later, borrowed code counts as a behaviour change, no unbacked 「行为不变」, after DEMO-203
- Code Tour: two passes, the body before the self-test and 验证情况 filled after each round, discussed in the control thread, after DEMO-203
- Cross Review: a fresh read-only subagent compares both ends' pushed code before joint debugging and before test submission

## 2026-11-25

- Self-test browser defaults to Claude in Chrome in the user's signed-in Chrome; Playwright only for other engines, fresh visitors and device emulation, after asking the user, after DEMO-210

## 2026-11-24

- Server Execution Thread: onboard and the shared full-stack lessons instead of fe-workflow, contract first, selfcheck and doctor gates, jira-sync also for the user's own server subtask
- jira-sync-test v1.3.0: the main ticket now goes to 开发完成, not 已提测, and a rerun can push it alone
- MPD uses fe-toolkit's /jira-sync-start and /jira-sync-test; development subtasks are 前端 / 服务端 / 客户端 / 中间架构; fallback target is 开发完成
- Test build reminder: wait for the GitLab test pipeline in the background after a merge into `test`, then a desktop notification and message drafts, after DEMO-216

## 2026-11-22

- Shared release desk 上线台 for all `待上线` demands, structured `releaseChecklist`, after DEMO-208

## 2026-11-20

- Self-test thread per demand, after DEMO-208; self-test threads do not count as execution threads for 【完成】, dev-complete, TSOps or the sweep's branch checks
- Rework return: after a test bug is fixed, deployed and confirmed, restore `【完成】` and move the control thread back to the stage it left in the same turn, after DEMO-204

## 2026-11-19

- jira-sync fallback: with every delivery subtask done, the control thread may move the main ticket to the status jira-sync would set, never 测试中 or later, after one user confirmation, and post jira-sync's test notification
- Jira status changes go through jira-sync, main ticket moves only by its linkage, replacing the 2026-11-18 rule, after the team notice; sweep checks Jira status lag, report only; sweep checks test-submission notes, report only; fixed ledger `testSubmission` shape

## 2026-11-18

- Jira: subtasks only, never transition the main ticket, after DEMO-212

## 2026-11-17

- Default execution model changed to `claude-opus-5-5` / `xhigh`
- Gate Intake (门卡转发) added with the `bug-gate` skill
- TSOps registration widened to every stage move and every sweep, after DEMO-206

## 2026-11-16

- Session rule 2a: control thread must be top-level, no task cards for /mpd, after DEMO-210 / DEMO-212

## 2026-11-15

- TSOps registration on entering 待测试

## 2026-11-12

- Requirement Checklist and blocker rule added after DEMO-205

## 2026-11-09

- Sidebar stages and sweep moved to references/sidebar-stages.md
- Codex branches removed
