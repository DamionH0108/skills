# Self-test report data (`templates/self-test-report.html`)

The template is fixed: copy it and change only the `DATA` object. Never edit its CSS or script. Everything below is a field of `DATA`. The example `DATA` in the template uses every field.

User decision 2026-12-08 (「做统一模板」). Before this, every self-test thread wrote its own report HTML, and the four reports then in use had four layouts. In DEMO-225 the narrow 证据 column stacked 「证据」 vertically, and the three review buttons wrapped onto two lines with a note box under every row.

## How a report is built

1. The self-test thread keeps its results as data: one record per case, with the evidence it recorded.
2. At the end of each round it copies the template to `<Jira>-自测/report.html` and fills `DATA` from all rounds so far.
3. It regenerates the whole page after every round, never hand-edits the HTML.

The page shows, in this order:

1. 结论
2. 本轮修复
3. 验收对照
4. 发现的问题
5. 用例
6. 没测到的及原因
7. 造的数据与还原
8. any extra `sections`

Empty parts are left out, except 结论 and 用例.

## Top level

| Field | Meaning |
| --- | --- |
| `meta` | `{ key, name, env, updated, rounds }`. |
| `conclusion` | `{ summary, groups }`: the plain conclusion, grouped by feature. |
| `fixes` | 本轮修复 cards (`self-test.md` → `Fix comparison`). `[]` when the round fixed nothing. |
| `acceptance` | One row per Jira acceptance item. |
| `findings` | Problems this report raises: `selfTest.findings`, in plain words. |
| `cases` | Every case, with its latest verdict. |
| `untested` | 没测到的及原因. |
| `data` | Test-environment data the rounds created or changed, and how each was restored. |
| `sections` | Optional extra tables, such as 交服务端核对 or 只记录、不判问题. |
| `anchors` | Optional. Old anchors that must keep working: `{ <old anchor>: <case id> }`. |

### `meta`

- `key`: the Jira id. It also names the storage key for marks, `mpd-selftest:<key>`.
- `name`: the demand name.
- `env`: the test-environment address.
- `updated`: when this version was generated, such as `2026-12-08 16:20`.
- `rounds`: `[{ id, date, scope, commit }]`, oldest first.
  - `id`: `R1`, `R2`, and so on.
  - `scope`: one sentence on what the round covered.
  - `commit`: `<repo>@<short sha>` of the code it tested, or several joined with `，`.

### `conclusion`

- `summary`: two or three plain sentences for the user: what holds, what does not, what needs their decision.
- `groups`: `[{ feature, verdict, text, problems, untested }]`, one per feature, not one per case.
  - `verdict` is `成立`, `部分成立`, `不成立`, `只记录` or `没测`.
  - `只记录` is for a feature that behaves as decided but is worth the user knowing, such as a known flash.
  - `text`: what was tested and whether it holds, in plain words.
  - `problems`: `[{ text, case, image }]`, the few problems, one sentence and one screenshot each.
  - `untested`: one sentence, or `''`.

### `fixes[]`

The card shape follows `self-test.md` → `Fix comparison`.

- `finding`: the finding id, such as `ST-G17`. It is also the card's anchor, `#fix-<finding>`.
- `case`: the case id the fix was rerun on.
- `problem`: the problem in one plain sentence.
- `before`, `after`: `{ round, image | clip | text, caption }`.
  - Take both on the same page, at the same width, with the same data and at the same step.
  - When the fix cannot be seen in a page, use `text` (the recorded data in plain words) and leave out `image`.
- `change`: `{ text, commit, tour, scope, shared }`.
  - `commit`: `<repo>@<short sha>`.
  - `tour`: the tour chapter link, `../<Jira>-导读/<page>#ch<N>`.
  - `scope`: the scope-check line, such as 「改了 3 个文件，没碰公用代码」.
  - `shared`: `[{ file, refs, diff }]`, the shared files the user accepted. They are shown in red, with the diff folded.
- `tryIt`: `{ url, steps, record }`, or `null` for an API or data fix.
- `stillFailing`: `true` when the rerun still fails. Put the new evidence in `stillNote`.

With more than five cards, each card shows one line and opens on click.

### `acceptance[]`

`{ id, quote, source, cases, verdict }`

