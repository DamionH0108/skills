# MPD reference: Joint Self-Test

Part of the `mpd` skill (`../SKILL.md`), moved out of it on 2026-12-03 to keep the always-loaded file small; the rules are unchanged. Read this before any self-test round and before starting or messaging a self-test thread. Section names mentioned here that are not in this file are in `../SKILL.md` or in another file listed in its `On-demand References`.

## Joint Self-Test

When the user asks to self-test a page, flow or end (or before ready-for-test), run a joint self-test by default. The control thread and the relevant execution threads test the same scope independently and at the same time, and the control thread merges the results. Separate passes catch different problems. In DEMO-201, the admin thread found a regex that the frontend accepted and the server rejected, which the control thread missed. The control thread found layout and wording gaps that the thread missed.

Split:

- Control thread: the end-to-end flow across ends (for example H5 submit → admin data page → matching), and checks that the data agrees on every end.
- Each frontend execution thread: its own pages, item by item against Jira. Cover fields, copy, states, validation, empty and error states, and both mobile and desktop widths.
- Server execution thread (when the scope touches the server): API-level checks. Cover validation, idempotency, state transitions, error codes and HTTP status.

Rules:

- Test against Jira first, then the agreed contracts. Record every Jira mismatch; do not treat the current implementation as correct just because it exists.
- Test only. No code changes or commits during the self-test. Fixes are dispatched afterwards, once the user decides.
- Each party uses its own data with its own name prefix, for example 「自测-」 for the control thread, 「【admin自测】」, 「【h5自测】」, 「【api自测】」. No party touches another party's data. Record the original values before a temporary change to your own data (for example making a draft active), and restore them afterwards.
- Real credentials (phone number and SMS code, tokens) are entered only by the user. Each session's browser pane keeps its own login state, so tell the user exactly which session's pane to log in to.
- Dispatch only to idle threads, one task per thread at a time. If a thread is waiting on the user, say so and queue the task in the ledger.
- Each party reports in this shape:

```text
测试范围：
结果表（测试项 / 结果 / 证据）：
与 Jira 不一致：
发现的问题：
造的数据：
```

- Before relaying, the control thread checks the key claims itself: the diff, a rerun, or an API readback. It then merges everything into one list in three groups (Jira mismatches, bugs, decisions needed), records the list in the ledger, and asks the user which items to fix.

### Self-test thread (自测线程)

User decision 2026-11-20 (DEMO-208): 「自测是很重要的一件事，比开发都要重要」「写进 MPD 规则吧」. Every demand gets an independent self-test thread under the control thread. It tests; it never builds. Background: in DEMO-208 the control thread skipped the joint self-test before ready-for-test, and it misread unused copy keys as rendered tabs. The designer caught that error, not a test pass.

When and how many:

- Create it when the first execution thread enters EXECUTE, and at the latest before the first ready-for-test. Do not skip it for small demands. A single-project demand still gets one.
- One per demand by default, covering every end end-to-end. Split by **how** you test, not by repo.
  - Add a second only for a different test surface: a native client tested in a simulator or client app; a heavy API suite (validation, idempotency, error codes); or two heavy, independent UIs that share no data.
  - Keep it to 2–3 at most.
  - Name them `┆ ↳ 自测｜<repo>`, or `┆ ↳ 自测-前台｜…` / `┆ ↳ 自测-接口｜…` when there are several.
- Model: every self-test session runs on `claude-sonnet-5-5`, effort `medium` (user decision 2026-12-10, 「做吧」 to the token plan; this replaces the 2026-11-20 split of Opus for design rounds and Sonnet for reruns). Pass both to `start_session` every time. This overrides the execution-thread default only for self-test threads.
  - Sonnet writes the case list, runs it, retests and records. Judging a failure stays with Opus: the thread reports the evidence (steps, expected, actual, screenshot) and moves on to the next case; the control thread decides whether it is a problem. An Opus self-test session only when the user asks for one.
  - Why: under the old split, every self-test session from 12-04 to 12-10 ran on Opus `high` (each round was treated as a design round; Sonnet made 63 of about 15,000 calls in MPD sessions), and self-test was 15% of what the demands cost that week.
- Register it like any execution thread: `threads.tsv`, ledger `claudeThreads.execution` with role 自测. Send the updated roster to every existing thread.
- It is a non-execution child session (`Claude Code Session Rules` 9; user decision 2026-11-20): no `【完成】`, not counted toward dev-complete, skipped by `TSOps registration` and the branch-based sweep checks. Identify it by the title prefix `┆ ↳ 自测` or the ledger role 自测.

