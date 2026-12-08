#!/usr/bin/env bash
# MPD 改动范围检查：这次要合进 test 的改动碰了哪些公用代码，只认退出码。
# 用法：scope-check.sh <仓库目录> [--base <提交>] [--master <分支>] --shared <规则> [<规则> ...] [--planned <规则> ...]
#   --shared   这个仓库登记的公用代码（台账 projects[].shared），一条一个规则：
#              以 / 结尾表示整个目录（utils/）；其它是 bash 通配，* 可以跨目录（*.config.ts、*/package.json）；
#              不带通配就是从仓库根算起的一个文件（package.json 只指根目录那个）。
#   --planned  用户在 DESIGN 里已经同意改的公用代码（台账 projects[].plannedShared），规则写法同上。
#              只在第一次合进 test 时传；之后每次合并（修复）碰到公用代码都要问用户。
#   --base     从哪个提交之后算。默认 git merge-base HEAD origin/test：本分支上次合进 test 以后的提交，
#              还没合过就是整个分支。先 git fetch（合并预检会做），origin/test 旧了只会多报、不会漏报。
#   --master   不算从这个分支合进来的提交（默认 origin/master，不存在就不排除）。
# 只看本分支自己的非合并提交，不看工作区和未提交的改动。
# 每个文件一行：FILE ask|planned|own <路径> +<加> -<减> [refs=<大约多少个文件提到它>]
#   ask      公用代码，不在用户同意的范围里：合并前要用户同意
#   planned  公用代码，用户在 DESIGN 里同意过
#   own      不是登记的公用代码，或者是本分支新建的文件（行尾标「新建」：别人还没用上）
# 退出码：0 没碰计划外的公用代码；4 碰了，合并前要用户同意；2 用法错误、不是 git 仓库或找不到基准。
# 最后一行：RESULT clear|ask <计划外公用文件数>/<改动文件数> base=<短提交> head=<短提交>

set -u

usage() {
    echo "用法：scope-check.sh <仓库目录> [--base <提交>] [--master <分支>] --shared <规则> [<规则> ...] [--planned <规则> ...]"
    echo "RESULT error 用法错误"
    exit 2
}

dir=${1:-}
case $dir in ''|--*) usage ;; esac
shift

base=
master=origin/master
mode=
shared=()
planned=()
while [ $# -gt 0 ]; do
    case $1 in
        --base|--master)
            [ $# -ge 2 ] || usage
            if [ "$1" = --base ]; then base=$2; else master=$2; fi
            mode=
            shift 2
            ;;
        --shared) mode=shared; shift ;;
        --planned) mode=planned; shift ;;
        --*) usage ;;
        *)
            case $mode in
                shared) shared+=("$1") ;;
                planned) planned+=("$1") ;;
                *) usage ;;
            esac
            shift
            ;;
    esac
