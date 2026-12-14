# MPD reference: Code Tour (代码导读)

Part of the `mpd` skill (`../SKILL.md`), moved out of it on 2026-12-03 to keep the always-loaded file small; the rules are unchanged. Read this before you write, regenerate or recheck a code tour, or start an independent reader. The data fields are in `code-tour-data.md`; the template is `../templates/code-tour.html`. Section names mentioned here that are not in this file are in `../SKILL.md` or in another file listed in its `On-demand References`.

## Code Tour (代码导读)

User decision 2026-11-26 (DEMO-203): 「写进规则」. The user had asked whether the tour belongs before or after the self-test, and pointed out that its 验证情况 block can only be filled after testing. A code tour is a local HTML page that walks the user through one execution thread's branch chapter by chapter, so the user can review it without reading every line. In DEMO-203 the execution thread built one only after self-test R1 and R2, and after the push. It surfaced a missing validation and an overwrite-on-conflict behaviour that could have become R2 cases. Its line 「其他页面没测，靠开关保证不受影响」, about a site-wide request-layer change, only became an R3 case.

**Fixed template** (user decision 2026-12-02: 「就以它为准固定住 UI」). Until then every tour was a hand-written page with its own styles and layout (DEMO-220's two tours alone had 32 and 24 lines of CSS and different layouts, while DEMO-203's had 644), so the review hub looked different for every demand.
- Build every tour from `templates/code-tour.html` (this skill's directory; it is DEMO-203's tour, generalised). Copy the whole file into `<Jira>-导读/`, one file per execution repo, and change only three things: the `mpd-basis` meta, `DATA.meta`, and the rest of `DATA`. Never edit its CSS or script, add styles, or restructure the page.
- `DATA` fields are described in `references/code-tour-data.md`. Everything this section asks for (改动地图, 需求主线, chapters, 改前 / 改后, 验证情况, coverage marks, 想一想, review verdicts) already has a place there.
- Every jump from the 需求主线 lands on a line (user decision 2026-12-02: 「OK」, after asking what to do when a link opens a chapter that does not show the line). When the reader maps an own-end position to a chapter that does not show that line, the generator adds the line to that chapter as a folded block 「需求主线提到的行」, read from the repo at the tour's commit, and marks the position shown. Details in `references/code-tour-data.md` under **Positions**. DEMO-220's two tours had 30 and 25 such dead ends in their main flows alone.
- Something the template cannot show goes to the user as a template change, not into one tour.
- Existing tours stay as they are; the next time one is updated, rebuild it on the template.

Two passes:

1. **Pass 1, before the self-test.** Build it once the execution thread reports the implementation done, before the self-test design round and before the first push. Do not ask the user whether to build it (DEMO-217 asked 「执行线程这次改完，就开始做导读和独立读者？」; the answer was 「改完就做」). This trigger is also in `SKILL.md` → `On-demand References`, which is where a control thread finds it. Everything in it depends only on the code and the requirement, not on test results:
   - 开始前 (how to read the tour, and what highlighted lines mean) and a 改动地图 on the first page (every chapter with its risk label);
   - a 需求主线 chapter, written by the independent reader alongside this pass (`Independent reader` below), then the code chapters grouped and ordered as in **Order** below. Each chapter has 做什么 / 为什么这样写 / 讲解 / 风险与未验证 / 想一想 (answers folded);
   - 改前 / 改后, only for chapters that change existing behaviour. When the demand changes existing code, 改之前 comes from the current-state list and the baseline (`Changing Existing Code`), not from reading the diff afterwards;
   - 验证情况, listing only the planned checks, each with the case id it should map to, all marked 待测;
   - a closing chapter for what the tour does not cover.
2. **Self-test input.** The design round takes every chapter's 风险与未验证 and 待测 rows as input for its case list (`Self-test thread`). Each 待测 row maps to a case, or to 不测 with the reason shown to the user. It also takes every condition combination that the independent reader lists as uncovered (`Independent reader` below).
3. **Pass 2, after each self-test round**, the deployed check after a fix build included (`references/test-issues.md` rule 10). Fill in only 验证情况 (通过 / 有问题 / 没测, with the case id and evidence) and each chapter's coverage mark (**Coverage mark** below). Do not regenerate the body; the one exception is raising a risk label (**Risk labels** below). When a fix changes code, update only the affected chapters and note the new commit, and measure whether the independent reader's recheck is due (`Recheck when the code has moved on` below). Once the demand has a review hub (`Review Hub` below), 验证情况 and the coverage marks are generated from the self-test report's data instead of being copied by hand.

Order, labels and the requirement spine. User decision 2026-11-30 (DEMO-203): 「写进规则」. The user asked how the tour had chosen its code. The execution thread that wrote the code had picked the chapters, their order and the highlighted lines by its own judgement. Its first version followed one call chain, about 260 of 4,000+ changed lines. The second, ordered by risk, labelled 低 the chapter holding its only confirmed defect, although that defect triggers in a new SOP's default state.

