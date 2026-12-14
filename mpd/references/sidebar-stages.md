# MPD sidebar stages and sweep (Claude Code)

Read this when you create a control thread, when a demand changes stage, when the user says 巡检, and in every run of the scheduled task `mpd-stage-sweep`. The done criteria (`【完成】`, dev-complete) are defined in `SKILL.md` → `Done markers`; this file says where threads live in the sidebar and how stages are kept current.

## Sections

The sidebar uses sections. MPD pins only one thing: a control thread of an unreleased demand while something waits on the user (its `needsYou` is not empty; see `Pinned`).

| Section | Holds | Signal (check every time, evidence only) |
| --- | --- | --- |
| `开发中` | control threads of active demands | not yet dev-complete |
| `待测试` | dev-complete demands QA has not picked up | dev-complete, and the main ticket's 测试 subtask is still 待办 (main ticket not 测试中) |
| `测试中` | demands in QA | 测试 subtask is 进行中 / 正在进行, or the main ticket is 测试中 |
| `待上线` | tested, not released | 测试 subtask is 已完成, or the main ticket is 可以验收 / 可验收 / 已完成, but at least one execution branch is not yet in `origin/master` |
| `已上线` | released | every execution branch is contained in `origin/master` (TSOps merges into master on release) |
| `保留·勿归档` | retired sessions that must not be archived yet | owns or shares a worktree a live thread uses, holds uncommitted work, or runs a dev server a live thread needs |

- Find sections with `list_sections`; create one with `create_section` only if it is missing. New sections are appended at the end; the user drags sections to reorder, so if the order is wrong ask the user rather than recreating. Remove empty leftover groups or sections with `delete_group` only when the user asks.
- Every section sorts its rows by name, ascending (`set_view` with `section_id`, `sort_by: "alpha"`; new sections default to it). Priority order therefore comes from the control-title prefix `P00` / `P0` / `P1` / `P2`. By code point `P00` sorts before `P0【`; the app's collation for that pair is not yet verified (2026-11-09), so check the first time both sit in one section and tell the user if `P0` lands above `P00`. When the Jira priority changes, only update the title prefix and `names.tsv`.
- Only the control thread is moved (`move_sessions` with `section_id`); execution threads follow and keep their nesting. A new control thread goes straight into `开发中`; never create a per-demand group.
- Jira has no 待上线 status, so release is read from git (`git merge-base --is-ancestor origin/<branch> origin/master`), never from a Jira 已完成 alone.
- Exception, zero frontend code (user decision 2026-11-20): when the demand's execution threads produced no commits at all (no execution branch to check), skip the git check and read the stage from the main ticket alone: main ticket 已完成 → `已上线`; 测试 subtask 已完成 or main ticket 可以验收 / 可验收 → `待上线`. The TSOps registration check does not apply (no branch). Record the exception in the ledger.
- Update the stage immediately when the control thread itself causes the change (dev-complete, frontend subtask transition, merge). Changes made by others (QA picking up or closing the test subtask, a release) are caught by the sweep.
- Every stage move, whoever makes it and in whichever direction, also runs the `TSOps registration` check (below); so does every sweep run, for every demand.
- If new work arrives for a demand in a later stage (a test bug, a scope change), remove `【完成】` from the affected execution thread and move the control thread back to `开发中`.
- **Move it back the same way it left** (user decision 2026-11-20, 「记入规则里吧」, after DEMO-204 stayed in `开发中` three days after DEMO-215 was fixed). Record the stage it left in the ledger (`claudeThreads.stageBeforeRework`) when moving it back to `开发中`.
  - **The rework is done when our part is done** (user decision 2026-12-07, 「OK」 to 「我们的代码完成并自测完成后去待测试」; it replaces 「after the tester confirms」). `开发中` means work is left on our side. DEMO-218 sat there with one issue left for us (T15) while six others waited on testers, the server and product. The demand leaves `开发中` once all three hold:
    1. Every fix commit of the rework is in `origin/test`, and the test pipeline that contains it succeeded (`已构建` in `references/test-issues.md`). A local commit, or a merge into `develop` only, does not count: the tester cannot reach it.
    2. It was self-tested: the execution thread verified it (unit tests, plus a run locally or on the test environment), the control thread looked at the diff, and the deployed check passed or could not be run (`deployCheck` `通过` or `没法核对`, `references/test-issues.md` rule 10; since 2026-12-08, 「补测，并写进规则」).
    3. Every test issue of the rework is `已构建`, `已通知测试`, `测试通过` or `不修`. An issue whose next step is someone else's (another end's fix, a product answer already sent) and that needs no frontend code yet does not hold the demand back. An issue whose next step is ours or the user's does: `已派发` or `待你审` on our code, `已进 test`, or `待你定` on a question the user has not decided or sent yet.
  - The retest is not waited for, and telling the tester is not a condition: it stays the user's `needsYou` item (`references/test-issues.md` rule 3), and the console shows the open retests on the card.
  - In the turn that settles the last condition, restore `【完成】` on the execution thread (title and `threads.tsv`) and move the control thread to the stage the current signals show (`待测试` or `测试中`; the recorded stage if the signals have not moved). Do not wait for a sweep or for the user to ask.
  - A failed retest, a product answer that needs frontend code, or a new issue is new work: back to `开发中` as above, recording the stage again.
  - The sweep also checks this: a control thread in `开发中` whose execution threads (self-test threads excluded) all meet the `【完成】` criteria and whose rework meets the three conditions is a stage lag; fix it and report it.