done
[ ${#shared[@]} -gt 0 ] || usage

cd "$dir" 2>/dev/null || { echo "RESULT error 无法进入 $dir"; exit 2; }
head=$(git rev-parse --short=9 HEAD 2>/dev/null) || { echo "RESULT error $dir 不是 git 仓库"; exit 2; }
branch=$(git rev-parse --abbrev-ref HEAD 2>/dev/null)

if [ -z "$base" ]; then
    git rev-parse -q --verify 'origin/test^{commit}' >/dev/null || { echo "RESULT error 没有 origin/test，用 --base 指定基准"; exit 2; }
    base=$(git merge-base HEAD origin/test 2>/dev/null) || { echo "RESULT error 算不出 HEAD 和 origin/test 的分叉点，用 --base 指定"; exit 2; }
fi
git rev-parse -q --verify "$base^{commit}" >/dev/null || { echo "RESULT error 找不到基准 $base"; exit 2; }
base_short=$(git rev-parse --short=9 "$base^{commit}")
excl=()
fork=
if git rev-parse -q --verify "$master^{commit}" >/dev/null; then
    excl=("^$master")
    fork=$(git merge-base HEAD "$master" 2>/dev/null)
fi

commits=$(git rev-list --no-merges --count HEAD "^$base" ${excl[@]+"${excl[@]}"})
stats=$(git -c core.quotepath=off log --no-merges --no-renames --numstat --format= HEAD "^$base" ${excl[@]+"${excl[@]}"} |
    awk -F '\t' 'NF >= 3 { f = $3; a[f] += ($1 == "-" ? 0 : $1); d[f] += ($2 == "-" ? 0 : $2) }
                 END { for (f in a) printf "%s\t%d\t%d\n", f, a[f], d[f] }' | LC_ALL=C sort -t "$(printf '\t')" -k1,1)

matches() {
    local f=$1 p
    shift
    for p in "$@"; do
        case $p in
            */) [[ $f == "$p"* ]] && return 0 ;;
            *) [[ $f == $p ]] && return 0 ;;
        esac
    done
    return 1
}

# 大约多少个文件提到它：一般按文件名找整词；index 文件和 Go 包按「上级目录/目录名」找路径片段
# （constants/track/index.ts 找 constants/track），免得 track 这种常见词把数字撑大。只是估计。
refs() {
    local f=$1 key dir flags=-w
    dir=$(dirname "$f")
    case $f in
        *.go|*/index.ts|*/index.tsx|*/index.js|*/index.jsx|*/index.mjs|*/index.vue)
            [ "$dir" = . ] && return
            key=$dir
            case $key in */*/*) key=${key#"${key%/*/*}"/} ;; esac
            flags=
            ;;
        *.ts|*.tsx|*.js|*.jsx|*.mjs|*.cjs|*.vue|*.py|*.scss|*.sass|*.less|*.css)
            key=$(basename "$f")
            key=${key%.*}
            key=${key#_}
            ;;
        *) return ;;
    esac
    [ -n "$key" ] || return
    printf ' refs=%s' "$(git grep -l $flags -F -e "$key" HEAD -- . ":(exclude)$f" 2>/dev/null | wc -l | tr -d ' ')"
}

ask_lines=
planned_lines=
own_lines=
asks=0
own=0
total=0
while IFS="$(printf '\t')" read -r f add del; do
    [ -n "$f" ] || continue
    total=$((total + 1))
    if matches "$f" "${shared[@]}" && [ -n "$fork" ] && ! git cat-file -e "$fork:$f" 2>/dev/null; then
        own=$((own + 1))
        [ $own -le 50 ] && own_lines+="FILE own $f +$add -$del 新建"$'\n'
    elif matches "$f" "${shared[@]}"; then
        if [ ${#planned[@]} -gt 0 ] && matches "$f" "${planned[@]}"; then
            planned_lines+="FILE planned $f +$add -$del$(refs "$f")"$'\n'
        else
            asks=$((asks + 1))
            ask_lines+="FILE ask $f +$add -$del$(refs "$f")"$'\n'
        fi
    else
        own=$((own + 1))
        [ $own -le 50 ] && own_lines+="FILE own $f +$add -$del"$'\n'
    fi
done <<EOF
$stats
EOF

echo "SCOPE $(basename "$(pwd)") $branch base=$base_short head=$head 本分支提交 $commits 个，改了 $total 个文件"
printf '%s' "$ask_lines$planned_lines$own_lines"
[ $own -gt 50 ] && echo "NOTE 另有 $((own - 50)) 个 own 文件没列出"
if [ $asks -gt 0 ]; then
    echo "ASK 上面 $asks 个 ask 文件是公用代码，不在用户同意的范围里：合并前把这几个文件的改动给用户看，用户同意了再合"
    echo "RESULT ask $asks/$total base=$base_short head=$head"
    exit 4
fi
echo "RESULT clear 0/$total base=$base_short head=$head"
exit 0
