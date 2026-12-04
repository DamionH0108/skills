# Code tour data (`templates/code-tour.html`)

The template is fixed: copy it and change only the `mpd-basis` meta and the `DATA` object. Everything below is a field of `DATA`. The example `DATA` in the template uses every field.

## Top level

| Field | Meaning |
| --- | --- |
| `meta` | `{ key, name, repo, peers }`: Jira id, demand name, execution repo, and optionally `peers`, the other repos' tours as `{ repo: relative href }` (such as `{ "api": "api.html#ch1" }`), linked from the 需求主线 chapter. Used for the page title, the sidebar and the storage key (`mpd-tour:<key>:<repo>`). Positions whose `repo` differs from `meta.repo` are shown as 另一端 (see **Positions**). |
| `rev` | The commit the tour body was written at (short sha). Also put it in `<meta name="mpd-basis" content="<repo>@<sha>">` (ASCII `@`); the console marks the tour 已过期 when the branch moves past it. |
| `version` | Tour version label, such as `v3-2026-12-02`. Bump it on every regeneration. |
| `oldTitles` | Only when chapters were added, removed or reordered since the last version: the old chapter titles by old page number, so the reader's 看懂了 marks and verdicts move with their chapters. Otherwise `[]`. |
| `intro` | The 开始前 page: `title`, `what` (how to read), `flow` (the entry in one sentence), `highlight` (what the yellow edge means), `base` (code basis and baseline), `reqnote` (what the requirement ids mean), and the legend lists `tags` (risk tags), `vtags` (verification tags), `ctags` (coverage marks), each `[[tag, explanation]]`. |
| `steps` | The chapters, in reading order (see **Order** in `code-tour.md`). |

## A chapter (`steps[]`)

Every chapter has every key; unused ones are `null` (objects) or `[]` (lists).

