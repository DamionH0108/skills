# bug-gate 参考：自动收单（定时扫 Jira）

属于 `bug-gate` 技能（`../SKILL.md`）。定时任务每次新开一个会话，按本文件做一轮。平时只读本文件；扫到新单时，才读 `../SKILL.md` 的「收到问题后」。

用户 2026-12-07 的决定：

- 原话：「测试门卡能不能自动计入bug单。ai提出的不算。」
- 频率：选了「工作日每小时」。

当时核对的情况：

- 未上线需求上，测试手工提的 bug 单都已记进各总控台账。
- 但只有少数几张走过门卡，其余是用户直接贴给总控，或总控自己读 Jira 发现的。
- 所以门卡台账一直不全。

## 本机配置

`~/.config/bug-gate/auto-intake.json`。各字段：

- `cloudId`：Jira 站点。
- `bugIssueType`：缺陷的类型编号。JQL 里要写编号，写类型名可能查不到。
- `excludeReporters`：AI 账号的 accountId，用来排除 AI 自动建的单。
- `excludeTitlePrefixes`：标题前缀。用来排除在测试平台上手动点「提缺陷」建的单：报告人是人，但标题带平台前缀。
- `window`：往回查多久，例如 `-7d`。

文件不存在或缺字段：这一轮不扫。台账不动，推送一条通知说缺什么，然后结束。

## 一轮怎么做

1. **需求清单。** 先 `git -C ~/projects/mpd-control fetch -q origin`，再 `git -C … ls-tree --name-only origin/master`。取名字形如 `[A-Z][A-Z0-9]+-\d+` 的目录，每个是一个需求单号。

2. **查 Jira。** 只读，用 `searchJiraIssuesUsingJql`：
   - `fields` 只要 `summary`、`reporter`、`created`。
   - `maxResults` 设 50。

   ```text
   issuetype = <bugIssueType> AND created >= <window> AND statusCategory != Done
   AND reporter not in (<excludeReporters>)
   AND (issue in linkedIssues("<需求1>") OR issue in linkedIssues("<需求2>") OR … OR assignee = currentUser())
   ORDER BY created ASC
   ```

   - `linkedIssues` 不分链接类型。测试挂单时用的类型五花八门（added to idea、connects to、relates to），都能查到。
   - `assignee = currentUser()` 用来兜住指派给用户、但没挂到需求上的单。
   - `created >= -7d` 用的是 Jira 服务器的时间，不看本机时钟。电脑睡着漏跑几轮、或者赶上周末，都在这个窗口里；重叠的部分靠第 4 步去重。

3. **去掉 AI 提的。** 标题以 `excludeTitlePrefixes` 里任一前缀开头的单，跳过。测试平台的单由各总控按 mpd 的 `Test Platform Auto-Run` 自己分诊，门卡不管。

4. **去重。** 下面两处出现过的单号都跳过：
   - 门卡台账：`grep -o -w -E 'K1|K2|…' ~/.config/bug-gate/intake.md`
   - 总控台账：`git -C ~/projects/mpd-control grep -o -h -w -E 'K1|K2|…' origin/master -- '*-control.json' | sort -u`

   `-w` 防止 DEMO-21 误中 DEMO-211。

5. **全部跳过时，这一轮结束：**
   - 最后一句只写一行：「没有新单（查到 N 张，都已记过）」。
   - 不推送通知。
   - 用 `mcp__ccd_session_mgmt__archive_session` 归档本次会话，用自己的 session id（`get_session self`），免得每小时一个会话堆在侧栏里。

6. **有新单时：** 读 `../SKILL.md` 的「收到问题后」第 1–5 步。一张单当一条问题，和用户贴进来的一样处理，只有下面几处不同：
   - **读单。** 每张新单用 `getJiraIssue` 读一遍，取描述、复现步骤、环境、`issuelinks`、`parent`、指派人、报告人。
   - **认需求。** 按第 2 步的顺序认：
     - 挂在清单里某个需求上 → 就是这个需求。
     - 挂了两个及以上需求，或者一个都没挂 → 不要猜。
   - **不问用户，定时运行没人回答。** 原规则里要问用户的地方，一律改成在台账记一行：「需求」列写 `?` 或候选单号，「状态」写「待认领」，「最近更新」写原因。要问的地方包括：
     - 第 2 步：对不上需求，或对上多个。
     - 第 3 步：总控已归档、在「已上线」分区、找不到或对不上。

     用户之后在门卡会话里说怎么处理。
   - **门卡会话 id。** 转发消息里的「门卡会话」，写台账注释行 `<!-- 门卡会话：… -->` 里的 id，也就是长期开着的门卡会话，不要写本次定时会话的 id。总控的回执要回到那个会话，由它更新台账、通知用户。台账里没有这一行时：不转发，全部记「待认领」，原因写「门卡会话未登记」。
   - **来源和原话。**
     - 「来源」写 `Jira 自动｜<报告人>｜<单号链接>`。
     - 「原话」写 Jira 描述的原文。太长就截取，并注明「已截取」。
   - **编号和时间。**
     - 编号 `G-YYYYMMDD-NN` 里的日期，用这张单在 Jira 上的创建日期。
     - 「收到」列写 Jira 的创建时间。
     - 写台账前先重读一遍文件，接着当天最大的编号往下编。只追加，不改别人的行，因为门卡会话可能同时在写。

7. **收尾。**
   - 调一次 `PushNotification`，一行，不超过 200 字。例如：`【门卡】自动收单 2 张：PIX-a → PIX-b 总控已送达；PIX-c 待认领（没挂需求）`
   - 最后一句用一张短表：单号 / 需求 / 总控（`[标题](#local_…)`）/ 投递结果。
   - 有新单的这一轮不归档本次会话，留给用户看。

## 不做的事

和 `../SKILL.md` 的「不做的事」一样，另外：

- 不问用户。要用户定的，记「待认领」，并推送通知。
- 不处理总控的回执。回执发到门卡会话。
- 只归档本次定时会话自己，不碰别的会话。
