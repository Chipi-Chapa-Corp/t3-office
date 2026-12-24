import fs from "node:fs";
const rows = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const added = ["blueprint_table", "hydrant", "lamp", "mailbox", "parasol", "rubber_duck", "traffic_light", "wheelbarrow"];
const by = Object.fromEntries(added.map((name) => [name, rows.filter(({ what }) => what === name).reduce((all, { count }) => all + count, 0)]));
console.log("SWEEP added uses", JSON.stringify(by), Object.values(by).reduce((a, b) => a + b, 0));
