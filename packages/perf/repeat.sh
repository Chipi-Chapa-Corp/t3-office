one() { PLANTED=$1 pnpm exec vitest run packages/perf -t "keeps an open Activity" 2>&1 | sed 's/\x1b\[[0-9;]*m//g' | grep -E "RESULT|AssertionError|Tests |rror:" | sort -u; }
(one; one; one; one; one) & (one objects; one buffer; one text) & wait
