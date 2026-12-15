# MPD reference: Requirement Checklist (需求对照表)

Part of the `mpd` skill (`../SKILL.md`), moved out of it on 2026-12-03 to keep the always-loaded file small; the rules are unchanged. Read this before you check a START/DESIGN report, let EXECUTE start, or approve a test-submission preview. Execution threads read it before their DESIGN report and their Handoff Report. Section names mentioned here that are not in this file are in `../SKILL.md` or in another file listed in its `On-demand References`.

## Requirement Checklist (需求对照表)

The user may hand review over entirely ("你来完成代码审查"). Delegated review must still check the requirement itself, not only the code. In DEMO-205 (2026-11) every merge passed the code checks, yet the first version showed sample text from the design branch while Jira plainly said the content comes from Docmost: the Docmost link returned a login page once, the execution thread turned "we can't reach it" into "product has not decided the source", and nobody compared the result with Jira. The checklist exists so the user can spot that in one glance without reading code.

Build it twice and show it to the user both times; it goes in the ledger (`requirementChecklist`).

1. **Before EXECUTE** (part of the START/DESIGN report). One row per requirement item in Jira, quoted from Jira, not paraphrased:

   | # | Jira 原文要求 | 依据（Jira / UI 稿 / 用户拍板 / 自定） | 计划怎么做 | 与 Jira 不一致或拿不到 |
   | --- | --- | --- | --- | --- |

2. **Before test submission** (part of the Handoff Report, and before any `test-submission` preview). Same rows, plus:

   | 实际做成 | 怎么验证的（证据） | 结论：符合 / 不符合 / 未做 / 卡住 |
   | --- | --- | --- |

Rules:

- Put every row that is not 符合 at the top, with a one-line reason. If there are none, say 「全部符合」 explicitly.
- Read Jira's scope words literally. 「按 UI 稿执行」 covers only the item it is written on (entry, layout, interaction, visuals); it never overrides what Jira says about content, data, sources, fields or rules. A design branch is a UI source only; its mock content, sample dates and preview-only code are never deliverables.
- When the UI committed a design branch, it is merged into the feature branch and built on (`references/execution-threads.md` → `UI design branch`). Its diff is walked against every row: what the design already did, what we must add, and where it differs from Jira. Where it differs, Jira wins unless the user decides otherwise, and the point is recorded as a decision.
- A source, document, API or data owner that Jira names is a decided requirement, not an open question. If it cannot be reached, the row is 卡住 and the thread asks the user or the named owner for access right away (see `Execution Agent Duties`). Never replace it with sample content to keep going.
- The control thread checks the table against Jira itself (re-read the Jira description, open the linked sources) before letting EXECUTE start and before approving a test-submission preview. Any 不符合 / 未做 / 卡住 row on a Jira-stated requirement blocks test submission unless the user explicitly accepts that exact row; record the user's words.
- Do not write a blocking gap into the test submission's risk section as a way of shipping it. A risk note is for real residual risk, not for a requirement the build does not meet.
