# Skills · 多仓库需求协作

> Agent skills for Claude Code and Codex: run one requirement across several repositories with a control thread, one execution thread per repo, a bug intake desk and a release desk.

一个需求要改好几个仓库（比如前台、管理后台、服务端）时，用一个**总控**会话从头管到上线：记台账、派活、核实回报、处理 Jira；每个仓库各开一个**执行线程**写代码。测试提的问题交给**门卡**转回对应需求，所有待上线需求交给**上线台**统一排期。

| Skill | 做什么 | 怎么叫 |
| --- | --- | --- |
| [mpd](./mpd/) | 多项目需求总控：建台账、拆执行线程、自测、代码导读、合并前检查、Jira 协同、省 token 换班 | `/mpd DEMO-123 需求说明` |
| [bug-gate](./bug-gate/) | 测试问题门卡：认出问题属于哪个需求，转给它的总控，记转发台账。只认、只转、只记，不改代码 | `/bug-gate 测试原话或 Bug 单号` |
| [release-desk](./release-desk/) | 上线台：所有待上线需求共用，排上线顺序、预演合并冲突、写回滚；每一步正式环境操作都要你亲口确认 | `/release-desk` |

## 怎么运转

```mermaid
flowchart LR
  U["你：/mpd DEMO-123 需求说明"] --> C["总控<br/>台账 · Jira · 派活 · 核实"]
  C --> E1["执行线程<br/>前台仓库"]
  C --> E2["执行线程<br/>管理后台仓库"]
  C --> E3["执行线程<br/>服务端仓库"]
  E1 & E2 & E3 --> Q["自测 · 交叉审查 · 代码导读"]
  Q --> C
  C --> T["提测"]
  T -- 测试提问题 --> G["门卡 bug-gate"]
  G -- 转给对应总控 --> C
  T --> D["上线台 release-desk"]
  D --> L["已上线"]
```

- **一个需求一个总控。** 总控只协调不写业务代码，需求的范围、共享接口、决定和进度都记在台账里（一个你自己的私有 git 仓库，每个需求一个目录）。
- **一个仓库一个执行线程。** 执行线程是总控的子会话，在各自的 worktree 里开发，统一分支名，合进测试分支前先跑[合并前检查](mpd/scripts/premerge-checks.sh)和[改动范围检查](mpd/scripts/scope-check.sh)，碰到计划外的公用代码就停下等你同意。
- **只读的帮手。** 自测线程只测不改，结果每轮整页生成一份统一版式的[自测报告](mpd/templates/self-test-report.html)（结论、验收对照、用例和证据、没测到的，逐条可标通过 / 有疑问 / 要改）；交叉审查对比前后端已推送的代码；独立读者从固定提交写需求主线，生成一页[代码导读](mpd/templates/code-tour.html)，方便你审查。
- **阶段看得见。** 总控在侧栏按 `开发中 → 待测试 → 测试中 → 待上线 → 已上线` 分区移动，执行线程跟着它走。
- **测试问题跟到底。** 每条测试问题记交付进度（待你定 → 已派发 → 待你审 → 已进 test → 已构建 → 已通知测试 → 测试通过）、修复提交和谁来修，别人修的不记我们的提交。小修复（不碰公用代码、不超过 5 个文件 80 行、检查全过、复现和验证都有）由总控核对后直接合进测试分支，不等你审，随时可以撤回（[test-issues.md](mpd/references/test-issues.md) 第 9 条）。门卡还能定时从 Jira 自动收测试手工提的 bug 单（要自己配 `~/.config/bug-gate/auto-intake.json` 和定时任务，见 [auto-intake.md](bug-gate/references/auto-intake.md)）。
- **漏测补用例。** 别人找到的 Bug 修好后，总控要写清自测为什么没拦住，补一条用例，并把这类问题记进台账仓库的 `selftest-lessons/`；以后每轮自测写用例前先读这份清单，每周数一次进了清单的又漏了几次（[test-issues.md](mpd/references/test-issues.md) 第 11 条，脚本 [selftest-lessons.py](mpd/scripts/selftest-lessons.py)）。清单从空的开始，用你自己的 Bug 慢慢积累。
- **自动复盘。** 每周扫一遍会话记录，挑出你纠正 AI 的地方，归纳成问题模式，对照现有规则，最多提 5 条改动建议并附原话证据；你采纳了才改规则，之后几轮看同类问题有没有再出现（[retro.md](mpd/references/retro.md)，收集脚本 [retro-collect.py](mpd/scripts/retro-collect.py)，要自己建每周的定时任务）。
- **省 token。** 子线程只在关键节点叫醒总控；上下文过线、接下来又要等很久时，总控弹「换班」按钮，你点了才清空，之后靠台账和接班卡接着做（规则见 [SKILL.md](mpd/SKILL.md) 的 Context Budget）。过线和压缩由[提醒钩子](mpd/scripts/rule-watch.mjs)告诉它；规则改了也由它告诉在跑的总控（要自己登记到 `~/.claude/settings.json`）。

