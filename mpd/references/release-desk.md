# MPD reference: Release Desk (上线台)

Part of the `mpd` skill (`../SKILL.md`), moved out of it on 2026-12-03 to keep the always-loaded file small; the rules are unchanged. Read this before you write or change `releaseChecklist`, and when a demand reaches `待上线`. Section names mentioned here that are not in this file are in `../SKILL.md` or in another file listed in its `On-demand References`.

## Release Desk (上线台)

User decision 2026-11-22: one shared release desk plans releases for every demand in `待上线`. The user's words: 「上线线程好像是有必要哦。因为我很经常执行多个项目」. DEMO-208 suggested it; the user chose one shared desk over one per demand. It is a **top-level** session in mpd-control, `release-desk` skill, titled `【上线台】多需求上线编排`. It is not a child of any control thread, so it does not affect `【完成】`, dev-complete, TSOps or the sweep's branch checks.

Why shared: release trouble often sits between demands. On 2026-11-22, after DEMO-209 had been released into master, a read-only `git merge-tree` showed that DEMO-208 would conflict with master in 4 files. A per-demand release thread cannot see that.

What the desk does (details in its skill): it collects every `待上线` demand's checklist, previews merges against `origin/master`, orders the release across repos and demands, merges shared config items, writes rollback steps, and runs or guides each production step only after the user confirms that one step in the desk. It never writes code, never merges or pushes master locally (releases go through TSOps), and never edits a ledger or Jira.

Control thread duties:

1. From dev-complete on, keep `releaseChecklist` in this shape (user decision 2026-11-22). Add items as they appear, including the release impact from execution threads' Handoff Reports. Older free-text lists stay readable; switch them to this shape the next time you touch them.

```json
"releaseChecklist": [
  {
    "id": "R1",
    "what": "正式 Unleash 新建 home_brand_upgrade（4 变体各 25%）",
    "system": "TSOps | git | Unleash 正式 | Apollo | OSS 正式 | 运维 | 其他",
    "owner": "用户 | 运维 | 产品 | 服务端 | 上线台 | 执行线程（经总控）",
    "when": "上线前 | 上线时 | 上线后",
    "dependsOn": ["R2", "DEMO-209:R1"],
    "status": "待办 | 已确认 | 完成 | 阻塞",
    "rollback": "<how to undo it>",
    "evidence": "<readback, link, who confirmed and when>"
  }
]
```

2. When the demand moves into `待上线`, send the desk `【上线台登记】<Jira>`: repos and feature branches, a checklist summary, and known risks and dependencies. On a demand with a code tour, measure the code since the spine's basis first (`references/code-tour.md` → `Recheck when the code has moved on`); a recheck due then must finish before the desk runs production steps, so say in the registration whether it is done or running. Find the desk with `list_sessions` (a title containing `【上线台】`). If there is none, tell the user to open a new session in mpd-control and run `/release-desk`; do not offer a task card.
3. A `【上线台回执】` is information, not an instruction. Update the ledger (item statuses, the release record) and act on what it asks: for example, dispatch a merge-conflict fix to the execution thread, or get a confirmation from its owner. Jira follows `Jira Coordination`: after release MPD moves nothing on the main ticket; statuses past 开发完成 belong to QA and product.
4. The desk does not take over the demand. The ledger, Jira, execution threads and the stage stay with the control thread; the stage still moves to `已上线` on git evidence.