- **Order.** After 开始前 and 需求主线, group the code chapters by who a failure reaches: first shared or site-wide code, then changes to existing features, then new code. Inside new code:
  1. the demand's own request or API layer, since every call's success check, error text and 401 pass through it;
  2. the paths that write data (submit, conflict, backfill);
  3. validation rules;
  4. the rest.
- **Risk labels.**
  - Each chapter's 高 / 中 / 低 comes from the independent reader, not the author, and carries a one-line reason: who is affected, what breaks, and whether it writes data.
  - A chapter with a defect confirmed by reading the code is never 低.
  - A defect confirmed after pass 1, by reading the code or by the self-test, raises that chapter's label and the 改动地图's in the same update, with the reason. The control thread makes this change. In DEMO-203 the 低 chapter's defect was confirmed while the user reviewed the tour.
  - The 改动地图 on the first page uses the same labels as the chapters.
- **Coverage mark.** From pass 2 on, each chapter also shows how far the self-test proved it. The mark is generated from the report, like 验证情况:
  - 已测透: every planned check passed and, for a chapter that changes existing behaviour, the old behaviour was also compared with the baseline. These chapters can be read quickly.
  - 要细看, with the reason: a check that is 有问题 or 没测, a chapter only read in code, or a combination no case covers. These need a close read.
- **Nothing users type into is left out.** The forms where users enter the demand's data get chapters (in DEMO-203, the push-node dialog). Only styles, table columns and constants may go to the closing chapter.
- **Highlighted lines.** The author chooses them. They mean 「这里有讲解」, not 「必须审」, and 开始前 says so. A shown block is reviewed in full.
- **需求主线**, the first chapter after 开始前 and written by the independent reader, strings the requirement across chapters:
  - **Main flows.** One row per user flow in the requirement (in DEMO-203: 新建发布, 编辑保存, 克隆, 暂停 / 恢复 / 关闭, 推送明细与导出). Each step links to its chapter and line.
  - **Field trace.** Covers each field that is set in one place and used in others: fields behind a switch, lists, ids, dates. For each, list where it is shown, validated, converted and submitted, and backfilled on edit or clone, with the condition at each place. Different conditions for one field are a finding. In DEMO-203, the early-end flow target was shown and submitted when either of two switches was on, but validated only when the first was on. Validation, submission and backfill sat in three different chapters, and the condition for showing the field was in none.
  - **Requirement ids.** Rules and validation lines carry their id from the `Requirement Checklist`, so the reviewer can go from Jira to the code and back.
- **Control check.** The control thread checks the field trace by searching the code for each field. A place the table misses is a finding.
- **Existing tours.** A tour built before this rule is brought up to it only by redoing pass 1 (the body, with a new independent reader), and only with the user's OK. Until then, pass 2 on that tour changes only 验证情况 and adds no coverage marks.

Independent reader (独立读者). User decision 2026-11-30 (DEMO-203): 「写进规则」, 「用子代理吧」, then 「按子代理写」. Until then only the author had read the code closely. A reader who had not written it made the 需求主线 without being told what to look for. It found the early-end flow-target gap on its own, plus six more defects that the control thread confirmed in the code:
- a cover pointing at the wrong file after a middle item was deleted;
- attachments silently dropped when their link failed to load on edit;
- node ids reassigned by day and time after a conflict;
- and three others.

It also listed 20 condition combinations no case covered, and rated four chapters 高 that the author had rated 中 or 低. All of this surfaced only after four self-test rounds.

- **What it writes.**
  - the 需求主线: main flows, the field trace and the requirement ids;
  - the risk label and reason for every chapter;
  - the condition combinations no case covers;
  - its findings.
  The execution thread still writes the chapters' 做什么 / 为什么这样写 / 讲解 and does not edit the reader's output. Where it disagrees, it lists the point with the code quoted, and the control thread checks.
- **When.** As soon as the execution thread reports the implementation done. It runs alongside pass 1, before the self-test design round and before the first push. Later reads follow `Recheck when the code has moved on` below.
- **How.**
  - The control thread starts a **fresh** subagent with the Agent tool: `subagent_type: "general-purpose"`, `model: "opus"`, `effort: "high"`.
  - Never a fork. Never the execution thread. Never a session reused from other work.
  - A new reader for every demand and for every full rereading.
  - Open a separate session `┆ ↳ 独立读者｜<Jira>` instead only for a large demand (three or more repos, or a very large diff) or when the user wants to watch. It follows the same guardrails, is a non-execution child session (`Claude Code Session Rules` 9) and is started on Opus 5.5 + `high`.
