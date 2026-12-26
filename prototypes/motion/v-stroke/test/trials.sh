# The small versions in test/versions, built and shaken at random: for whoever changes gold.js, stones.js or the layer, besides all.sh, which only knows one page at a time.
# usage: bash test/trials.sh [seed] [port]      about four minutes, so in the background; last line "to look at: nothing"
cd "$(dirname "$0")/.."; seed=${1:-97}; U=http://localhost:${2:-4300}; bad=""; export LONG=3
run() { name=$1; page=$2; shift 2; URL=$U/$page.html timeout 190 node "$@" > test/log/trial-$name.txt 2>&1 || bad="$bad $name"; grep -q "^FAIL" test/log/trial-$name.txt && bad="$bad $name"; echo "$name: $(tail -1 test/log/trial-$name.txt | cut -c1-160)"; }
for v in example lap trial words near broad sticky way; do node build.mjs test/versions/$v.js > /dev/null || bad="$bad build-$v"; done
for v in example lap trial words near broad sticky; do run $v $v test/random.mjs --n 2 --seed $seed; done
run way way test/ways.mjs back
run lap-wide lap test/random.mjs --n 1 --seed $seed --wide
run trial-calm trial test/random.mjs --n 1 --seed $seed --reduced
run lap-window lap test/window.mjs
run trial-shift trial test/shift.mjs
run words-clock words test/ownclock.mjs
timeout 190 node test/hooks.mjs > test/log/hooks.txt 2>&1 || bad="$bad hooks"; echo "hooks: $(tail -1 test/log/hooks.txt)"
echo "to look at:${bad:- nothing}"
