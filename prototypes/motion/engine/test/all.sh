#!/bin/bash
# Every test of the pages, one after the other, about half an hour, longer on a crowded machine: run it in the background. usage: URL=http://localhost:4331/held.html bash test/all.sh [name ...]
# Logs in test/log/. The last line says which had something to say. With names: only those of the first group, and then the two checks of the preview
cd "$(dirname "$0")/.."; export URL="${URL:-http://localhost:4300/plain.html}"; mkdir -p test/log film/warm; bad=""; export LONG=6      # the tests may take six times as long as by themselves: with ten other programs at work three were not enough
GONE="Target crashed\|browser has been closed"      # when the machine runs out of memory the system ends a browser: then the test is run once more, up to three times
run() { local name=$1 code n; shift; for n in 1 2 3; do timeout 400 node "$@" > "test/log/$name.txt" 2>&1; code=$?; grep -q "$GONE" "test/log/$name.txt" || break; sleep 15; done; grep -q "^FAIL" "test/log/$name.txt" && code=1; echo "$name: $(tail -1 "test/log/$name.txt" | cut -c1-150)"; [ $code -eq 0 ] || bad="$bad $name($code)"; }
for t in ${@:-touch first turns more busy roll flicker names places covered plain shift photo menutwice busyhold window}; do if [ $t = turns ]; then run $t test/turns.mjs --limit 170; else run $t test/$t.mjs; fi; done
if [ $# -eq 0 ]; then
  for w in touch mouse keys links back foot deep menu list calm desk; do run ways-$w test/ways.mjs $w; done                                   # every way to every page and back
  run atonce test/atonce.mjs; run atonce-wide test/atonce.mjs --wide                                                                              # keyboard, menu, address, less motion: finished in the first frame
  run smooth test/smooth.mjs --seed $RANDOM; run smooth-wide test/smooth.mjs --wide --seed $RANDOM                                              # nothing jumps where one movement takes over from another
  run random test/random.mjs --seed $RANDOM; run random-wide test/random.mjs --wide --seed $RANDOM                                              # ten changes in a row, then as after a fresh load
  run beneath test/beneath.mjs --seed $RANDOM; run beneath-wide test/beneath.mjs --wide --seed $RANDOM; run load test/load.mjs --kbit 0; run load-slow test/load.mjs --kbit 400 --wait 300 --runs 2; run dock test/dock.mjs                    # a part chosen while home still grows out of the small picture; the first visit as it is seen, on a quick and on a slow line; the consultation button when the window changes its width
fi
for g in 120 250 400; do run twice-$g test/twice.mjs --gaps $g; done; run twice-wide test/twice.mjs --wide --gaps 200; run letgo test/letgo.mjs; run letgo-wide test/letgo.mjs --wide; run drawn test/drawn.mjs                              # everything tapped or clicked twice at one place; and a photograph drawn away while it opens
for w in 360,390 768,1024 1440; do run check-$w check.mjs "$URL" --widths $w; done
for a in "390 844 2" "360 640 2" "844 390 2" "1024 768 2" "195 422 1"; do set -- $a; run bigtext-$1 test/bigtext.mjs --w $1 --h $2 --text $3; done                           # the text alone enlarged; a phone zoomed by its browser
for w in 390 1440; do run contrast-$w contrast.mjs "$URL" --w $w; done
echo "to look at:${bad:- nothing}"