## 安装

两种装法选一种，都装的话同一个技能会出现两份。

### Claude Code：装插件（推荐）

```sh
claude plugin marketplace add DamionH0108/skills
```

```sh
claude plugin install mpd@damionh0108
```

三个技能装在一个插件里，命令带插件前缀：`/mpd:mpd`、`/mpd:bug-gate`、`/mpd:release-desk`。更新（重开会话后生效）：

```sh
claude plugin marketplace update damionh0108 && claude plugin update mpd@damionh0108
```

### Claude Code 或 Codex：链接到技能目录

```sh
git clone https://github.com/DamionH0108/skills.git
cd skills
```

在这个目录下按你用的客户端运行。目标位置已有同名技能时会跳过，不会覆盖。

**Claude Code**

```sh
mkdir -p ~/.claude/skills && for s in mpd bug-gate release-desk; do test -e ~/.claude/skills/$s || ln -s "$PWD/$s" ~/.claude/skills/$s; done
```

**Codex**

```sh
mkdir -p ~/.codex/skills && for s in mpd bug-gate release-desk; do test -e ~/.codex/skills/$s || ln -s "$PWD/$s" ~/.codex/skills/$s; done
```

用的是软链接，所以别删下载的目录。更新时在这个目录里运行 `git pull --ff-only`。

## 开始用

1. 建一个私有的台账仓库（例如 `~/projects/mpd-control`），在里面开一个新会话。
2. 输入 `/mpd DEMO-123 协调前台和管理后台的订阅设置`（插件安装用 `/mpd:mpd`，Codex 里用 `$mpd`）。
3. 总控会先整理需求卡（目标、范围、涉及仓库、共享接口、风险），再为每个仓库开执行线程。需要你拍板的地方它会问你。

## 模型

规则不锁模型，但默认值是按 Claude 写的：

| 谁 | 默认 |
| --- | --- |
| 总控 | 你开会话时选的模型。建议 Opus 5.5 + `high`：总控开的子会话，模型不能比总控贵，effort 不能比总控高 |
| 执行线程 | `claude-opus-5-5` + `xhigh`：总控先按 `high` 开好，再调到 `xhigh`，这时可能要你点一次同意 |
| 自测线程 | 每轮都用 Sonnet 5.5 + `medium`；没通过的用例把证据交给总控判断 |
| 独立读者、交叉审查 | 子代理，`opus` + `high` |
| 上线台、工具会话 | Opus 5.5 + `high` |

想换就在开需求时说，可以整个需求换，也可以只换某个仓库：

```
/mpd DEMO-123 需求说明。执行线程用 sonnet + medium，服务端仓库用 opus + high
```

- **花费：** Opus + `xhigh` 最贵。改动小、规则清楚的需求，执行线程可以先试 Sonnet。
- **Codex：** 表里都是 Claude 的模型名，子代理的 `opus` 写法也只有 Claude Code 认。在 Codex 里开需求时，请直接说各类线程用哪个模型。

## 使用前要知道

- **最适合 Claude Code 桌面版。** 子会话、侧栏分区、跨会话发消息和清空上下文都用到桌面版的会话工具；Codex 也能用，但嵌套、置顶和分区取决于客户端支持多少。
- **需求可以是 Jira 单，也可以是一段说明。** 要读写 Jira，先自己配好 Jira 连接和权限；本仓库不带任何授权。
- **有些步骤引用了作者团队自己的工具**（前端流程插件 `fe-workflow`、发版平台登记等），没有就跳过或换成你自己的。具体清单见 [mpd/README.md](mpd/README.md)。
- **示例都是占位。** 文中的单号（`DEMO-…`）、仓库名和地址都是虚构的；规则来自真实项目，具体信息已去掉。
- **别把真实需求放进来。** 台账、会话 ID 和业务代码放在你自己的私有仓库里，不要提交到这个公开仓库。

## 目录

```
.claude-plugin/  Claude Code 插件和插件市场清单
mpd/
  SKILL.md        总控规则主文件（入口）
  references/     按阶段读的细则：执行线程、自测、代码导读、交叉审查、合并前检查……
  templates/      代码导读、自测报告页面模板
  scripts/        合并前检查、改动范围检查、等测试流水线、复盘收集、漏测清单、换班和规则更新提醒
  CHANGELOG.md    每条规则改动的原因和日期
bug-gate/         门卡
release-desk/     上线台
```

## 配套

- [mpd-desk](https://github.com/DamionH0108/mpd-desk)：本地运行的控制台，读台账显示所有需求的看板、待办和审查台，也有 macOS 客户端。

## 作者与许可证

作者 [DamionH0108](https://github.com/DamionH0108)，按 [MIT 许可证](LICENSE) 发布：可以自由使用、修改和商用，复制或改编时请保留版权声明和作者署名（每个 SKILL.md 标题下的那一行）。在文章、分享或产品里用到时，欢迎注明出处并附上本仓库链接。