- Record every rename and section move in the demand ledger's `claudeThreads` section.
- **One control thread for two demands** (2026-12-07). DEMO-208's control thread also runs the follow-up DEMO-225, and the user moved it from `已上线` back to `开发中` for that work; the stage field followed the thread, so the console showed the released DEMO-208 under `开发中`, and the user chose 「都处理」 when told. A control thread that runs more than one demand sits in the section of the least advanced one. Each ledger records the other demands in `claudeThreads.control.sharedWith` (for example `["DEMO-225"]`) and keeps its own demand's stage in its stage field, judged from its own signals: DEMO-208 stays `已上线` while the shared thread sits in `开发中`. The sweep reads each of those ledgers, judges each demand on its own, moves the thread by the least advanced one, and never overwrites a stage field from the thread's section when the ledger has `sharedWith`.
- **The stage field moves with the control thread** (user decision 2026-12-02, after the MPD console showed three released demands as 待上线: the sweep had moved their control threads but recorded the moves only in `claudeThreads.notes`). Every section move, by the control thread or the sweep, also sets `claudeThreads.control.section` to the bare section name (`已上线`, not `已上线（12-01 从测试中移入）`; the date and the reason go into `claudeThreads.notes`), in the same ledger commit. Older ledgers may also carry `claudeThreads.stage`, `claudeThreads.section`, `claudeThreads.stageSection` or a top-level `stage`: set those to the same name in that commit, so the ledger never shows two stages.

## TSOps registration

User decisions 2026-11-15 and 2026-11-17: **at every stage** check that every execution branch of the demand is registered on the TSOps release platform, and register any that is missing right away, without asking. "Every stage" means each stage move (any section, any direction, by the control thread or the sweep; for a move into `待上线`, check before moving) and each sweep run for every demand, even when its stage does not change. This does the same as running `/tsops-sync` on that branch. The server deduplicates on `requirement_key + application_name + git_ref`, so running it again is safe.

Why: registering only on entering `待测试` missed branches. DEMO-206 reached `待上线` without ever passing `待测试`, and `resource-admin-web` had never been registered, so its branch was missing from the release platform and from pre while the main app's v2 permissions were already there. Repos can also join a demand after its first registration.

To check, do not trust the ledger: re-run the script for every branch (step 3) and confirm each item comes back `linked` (new link) or `duplicate` (`关联已存在`, already linked; verified 2026-11-17). A branch that does not yet exist on `origin` (early `开发中`) is skipped silently and checked again next time.

For each execution thread (one per repo; skip self-test threads silently, they have no feature branch of their own):