- `quote`: the Jira text, word for word.
- `source`: where in Jira it is.
- `cases`: the ids of the cases that cover it.
- `verdict`: leave it `''` and the page works it out from the cases:
  - every case passed: 通过;
  - any case 有问题: 有问题;
  - no case run, or no case at all: 没测;
  - otherwise: 部分.

  Set `verdict` only when the user or the control thread decided otherwise.

Every acceptance row is must-review.

### `findings[]`

`{ id, status, text, case, image, source }`

- `status`: `有问题`, `需求待确认`, `已修`, `已修未复测` or `记为已知`.
- `source`: why it is a problem, such as the Jira line or the ledger decision.

### `cases[]`

`{ id, group, source, expect, actual, verdict, round, evidence, detail, history, tour }`

- `id`: stable across rounds, such as `E-02`. It is the row's anchor, so the review hub and the tour can link to `report.html#E-02`.
- `group`: the feature heading the case sits under. Cases keep their order inside a group.
- `source`: the requirement source: a Jira section, the test-submission note, a ledger decision.
- `actual`: what happened, in plain words.
- `verdict`: the latest round's result.
  - One of `通过`, `有问题`, `部分`, `只记录`, `没测`, `受阻` or `需求待确认`.
  - A state case run only on a fast network is `没测`, never `通过` (`Test cases` → state cases).
- `round`: the round that produced `verdict`.
- `evidence`: what opens in place under the row: `[{ type, src, caption, text }]`.
  - `type` is `image`, `clip`, `file` or `data`. It can be left out when `src` ends in an image or video extension.
  - `src` is relative to the report, such as `../<Jira>-自测-<date>/E-02.png`.
  - `data` items have `text` and no `src`: the recorded data translated into plain words, such as 「新旧两边提交的数据：一致」.
- `detail`: the technical record, folded under 技术细节: requests, responses, timestamps, pipeline numbers. A string, or a list of lines. Keep these out of `actual`.
- `history`: earlier rounds, newest first: `[{ round, verdict, actual }]`.
- `tour`: the tour chapters the case covers: `[[label, href]]`, such as `['第 4 章', '../<Jira>-导读/web.html#ch4']`.

A case is must-review when its `verdict` is not `通过`. A case that passed shows its 通过 button as 「默认通过」. This is display only: it is not stored, it is not in the copied summary, and it does not count toward 必审已标.

### `untested[]`, `data[]`, `sections[]`

- `untested`: `{ what, why, cases }`.
- `data`: `{ what, action, restore, check }`.
  - `what`: the record, with its 「【自测】」 name.
  - `action`: 新建, 修改 or 删除.
  - `restore`: 已删除, 已还原 or 保留（原因）.
  - `check`: the read-back that proves it.
- `sections`: `{ id, title, text, heads, rows }`. `rows` are lists of strings.

## Marks

The page stores the user's marks under `mpd-selftest:<key>`, as `{ <id>: { v, note } }`:

| Id | What is marked | Values |
| --- | --- | --- |
| a case id | a case | 通过 / 有疑问 / 要改 |
| `acc:<id>` | an acceptance row | 通过 / 有疑问 / 要改 |
| `fix:<finding>` | a fix card | 看过了 / 还不对 |

- In the console's review hub these go to `<Jira>-审查/marks.json` (`review-hub.md` → `Marks are saved to a file`). The control thread reads them there.
- Fix-card marks are optional and never count as the user's confirmation.
- 复制审查摘要 copies only the user's own marks and the number of must-review rows still unmarked.

## Anchors

| Anchor | Opens |
| --- | --- |
| `#<case id>` | Switches the filter back to 全部, opens the row's evidence and scrolls to it. |
| `#fixes` | The 本轮修复 section. |
| `#fix-<finding>` | Opens that card. |
| `#acc-<id>` | That acceptance row. |
| `#conclusion`, `#acceptance`, `#findings`, `#cases`, `#untested`, `#data` | That section. |

The review hub links to these anchors, for example `http://127.0.0.1:3210/#/<Jira>/review/report/fixes`.

When a case id or a row anchor changes, add the old anchor to `anchors` so links from the tour and the ledger still land on the case. Reports moved from an older layout list their old row anchors there, such as `r61` in DEMO-220.