Environment and tools:

- Give it its own read-only worktree cut from the demand's feature branch (`start_session` with `use_worktree: true`, `source_branch` = the feature branch). Never point it at an execution thread's worktree. It tests the deployed test environment; it reads code only to know what to expect. For changed existing behaviour it also runs the old-behaviour cases on the local baseline that the execution thread serves (`Changing Existing Code`).
- Browser: **Claude in Chrome by default** (user decision 2026-11-25, DEMO-210: 「自测在claude in chrome 里」). It runs in the user's real Chrome, which is usually already signed in to the test environment, so no Playwright login window is needed.
  - Read the `anthropic-skills:chrome-browser` skill before the first browser step.
  - Work in a new tab. Never touch or close the user's other tabs, never sign out, never clear cookies. If the page is not signed in, ask the user in the self-test thread to sign in in that tab.
  - Change widths with `resize_window` (for example 1920 / 1440 / 1024) and restore the original size afterwards. Close the tabs it opened when done.
  - The signed-in account's own settings (saved filters, column settings, drawer conditions, local storage) count as its own data under `Test-environment data` below: record the original value, restore it, read it back.
  - Write the browser choice into the self-test prompt itself. The auto-mode permission check may block the control thread from telling a running session to switch to the user's Chrome; then the user gives that instruction in the self-test thread.
- Playwright (personal runtime `~/.codex/tools/frontend-e2e-runtime`, the `personal-playwright-e2e` / `frontend-e2e` skills) is only a supplement for what Chrome cannot do: other engines (WebKit, Firefox), fresh-visitor cases with no cookies or storage, phone / tablet emulation (including an iPad that sends a Mac UA), and rounds that need several continuous recordings (`Recordings` below).
  - Use it only when those cases are in scope, and ask the user first, since it needs its own login. Keep it headless, never install it into the repo or install engines system-wide.
  - When the user skips it, record the uncovered engines and devices under `没测到的及原因`.