1. **Branch.** Use the feature branch from the ledger (`projects[].branch`). If the ledger has none, use `git rev-parse --abbrev-ref HEAD` in the execution thread's cwd. `origin/<branch>` must exist (if not, skip without reporting; see above). Never register an integration branch (`master` `main` `test` `pre` `develop` `dev` `release` `staging` `uat`), a detached HEAD, or a `claude/…` session branch: skip it and report it.
2. **Fields.** Work out `requirement_key`, `region`, `application_name` and `owner` exactly as `~/.claude/skills/tsops-sync/SKILL.md` says, reading `gitlab-ci.yml` / `package.json` in the execution thread's cwd. If the region is unknown or there is no app name, skip it and report it. Never guess.
3. **Register.** Run `bash ~/.claude/skills/tsops-sync/scripts/register_tsops_branch.sh --region <cn|overseas> --requirement-key <KEY> --git-ref <branch> --owner <abbr> --app <name>`. Repeat `--app` when there are several apps. Pass the branch directly: the control thread's own cwd is not on the feature branch. Judge the result only by the exit code and output.
4. **Ledger.** Write the result to `projects[].tsops`: date, key, app, branch, owner, HTTP code, and `requirement_id` / `link_id` or the failure. Add one line to `claudeThreads.notes` only when the result changed (a new link, or a failure). The ledger is a record, not a reason to skip the call.
5. **Failure.** A failed or skipped registration does not block or undo the stage move. List it under 需要用户处理, with the retry command the script printed.

## Test submission check

User decision 2026-11-19: every sweep also checks each demand's test-submission note (提测说明), so a note that is missing, never posted, or older than the code in `test` gets caught. **Report only.** The sweep never writes, edits or posts a note, never writes to Jira, and never edits a ledger's `testSubmission`. Updating a note needs the control thread's context and the user's confirmation (`test-submission` / `test-submission-multiple`).

Why: notes went stale after later merges. In the 2026-11-19 dry run, DEMO-209's newest note comment was from 2026-11-16, while its AB-experiment commit `1a2b3c4d5` had reached `test` on 2026-11-18. Free-text ledger records also hid comment ids (the dry run parsed 2 of the 4 note comments), hence the fixed `testSubmission` shape in `SKILL.md` → `Jira Coordination`.

Scope: demands in `待测试`, `测试中`, `待上线`; demands in `开发中` whose execution threads are all `【完成】`; and demands in `开发中` that already have a posted note (they went back to development after test submission, and later merges into `test` can outdate the note: DEMO-209 on 2026-11-19). Skip `已上线` and `保留·勿归档`.

For each demand in scope:

1. **Record.** Read the ledger's `testSubmission`. Older ledgers use other shapes (`testing.submissionDoc`, `jira.testSubmission`, free text): use what they say, and add `台账格式旧` to the result.
2. **Note.** The file in `testSubmission.file` must exist (on mpd-control `origin/master`, or at the absolute path given). If the ledger names none, look for `<Jira>/*test-submission*.md` and `docs/test-submissions/<Jira>*test-submission*.md` on `origin/master`. None → `缺`.
3. **Posted.** A recorded `testSubmission.jiraComment.id` → `已发布`. None recorded: read the main ticket's newest comments (`listJiraIssueComments` with `orderBy: "-created"`, `maxResults: 3`; note bodies are long, so do not page further) and look for one that is a 提测说明. Found → `已发布（台账未记）`; not found → `未发布`.
4. **Up to date.** For each execution branch, count the demand's own unreleased commits the note does not cover. Always pass `--no-merges` and exclude `origin/master`: a branch cut from a fresh master, or one that merged master, carries other people's commits, and commits already in master are released and past testing (the first dry run counted 9 for DEMO-209 where only 1 was its own, and flagged DEMO-204 for a fix that had already been released). With `testSubmission.basis.<repo>` recorded: `git rev-list --count --no-merges <basis>..origin/<branch> ^origin/master`. Without it, use the note's update time (`testSubmission.updatedAt`, else the note file's last commit on mpd-control `origin/master`, else the Jira comment's `updated`): `git rev-list --count --no-merges --since=<time> origin/master..origin/<branch>`. List those commits (`git log --oneline` with the same range) in the result, so the control thread sees what changed. A count above 0 on a branch contained in `origin/test` → `需更新（<repo> n 个新提交已合 test）`. A count above 0 not yet in `test` does not make the note stale (it covers what testers can see); just mention it. An execution repo the note never names (search the note for the repo name) → `漏仓库 <repo>`.
5. **Result.** One value per demand for the report's `提测说明` column: `不适用` / `缺` / `未发布` / `已发布` / `已发布（台账未记）` / `需更新（…）` / `漏仓库 …`, plus `台账格式旧` when it applies (shown in the column only; on its own it is not a 需要用户处理 item, the control thread switches to the new shape the next time it updates the note). Any main value other than `不适用` and `已发布` goes under 需要用户处理 with the next step: run `/test-submission <Jira>` (one repo) or `/test-submission-multiple <Jira>` (several) in the control thread `[title](#<session id>)`, then update the Jira comment once the user confirms.
6. **Ledger.** As with TSOps: add one line to `claudeThreads.notes` (`<date> 巡检：提测说明 <result>`) only when the result differs from the last such line.

