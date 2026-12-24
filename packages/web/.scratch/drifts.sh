cd packages/web
for d in 1.2 2 3; do W=/tmp/city-w$d; rm -rf $W; mkdir -p $W/packages/web; cp -r --reflink=auto ../protocol $W/packages/; cp -r src package.json tsconfig.json .scratch $W/packages/web/; ln -s $PWD/node_modules $W/packages/web/node_modules; ln -s $PWD/../../node_modules $W/node_modules; sed -i "s/^const DRIFTS_OVER = .*/const DRIFTS_OVER = $d;/" $W/packages/web/src/lib/world/streets/liveStreets.ts; (cd $W/packages/web && timeout 150 node --experimental-transform-types --no-warnings .scratch/turn.ts > out.txt 2>&1) & done
wait
for d in 1.2 2 3; do echo == $d; cut -c1-1100 /tmp/city-w$d/packages/web/out.txt; rm -rf /tmp/city-w$d; done
