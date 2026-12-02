#!/usr/bin/env bash
# MPD 合并前检查：在仓库目录里依次跑本仓库登记的检查命令，只认退出码。
# 用法：premerge-checks.sh <仓库目录> <命令1> [命令2 ...]
#   每条命令是一整个字符串，在仓库目录里用 bash -c 运行，例如：
#   premerge-checks.sh ~/repo "pnpm lint" "node --test scripts/*.test.cjs" "pnpm build:test"
# 全部命令都会跑（不在第一条失败时停），失败的打印最后 40 行输出，完整输出存在 LOG 目录。
# 由执行线程在合进 develop / test 前运行；构建慢时用 Bash 的 run_in_background。
# 退出码：0 全部通过且工作区干净；1 有命令失败；2 用法错误或不是 git 仓库；
#   3 全部通过但工作区不干净（只能自己参考，不能作为合并依据）。
# 最后一行：RESULT pass|fail <通过数>/<总数> head=<短提交> dirty=yes|no
#   dirty=yes 表示开跑前工作区有未提交或未跟踪的改动，或者某条检查命令改了已跟踪的文件
#   （比如带 --fix 的 lint），结果对不上任何提交，不能作为合并依据。
#   检查后多出来的未跟踪文件（多半是构建产物）只打 NOTE 提醒，不算不干净。
set -u

dir=${1:-}
if [ -z "$dir" ] || [ $# -lt 2 ]; then
    echo "用法：premerge-checks.sh <仓库目录> <命令1> [命令2 ...]"
    echo "RESULT error 用法错误"
    exit 2
fi
shift

cd "$dir" 2>/dev/null || { echo "RESULT error 无法进入 $dir"; exit 2; }
head=$(git rev-parse --short=9 HEAD 2>/dev/null) || { echo "RESULT error $dir 不是 git 仓库"; exit 2; }
branch=$(git rev-parse --abbrev-ref HEAD 2>/dev/null)
status_before=$(git status --porcelain 2>/dev/null)
tracked_before=$(git status --porcelain --untracked-files=no 2>/dev/null)
if [ -n "$status_before" ]; then dirty=yes; else dirty=no; fi

logdir=$(mktemp -d "${TMPDIR:-/tmp}/mpd-premerge-checks.XXXXXX")
echo "CHECKS $(basename "$(pwd)") $branch head=$head dirty=$dirty 共 $# 条"
echo "LOG $logdir"

total=$#
passed=0
i=0
for cmd in "$@"; do
    i=$((i + 1))
    log="$logdir/$i.log"
    start=$SECONDS
    bash -c "$cmd" >"$log" 2>&1
    code=$?
    secs=$((SECONDS - start))
    if [ "$code" -eq 0 ]; then
        passed=$((passed + 1))
        echo "CHECK $i/$total pass exit=0 ${secs}s $cmd"
    else
        echo "CHECK $i/$total fail exit=$code ${secs}s $cmd"
        echo "----- 第 $i 条最后 40 行输出（完整见 $log）"
        tail -n 40 "$log"
        echo "-----"
    fi
    tracked_now=$(git status --porcelain --untracked-files=no 2>/dev/null)
    if [ "$tracked_now" != "$tracked_before" ]; then
        echo "WARN 第 $i 条命令改了已跟踪的文件（比如带 --fix 的 lint），换成不改文件的写法；这次结果不能作为合并依据"
        git status --porcelain --untracked-files=no 2>/dev/null | head -n 10
        tracked_before=$tracked_now
        dirty=yes
    fi
done

new_untracked=$(comm -13 <(printf '%s\n' "$status_before" | grep '^??' | sort) <(git status --porcelain 2>/dev/null | grep '^??' | sort))
if [ -n "$new_untracked" ]; then
    echo "NOTE 检查后多了未跟踪文件（多半是构建产物，可以加进 .gitignore）："
    printf '%s\n' "$new_untracked" | head -n 10
fi
if [ "$dirty" = yes ]; then
    echo "WARN 工作区有未提交或未跟踪的改动，这次结果不能作为合并依据"
fi
if [ "$passed" -eq "$total" ]; then
    echo "RESULT pass $passed/$total head=$head dirty=$dirty"
    [ "$dirty" = yes ] && exit 3
    exit 0
fi
echo "RESULT fail $passed/$total head=$head dirty=$dirty"
exit 1