## Jira status check

User decision 2026-11-19, after a team notice that main tickets were not reaching 开发中 when development started, or 已提测 when it finished: every sweep compares each demand's Jira statuses with its real progress and reports the gaps. **Report only.** The sweep never runs jira-sync and never writes to Jira; the control thread runs jira-sync (`SKILL.md` → `Jira Coordination`).

Why: the first check (2026-11-19) found DEMO-212 and DEMO-213 with every delivery subtask done but the main ticket still 待评审 / 开发中, DEMO-208 with the frontend subtask 进行中 but the main ticket 待评审, and DEMO-210 / DEMO-203 with the frontend subtask still 待办 although development had begun (DEMO-210: EXECUTE approved on 2026-11-16, no commit yet, so a commit-only test would have missed it).

Scope: every demand except `已上线` and `保留·勿归档`, using the statuses from step 2. Development subtasks are the ones jira-sync-test counts (the role after `--` / `---` in the summary is 前端 / 服务端 / 客户端 / 中间架构, platform prefixes included, for example 「iOS客户端子任务」); 无需关注 counts as done.

Report each gap that applies:

Gaps 1 and 4 cover the user's own development subtasks: the frontend one, plus any other development subtask assigned to the user (for example the server subtask when the user carries the server, `execution-threads.md` → `Server Execution Thread`).

1. **前端子单未开始** (or 服务端子单未开始, and so on): the user's development subtask is 待办 while development has begun for that repo: the ledger records that the user approved EXECUTE for it, or its execution branch exists on `origin` with commits not in `origin/master`. Either is enough, because dev start belongs to the EXECUTE go-ahead, not to the first commit (`SKILL.md` → `Jira Coordination`). Next step: `/jira-sync-start <subtask>`.
2. **主单未进开发中**: the main ticket is 待办 while a development subtask is 开发中 / 进行中 or later. Next step: the same dev start (it links a main ticket that is still 待办). A main ticket in 待评审 or another status before development: report `主单在<status>，jira-sync-start 不联动，等主单负责人`, with no command.
3. **主单未到开发完成**: every development subtask is 已完成 or 无需关注, but the main ticket is not 开发完成 / 已提测 / 测试中 / 可以验收 / 可验收 / 已完成 / 已关闭. Next step: `/jira-sync-test <frontend subtask>` (since v1.3.0 a rerun pushes the main ticket alone, also from 待评审). If even that does not move it, the next step is the fallback in `SKILL.md` → `Jira Coordination`: the control thread asks the user once, then moves the main ticket to 开发完成 and posts jira-sync-test's notification. Never suggest 已提测, 测试中 or anything later. When the user's ends are done and an end owned by someone else is not, this is not a gap: report `等<end>子单`.
4. **前端子单落后** (or 服务端子单落后, and so on): the demand is dev-complete (or in `待测试` or later) but one of the user's development subtasks is not 已完成. Next step: `/jira-sync-test <subtask>` (`/jira-sync-start` first if it is still 待办). Report it once with gap 3 when both apply.

