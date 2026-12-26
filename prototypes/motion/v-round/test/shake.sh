#!/bin/bash
# The random rounds in many mixtures, always with new seeds: many menus, a list and its pieces, the viewer, the enquiry sheet; phone, wide, less motion. Then test/smooth.mjs, frame by frame, on the ways that start or end deep in a page. About 25 minutes: in the background.
#   URL=http://localhost:4331/held.html bash test/shake.sh [how often]        what each one did is in test/log/shake-*.txt, the last line says what there is to look at. The same seed gives the same round
cd "$(dirname "$0")/.."; export URL="${URL:-http://localhost:4300/plain.html}"; mkdir -p test/log; bad=""; n=0; export LONG=3; rm -f test/log/shake-*.txt
run() { n=$((n + 1)); local code k; for k in 1 2 3; do timeout -k 2 190 node test/random.mjs --n 8 --keep --seed $RANDOM "$@" > "test/log/shake-$n.txt" 2>&1; code=$?; grep -q "Target crashed\|browser has been closed" "test/log/shake-$n.txt" || break; sleep 15; done      # ended by the system, because memory ran out: once more
  [ $code -eq 0 ] && ! grep -q "^FAIL" "test/log/shake-$n.txt" || bad="$bad $n"; echo "$n $* : $(head -1 "test/log/shake-$n.txt"), $(tail -2 "test/log/shake-$n.txt" | tr '\n' ' ')"; [ -f film/random-1-is.png ] || ls film/random-*-is.png > /dev/null 2>&1 && for f in film/random-*.png; do mv "$f" "film/shake-$n-${f#film/random-}"; done; }
for i in $(seq 1 ${1:-1}); do
  for size in "" "--wide"; do
    run $size --with menu,menu,menu,menu,menu,back
    run $size --start '#/piece' --with viewer,viewer,viewer,viewer,enquire,enquire,back,piece,piece
    run $size --start '#/boutique' --with piece,piece,piece,piece,back,back,back,forward,forward
    run $size --with part,part,part,part,necklace,necklace,back,forward
    run $size
  done
  run --reduced --with menu,menu,viewer,piece; run --wide --reduced --start '#/boutique' --with piece,piece,viewer,enquire,back; run --w 360 --h 640; run --w 844 --h 390; run --w 768 --h 1024 --with menu,piece,enquire
done
for size in "" "--wide"; do for mix in foot,part,part,necklace,back,forward,logo logo,part,part,necklace,scroll,back,forward logo,entry,list,back,forward,part,scroll scroll,scroll,necklace,part,logo,back logo,back,forward,logo,foot; do
  n=$((n + 1)); for k in 1 2 3; do timeout -k 2 190 node test/smooth.mjs --seed $RANDOM --with $mix --deep --why $size > "test/log/shake-$n.txt" 2>&1; code=$?; grep -q "Target crashed\|browser has been closed" "test/log/shake-$n.txt" || break; sleep 15; done
  [ $code -eq 0 ] || bad="$bad $n"; echo "$n smooth $size $mix : $(head -1 "test/log/shake-$n.txt"), $(tail -1 "test/log/shake-$n.txt")"
done; done
echo "to look at:${bad:- nothing}"