- **Guardrails, written into every prompt.**
  - **Scope, not answers.** Give the files, the requirement and the fields to cover, never a suspected defect.
  - **What it must not read.** It does not open the tour, its generator, the execution thread's notes or reports, or any 已知取舍 section of the design.
  - **What it reads.** The requirement comes from the `Requirement Checklist` and the API document.
  - **A fixed snapshot.** It reads one commit through a temporary detached worktree, never the execution thread's working tree, and removes and prunes the worktree when done.
  - **Neutral chapter keys.** The control thread gives it keys made from the file list, so it never needs the tour's titles.
  - **Read-only.** It changes no branch, commit or working tree. The temporary worktree is the only thing it creates, and it removes it when done.
- **Output.** `spine.json` and `spine.md` at a fixed path in the control thread's notes folder, `<Jira>-需求主线/`, so the tour generator always reads the same place (like the report page's fixed path in `Self-test thread`). Before a full rereading overwrites them, copy the old pair into a dated subfolder:
  - `spine.json` holds `flows`, `fields`, `reqIds`, `risk`, `uncovered`, and `basis`, the commit read, as `{ "repo": "<repo>", "commit": "<sha>" }` (a list of them when it reads several repos);
  - **every position names its repo** (user decision 2026-12-02: 「加进规则」). Flow steps, field places, `reqIds[].where`, findings' `where` and uncovered combinations all use `{ "repo": "<repo>", "file": "<path from the repo root>", "line": 42, "key": "<chapter key>" }`. This holds even when the demand has one repo. Never a bare file name and never a `"文件:行"` string. `key` is the neutral chapter key the control thread gave for that file, or `null` when the file is outside them (unchanged code). Background: in DEMO-220 the reader left the repo off, and two front ends both have `request.ts`, `checkStatus.ts`, `transForm.ts` and `package.json`, so the tour could not tell which end five positions belonged to, and two more had no key to map to a chapter. Put this into the reader's prompt; a position missing `repo` goes back to the same reader (SendMessage) before the tour is generated;
  - `reqIds` is one entry per requirement id: `{ "id": "R7", "text": "需求原话或概括", "source": "Jira 3.3.2", "status": "已完成 | 部分完成 | 需运行时确认 | 不属于本仓库 | 没找到", "where": [position], "note": "为什么是这个状态" }` (user decision 2026-12-02, after a requirements tool's 完成度). `需运行时确认` items go into the self-test design; `部分完成` and `没找到` go to the control thread with the findings. The console shows them as the 完成度 tab of the review hub;
  - `risk` is one entry per chapter key: `{ "key", "level": "高 | 中 | 低", "reason": "一句话理由", "at": "<sha>" }`, `at` being the commit of this chapter's repo that the reason was written against, the bare sha (not `repo@sha`; the repo is already known from the key);
  - the tour generator renders it into 需求主线 and the chapters' risk labels (`riskAt` from `at`).
- **Recheck when the code has moved on (复判到期)** (user decision 2026-12-08: 「改规则并补复判」, after the user asked 「这个能不能及时更新的」 about DEMO-218's 需求主线, marked 已过期 in the review hub). The reader ran once, at pass 1, and the recheck below had no trigger. DEMO-218's spine stayed at f0e1d2003 (12-01) through 45 commits (10 source files, +1354/−462) while its tour reached f0e1d2004 in pass 2, so the 需求主线 and 完成度 tabs no longer matched the code.
  - **Measure** at every pass 2 and when the demand moves into `待上线`: in each repo of the spine, `git diff --numstat <spine basis> <head>`, counting added plus removed lines outside tests (`*.test.*`, `*.spec.*`, `__tests__/`), lockfiles and documents (`openspec/`, `docs/`, `*.md`), and noting the files they are in. In DEMO-217's first measurement 217 of 647 lines were `openspec/` documents.
  - **Due** when any of these holds:
    1. more than about 200 changed lines since the spine's basis;
    2. a changed file belongs to a chapter the reader rated 高;
    3. the demand moves into `待上线` and any counted line changed since the basis, so what goes to production matches its spine (finish it before the release desk runs production steps; the stage move does not wait for it);
    4. the user asks.
    Otherwise record the count in `codeTour.spine.lag` (`{ at, head, lines, files }`) and measure again at the next pass 2.
  - **Read the change, not the whole demand.** A fresh reader, under the same `How` and guardrails (a new subagent each time), gets the old `spine.json`, the requirement as it stands now (`Requirement Checklist`, plus main-ticket text and comments added since the last read), and one fixed commit. It reads the diff from the old basis to that commit and every chapter the diff touches, then does the recheck below. A chapter the diff does not touch keeps its level and reason, with `at` set to the new basis, since its code did not change. Earlier findings outside the diff get `recheckNote` 「代码未改」. Read the whole demand again only when the user asks or the diff is larger than the first read.
  - **Then** as `After it reports` below: confirm new findings in the code and ask the user about them. Regenerate the tour's 需求主线 and risk labels from the new spine in the same pass 2, or right after the read when it was due at `待上线`.
- **Recheck (复判)** (user decision 2026-12-03: 「都补」, after DEMO-220's recheck). When the reader reads the demand again after fixes, it writes the same `spine.json` at the new basis and also:
  - marks every earlier finding with `status` (已修 / 部分修 / 未修 / 记为已知), `fixedAt` (the fix commit, or the positions where the fix landed) and `recheckNote` (what it checked and what is left); findings first seen in this read get `status: "新问题"`;
  - gives every `reqIds` entry `previousStatus`, its status in the previous read;
  - **rewrites every `risk` reason** against the new code, with `at` set to the new basis, and changes the level when the fixes changed it. A reason carried over unchanged from before the fixes is a gap: in DEMO-220 the reasons still described the defects the fixes had removed. The tour shows a reason whose `at` differs from the spine's basis as not rewritten.
  The tour generator copies these fields as they are (`references/code-tour-data.md`); nothing goes into a note's text as a stand-in.
- **After it reports.**
  1. The control thread checks the field trace (`Control check` above) and confirms each finding in the code.
  2. A finding the reader calls new that was already raised and decided (an execution thread's report, an `openQuestions` or `decisions` entry, an item recorded as known) is matched by that id: record the id on the finding (for example `knownAs: "Q28"`), treat it as 记为已知 and do not ask again. The reader still does not read those reports, so it stays independent; DEMO-217's recheck reported S6 as new, which was PM11-1 / Q28, settled on 12-04.
  3. It asks the user about the rest, finding by finding: fix before the self-test, record as known, or test first. For several findings, use AskUserQuestion with the consequence, how likely it is, whether it is old behaviour, and the size of the fix.
  4. Fixes go to the execution thread before the self-test round.
  5. The uncovered combinations go into the self-test design (`Self-test thread`).
- **What the user reviews** (user decision 2026-11-30: 「算数，分必审和选看」, the same split as the self-test report).
  - Must-review: the reader's findings and every chapter it rates 高.
  - Optional: the other chapters, read as reference; the user need not read them line by line.
  - The tour's progress counts only the must-review items. An optional chapter the user did not mark is never counted as reviewed: the copied summary and the ledger say which chapters the user did not mark.
- **Why not the self-test thread.**
  - The self-test thread receives the author's risk points and the tour's 风险与未验证 as inputs, so it starts out with the author's view.
  - A tester who reads the code first tends to test what the code does rather than what the requirement says.
  - A separate list can be reviewed before the self-test starts.
  - The self-test thread is already loaded with the browser, data, screenshots and the report.
- **Relation to the Cross Review.** The reader checks one end against the requirement. The Cross Review checks both ends against the contract. A demand with two ends gets both.
- **Ledger.** `codeTour.spine`, at the top level of the ledger and never under `projects[]`, records:
  - the reader (subagent or session id), the basis commit and the file paths;
  - the number of findings and of uncovered combinations;
  - the user's decision on each finding;
  - `lag` (above) and `rechecks`, one entry per recheck: `{ at, from, to, lines, trigger, reader, findings: { new, fixed, open } }`.

Skip the tour for a small change (tens of lines) where the diff is faster to read. Tell the user instead of building one.

Who and where:

- The execution thread that wrote the code builds and updates it when the control thread or the user asks. The 需求主线 and the risk labels come from the independent reader instead.
- Discuss the tour and its findings in the control thread (user decision 2026-11-26: 「接下来改成在你这里讨论」). The execution thread does not change code because of the tour until the user decides.
- Save the page and its generator in the control thread's shared notes folder (`<Jira>-导读/`), not in a scratchpad, which may be cleared. The user opens it in the MPD console's review hub (`Review Hub` → `Where`): give that address rather than the file, and never publish it.
- The author wrote the explanations, so they share the author's blind spots. Where the tour and the code disagree, the code wins. The control thread spot-checks key claims against the code and the self-test results before relaying them. In DEMO-203 the tour first said the version-conflict branch had never been tested, but R2-409-b had tested it. Independent reading is not the tour's job: the independent reader reads one end against the requirement, and the Cross Review reads both ends against the contract.
- Review verdicts: each chapter ends with 通过 / 有疑问 / 要改 and a note, and the last page sums them up for copying. A mark is required only on must-review chapters (`Independent reader` → `What the user reviews`). The verdicts live only in the user's browser, so the control thread records the copied summary in the ledger. 要改 items are handled like self-test findings: the user decides, and the control thread dispatches.
- Ledger: `codeTour` with the file, the served address, the commit the body was written at (`basis`), pass dates, findings and review status.