Every gap goes under 需要用户处理 with the command and the control thread `[title](#<session id>)`. As with the other checks, add a `claudeThreads.notes` line only when the gaps differ from the last such line.

## Pinned

Pinned shows what waits on the user. User decision 2026-12-07 (「写进规则」, after the user asked 「那么现在有了看板，是不是可以把待回复的总控换到pinned，不按需求等级来了」). It replaces the 2026-11-09 rule that pinned a `P00` demand while it was in `开发中`: the title prefix already orders every section by priority, and the MPD console's 等你处理 page lists the same items as Pinned now shows.

- **Pinned while something waits on the user.** A control thread whose ledger `needsYou` is not empty is pinned; when its `needsYou` is empty it is unpinned. Priority does not matter, but demands in `已上线` are never pinned, open items or not (user 2026-12-07: 「已上线的就别管了」, after released demands with leftover items were pinned); moving a demand into `已上线` unpins it, and MPD does not pin it again. Its execution threads come along nested under it; never pin them on their own.
- **Who.** The control thread pins and unpins itself (`set_pinned` with `self`) in the same turn as the ledger commit that changes `needsYou` (`SKILL.md` → `Brief (简报)` rule 5), and again after any `move_sessions`, because moving into a section unpins. The sweep corrects what drifted, for example when the user finished an item in an execution thread and the control thread has not run since (`Sweep procedure` step 5).
- **Only MPD's own pins.** When MPD pins a control thread it records `claudeThreads.control.pinnedBy: "mpd"` in the ledger, and removes the field when it unpins. MPD unpins only a pin it recorded. A pinned control thread without that mark is the user's: MPD never unpins it and does not move it between sections while it is pinned (moving unpins), it only reports the stage it belongs in.
- **Short list.** Pinned ignores its sort setting (background below), so it stays useful only while few demands wait on the user. An item that is no longer the user's next action leaves `needsYou` (`Brief (简报)` rule 1); a stale one keeps a demand pinned for nothing. When more than eight control threads are pinned, the sweep lists the demands with the oldest items under 需要用户处理.
- **Old P00 pins.** Pins made under the 2026-11-09 rule carry no mark. The first sweep after 2026-12-07 treats a pinned `P00` control thread in `开发中` as MPD's: it marks it when `needsYou` has items and unpins it otherwise, and reports each one once.

Background (verified 2026-11-03/06): Pinned ignores its sort setting, orders ungrouped sessions first and then grouped ones by group creation order, and `create_group` with an existing name returns that group. That is why demands are not ordered inside Pinned; pinning only what waits on the user keeps it short enough for that not to matter.

## Archiving

- MPD pins only control threads that wait on the user, so most sessions are unpinned: check `get_settings` when setting up a new demand; if `auto_archive_inactive_days` is not 0, unpinned sessions can be auto-archived, so tell the user and ask first.
- `archive_session` cleans up the worktree the session created and stops its background tasks (for example a dev server). Before archiving any session, check: does a live thread use its worktree, does the worktree hold uncommitted or unpushed work, does the session run a server a live thread uses? If any is true, move it to `保留·勿归档` instead.
- Archiving after `已上线` is the user's call: check the worktrees first, then ask.

## Brief check

User decision 2026-12-01: every control thread keeps `brief` and `needsYou` in its ledger (`SKILL.md` → `Brief (简报)`). The sweep checks them and **reports only**: it never writes or edits a brief, which is the control thread's job.

