cd packages/web
setsid nohup timeout 1500 npx vitest run "$@" --testTimeout 1200000 --hookTimeout 600000 > /tmp/city-walk.txt 2>&1 < /dev/null &
sleep 200
tail -c 7000 /tmp/city-walk.txt
