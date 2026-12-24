cd packages/web
for r in 0 1 2 3 4 6 8 12; do timeout 100 node --experimental-transform-types --no-warnings .scratch/jam.ts $r > /tmp/city_jam_$r.txt 2>&1 & done
for r in 1 4 12; do timeout 100 node --experimental-transform-types --no-warnings .scratch/jam.ts $r closed > /tmp/city_jam_c$r.txt 2>&1 & done
wait
for f in /tmp/city_jam_*.txt; do cut -c1-330 $f | head -14; done