1. **Present.** No `brief` → `缺`.
2. **Fresh.** Compare `brief.updatedAt` with the last commit on `origin/master` that changed the ledger file, ignoring the sweep's own `巡检` commits. More than 10 minutes older → `过期（台账 <date> 后改过）`.
3. **Refs.** For each `needsYou` item, every id in `ref` / `refs` must exist under its `refField` (a top-level field or a dotted path; search nested lists too, see `SKILL.md` → `Brief (简报)` rule 2), or else under any of `openQuestions`, `releaseChecklist`, `testIssues`, `risks`, `preMergeReview`, `crossReview`, and be unsettled (status not 已关闭 / 已答 / 已定 / 已拍板 / 已解决 / 已完成 or the like). Otherwise → `引用失效 <ids>`.
4. **Test issues** (`references/test-issues.md`, from 2026-12-07). Open `testIssues` entries (`progress` not `测试通过` / `不修`, or no `progress` and a status that is not settled): no `progress` → `测试问题缺进度 <ids>`; `progress` before `已进 test` while every commit in `commits` is in `origin/test` (fetched in step 3) → `测试问题进度落后 <ids>`; `progress` `已构建` with fix `commits` of ours and no `deployCheck` → `没做部署后核对 <ids>`; `progress` `已构建` with a `deployCheck` of `通过` / `没法核对` and no `needsYou` item referencing it → `没提醒通知测试 <ids>`.
5. **Spine.** A demand with `codeTour.spine` (not `已上线`; an older ledger may keep it under `projects[].codeTour.spine`, as DEMO-203 did, so read there too): count the changed lines from the spine's basis to the feature branch head as `references/code-tour.md` → `Recheck when the code has moved on` does (fetched in step 3). More than about 200 with no recheck at a later basis → `需求主线该复判 <lines> 行`; in `待上线` with any changed line → the same.
6. **Sent but still listed** (from 2026-12-08, `references/dingtalk-send.md` → `See sends yourself`). An entry in `~/projects/mpd-desk/sent/<Jira>.json` with `dryRun: false`, `deliveryStatus` `delivered` and no `recalled: true`, whose `refs` match an open `needsYou` item (matched as that section says: `ask` items by `askId`) → `已发到群未关 <ids>` (a `kind: "ask"` entry → `问卷已发未关 <ids>`). The sweep does not read group messages or a requirements tool.
7. **Result.** One value per demand for the report's `简报` column: `正常`, or the findings above joined by `；`. List every non-`正常` demand under 需要用户处理 with the control thread that should fix it.

## Source check

The sweep's half of `SKILL.md` → `Requirement Source Changes`. Report only, except for writing `sourceCheck`.

1. **Snapshot.** No `sourceSnapshot` → `缺原文快照`; skip the rest.
2. **History.** Read the main ticket's changelog (Atlassian MCP `getJiraIssue` with the changelog expanded, or the issue's change history) and keep the entries after `sourceSnapshot.at` that change `description`, `summary` or attachments. Then read the main ticket's comments (`listJiraIssueComments` with `view: "evidence"`; the default view gives the author's display name but no accountId) and keep those created or updated after `sourceSnapshot.at` whose author is not our own account (`atlassianUserInfo`); they count as field `comment` (from 2026-12-08, `SKILL.md` → `Requirement Source Changes` → Comments count as requirement text).
3. **Record.** Write `sourceCheck` `{ at, changed, fields, changedAt, by }` in the ledger; `changedAt` and `by` are those of the latest kept entry or comment, in the same commit as the sweep's other ledger lines. When `changed` is already true with the same `changedAt`, leave it.
4. **Result.** One value per demand for the report's `原文` column: `无变化`, `缺原文快照`, or `改过 <fields>（<changedAt>，<by>）`. List every `改过` under 需要用户处理 with the control thread that should realign.

## Sweep procedure

Run on the daily scheduled task `mpd-stage-sweep` and whenever the user says 巡检.