| Field | Meaning |
| --- | --- |
| `title`, `key` | Chapter title; a short stable id. |
| `group` | Sidebar group: `开始`, `全站公用代码`, `改动的老功能`, `新增代码`（or a finer split such as `新增：接口层`）, `收尾`. Consecutive chapters with the same group share one heading. The colour follows the name: 全站 / 公共 / 公用 purple, 老功能 / 改动 blue, 新增 teal, others grey (red, yellow and grey are kept for the sidebar's risk bars: 高 / 中 / 低, explained under the progress bar); keep these words in the group name. |
| `risk`, `riskWhy`, `riskAt` | `高` / `中` / `低` from the independent reader, with a one-line reason; `待评` until the reader has rated it; `—` for list-only chapters (no verdict asked). `riskAt` is the commit the reason was written against (the reader's `risk[].at`), as a bare sha, `null` when unknown; the template also reads `repo@sha` and `{ repo, commit }` and compares only the sha. When it differs from this repo's commit in the spine's `basis`, the chapter and the 改动地图 say the reason was not rewritten after the recheck. |
| `review` | Optional: `必审` (the user must read it) or `选看` (may skim). Shown beside the title and as the 改动地图's 审查 column; the column appears once any chapter sets it. |
| `findings` | Optional: the independent reader's findings in this chapter. Each item is an id (`"F2"`) or, better, the finding itself: `{ id, severity, symptom, trigger, where, note }` (现象 / 触发条件 / 位置 / 说明; `where` is a list of positions), plus after a recheck `status` (已修 / 部分修 / 未修 / 新问题 / 记为已知), `fixedAt` (the fix commit as a string, or the positions where the fix landed) and `recheckNote` (复判说明). Ids show beside the title and in the 改动地图's 读者发现 column, greyed when 已修 (struck through) or 记为已知, the status in the tooltip; an id alone takes its status from the same finding elsewhere in `DATA`. Objects also get a card in the chapter, with the status, the fix commit or 修在 positions, and the 复判 line. |
| `cover` | Coverage mark from pass 2: `{ mark: '已测透', reasons: [] }` or `{ mark: '要细看', reasons: [[tag, text]] }`. `null` before the first self-test round. |
| `files` | Files the chapter covers, full paths. |
| `what`, `why` | 做什么 / 为什么这样写. |
| `explain` | Optional chapter-level 讲解: a string, or a list of paragraphs. Shown after 为什么这样写. Line-level 讲解 stays on the code rows (`blocks[].rows[].note`). |
| `ba` | 改之前 / 改之后, only for chapters that change existing behaviour: `[[before, after, verdict, [[caseId, reportUrl]]]]`. `before` = `—` for something new; `after` starting with `不变` for behaviour checked and kept. |
| `blocks` | Code blocks: `{ label, file, oldFile, type: 'code' | 'diff', isNew, reqs, rows, fold }`; `fold: true` only for the 需求主线提到的行 blocks (see **Positions**), which stay folded until opened or until a jump lands in them. `rows` are `[sign, line, source, note, oldLine]`: sign `' '` / `'+'` / `'-'`; `note` makes the row yellow-edged and clickable (the 讲解); `oldLine` (context rows only) feeds the side-by-side view. A folded run of unchanged lines is `['…', count, [rows]]`. `reqs` maps a row index to requirement ids shown at the line end: `{ "3": ["R2"] }`. |
| `verified` | 验证情况: `[[verdict, text, [[caseId, reportUrl]], source]]`; source `report` (generated from the self-test report) or `manual` (unit tests, planned checks). Pass 1 lists planned checks as `待测`. |
| `risks` | 风险与未验证: `[[tag, text]]`, tags from `intro.tags`. |
| `qa` | 想一想: `[[question, answer]]`; answers are folded. |
| `list` | List-only chapters (the closing chapter): `[[what, file, linesAdded]]`. |
| `spine` | Only the 需求主线 chapter: the independent reader's `spine.json` converted to the shape in **Spine** below, or `{ missing: true }` until it exists. |
| `fixNote` | When a fix changed the chapter after pass 1: `{ rev, text, pushed }`. |
| `media`, `mediaNote` | Before/after recordings: `[{ title, before: [src, caption], after: [src, caption] }]`, files under `<Jira>-导读/media/`. |

## Spine (`steps[].spine`)

Pass the whole spine, both ends included when the reader wrote one spine for several repos; the generator never filters it.

The chapter shows only this end, in tables: 读者发现（本端）(编号 / 严重度 / 章 / 现象), 主流程 (one folded table per flow: # / 步骤 / 章 / 位置), 字段追踪 (folded per field: 环节 / 位置 / 条件), 字段口径不一致, 需求编号（完成度）(unfinished first) and 没有用例覆盖的组合. The 章 column is the jump: every chapter that a step's own-end positions belong to, straight to the line when that chapter shows it. A flow, field or finding with no own-end position is left out and counted in one line at the end (another repo's flow is one whose `repo` is set and differs; a flow without `repo` counts as both ends); another repo's positions inside a shown row are grey text.

| Field | Meaning |
| --- | --- |
| `basis` | A string, or one `{ repo, commit }` per repo. |
| `head` | The commit the tour body shows, when it differs from the basis (line numbers are already converted). |
| `flows` | `[{ name, repo, steps: [{ text, ...position }] }]`. A step's position may carry `also: [positions]` for further places. A flow whose `repo` is another repo gets an 另一端 tag. |
| `fields` | `[{ field, label, repo, consistent, finding, status, places: [{ role, condition, ...position }] }]`. |
| `fieldInconsistencies` | The reader's 字段口径不一致 list: strings, or `{ text, where, repo }`. Counted in the header and shown in its own section, so a page never claims 0 inconsistencies while the reader listed some. |
| `findings` | All the reader's findings, `{ id, severity, symptom, trigger, where, note, page }`, plus `status`, `fixedAt`, `recheckNote` after a recheck (see the chapter's `findings`); `page` links the card to its chapter. Put each one in its chapter's `findings` too. With any `status`, the 读者发现 table gets a 复判 column, counts the statuses and lists unfinished ones first. |
| `reqIds` | Either the old shape `{ rule, ids, ...position }`, or the reader's shape `{ id, text, source, status, previousStatus, where, note }`. With `status` or `text` present the table shows 编号 / 需求（出处）/ 状态 / 位置 / 说明; `status` is 已完成 / 部分完成 / 需运行时确认 / 不属于本仓库 / 没找到. `previousStatus` is the status from the previous read: when it differs, the 状态 column shows 「上一版 → 现在」 and the count line says how many changed. |
| `uncovered` | `[{ field, combo, note }]`. |

## Positions

A position is `{ file, line, page, shown, mark, line0, repo }`:
- `page`: the chapter it belongs to; `shown`: whether that chapter shows the line; `mark`: `changed` / `gone` when a fix rewrote or removed the line, with `line0` the reader's original line. Links always carry the line; the chapter scrolls to it and flashes it.
- `repo`: needed only when it differs from `meta.repo`, or when the flow or field it sits in has none. Another repo's position is plain text marked 另一端, never a link.
- A plain `"file:line"` string is allowed where no chapter maps to it; it shows as text.
- Wherever one position is expected, a list of positions is allowed too (`where`, or `also` on a step), and each one links on its own.

**Every own-end position with a `page` must be shown in that chapter.** For each one whose line the chapter's `blocks` do not contain, the generator adds it to a block at the end of that chapter's `blocks`, one block per file:

```
{ label: '需求主线提到的行', file, type: 'code', fold: true, isNew: false, reqs: {}, rows }
```

`rows` hold the line with 3 lines either side, read from the repo at `rev` (line numbers after any conversion), overlapping runs merged, `['…', null]` between runs. The referenced line's note names the spine item, such as `需求主线 PF3 第 1 步：列表行「编辑标签」`. Then set `shown: true`. Only a line a fix deleted (`mark: 'gone'`) stays unshown.

The template still covers a position left unshown: the link has a dashed underline, and the chapter opens with a note giving the full path, the lines this chapter does show for that file, and a copy button.

Links into the self-test report are relative (`../<Jira>-自测/report.html#<caseId>`); the console's review hub turns them into tab switches.
