cd packages/web
for v in 1.2 1.4 1.6; do for z in 14 14 -6 34; do ( SLOW=$v timeout 200 node --experimental-transform-types --no-warnings .scratch/bicycle.ts $z
