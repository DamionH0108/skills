# /mpd · 多项目需求总控

一个需求同时涉及多个仓库时，用一个总控会话记录范围、共享接口和交付进度，每个仓库用自己的执行会话。支持 Claude Code 和 Codex；会话嵌套、置顶和侧栏归组取决于客户端提供的能力。

总控对需求全程负责，具体的活交给专门的线程：

| 线程 | 做什么 |
| --- | --- |
| 总控 | 记台账、找用户拍板、派活、核实回报、处理 Jira 和通知；合并、流水线、Jira 状态自己查，不让你做完再回报 |
| 执行线程 | 一个仓库一个；前端从 `fe-workflow` 开始，服务端先出接口契约；合进 develop / test 前先跑合并前检查（[scripts/premerge-checks.sh](scripts/premerge-checks.sh)，只认退出码）和改动范围检查（[scripts/scope-check.sh](scripts/scope-check.sh)），再做代码审查 |
| 自测线程 | 只测不改，默认在你已登录的 Chrome 里测，每条用例留关键截图；别的浏览器内核和设备模拟才用 Playwright；报告用固定模板（`templates/self-test-report.html`）每轮整页生成 |
| 交叉审查 | 只读子代理，联调前和提测前对比前后端已推送的代码 |
| 独立读者 | 不写代码、不参与自测的子代理，从固定提交写需求主线、标风险、列没覆盖的组合 |
| 门卡（[bug-gate](../bug-gate/)） | 收测试提的问题，转给对应需求的总控 |
| 上线台（[release-desk](../release-desk/)） | 所有待上线需求共用，排上线顺序、预演合并冲突、写回滚 |
| 每日巡检 | 阶段分区、完成标记、发版平台登记、提测说明、Jira 状态，规则在 [references/sidebar-stages.md](references/sidebar-stages.md) |
| 每周复盘 | 从会话记录里找你纠正 AI 的地方，对照规则提改动建议，你采纳了才改，规则在 [references/retro.md](references/retro.md) |

## 安装

**Claude Code 插件（推荐）**：一次装好 mpd、门卡和上线台，命令是 `/mpd:mpd`、`/mpd:bug-gate`、`/mpd:release-desk`。

```sh
claude plugin marketplace add DamionH0108/skills
```

```sh
claude plugin install mpd@damionh0108
```

**链接到技能目录**（Claude Code 或 Codex，和插件二选一）：先下载整个技能仓库：

```sh
git clone https://github.com/DamionH0108/skills.git
cd skills
```

在此目录下，按你使用的客户端选一条命令。目标路径已有同名技能时命令会停止，不会覆盖它。

**Claude Code**
```sh
mkdir -p ~/.claude/skills && test ! -e ~/.claude/skills/mpd && ln -s "$PWD/mpd" ~/.claude/skills/mpd
```

**Codex**
```sh
mkdir -p ~/.codex/skills && test ! -e ~/.codex/skills/mpd && ln -s "$PWD/mpd" ~/.codex/skills/mpd
```

门卡和上线台是可选的配套 skill，需要时同样链接（Codex 把 `~/.claude` 换成 `~/.codex`）：

```sh
for s in bug-gate release-desk; do test ! -e ~/.claude/skills/$s && ln -s "$PWD/$s" ~/.claude/skills/$s; done
```

保留下载的仓库目录。打开新会话，在 Claude Code 中输入 `/mpd DEMO-123 协调前台和管理后台的订阅设置`（插件安装用 `/mpd:mpd`），在 Codex 中用 `$mpd` 加上需求说明。链接安装更新时在下载的仓库中运行 `git pull --ff-only`；插件安装运行 `claude plugin marketplace update damionh0108 && claude plugin update mpd@damionh0108`，重开会话生效。

## 使用前

- 在自己的私有台账目录启动总控；不要把真实需求、会话 ID 或业务代码放入这个公开仓库。
- 前端执行流程引用独立的 `fe-workflow`；本仓库不包含该插件或 Jira 授权。要读写 Jira，须先配置相应连接和权限。
- 规则里还引用了作者团队自己的工具：发版平台 TSOps（分支登记）、`jira-sync`（fe-toolkit 插件的 `/jira-sync-start`、`/jira-sync-test`）、新服务接入助手 `onboard`、本机菜单栏的 `~/.config/dev-services` 登记表、测试平台（自动跑用例、提缺陷）和 AI 修 bug 平台（给缺陷开修复 MR）。没有这些工具时，跳过对应步骤或换成你自己的。
- 文中的单号（`DEMO-…`）、仓库名、地址都是占位，来自真实需求的经验已去掉具体信息。
- 默认分支基线为最新的 `origin/master`。团队使用 `main` 时，在启动需求时明确指定。执行模型也可按本机可用模型覆盖。

完整的拆分规则、会话归组、Jira 优先级与交接模板见 [SKILL.md](SKILL.md)。

作者 [DamionH0108](https://github.com/DamionH0108)，MIT 许可证。复制或改编时请保留作者署名。