1. `list_sessions` (limit 200): every non-archived session whose title contains `【总控】`; record its section and pinned state. Its execution threads are the sessions whose `startedBy` is that control thread, except non-execution child sessions: self-test threads, cross-review sessions, independent-reader sessions and tool sessions (title prefix `┆ ↳ 自测` / `┆ ↳ 交叉审查` / `┆ ↳ 独立读者` / `┆ ↳ 工具`, or ledger role 自测 / 交叉审查 / 独立读者 / 工具). List those in the report, but never judge them for `【完成】`, dev-complete, rework return, TSOps or any branch check (`SKILL.md` → `Claude Code Session Rules` 9). A child with neither marker that has never committed to the demand's feature branch is reported as 「疑似非执行子会话，待总控补角色」, not judged. Ignore sessions in `保留·勿归档`.
2. Jira (Atlassian MCP, cloudId `example.atlassian.net`): for each demand take the Jira id(s) from the title (a title may carry two, for example `DEMO-206/DEMO-207`; both must qualify). `searchJiraIssuesUsingJql` with `key in (…)` and `parent in (…)`, fields summary / status / assignee. Frontend subtask: summary contains 前端, or the assignee is <你的 Jira 名字>. Test subtask: summary ends with 测试 or contains `--测试` / 测试子任务 (not 验收).
3. Git, in each execution thread's cwd: `git fetch -q origin <branch> test master`; `git status --porcelain` (tracked changes only); `git rev-list --count origin/<branch>..HEAD`; `git merge-base --is-ancestor origin/<branch> origin/test`; the same against `origin/master`. Ledger: `~/projects/mpd-control/<Jira>/<Jira>-control.json`; without one, decide from Jira and git only and say so.
4. Decide, per execution thread, `【完成】` or not; per demand, dev-complete or not and its stage. The current section is "before"; a control thread in no stage section is "未归位". Missing or conflicting evidence: change nothing and list it under 无法判定.
5. Apply only what differs:
   - titles with `set_session_title`; keep `~/.config/dev-services/threads.tsv` (execution threads: column 2 title, column 3 session id) and `names.tsv` (control threads: column 1 Jira id, column 2 title) in sync, keeping comment lines. Control titles carry no stage marker; strip a leftover `【开发完成】` prefix.
   - stage moves with `move_sessions` on the control thread, then pin it again when `Pinned` says so (moving unpins). Add or remove `【完成】` per execution thread from its own result, and say why when removing.
   - pins follow `Pinned`: a control thread outside `已上线` with a non-empty `needsYou` that is not pinned → pin it and record `pinnedBy`; one pinned with `pinnedBy: "mpd"` whose `needsYou` is empty or whose demand is in `已上线` → unpin it and remove the mark. A pinned control thread without the mark is the user's: do not unpin or move it, report where it belongs.
   - every demand, moved or not: run the `TSOps registration` check for each execution branch (for a move into `待上线`, before moving).
   - every demand in its scope: run the `Test submission check` (report only), after the stage is settled.
   - every demand except `已上线`: run the `Jira status check` (report only).
   - every demand except `已上线`: run the `Brief check` (report only).
   - every demand except `已上线`: run the `Source check`.
   - every demand: the ledger's stage field (`Sections` → `The stage field moves with the control thread`). When the control thread moved, or `claudeThreads.control.section` or an older stage field differs from the section the control thread sits in after this run, set them to that section. Exception: a ledger with `claudeThreads.control.sharedWith` keeps its own demand's stage (`Sections` → `One control thread for two demands`).
6. Ledger: append one line to that demand's `claudeThreads.notes`, `<date> 巡检：<change>`, and write the stage field from step 5 in the same edit. Before committing, run `git -C ~/projects/mpd-control status --short`; if the file already had someone else's uncommitted edits, do not commit it, just report it. Otherwise `git add` only the demand folders you changed, commit with `【Docs】巡检：<summary>` plus a `Co-Authored-By:` line, and push, the way rule 12 of the opening list in `SKILL.md` (the ledger) says.
7. Never: transition or comment in Jira, or run jira-sync; write, edit or post a test-submission note, or edit a ledger's `testSubmission`; edit or commit business repos; delete groups or sections; archive or detach any session; pin or unpin anything except as `Pinned` says (control threads by their `needsYou`, and only MPD's own pins; the `pinnedBy` mark is written with the step 6 ledger edit). The only external write the sweep makes is the `TSOps registration` check.
8. Report one table: 需求 | 主票状态 | 前端子任务 | 测试子任务 | 各子线程 git (test / master) | 阶段 (before → after) | 提测说明 | 简报 | 原文 | 本次变更 (including the TSOps result). Then list 无法判定 and 需要用户处理 (a pinned control thread whose stage changed, a refused permission, a ledger with someone else's uncommitted edits, a skipped or failed TSOps registration, a test-submission note that is missing, unposted, stale or misses a repo, a Jira status gap, a brief that is missing, stale or has broken refs, a requirement source that changed or has no snapshot; each with the command to run and in which control thread). With no changes, still print the table and say 无变化.
