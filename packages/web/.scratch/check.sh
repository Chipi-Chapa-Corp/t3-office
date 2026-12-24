cd packages/web
run() { timeout 150 node --experimental-transform-types --no-warnings "$@" 2>&1 | cut -c1-420; }
for r in 0 1 2 4 5 8 12; do run .scratch/check.ts $r & done
for r in 0 1 3 5 8 12; do run .scratch/check.ts $r closed & done
run .scratch/bicycle.ts 14 &
wait
