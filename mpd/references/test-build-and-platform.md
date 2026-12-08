# MPD reference: Test Build Reminder (test 构建提醒) / Test Platform Auto-Run (测试平台自动跑)

Part of the `mpd` skill (`../SKILL.md`), moved out of it on 2026-12-03 to keep the always-loaded file small; the rules are unchanged. Read this when code lands on `test`, before running `/jira-sync-test`, and when the test platform reports results or files defects. Section names mentioned here that are not in this file are in `../SKILL.md` or in another file listed in its `On-demand References`.

## Test Build Reminder (test 构建提醒)

User decision 2026-11-24 (「增加一个代码构建成功后提醒吧」, after DEMO-216): when code lands on `test`, the control thread waits for the GitLab test pipeline and tells the user when it finishes, with a desktop notification plus the messages to send.

1. Trigger: an execution thread reports a merge into `test` (a feature, a rework or a test-bug fix). First confirm `origin/test` contains the feature branch (`git merge-base --is-ancestor`), as usual.
2. Wait: for each repo merged, run `scripts/wait-test-pipeline.sh <execution repo dir> origin/test` (this skill's directory) with Bash `run_in_background: true`. It looks up the pipeline for that commit on `test` with `glab api` every 30 seconds, for up to 40 minutes. Exit codes: `0` success, `1` failed or canceled, `2` timeout or no pipeline, `3` glab or git error. Its last line starts with `RESULT`. The harness wakes the control thread when it exits; never wait in the foreground and never poll it yourself.
3. On success:
   - `PushNotification`, one line: `【<Jira>】<repo> test 构建成功，可以通知测试了`.
   - If the user has already confirmed this round's test submission and every repo merged in this round has now succeeded, run `/jira-sync-test` now (`Jira Coordination` → Timing); the main ticket reaching 开发完成 starts the test platform's run (`Test Platform Auto-Run`).
   - In the control thread, give the user ready-to-send drafts for whoever is waiting: the tester (what to retest), other ends (for example a client that must change an entry URL), and the gate receipt `已修复待回测` for test-bug fixes. Take them from the ledger's open items, the Handoff Report and `releaseChecklist`.
   - It is condition 1 of the rework return in `references/sidebar-stages.md` → `Move it back the same way it left`. Since 2026-12-07 the demand leaves `开发中` without waiting for the tester's confirmation; check the other two conditions in this turn.
   - Test issues fixed in this round: set `progress` to `已构建` and add the 「告诉<测试>…可以在 test 复测了」 `needsYou` item, with the ready-to-send text as its `message` (`references/test-issues.md` rule 3). The draft for the tester above is that item's message. A small fix with a Jira bug gets the fix comment and 已解决 instead, without asking, and goes to `已通知测试` (`references/test-issues.md` rule 9).
4. On failure, cancel or timeout: `PushNotification` with the pipeline link. Send the link and the failing job's name to the execution thread that merged; the control thread does not fix it. Never retry, rerun or trigger pipelines.
5. Exit `3`: tell the user (for example `glab auth status` fails) and give the pipeline list link instead.
6. Record the pipeline id, commit and result in the ledger (`claudeThreads.notes`).

## Test Platform Auto-Run (测试平台自动跑)

Team notice 2026-12-01: when the main ticket reaches 开发完成, the test platform TestFlow (`https://testflow.example.com`; projects 国内 `<国内项目 id>`, 海外 `<海外项目 id>`) generates and runs the demand's cases by itself. MPD waits for that run instead of starting runs by hand.

**How the platform works** (its own guide, `https://testflow.example.com/guide?tab=flow`, read 2026-12-02; user decision 「都做」):
- **Automatic** only when all three hold: the project has 自动跟进提测 and 自动缺陷处理 on (国内 has both, judging by its 自动 rows), the main ticket enters 开发完成 **for the first time**, and nobody pulled the demand into the platform by hand before. It then generates and runs one round and files defects to Jira itself: one bug per cause, linked to the demand, assigned to a development subtask's assignee, status 待办, no DingTalk message.
- **Retest:** 30 minutes after a platform defect is set to 已解决, it reruns the failed cases, at most 3 times, then closes or reopens the defect. A defect marked 不修 or closed by someone counts as passed and is not retested.
- **Done:** when no case is a defect and at least half pass, it moves the main ticket 开发完成 → 已提测 and @s the testers on DingTalk. 3 retests with defects left, 7 days unfixed, under half passing, or a defect it cannot file: it stops and @s the developers.
- **Pulled by hand** (the 添加人 column shows a person, not 自动): never discovered automatically. After the main ticket reaches 开发完成, a person has to run it and click 提缺陷; retest and 已提测 then follow automatically.
- **Only at 开发完成.** Once the main ticket leaves 开发完成, defect follow-up stops for good: no more filing, retests or 已提测, and moving it back does not resume it.

- **Do not start runs.** No 全部重跑, 跑未通过, 选中重跑 or 单条重跑 for the demand, and never turn on 自动跟进. 全部重跑 and 跑未通过 post to DingTalk groups under the owner's account. One case may be rerun only to check a suspected false alarm, and only after the user says yes.
- **Never file defects from the platform.** Do not click 「提缺陷到 Jira」. A real defect goes through the usual path: dispatch to the execution thread, or the user files it. Defects the platform filed itself are handled below.
- **Hand-pulled demands.** Record `mode` in `testPlatform` (`auto`, or `manual` when a person pulled it). For a `manual` demand, when its main ticket reaches 开发完成, put a `needsYou` item saying someone has to run it on the platform and click 提缺陷; MPD does not click.
- **Platform defects.** Each Jira bug the platform filed is triaged like a `defect` case below, with its key on the `testPlatform` item (`jira`). A real one goes to the execution thread; mark it 已解决 only after the fix is merged into `test` and that test pipeline succeeded (`Test Build Reminder`), since the retest starts 30 minutes later and a retest on old code uses up one of the three. A false alarm or a won't-fix is set to 不修 or closed with the reason as a comment, after the user's yes. Bugs assigned to someone else are reported, not moved.
- **Fix MRs from the AI 修 bug 平台: merge them, never redo them.** The AI 修 bug 平台 (`https://autopilot.example.com`) picks up platform defects and opens fix MRs. Frontend MRs target the demand's development branch; server MRs go to the server's owner. It then pings the owner on DingTalk until the fix is in `test`. User decision 2026-12-07, after DEMO-226: 「它改好了，我们就别改了」, then 「计入mpd规则」, then 「我意思是AI改了的，不要重新改，只合并即可」.
  - **Its fix is the fix.** When a defect already has such an MR and our own fix is not in `test` yet, do not write or dispatch a fix of our own, and do not offer the user a choice between the MR and a rewrite. Dispatch the merge instead.
  - **How it is merged.** It goes through the execution thread like any merge; the control thread does not merge it.
    - The user authorizes in that thread. Its `needsYou` item is that authorization.
    - The thread merges the MR, or the user clicks merge in GitLab.
    - It pulls the branch, runs the pre-merge checks and the scope check, then merges into `develop` and `test`.
    - The merge commit the MR adds to the development branch is expected. When the merge preflight flags it, say so to the user.
  - **The pre-merge checks are the review.** If they fail or the MR conflicts, the execution thread stops and reports. The control thread puts that in front of the user, who decides. Do not rewrite it on our own.
  - **Ledger.** Record the MR on the `testPlatform` item (`autopilot`) and its commits in the `testIssues` entry's `commits`.
  - **Our fix reached `test` first** (DEMO-227, DEMO-228): the AI MR is a duplicate. After the user's yes, reply 已被替代 on the Jira bug and close the MR unmerged, so nobody merges it by mistake and the platform stops pinging.
  - **MRs in repos that are not ours**, such as server MRs, are reported to the user. MPD neither merges nor closes them.
  - **Why.** In DEMO-226 the control thread recommended rewriting MR 31 on a wrong belief: it thought `maxlength` already capped the textarea, but Element Plus 2.5.0 does not bind it there. The execution thread wrote and committed its own fix, which was thrown away when the user saw the MR was ready.
- **Leave the main ticket at 开发完成 while the platform follows up.** MPD never moves it then; if a person or another end's tooling moves it, report that the follow-up has stopped.
- **Reading the results.** When the user asks (「看自动跑结果」), or in the control thread's next turn after the run should be done, read the demand's cases and runs in the user's signed-in Chrome (Claude in Chrome), read only. Record a summary in the ledger's `testPlatform`: `{ "readAt", "runAt", "mode", "followUp", "total", "passed", "items": [{ "id", "case", "verdict", "check", "result", "jira" }] }`, every item with a stable `id`; `followUp` is the platform's state as shown (such as 等开发修复缺陷, 需人工处理, 已改成已提测, 自动跟进中断).
- **Triage, case by case.**
  - `defect`: first compare the run time with when the code reached the test environment (the pipeline time from `Test Build Reminder`). A run before deployment is not a finding; say so and wait for the next run. When the platform filed a bug from such a run, check the claim against the deployed code; if it does not reproduce there, set the bug 已解决 so the retest runs on the deployed code. Otherwise check the claim against the code or a self-test rerun. A real bug is dispatched to the execution thread like a self-test finding, or, when the AI 修 bug 平台 already has a fix MR for it, its merge is dispatched instead (`Fix MRs from the AI 修 bug 平台`); a false alarm is recorded with the reason.
  - `unclear` (需求待确认): match it with `openQuestions`. Already there: link the case to that question. New: add a question with an id.
  - `env`, `manual`, `data`, `limit`, `incomplete`, `stopped`: list them; act only when one blocks a release item or the user asks.
- **What it does not cover.** Layout, flicker, images, copy, migration of old data and cross-repo permission registration stay with the self-test, code review and pre-merge checks (in the 2026-12-01 review it caught none of the 14 problems testers and our self-tests had found).
- **Brief.** A defect or 需求待确认 the user must decide goes into `needsYou` (`Brief (简报)`).
