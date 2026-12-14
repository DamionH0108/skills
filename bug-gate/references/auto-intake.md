# bug-gate 参考：自动收单（定时扫 Jira）

属于 `bug-gate` 技能（`../SKILL.md`）。定时任务每次新开一个会话，按本文件做一轮：收测试手工提的 bug 单，再把需求主单上的新评论转给总控（「主单新评论」一节，2026-12-08 起）。平时只读本文件；扫到新单时，才读 `../SKILL.md` 的「收到问题后」。

用户 2026-12-07 的决定：

- 原话：「测试门卡能不能自动计入bug单。ai提出的不算。」
- 频率：选了「工作日每小时」。
- 时段：北京时间 9–18 点（2026-12-14 改）。原来的排法落在北京时间 22 点到次日 7 点，白天提的单要到晚上才转。改定时任务的时间后，用 `list_scheduled_tasks` 的 `nextRunAt` 换算成北京时间核对一遍。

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

   做完第 4 步，先按下面「主单新评论」一节做一遍，再接第 5 步。

5. **新单全部跳过、也没有转出新评论时，这一轮结束：**
   - 最后一句只写一行：「没有新单（查到 N 张，都已记过）；主单新评论 0 条」。缺快照的需求跟在后面，例如「缺快照：PIX-a」。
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
   - 调一次 `PushNotification`，一行，不超过 200 字。例如：`【门卡】自动收单 2 张：PIX-a → PIX-b 总控已送达；PIX-c 待认领（没挂需求）；主单新评论：PIX-d 2 条已转总控`
   - 最后一句用一张短表：单号 / 需求 / 总控（`[标题](#local_…)`）/ 投递结果。转了新评论的，每个需求再加一行：需求 / 新评论条数 / 总控 / 投递结果。
   - 只有新评论、没有新单时，跳过第 6 步，直接收尾。
   - 有新单或转了新评论的这一轮不归档本次会话，留给用户看。

## 主单新评论

用户 2026-12-08 的决定：

- 背景：团队现在的流程是，测试提优化单后把变更同步到需求主单的评论里，产品的新更新也会发在主单评论里。用户：「对，包括那个AI小哥也会把新的产品更新的放在评论里」。mpd 从 f0e1004 起把主单评论算作需求原文（mpd `SKILL.md` → `Requirement Source Changes`）。
- 频率：用户说「评论的巡检不可以是每天的」，所以放进门卡每小时这一轮，直接转给总控。每天的阶段巡检只在看板上标「需求原文改过」，作兜底。

每一轮在第 4 步之后、第 5 步之前做：

1. **要查的需求。** 按台账找，不按会话标题找：两个需求可能共用一个总控，标题里只写了其中一个（例如 DEMO-225 跟着 DEMO-208 的总控）。
   - 第 1 步的需求清单里，每个单号读台账：`git -C ~/projects/mpd-control show origin/master:<单号>/<单号>-control.json`（第 1 步已经 fetch 过），取 `claudeThreads.control.sessionId` 和 `sourceSnapshot.at`。
   - 用 `list_sessions`（limit 200）对照总控会话：只查没归档、不在「已上线」分区的。会话不在列表里、已归档或在「已上线」的，跳过。
   - 没有 `sourceSnapshot` 的，跳过，记进本轮结果的「缺快照」。每天的巡检会报 `缺原文快照`，由总控补。
2. **自己的账号。** 每轮调一次 `atlassianUserInfo`，取 accountId。
3. **先看主单动过没有。** 读 `~/.config/bug-gate/comment-seen.json`（文件不存在当作空），格式：

   ```json
   { "issues": { "<单号>": "<主单 updated>" }, "comments": { "<单号>": { "<评论 id>": "<updated，没有就用 created>" } } }
   ```

   用一次 `searchJiraIssuesUsingJql`：`key in (<单号…>)`，`fields` 只要 `updated`。主单的 `updated` 和 `issues` 里记的一样，说明上一轮以后没人动过它，这一轮不读它的评论。评论正文可能很长（一份提测说明几万字），所以不要每轮都把所有评论读一遍。
4. **读评论。** 动过的主单用 `listJiraIssueComments` 读评论（只读），一定要带 `view: "evidence"`：默认视图只有作者的显示名，没有 accountId，分不出哪条是自己发的。取 id、作者 accountId 和显示名、`created`、`updated`、正文。留下同时满足这三条的：
   - `created` 或 `updated` 晚于 `sourceSnapshot.at`。`at` 没带时区的（例如 `2026-12-08T03:07`），按最早可能的时刻算，也就是当作 `+14:00`，宁可多转一次；
   - 作者 accountId 不是自己的。别的账号都算，包括机器人和 AI 账号：产品更新也可能由它们发；
   - `comments` 里没记过这条，或者记的时间和这次的 `updated` 不一样。同一条评论后来又改过，`updated` 变了，要再转一次。

   `total` 超过一页时按 `startAt` 翻页读完。
5. **转给总控。** 每个有新评论的需求，给台账里记的总控（`claudeThreads.control.sessionId`）发一条 `SendMessage`。

   ```text
   【主单新评论】<单号>｜<N> 条（门卡每小时巡查转来，不用回执）
   - 评论 <id>｜<作者>｜<created>（改过：<updated>）
     <正文前 300 字；超出的注明「已截取」>
   请按 SKILL.md → Requirement Source Changes 对齐：读评论全文，有需求变化的照常改记录；没有的记「评论无需求变化」；然后重拍 sourceSnapshot，提交台账。
   ```

   - 投递结果是 delivered 或 queued，都算送达。送达以后，把这些评论的 id 和时间写进 `comments`，再把这个主单的 `updated` 写进 `issues`。
   - 没送达的都不写，下一轮再转。
   - 主单动过、但没有要转的评论（只是状态变了，或者新评论是自己发的），也把它的 `updated` 写进 `issues`。
6. **记进本轮结果。** 每个转了评论的需求一行：单号 / 新评论条数 / 总控 / 投递结果。

这一节不做的事：

- 不判断评论有没有需求内容，交给总控判断。
- 不改台账。`sourceSnapshot` 由总控对齐后重拍。
- 不回复评论，不动 Jira。
- 总控台账没推到 origin 时，这里读到的快照可能是旧的，已经对齐过的评论会被再转一次。`comment-seen.json` 保证同一条只转一次，总控收到后记「已对齐」即可。

## 不做的事

和 `../SKILL.md` 的「不做的事」一样，另外：

- 不问用户。要用户定的，记「待认领」，并推送通知。
- 不处理总控的回执。回执发到门卡会话。
- 只归档本次定时会话自己，不碰别的会话。
- 不在门卡台账（`intake.md`）里记主单评论。评论转没转过，只记在 `comment-seen.json`。
