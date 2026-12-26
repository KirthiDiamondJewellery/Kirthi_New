#!/bin/bash
# The strips that show a page and its movement, two to ten minutes, one browser at a time: run it in the background.
#   bash test/film-all.sh [address] [prefix] [name ...]      names: tap back load menu piece desk press calm small plain second interrupt (none: all of them)
cd "$(dirname "$0")/.."; U=${1:-http://localhost:4300/plain.html}; P=${2:-film/join}; shift 2; WANT="${*:-tap back load menu piece desk press calm small plain second interrupt}"
f() { timeout 59 node film.mjs "$U" "$@" || echo "NOT MADE: $*"; }; on() { [[ " $WANT " == *" $1 "* ]]; }
if on tap; then for s in boutique custom brides methodology heritage journal; do f tap:$s $P-tap-$s; done; f tap:maison $P-tap-maison --until 1600 --cols 9; fi
if on back; then f back:boutique $P-back-boutique --until 1000; f back:custom $P-back-custom --until 1000; fi
on load && f load $P-load --until 1200
on menu && f menu $P-menu --until 875 --step 25 --cols 12 --scale 0.4 --then "400 menu:heritage"
on piece && f piece $P-piece --start '#/boutique' --scroll 420 --step 50 --until 1150 --cols 12 --scale 0.4 --then "700 back"
on desk && f click:custom $P-desk-custom --w 1440 --h 900 --cols 5 --scale 0.35
on calm && f tap:brides $P-calm --reduced --step 25 --until 250 --cols 12 --scale 0.4
on small && f tap:journal $P-small --w 360 --h 640
on plain && f tap:heritage $P-plain --plain --step 40 --until 960 --then "360 back" --cols 13 --scale 0.35      # no WebGL
if on press; then      # a finger lands, stays, and is taken away at 300 ms: every part from near, 2 px per CSS px
  rows=()
  while read -r s x y w h k; do f hold:$s $P-press-$s --dpr 2 --crop $x,$y,$w,$h --step 50 --until 550 --cols 13 --scale $k --then "300 off"; rows+=("$s=$P-press-$s.png"); done <<'ROWS'
boutique 90 404 200 170 0.45
custom 190 404 200 170 0.45
brides 59 221 264 224 0.341
methodology 190 217 200 170 0.45
heritage 0 278 200 170 0.45
maison 95 127 200 170 0.45
journal 136 347 200 170 0.45
ROWS
  python3 -I test/stack.py $P-press.png "${rows[@]}"; rm -f $P-press-*.png
fi
if on second; then      # something else is chosen on the way: another part at 120, 250 and 400 ms, the way back, the menu
  rows=()
  while read -r n ms what; do f tap:boutique $P-second-$n --cols 24 --scale 0.25 --then "$ms $what"; rows+=("The Boutique, and at $ms ms $what=$P-second-$n.png"); done <<'ROWS'
a 120 tap:heritage
b 250 tap:heritage
c 400 tap:heritage
d 250 back
e 250 menu
ROWS
  python3 -I test/stack.py $P-second.png "${rows[@]}"; rm -f $P-second-[a-e].png
fi
if on interrupt; then      # somebody who cannot decide: on the way back, forward and back again, on the ways where the necklace is not carried
  F='js:history.forward()'; g() { f "$@" --step 33 --cols 24 --scale 0.24; }
  g piece $P-interrupt-a --start '#/boutique' --scroll 420 --until 726 --then "150 back" --then "290 $F" --then "430 back"
  g foot:journal $P-interrupt-b --until 726 --then "200 back" --then "330 $F"
  g foot:journal $P-interrupt-e --until 726 --then "150 tap:maison"
  g logo $P-interrupt-c --start '#/heritage' --scroll 1200 --until 726 --then "130 back" --then "260 $F"
  g logo $P-interrupt-d --start '#/boutique' --scroll 1500 --from 560 --until 1286 --then "600 back" --then "760 $F" --then "900 back"
  python3 -I test/stack.py $P-interrupt.png "a piece; back at 150, forward at 290, back at 430=$P-interrupt-a.png" "home by the link at the foot; back at 200, forward at 330=$P-interrupt-b.png" "the same, and Kirthi Maison touched at 150=$P-interrupt-e.png" \
    "home from deep inside a page; back at 130, forward at 260=$P-interrupt-c.png" "home, and at rest there; back to a page left deep down at 600, home again at 760, back at 900=$P-interrupt-d.png"; rm -f $P-interrupt-[a-e].png
fi
