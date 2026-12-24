import "./stub.ts";
import { planCity } from "../src/lib/world/cityPlan.ts";
import { UNPAINTED } from "../src/lib/world/plan.ts";
import { spotOnLane, Streets } from "../src/lib/world/streets/streets.ts";
import { planTraffic, rehearseTraffic } from "../src/lib/world/streets/trafficPlan.ts";
import { LiveStreets } from "../src/lib/world/streets/liveStreets.ts";
import { openRoster } from "../src/lib/world/streets/services.ts";
const quarters = process.argv[2] === "open" ? (["the-mile"] as const) : [];
const FRAME = { centerX: 20, centerZ: 14, halfW: 24, halfD: 18, skatepark: { x0: -50.5, x1: -23.3, z0: 2, z1: 26 }, walkable: { x0: -55.7, x1: 70.5, z0: -30.5, z1: 58.5 }, quarters, hallZ: 14 };
const plan = planCity(FRAME, UNPAINTED);
const { conflicts, roster } = planTraffic(plan.streets);
const log = rehearseTraffic(plan.streets);
const open = () => new LiveStreets(new Streets(plan.streets, conflicts), openRoster(roster), (_, deliver) => deliver(log));
const stubborn = { x: spotOnLane(plan.streets.lanes[0]!, 0, 0).x, z: 14, yaw: 0, speed: 0, halfLength: 0.3 };
const NOON = 1_800_000_000;
const [here, away] = [open(), open()];
const at = (v: any) => { if (!v.mover) return "-"; const p = v.mover.route.path.pointAt(v.mover.at); return `${v.mover.at.toFixed(2)} v${v.mover.speed.toFixed(2)} ${v.isLate ? "late" : "ok"} g${v.mover.granted} c${v.mover.called} (${p.x.toFixed(1)},${p.z.toFixed(1)})`; };
const show = (s: LiveStreets, t: number, people: any[]) => s.follow(NOON + t, { people, vehicles: [], things: [] });
const past: string[][] = [], replay: string[][] = [];
const raw: any[][] = [[], []];
for (let f = 0; f <= 60 * 30; f += 1) show(here, f / 30, []);
for (let f = 60 * 30 + 1; f <= 105 * 30; f += 1) { show(here, f / 30, [stubborn]); if (f % 30 === 0) { past.push(here.driven.map(at)); raw[0]!.push(here.driven.map((v) => v.mover?.at)); } }
const slow = { people: [stubborn], vehicles: [], things: [] };
away.follow(NOON, { people: [], vehicles: [], things: [] });
const back = away as any;
const seconds = Array.from({ length: 45 }, (_, i) => 61 + i);
show(away, 105, [stubborn]);
const worst = here.driven.map((v, i) => ({ i, name: v.name, d: v.mover && away.driven[i]!.mover ? Math.abs(v.mover.at - away.driven[i]!.mover!.at) : 0 })).filter(({ d }) => d > 0.08).sort((a, b) => b.d - a.d);
console.log(JSON.stringify(worst.slice(0, 6)));
const fresh = open();
const coarse: string[][] = [];
fresh.follow(NOON + 60 - 0.1, { people: [], vehicles: [], things: [] });
for (let t = 1; t <= 450; t += 1) { fresh.follow(NOON + 60 + t / 10, slow); if (t % 10 === 0) coarse.push(fresh.driven.map(at)); }
for (const { i, name } of worst.slice(0, 2)) { console.log(name, i); seconds.forEach((s, k) => console.log(s, past[k]![i], " | ", coarse[k]![i])); }
