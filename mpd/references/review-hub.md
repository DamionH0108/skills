# MPD reference: Review Hub (审查入口)

Part of the `mpd` skill (`../SKILL.md`), moved out of it on 2026-12-03 to keep the always-loaded file small; the rules are unchanged. Read this before you put review material (code tour, self-test report, console pages) in front of the user, or start a tool session that builds them. Section names mentioned here that are not in this file are in `../SKILL.md` or in another file listed in its `On-demand References`.

## Review Hub (审查入口)

User decision 2026-11-27 (DEMO-203): 「好，美化完再做，写进规则」. In DEMO-203 the code tour (port 3106) and the self-test report (port 3109) were two separate pages. The control thread copied self-test results into the tour's 验证情况 by hand, round after round. Copies drifted: the tour said 「转圈」 where the page showed 「人员列表加载中...」, and it kept old statuses until someone asked.

User decision 2026-12-02 (「先做吧」, the shared review hub): the MPD console is the review hub for every demand. Before it, DEMO-203 and DEMO-218 each had a tool session build its own entry page on its own port, and the user's marks lived in that port's browser storage: a new port, or a page opened from a file card, showed no marks, and the control thread could read them only from a summary the user copied out.

- **Where.** `http://127.0.0.1:3210/#/<Jira>/review`, in the MPD console (`~/projects/mpd-desk`; the detail page has a 审查台 button). The console finds the control thread's notes folder from `claudeThreads.control.sessionId` and shows what it finds at these fixed paths:
  - 代码导读: the page in `<Jira>-导读/` (backups such as `*.v3.html`, `*.pre-*.html` and `template*` are skipped).
  - 自测报告: `<Jira>-自测/report.html`, else the newest `report.html` in a dated `<Jira>-自测-<date>/` folder; with no report page, the newest round's index (`索引.md` / `index.md`), else the screenshots and clips of every round.
  - 需求主线: `<Jira>-需求主线/spine.md`.
  - 材料: every `*.md` in `<Jira>-审查/` except `README.md`, and every `<Jira>-*.md` at the notes folder's root.
  - Address: `#/<Jira>/review/<tour|report|spine|doc-N>[/<anchor>]` opens a tab at an anchor (for example `…/review/report/G17`). Give the user this address, never a file or a per-demand port, and never publish the pages.
- **Separate tabs.** Do not merge the tour and the report into one page: the tour is reviewed by chapter of code, the report by test case, and each keeps its own 通过 / 有疑问 / 要改 marks, storage key and copied summary.
- **Cross-links.**
  - Every 验证情况 row in the tour links to its case row in the report, and every case that covers a tour chapter links back to that chapter. Write them as relative links between the fixed folders (`../<Jira>-自测/report.html#<case id>`, `../<Jira>-导读/<tour page>#ch<N>`); the console catches them, switches the tab and goes to the anchor. Never an absolute `http://localhost:<port>/…` link.
  - Each fix card in the report's 本轮修复 links to the tour chapter its commit changed (`Self-test thread` → `Fix comparison`).
  - A case may name the chapters it covers. The design round fills this from the tour's 风险与未验证 and 待测 rows and from the combinations the independent reader lists as uncovered (`Code Tour`, `Self-test thread`).
- **Basis and staleness** (user decision 2026-12-02, after a requirements tool marks a self-test 已过期 when the code moves on). Every tour and report page carries `<meta name="mpd-basis" content="<repo>@<commit>">` in its `<head>`: the commit the tour body was written at, or, for a report, the commit of its latest round. The console compares it with the execution branch and marks the tab 已过期 with how many commits came after, so the user knows the page may not match the code. A stale page is not wrong by itself; the control thread decides whether to rerun the affected chapters or cases, and says so in the brief when the user must wait for it.
- **完成度.** The console also shows the independent reader's `reqIds` as a 完成度 tab (`Code Tour` → `Independent reader`). The control thread follows up every `部分完成` and `没找到`.
- **One source for results.**
  - The tour's 验证情况 and its chapters' coverage marks are generated from the report's data (case id, latest verdict, round, evidence), never copied by hand.
  - The tour keeps only its own planned checks (待测) and the mapping from chapter to case ids.
  - Wording, statuses and counts then cannot drift between the two pages.
- **Marks are saved to a file.**
  - Pages keep storing marks with `localStorage.getItem` / `setItem` / `removeItem` under a storage key that never changes. Inside the console those three calls are redirected to `<Jira>-审查/marks.json` in the notes folder: `keys.<storage key>.value` is the page's own string, `.page` the page, `.at` the time. Every change is also appended to `marks-log.jsonl`. So a page must not use other ways into localStorage (property access such as `localStorage.x = …`, `key()`, `length`, `storage` events).
  - The control thread reads the user's marks from `marks.json` (parse each value with the page's own format) instead of asking the user to copy a summary; the copied summary stays as a fallback. Record the result in the ledger as before (`selfTest.<round>.review`, `codeTour` review status).
  - Marks made before 2026-12-02 on a per-demand port (DEMO-203 on 3109 and 3106, DEMO-218 on 3173) are still in that origin's browser storage, and the console says so on the hub. Moving them needs the user's OK: read the page's storage keys at the old address in the user's Chrome, write them into `marks.json`, then check them in the console.
  - Opened outside the console (its own port, a file card), a page falls back to the browser's storage, and those marks never reach the file.
- **When.** The hub exists as soon as one of these files does; there is no entry page to build. Later self-test rounds and tour updates only regenerate their own page at the same path, keeping the storage key. Do not restructure a page while another session is changing it; wait until that session is done.
- **Who.** The tour's author and the self-test thread keep owning their pages' content and generators. A short tool session (`┆ ↳ 工具｜<what it builds>`, ledger role 工具, Opus 5.5 + `high` passed explicitly, `Claude Code Session Rules` 9) is only for generator work such as the cross-links. The per-demand entry pages (`<Jira>-审查/index.html`) and their ports are no longer needed; existing ones may stay until the demand is archived. The control thread checks in the console that the links switch tabs and that its pages' marks appear in `marks.json`.
- Ledger: `reviewHub` with the console address, the generator paths, the storage keys, and the last time each page was regenerated.
