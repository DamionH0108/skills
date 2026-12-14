# MPD reference: Test Issue Progress (测试问题交付进度)

Part of the `mpd` skill (`../SKILL.md`). Read this when you record a problem or suggestion from testing, whatever its source (the gate, a Jira bug, a real test-platform defect, the user pasting it), and every time one moves. Section names mentioned here that are not in this file are in `../SKILL.md` or in another file listed in its `On-demand References`.

User decision 2026-12-07 (「写进规则并改看板」). The user had asked 「测试丢一个bug或者优化建议之后，我们改完之后怎么知道交付了，到测试了」. A check of the ledgers found three problems:

- Each `testIssues` status was free text, and the console guessed from words. Any 「已合」 counted as 等测试复测, including fixes only in `develop`.
- DEMO-220's F17 still read 「待用户定」 after its fix reached `test` (f0e1003), so the console counted it as 没修.
- Nothing recorded whether the tester had been told. DEMO-218's T9–T11 all ended 「test 流水线成功；未在 test 回归」.

The gate's 已修复待回测 receipt did not fill the gap either: the gate log held one item, because most problems arrive as Jira bugs or pasted by the user.

## Fields

Every `testIssues` entry carries, besides `id` (stable, never reused; gate items keep their `gateId` too), a summary, `source` and the free-text `status` (the story, as before):

