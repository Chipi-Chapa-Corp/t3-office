import fs from "node:fs";
const rows = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const sum = (list) => list.reduce((all, { count }) => all + count, 0);
const owed = rows.filter(({ answer }) => answer.startsWith("owes"));
console.log(`COUNT ${process.argv[3]} all ${sum(rows)} take ${sum(rows.filter(({ answer }) => answer === "take"))} use ${sum(rows.filter(({ answer }) => answer === "use"))} owed ${sum(owed)}`);
const by = new Map();
for (const { place, what, answer, count } of owed) by.set(`${place} ${answer} ${what}`, (by.get(`${place} ${answer} ${what}`) ?? 0) + count);
console.log("OWED " + [...by].sort((a, b) => b[1] - a[1]).map(([name, n]) => `${name}: ${n}`).join("; "));