- Record the evidence. User decisions: 2026-11-20 「能不能以视频的方式记录在自测线程里。我后面好核对细节点是否走完」; 2026-11-27 (DEMO-203) 「OK+」 to a key screenshot per case, a report page and control-thread checks, after the user asked 「那自测我审查会完整吗」. The 11-20 wish, to check that every step was done, is now served by the key screenshots and the report page, not by GIFs.
  - **Pass or fail is decided from screenshots and recorded data, not from recordings.**
    - Every case gets at least one key screenshot at the moment that shows its result, passes included.
    - Requests, rendered text and computed styles are captured as data: `read_network_requests` / `read_console_messages`, DOM text, JSON from page hooks.
    - Name the files by case id.
  - Tracking events, experiment and flag requests, and timings come from the recorded network evidence.
  - **Recordings** explain a result; they do not prove it. Record one only when:
    - the behaviour depends on timing: late responses, when a loading hint ends, animations, double clicks; or
    - someone else will watch it: a before / after pair in the code tour, a bug reproduction for testers or the server side, a product demo.
    - A problem whose before and after a screenshot cannot show (timing, animation, an interaction) is recorded in the round that finds it: once the fix is in, the 修复前 clip can no longer be made (`Fix comparison` below).
  - How to record:
    - **Several clips in one round:** Playwright `recordVideo` plus a trace. It runs in its own browser, does not occupy the user's Chrome, and one login covers the round. Ask the user first, as above.
    - **One or two clips while the user is at the computer:** tab-share recording in Claude in Chrome.
      - A page button calls `getDisplayMedia({ preferCurrentTab: true })` and `MediaRecorder` (mp4 avc1, else webm), and posts the file to a local receiver on 127.0.0.1.
      - **The user clicks the start button and 「共享」 themselves.** Claude calls no browser tool while the share prompt is open. In DEMO-203 a Claude click on the start button disconnected the extension twice.
      - One share records several clips as long as the page is not reloaded or navigated.
      - Never hide the extension's own indicator (the orange border and 「Claude is working here」); crop it out afterwards.
    - **`gif_creator`:** it captures a frame only on Claude's own clicks and screenshots, at fixed durations. In DEMO-203 that gave 18 frames for 17 s, and 0 frames when page script did the clicks. Use it at most for a short step-by-step flow, never for timing.
  - Keep the original recordings. Deliver a cropped, compressed mp4 (H.264, `-crf 26`, `-movflags +faststart`). Say in the caption when the delays were exaggerated.
  - **Self-test report page.** It replaces the plain index; keep the index as the file list.
    - **One fixed template** (user decision 2026-12-08: 「做统一模板」, after the user saw DEMO-225's report and asked 「还没有统一吗」; the four reports then in use had four layouts). Build every report from `templates/self-test-report.html` (this skill's directory): copy the whole file to `<Jira>-自测/report.html` and change only `DATA`, never its CSS or script. Fields, marks and anchors are in `references/self-test-report-data.md`. Keep the round's results as data (one record per case with its evidence) and regenerate the whole page from them after every round; never hand-edit the HTML. A report on an older layout moves to the template at its next round, with the old page kept as `report.pre-<date>.html`. Everything below about the page's content still applies; the template already lays it out (结论 → 本轮修复 → 验收对照 → 发现的问题 → 用例 → 没测到的及原因 → 造的数据与还原).
    - **The user does not have to read it** (user decision 2026-12-02: 「我看的懂这玩意儿？」). The report is evidence written for checking, long and technical (request payloads, response codes, data records). The control thread reads it and the user's marks, and turns every case that needs the user's judgment (a 有问题 the user must decide to fix or accept, a 需求待确认, an acceptance item that failed or was not tested) into a record (`selfTest.findings`, each with an `id` such as `ST-G17`, the case id, `status` and `source`) and a `needsYou` item pointing to it. That item says in one plain sentence what was done, what was seen and why the user must decide (for example 「复制到另一端时上传失败，只提示『请重试』、原封面没恢复：要不要改？」), with the key screenshot in `image`. The user reads the report only to dig into one case.
    - **Plain conclusion first.** The page opens with a 结论 section in plain words, grouped by feature (not by case): what was tested, whether it holds, the few problems (one sentence and one screenshot each), and what was not tested and why. Per case, the request, response and data details are folded by default.
    - **Fix comparison (修复对照)** (user decision 2026-12-07: 「写进规则」, after the user asked 「每一轮自测修复都会产生对应的代码，建议增加demo预览吗」). The user wants to see what each fix changed without reading the code or the case rows. No separate demo page and no per-round local preview: once a fix is on `test`, the test environment is the live demo, and a preview before that needs its own login and data and cannot run the server's changes. The evidence already existed (the failing round's key screenshot, the rerun's, the fix commit, the tour chapter) but was not side by side: the earlier round's screenshot sat folded under the case's latest verdict, and nothing told the user that a fix they had asked for was done.
      - **Where.** A 「本轮修复」 section right after 结论, anchor `fixes`. One card per finding fixed since the previous round and rerun in this one (a self-test finding, including one raised by the user's 要改 mark), anchor `fix-<finding id>`. With more than five cards, each shows one line and opens on click. The user opens it at `http://127.0.0.1:3210/#/<Jira>/review/report/fixes`.
      - **Card.**
        1. 问题: one plain sentence, the finding id, and the case id linking to its row.
        2. 修复前: the key screenshot from the round that found it, or its clip, with the round.
        3. 修复后: this round's key screenshot of the same case, taken on the same page, at the same width, with the same data and at the same step, so the two line up side by side. A clip when 修复前 is a clip.
        4. 改了什么: one sentence, the fix commit (`<repo>@<short sha>`), and a link to the tour chapter it changed (`../<Jira>-导读/<tour page>#ch<N>`) when the demand has a tour. Below it one scope line from the fix's scope check (`Pre-merge Review` → `Scope check`): 「改了 3 个文件，没碰公用代码」, or the shared files the user accepted, in red, each with its `refs` and its diff folded under it.
        5. 自己试: the test-environment address, two or three steps, and which 「【自测】」 record to use. Left out when the fix cannot be seen in a page (an API or data fix); 修复前 and 修复后 are then the recorded data in plain words (for example 「提交返回 500」 → 「返回 200，列表里有这条」).
        6. A rerun that still fails says 「还没修好」 on the card, with the new evidence.
      - **Data.** When it starts a rerun round, the control thread gives the round the list of fixes it covers: finding id, case ids, commit, one sentence on what changed, and the tour chapter. The round keeps the list with its recorded data, and the generator builds the cards from it and from the case results; nothing on a card is written by hand.
      - **Marks.** Each card has 「看过了」 / 「还不对」 and a note. They are stored with the page's other marks under its storage key, keyed by finding id (for example `fix:ST-G17`), so they reach `marks.json` (`Review Hub` → `Marks are saved to a file`). Looking is optional: the cards are not `needsYou` items, and a card the user did not mark is never counted as the user's confirmation. A 「还不对」 reopens the finding: the control thread checks it against the evidence, then dispatches another fix or, when it disagrees, asks the user in a `needsYou` item.
      - A report generated before this rule gets the section at its next rerun round.
    - Keep **one report page per demand at a fixed path**, `<Jira>-自测/report.html` in the notes folder, and regenerate it after each round. It holds every round: each case's latest verdict, with the earlier rounds' results under it. Each round's evidence (screenshots, clips, recorded data, the index) stays in that round's `<Jira>-自测-<date>/` folder, and the report links into it. The fixed path keeps the review hub's links and the user's marks working across rounds (2026-11-27: DEMO-203's report sat in a dated folder, so the next round would have left the hub on the old one). A report already in a dated folder moves to the fixed path the next time its generator is changed, keeping its storage key.
    - The user opens it in the MPD console's review hub (`Review Hub` → `Where`); never publish it.
    - One row per case: id, requirement source, expected, actual, verdict, and the evidence opened in place: the key screenshot, recorded data translated into plain words (for example 「新旧两边提交的数据：一致」), and the clip where there is one.
    - List the cases that were not tested, each with its reason.
    - The user marks rows 通过 / 有疑问 / 要改. The console saves the marks to `<Jira>-审查/marks.json`; the control thread reads them there (the page's copied summary stays as a fallback) and records the summary in the ledger (`selfTest.<round>.review`).
    - **Must-review vs optional** (user 2026-11-27, DEMO-203, on 「0 / 277」: 「这个数据有点可怕」; since 2026-12-02 the decisions themselves reach the user through `needsYou`, and marking in the page is for when the user wants to go case by case). When the user does review in the page, the must-review rows are the acceptance rows and every case whose latest verdict is not 通过 (有问题 / 只记录 / 没测). Acceptance rows: the page opens with one row per acceptance item in Jira, quoted, each listing the cases that cover it and how many passed (14 in DEMO-203). Cases that passed are optional: the user looks at the ones they care about; the rest are checked only by the control thread's sampling (at least one in five), not one by one. The progress bar counts only the must-review rows (in DEMO-203: 277 rows in all, counting problem and not-tested rows; 必审 48 = 14 acceptance rows + 34 cases; 选看 165). The copied summary and the ledger say which rows the user did not mark, and they are never counted as reviewed by the user.
    - **Default pass for AI-passed cases** (user 2026-11-27: 「默认点通过」). A case whose latest verdict is 通过 shows its 通过 button pre-selected as 「默认通过」 in a lighter, outlined style, with the same 「我的审查」 label and button position as every other row, so the user only acts on the ones they disagree with. The side navigation counts only must-review rows (for example 用例 0/34), not all rows. The default is display only: it is not written into the stored marks, the copied summary lists only the user's own marks, and the ledger records the default passes as AI-judged, checked only by the control thread's sampling.
    - Give the user the console address in the self-test thread, `http://127.0.0.1:3210/#/<Jira>/review/report`. Do not send the HTML file with `SendUserFile` or a page on its own port: opened outside the console, the user's marks are not saved to the file (`Review Hub` → `Marks are saved to a file`).
    - The report is one tab of the review hub; when the demand also has a code tour, each case row names the tour chapters it covers (`Review Hub`).

Rules:

- Test only. No code changes, commits, merges or Jira actions.
- It changes no experiment flag, weight, override or environment config. Switching experiment groups or any test-environment change needs the user's approval in the self-test thread.
- Use its own data prefix 「【自测】」 (or 「【自测-前台】」 and so on). Real credentials are entered only by the user.
- **Test-environment data** (user decision 2026-11-25, DEMO-217: 「同意，加入自测原则。测试环境可以随便改、造数据，但是注意只改自己的数据。不要影响测试环境现有的他人数据。」):
  - In the test environment it may create, change and delete **its own data** freely, without asking before each write. Own data means records it created (this round or an earlier one) with its 「【自测】」 prefix, and the signed-in account's own settings.
  - Everything else is someone else's data: never change, delete, reorder, replace or re-save it, not even temporarily and not even when it can be restored. Creating copies from it is fine (for example importing other accounts' presets as new records, then giving them the 「【自测】」 prefix).
  - Shared settings that other people's data depends on (the order of a shared list, categories, global version lists, tags): touch them only through its own items. For example, sort only inside a 「【自测】」 category that holds only its own records; create a 「【自测】」 category or version entry and delete it afterwards. Never edit an existing shared entry.
  - A save on a shared list may resubmit everyone's records even when only its own items moved. In DEMO-217 R5 (2026-11-26) the preset sort 「确定」 sent the whole PC list (267 presets) and the server renumbered 244 other presets' order values, though the display order stayed the same. So before such a save, block the request and read its payload first. Renumbering that keeps every display order unchanged is acceptable (user: 「这种无所谓」); anything that changes what others see is not.
  - If a case can only be tested by changing someone else's data, skip it and record it under `没测到的及原因`, or ask the user which data is theirs.
  - Clean up at the end: delete or restore what it can, and list everything it created or left behind under `造的数据`.
  - This covers only the test environment and only data. Real credentials and phone numbers, experiment flags and environment config (rule above), and anything outside the test environment still need the user.
- Expected behaviour comes from three sources: Jira, the documents it links, and the decisions recorded in the ledger. Record every mismatch.
- Check what is actually rendered and sent (the rendered list, the DOM, the network payload), never source text keys alone. In DEMO-208 a copy file still held keys that the new page no longer rendered.
- Report issues to the control thread. It never asks an execution thread to change code. It may ask execution threads for facts, such as the expected entry id or which commit changed something.
- Report in the shape above, plus `没测到的及原因`, the report page, and the path of each video, trace and screenshot.

Control thread and timing:

- With a self-test thread, the joint self-test split becomes:
  - self-test thread: item by item against Jira and end-to-end;
  - execution threads: unit tests and their own changes;
  - control thread: verifies every reported issue against the code, by a rerun, or from its key screenshot and recorded data (the clip or trace when timing matters) before relaying, merges the result, and dispatches fixes.
  - The control thread also checks reported passes against their evidence (user decision 2026-11-27, same as the report page):
    - every failure, and every case on changed existing behaviour (`Changing Existing Code`), in full;
    - other passes by sample: at least one in five, and at least three per round, by opening their screenshot or data.
    - It records which cases it checked in `selfTest.<round>.controlReview`.
- Test what is stable first. After each fix reaches `test`, rerun the affected cases. For a bug someone else found, that includes the case written for it (`references/test-issues.md` rule 11, `missed.case`). When the fix changed loading, layout or shared styles, also measure again what an earlier round measured on that page: DEMO-224's T16 was brought in by a fix, and the rerun had not measured the layout shift again.
  - Give the rerun round the list of fixes it covers, so it builds the 本轮修复 cards (`Fix comparison`), with each fix's scope `RESULT` line.
  - When the user accepted a shared-code change (`Pre-merge Review` → `Scope check`), the rerun round also tests a few other pages that use that file, picked from its callers, and lists them on the card.
  - When relaying the round, give the user one line per fix and the address `http://127.0.0.1:3210/#/<Jira>/review/report/fixes`. Record the user's card marks with the case marks in `selfTest.<round>.review`.
- Before a test-submission preview, the latest self-test round must cover the code that is now in `test`. Otherwise run it first, or name the uncovered cases to the user.

Rounds and usage (user decision 2026-11-20, same quote as the model split):

- **Every round runs in a new self-test session**, so its context starts small. Cost follows context size × number of calls, not run time; the browser time costs nothing.
  - In DEMO-208 round one, one long Opus session made 149 calls and read 37.4M cached tokens, about 99% of its tokens. That was about $12 API-equivalent; the same tokens on Sonnet 5.5 would be about $6.
- **Model**: every round on Sonnet 5.5 + `medium` (`When and how many` above). A failure that needs analysis goes to the control thread with its evidence.
- **Check the model before giving an existing self-test session more work** (user decision 2026-12-11, 「写进规则」). This covers a retest after a fix, the rest of a round, or any follow-up message to a self-test session that already exists. First `get_session` on it. If its `model` is not `claude-sonnet-5-5` or its `effort` is not `medium`, run `set_session_model` (`claude-sonnet-5-5`) and `set_session_effort` (`medium`) on it, check with `get_session`, then send the message. Say so in one line in the control thread.
  - Why: the 12-10 model rule only reached sessions created after it. On 12-11 DEMO-231's self-test session, created 12-09, made 21 more calls on Opus `high` after the rule, while the new R3 session for DEMO-233 ran on Sonnet. Old sessions that keep getting retests are where self-test usage piles up: from 12-07 to 12-11 the two largest (DEMO-225 and DEMO-224 on example-web, 14.8M and 14.1M weighted, about two thirds of all self-test usage, both before the rule) ran on Opus `high` across several retests at about 240k context on average, with four to five compactions each.
  - The switch rewrites the session's conversation into the cache once (1.25 times the price of reading it). At Sonnet's price, about half of Opus's (the DEMO-208 figures above), that pays back after about 13 calls. It is one-way, unlike the round trip `收尾交子代理` advises against. A session that is already past about 150k context gains more from a new round session (`自测R<n>`, the default above), which starts small.
- **Split a long round** (user decision 2026-12-10). Past 200k tokens of context the rule-watch hook adds 「【MPD 换班提醒】」 after the thread's next tool call. The thread finishes the case in hand, writes the results so far into the case list and results files, tells the control thread where it stopped and which cases remain, and stops. The control thread starts the next round (a new session, `自测R<n>`) for the remaining cases.
- **Naming and retiring**:
  - Name later rounds `┆ ↳ 自测R2｜<repo>`, `┆ ↳ 自测R3｜<repo>` and so on.
  - Retire a finished round's session: rename it `【已替换】…`. If its worktree or artifacts are still needed, park it in `保留·勿归档`. Never archive a session whose artifacts exist only there.
- **Keep what the next round needs outside the session**:
  - the case list and the scripts go in the demand's ledger folder (`<Jira>/selftest/`, small text files only, committed with the ledger);
  - videos, screenshots and the index go in the control thread's shared notes folder (`<Jira>-自测-<date>/`), the report page at its fixed path (`<Jira>-自测/report.html`), never in git.
- **The case list comes first in every design round**.
  - Each row: case id, requirement source (quoting Jira or the linked document), preconditions (group, browser, width, visitor type, login state), steps, expected result.
  - The self-test thread writes it. Execution threads supply facts and known risk points, such as expected entry ids, fallbacks and soft limits.
  - **Read what earlier self-tests missed first (漏测清单)** (user decision 2026-12-14, `references/test-issues.md` rule 11). Run `python3 -I <mpd>/scripts/selftest-lessons.py --control <ledger repo> list`: one entry per kind of bug that testers found and our self-test did not, with when it applies and how to test it.
    - Every lesson that applies to this demand gets at least one case of its own, requirement source 「漏测清单 <slug>」. The ones that do not apply go in one line at the end of the case list: 「漏测清单不适用：<slugs>」.
    - Put the command, with both absolute paths, into the round's prompt: the self-test thread sits in another repo's worktree.
    - The control thread checks that line when it checks coverage. A lesson that is neither a case nor on that line sends the list back.
  - When the demand has a code tour, its 风险与未验证 and 待测 rows are inputs too, and so is every condition combination the independent reader lists as uncovered (`Code Tour` → `Independent reader`). The self-test thread does not do that reading itself.
  - **Every message and every state gets its own case, and state cases are forced, not waited for** (user decision 2026-12-02, DEMO-222: 「补进规则」).
    - Each prompt or message that the requirement, the code or the test-submission note promises (for example 「列表还在加载，请稍后再导出」) is its own row, with the condition that triggers it.
    - Loading, slow-response, failure, timeout and stale-response cases delay or fail the request in the self-test's own tab, long enough to act in that state (for example 10–15 s): wrap `fetch` / `XMLHttpRequest` for that endpoint, or use CDP `Fetch` interception. Remove the hook after the case.
    - A state case run only on a fast network counts as 没测 (under `没测到的及原因`), never as 通过.
    - Background: DEMO-221. The code tour listed X-10 「页面刚打开、列表还没返回时点导出」 as 待测, nobody ran it with a slow request, and the test platform caught it by holding the list request for 14.6 s.
  - The control thread checks coverage against Jira and the ledger before the round runs, and shows the user only the rows that need their judgement.
- **After each round, the control thread records its usage**.
  - Sum the session's `message.usage` from its transcript (`~/.claude/projects/<project-dir>/<session-id>.jsonl`, deduplicated by message id).
  - Record it in the ledger as `selfTest.<round>.usage`: calls, output, cache write, cache read, API-equivalent cost.