- `progress`: exactly one of the values below. This is what readers count; `status` explains it.

  | `progress` | Means | Set when |
  | --- | --- | --- |
  | `待你定` | A suggestion, a scope change or 「is this even a bug?」, waiting for the user (or product through the user) | recorded; it also has a `needsYou` item |
  | `已派发` | An execution thread is fixing it, or it is queued for one | dispatched or queued |
  | `待你审` | Fixed in the execution thread; waits for the user's review and merge go-ahead | the thread reports the fix (`G-… 已修复待审` or its own report) and the control thread has looked at the diff. A small fix skips this step (rule 9) |
  | `已进 test` | Every commit in `commits` is in `origin/test` | after the merge, checked with `git fetch` then `git merge-base --is-ancestor <sha> origin/test` in that repo |
  | `已构建` | The `test` pipeline that contains the fix succeeded: it is deployed on the test environment | `Test Build Reminder` reports success. The deployed check (rule 10) runs at this step, and the issue stays here until the tester is told |
  | `已通知测试` | The tester knows what to retest, where, and from which commit | the message reached the demand group (the console's 「发到群」 or the user posting it there by hand, `SKILL.md` → `Brief (简报)` rule 9), the user says it was sent elsewhere, or the platform's own retest started (below) |
  | `测试通过` | The tester or the user confirmed it, or the control thread verified it on the test environment | confirmed |
  | `不修` | Closed without a fix: not a bug, won't fix, duplicate, not this demand, or the user declined the suggestion | decided, with the reason in `status` |

- `commits`: the fix commits, `["<repo>@<sha>"]`. `<repo>` is the folder name under `~/projects`, as in `projects[].repo`. `<sha>` has at least 9 characters. List the commits on the feature or hotfix branch, not the merge commits on `develop` / `test`. Add them as soon as the thread reports the fix (`待你审`), before anything is pushed: the console shows each commit's diff from the local repo, so an unpushed commit can be read while the user decides.
- `owner`: who fixes it. `前端` when the fix is ours (in a repo of `projects[]`). Otherwise the other side and the person: `服务端（张三）`, `产品（…）`. Both sides: `前端 + 服务端（…）`. A missing `owner` reads as `前端` (older entries). Set it when the issue is recorded, and change it when the fix moves to another side. Rule 8 says how someone else's issue moves.
- `progressAt`: when `progress` last changed, `YYYY-MM-DD HH:MM`. Use the same time as `brief.updatedAt` in that commit (`Brief (简报)` rule 5: from git, never the system clock).
- `notified`: who was told, how and when (「12-07 王五，钉钉」), set together with `已通知测试`.
- `deployCheck`: the check on the deployed test environment (rule 10): `{"session", "round", "at", "pipeline", "basis", "result", "evidence"}`. `session` is the self-test session's `local_…` id, `basis` how the page was shown to be this build, `result` one of `通过`, `不通过`, `没法核对` (with `reason`), `evidence` the round's notes folder. `at` follows the `progressAt` rule. A later round's check replaces it; the story stays in `status`.
- `missed`: why our own self-test did not catch it, and the case that will next time (rule 11): `{"why", "how", "case", "lesson"}`.
- `fastTrack`: set when a small fix went to `test` without the user's review (rule 9): `{"at", "head", "files", "lines", "checks", "scope", "review"}`, plus `revertedAt` if the user had it reverted.

## Rules

1. **Move on evidence, in the same commit.** Change `progress` in the ledger commit that records the event, and update `brief` / `needsYou` and the pin in that commit and turn (`Brief (简报)` rule 5). Never jump a step because it is "surely done": `已进 test` and `已构建` are checked as the table says.
2. **Reopened.** When the tester (or the user, or a retest) says it is still wrong, set `已派发` again, say why in `status`, and keep the old commits in `commits` next to the new ones.
3. **Telling the tester is the user's item.** At `已构建`, once the deployed check passed or could not be run (rule 10), add one `needsYou` item per tester and build round:
   - `do`: 「告诉<测试>：<ids> 可以在 test 复测了」
   - `refField`: `testIssues`; `refs`: the ids built in this round
   - `message`: ready to send: what to retest, the environment, the commit, and the steps when they are not obvious
   - `who`: the tester
   Put the tester's name in `to`, so the group message @s them. The console offers 「发到群」 for it. Once the send shows up (`references/dingtalk-send.md` → `See sends yourself`) or the user says it was sent elsewhere, set `已通知测试` and `notified`, and remove the item in the same commit. Fixes of real test-platform defects need no item: once the deployed check passed and the control thread sets the platform's bug to 已解决 (`Test Platform Auto-Run` → `Platform defects`), set `已通知测试` with `notified` 「测试平台 30 分钟后自动复测」.
4. **Suggestions.** An optimization suggestion from testing starts at `待你定`, with an `openQuestions` or `needsYou` item as `Gate Intake` says. Once the user agrees, it moves like a bug (`已派发` …). If they decline, it moves to `不修`.
5. **Gate receipts follow progress.** `已派发` → receipt 已派发. `待你审` → 已修复待审. `已构建` with the deployed check passed (rule 10) → 已修复待回测, with commit, branch and environment (`Gate Intake` step 6). Once every entry with that `gateId` is `测试通过` or `不修` → receipt 关闭, with each id's result (and the reason for 不修); the gate then closes its item. A gate forward can be split into several entries (one `gateId`, several ids), so check all of them. User decision 2026-12-07 (「改，加上」): nothing told the gate when a fix was confirmed, so DEMO-208's G-20261123-01 still read 已派发 in the gate two weeks after the demand was released.
6. **Rework return.** A demand that went back to `开发中` for test issues leaves it once our part of the rework is done, without waiting for the retest (user decision 2026-12-07): every fix is `已构建` or later and self-tested, including the deployed check (rule 10), and every issue is `已构建`, `已通知测试`, `测试通过` or `不修`, or waits only on someone else with no frontend code to write yet. The exact conditions and the target stage are in `references/sidebar-stages.md` → `Move it back the same way it left`.
7. **Backfill.** Open entries (not `测试通过` / `不修`) get `progress`, `commits` when there was a fix, and `owner` when the fix is not ours, the next time the control thread updates the ledger. Settled entries may stay as they are. Readers fall back to guessing from `status` only for entries without `progress`.
8. **Someone else's fix.** When `owner` does not contain `前端`, the fix is not ours. User decision 2026-12-08 (「改，也写进规则」): DEMO-203's T5 is a server bug fixed in notify-api MR 8, and the console's gate panel read 「台账里还没记修复提交」 for it, as if we had missed a commit. Only DEMO-203 and DEMO-218 had written an `owner`, each in its own wording.
   - `commits` stays empty. Their commits live in their repo and are not ours to review. Write their MR or branch in `status`, e.g. 「notify-api MR 8，待张三合并」.
   - `progress` uses the same ladder, without `待你审`:
     - `已派发` while they fix it: it was handed to them, or the Jira bug is assigned to them.
     - `已进 test` / `已构建` when they say so, or Jira or the MR shows it merged and deployed. We run no git check on their repo, so name the source in `status`.
     - `已通知测试` and `测试通过` as for ours. Rule 3's `needsYou` item is added only when the user is the one to tell the tester. When the other side told the tester itself, set `已通知测试` once they say so.
   - Waiting on them is not the user's item. Add a `needsYou` item only when the user has to chase them or decide something.
   - At `已派发` it waits only on someone else, so it does not hold a rework in `开发中` (rule 6).
   - If frontend code turns out to be needed too, change `owner` to `前端 + …`, and our part follows the usual ladder.
9. **Small fixes go to `test` on their own (小修复自动进 test).** User decision 2026-12-08 (「改，小修复自动进 test」). Asked whether the gate could 自动下发, the answer was that dispatching already was automatic (since 2026-11-16). What still waited on the user was every fix's review and merge go-ahead, then the Jira write-back and telling the tester, even for a one-line fix. Examples: DEMO-218's 「决定隐藏退款金额列（f0e1d2001）合不合 develop、test」 sat in 等你处理. The gate log held three items; most bugs reached the control threads directly.
   - **Which issues.** All of these:
     - a bug, not a suggestion, and never `待你定`;
     - `owner` 前端;
     - fixed by one execution thread in one frontend repo (server repos always take the normal way);
     - on a branch that has already been merged into `test`, so this is a fix, not the first merge;
     - not reopened (rule 2) after an earlier small-fix merge. Once a small fix comes back, that issue goes the normal way.
   - **Which changes.** The control thread checks all of these on the diff from the scope check's `base` to `head`:
     1. `scripts/scope-check.sh` exits `0`: no shared code, planned or not.
     2. At most 5 files and 80 changed lines (added plus removed, from the scope check's `FILE` lines), not counting test files (`*.test.*`, `*.spec.*`, `__tests__/`).
     3. No dependency, build, environment, CI, route-registration or permission-configuration file. For example `package.json`, a lockfile, `.env*`, `*.config.*`, `.gitlab-ci.yml`, or a router or menu-permission file.
     4. No change to an API request or response (endpoint, parameter, field), and nothing beyond the reported bug: no 顺手 changes to copy, layout or behaviour.
     5. `scripts/premerge-checks.sh` gives `RESULT pass … dirty=no` at that `head`. `/code-review high` and the TSOps checklist leave nothing open: every finding fixed and the checks run again. A finding kept as 不改 means the normal way.
     6. The execution thread reproduced the bug before the fix and checked it after, and its report gives the steps and the result. The control thread read the diff and it fixes exactly the reported problem.
     When any item fails or cannot be checked, take the normal way (`待你审` and a `needsYou` item), and say in it which item failed.
   - **Then.**
     1. Record `fastTrack` on the entry (Fields above) in a ledger commit.
     2. Send the execution thread one message, first line 「【小修复自动进 test】<ids>」. Quote the user's decision above, name the `head`, and say: merge into `develop` and `test` only, through the merge subagent (`Context Budget` → 收尾交子代理); stop and report on a red preflight or pre-push check, a conflict or a dirty tree. That message is the user's authorization for this merge. It never covers `pre`, `master` or any other branch.
     3. When the merge is reported, check it as usual (`RESULT` line, `git merge-base --is-ancestor`) and set `已进 test`. If the merge stopped, the issue goes the normal way: `待你审` with a `needsYou` item saying why.
     4. Send one `PushNotification`: 「【<Jira>】小修复已自动进 test：<ids>（<repo>@<短 sha>），要撤回在总控说」. Mention it in `brief.now`. No `needsYou` item.
     5. `Test Build Reminder` as usual. At `已构建`, once the deployed check passed (rule 10), for each small fix with a Jira bug: comment on the bug and move it to 已解决, without asking (the decision above covers these two Jira changes only). The comment says what was fixed, the commit, the environment (test) and how to retest. Then set `已通知测试` with `notified` 「Jira 评论 + 已解决（<日期>）」. A fix without a Jira bug gets rule 3's 「告诉<测试>…」 item as usual. Gate receipts follow rule 5; there is no 已修复待审 for a small fix.
   - **Undo.** When the user says 撤回 for an id: dispatch the revert to the execution thread (revert its merges on `develop` and `test` with the usual merge flow). Comment on the Jira bug and move it back to 进行中. Set `progress` to `待你审` and add `revertedAt` to `fastTrack`. From then on that issue goes the normal way.
10. **Check on the deployed test environment before the tester is told (部署后核对).** User decision 2026-12-08, in DEMO-218's control thread: the user asked 「话说回来，我们现在推完构建完会自测一遍吗」, then decided 「补测，并写进规则」. Until then the execution thread checked a fix locally (or from a local page against the test API), and once the pipeline succeeded the tester was told straight away; nobody opened the deployed page. DEMO-218's T19 (f0e1d2002, pipeline 541492) went to the tester that way, and its check was made up afterwards in 自测R7.
    - **When.** Every `Test Build Reminder` success that contains fixes of ours (`owner` contains `前端`): bugs, small fixes, platform defects, the fix after a failed retest. It is due in the turn that reports the success. One check covers every issue built in that round. Someone else's fix (rule 8) needs none from us.
    - **Who.** A new self-test session (`references/self-test.md`: every round in a new session; its worktree, Claude in Chrome and `Test-environment data` rules apply), named as the next round, `┆ ↳ 自测R<n>｜<repo>`. Retesting one or two known cases is a rerun round: Sonnet 5.5 + `medium`. Cases still to be written, or a fix that changed more than the report, make it a design round: Opus 5.5 + `high`.
    - **What it does.**
      1. Before testing, confirm the page serves this build: a version or build stamp, an asset hash, or a field or behaviour only the new code has. Write which in `basis`. If it still serves the old build, look again a few minutes later, at most 3 times within about 15 minutes, then stop and report 「test 上还是旧版本」.
      2. Run each issue's retest case: the case in `missed.case` when the entry has one (rule 11), otherwise the reported steps and expected result; plus a nearby case the fix could have broken when the report or the diff names one.
      3. Take one key screenshot per case into the round's notes folder (`<Jira>-自测-<date>/`), and report the result per issue to the control thread. Retire the session as for any round.
    - **Record** `deployCheck` on each entry (Fields above) in the ledger commit that records the result, and the round's usage as for any self-test round.
    - **It is a self-test round in every way**, so on a demand with a code tour pass 2 is due when it ends (`references/code-tour.md`): fill in its 验证情况 and update only the chapters the new commits touch. Without it, fixes the execution thread verified only locally never reached the tour: DEMO-218's tour body stayed at f0e1d2001 (12-02) through 24 later commits (T6, T11–T19, DEMO-230).
    - **Then, by result.**
      - `通过`: now come rule 3's item (its `message` may say the fix was checked on test), rule 9's Jira comment and 已解决, a platform defect's 已解决 (`Test Platform Auto-Run` → `Platform defects`) and the gate's 已修复待回测 (rule 5).
      - `不通过`: the fix is not done. Reopen it (rule 2: `已派发`, with the evidence in `status`) and send the evidence to the execution thread. Nobody tells the tester and Jira is not touched; a small fix goes the normal way from then on. Send one `PushNotification`: 「【<Jira>】<ids> 在 test 上核对没过，已退回执行线程」.
      - `没法核对` (the case needs a client build, a payment, or an account or data the session may not use, or the page stayed on the old build): add rule 3's item anyway, with the reason in its `do`: 「告诉<测试>：<ids> 可以在 test 复测了（没在 test 核对：<原因>）」. A small fix's Jira and a platform defect's 已解决 then wait for the user's word.
    - **Told before the check** (as with T19): run it anyway, and tell the user at once if it fails, so they can warn the tester.
    - **Not the first submission.** Before a test-submission preview the latest self-test round already has to cover the code in `test` (`references/self-test.md`); this rule is for fix rounds.

11. **What our self-test missed goes back into the self-test (漏测补用例).** User decision 2026-12-14 (「那先补上吧」), after the user asked whether messages passing between testers and threads are AI 自迭代. They are not, until a bug someone else found changes what the next self-test does.
    - Why: control threads already worked out why a bug got past the self-test, but wrote it only in their own ledger, where no other demand reads it. DEMO-224's 自测R2 ended with 「以后测站内跳转要整页打开后第一跳就进目标页」 in a one-off field. Meanwhile the same kinds of bug kept coming back: from 12-11 to 12-13 testers and the test platform reported a fixed bar covering content on two demands (DEMO-225's T1, DEMO-224's T5), and a fixed value shown as a code, a number or a blank had reached testers on two demands before that (DEMO-235's T3; DEMO-218's T1 and T13).
    - **Which issues.** `owner` contains `前端`, someone outside our own checks found it (a tester, the test platform, a colleague, the user), it is fixed, and it was received from 2026-12-14 on. Not the ones our self-test, independent reader, cross-review or pre-merge review found, and not `不修`.
    - **When.** In the ledger commit that records the fix (`待你审`, or `fastTrack` for a small fix), so the deployed check (rule 10) already runs the new case. An entry that was past that point when this rule came: in the next ledger update.
    - **What the control thread does:**
      1. Find out how the self-test treated it: search the case list (`<Jira>/selftest/`) and that round's results and evidence. Do not guess. Write `how` in one sentence with the case id, for example 「V10 只看了停到底的位置，没看滚动途中」.
      2. Set `why`:

         | `why` | Means | Then |
         | --- | --- | --- |
         | `没写用例` | No case covered it | write one |
         | `用例太窄` | A case existed, but its conditions, steps or what it looked at were too narrow | widen it, or add one next to it |
         | `跑法不对` | The case was right but run in a way a user would not (a script jump, a reused tab) | put the way to run it into the case |
         | `没跑` | The case was on the list and never ran | `case` is its id; it runs in the deployed check |
         | `修复带出` | A later fix brought it, and what it touched was not measured again | add a case that measures it again |
         | `不算漏测` | A suggestion, a changed requirement, or something we cannot test (a client build, a payment) | say which in `how`; no case, no lesson |
      3. Add or change the case in the demand's case list: steps from the execution thread's reproduction, expected result, requirement source 「漏测 <id>」. Put its id in `case` (several: 「V10b、V24」).
      4. Record the lesson for other demands in the ledger repository's `selftest-lessons/`, one file per kind of miss. Run `scripts/selftest-lessons.py --control <ledger repo> list` first. When a lesson fits, add one line to its file; otherwise create `<slug>.md`. Put the slug in `lesson`. Leave `lesson` out when the miss is about this product's own rules and would help no other demand. The file goes into the same commit as the ledger:

         ```text
         ---
         name: 固定在屏幕上的条、按钮盖住页面内容
         when: 什么样的页面或改动适用，一句
         check: 具体怎么测、看什么，两三句，不写需求名
         since: 写进清单的日期
         ---
         - <收到日期> <需求号>/<id> <why>：<一句话，怎么漏的>
         ```
    - **Came back.** When the lesson was already in the list (`since` is earlier than the new line), the list did not stop it. Find out why before you close the step: this demand's round never read the list, the lesson was marked 不适用 wrongly, or `check` is too vague. Sharpen `when` or `check` in the same commit.
    - **Keep the list short**: about 30 lessons at most. Widen one that fits before adding a new one. Write `check` so a Sonnet self-test thread can follow it without knowing the old demand. No colleague names, accounts or customer data.
    - **Who reads it.** Every self-test design round (`references/self-test.md` → `The case list comes first in every design round`). Later rounds on the same demand run the `missed` cases again when the new commits touch that page or component.
    - **Check:** `scripts/selftest-lessons.py --control <ledger repo> check <Jira>` lists what is still missing and ends with a `RESULT` line. Run it before that commit; the sweep runs it for every demand, and the weekly retro reads `stats` to see which lessons came back.

## Readers

- The MPD console (`mpd-desk`) counts each demand's issues by `progress` on its card: 没修, 修好未进 test, 已进 test 未告诉测试, 等测试复测. Someone else's issue at `已派发` counts as 等别人修, in grey, not as 没修.
- On the demand page, each issue shows its steps and its commits. For each commit it shows what the local git says: whether it is in `origin/test`, and whether the last successful `test` pipeline contains it (with `glab`, like the console's test-build panel). Click a commit to open its diff.
- The console flags a `progress` that is behind git (the commits are already deployed) or ahead of it (`已进 test` but a commit is not in the local `origin/test`, which can also mean the local copy has not been fetched).
- The sweep reports the same gaps in its `Brief check` (`references/sidebar-stages.md`).
- The console marks an issue with `fastTrack` (and no `revertedAt`) 自动进 test, on the demand page and in the gate panel, with the checks in its tooltip.
- The console's gate panel shows, for each gate item, the ids, `progress` and `commits` of the entries with its `gateId`. The card's status follows that `progress` when the gate log is behind (the gate only hears of 已派发, 已修复待审, 已修复待回测 and 关闭). An item whose entries are all `测试通过` / `不修` moves to the panel's 已结束 list even before the 关闭 receipt arrives. An item whose entries are all someone else's reads 等<side> (等服务端) while they are `已派发`, and 「<owner>修，提交不记在我们台账」 instead of 「台账里还没记修复提交」.
