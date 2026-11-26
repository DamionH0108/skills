#!/usr/bin/env bash
# MPD test 构建提醒：等待某个提交在 GitLab test 分支上的流水线结束。
# 用法：wait-test-pipeline.sh <仓库目录> [提交，默认 origin/test] [超时分钟，默认 40]
# 由总控用 run_in_background 运行；退出时 harness 会唤醒总控。
# 退出码：0 成功；1 失败或取消；2 超时或一直没有流水线；3 glab/git 出错。
set -u

dir=${1:?用法：wait-test-pipeline.sh <仓库目录> [提交] [超时分钟]}
rev=${2:-origin/test}
timeout_min=${3:-40}

cd "$dir" || { echo "RESULT error 无法进入 $dir"; exit 3; }
git fetch -q origin test || { echo "RESULT error git fetch 失败"; exit 3; }
sha=$(git rev-parse "$rev") || { echo "RESULT error 无法解析 $rev"; exit 3; }

url=$(git remote get-url origin)
path=$(printf '%s' "$url" | sed -E 's#^(https?://[^/]+/|git@[^:]+:)##; s#\.git$##')
enc=$(python3 -c 'import sys, urllib.parse; print(urllib.parse.quote(sys.argv[1], safe=""))' "$path")

echo "WAIT $path test ${sha:0:9}（每 30 秒查一次，最多 ${timeout_min} 分钟）"
last=""
for _ in $(seq 1 $((timeout_min * 2))); do
    json=$(glab api "projects/$enc/pipelines?sha=$sha&ref=test&per_page=1" 2>/dev/null) || {
        echo "RESULT error glab api 调用失败（检查 glab auth status）"
        exit 3
    }
    line=$(printf '%s' "$json" | python3 -c '
import json, sys
d = json.load(sys.stdin)
print("%s %s %s" % (d[0]["status"], d[0]["id"], d[0]["web_url"]) if d else "none - -")
')
    read -r status id web <<<"$line"
    if [ "$status" != "$last" ]; then
        echo "STATUS $status $id"
        last=$status
    fi
    case "$status" in
        success) echo "RESULT success $id ${sha:0:9} $web"; exit 0 ;;
        failed | canceled) echo "RESULT $status $id ${sha:0:9} $web"; exit 1 ;;
    esac
    sleep 30
done
echo "RESULT timeout ${last:-none} ${sha:0:9} ${web:-}"
exit 2
