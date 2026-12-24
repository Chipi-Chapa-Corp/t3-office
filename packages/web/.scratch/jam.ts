import "./stub.ts";
import { createMap } from "../src/lib/physics/testing/officeMap.ts";
import { buildOfficeWorld3D } from "../src/lib/office3dBuilder.ts";
import { frameCity } from "../src/lib/world/place.ts";
import { planCity } from "../src/lib/world/cityPlan.ts";
import { UNPAINTED } from "../src/lib/world/plan.ts";
import { advance, enter, findTraffic, type Mover } from "../src/lib/world/streets/rules.ts";
import { planServices } from "../src/lib/world/streets/services.ts";
import { Streets } from "../src/lib/world/streets/streets.ts";
import { PERIOD } from "../src/lib/world/streets/timetable.ts";

const rooms = Number(process.argv[2]);
const quarters = process.argv[3] === "closed" ? [] : (["the-mile"] as const);
const layout = { ...createMap(rooms, 7), quarters };
const { streets: plan } = planCity({ ...frameCity(layout, buildOfficeWorld3D(layout).exteriorFootprint), quarters }, UNPAINTED);
const streets = new Streets(plan);
const roster = planServices(streets);
type Run = { mover: Mover; i: number; still: number };
let running: Run[] = [];
let done = 0, refused = 0;
const label = ({ mover: { at, speed, segment, granted, called, route, waited, stood }, i, still }: Run) => `${roster.vehicles[roster.services[i]!.vehicle]!.name}#${i} ${segment.id} at ${at.toFixed(1)} v${speed.toFixed(1)} still ${still.toFixed(0)} gate ${route.gates[granted] ? (route.gates[granted]!.line - at).toFixed(1) + route.gates[granted]!.turn : "-"} j${route.gates[granted]?.junction} call ${route.calls[called] ? (route.calls[called]!.at - at).toFixed(1) : "-"} waited ${waited.toFixed(0)} stood ${stood.toFixed(0)}`;
const sent = roster.services.map(({ at }) => Math.round(at * 10) % (PERIOD * 10));
const hard = new Map<string, string>();
let isJammed = false;
for (let tick = 0; tick < PERIOD * 10 * 6 && !isJammed; tick += 1) {
  sent.forEach((at, i) => {
    if (at !== tick % (PERIOD * 10)) return;
    const { route, build } = roster.services[i]!;
    const mover = enter(route, build, running.map((run) => run.mover));
    if (findTraffic(mover, running.map((run) => run.mover)).some(({ room }) => room < 3)) { refused += 1; return; }
    running.push({ mover, i, still: 0 });
  });
  const movers = running.map(({ mover }) => mover);
  for (const run of running) {
    const { mover } = run;
    const before = mover.speed;
    const leads = findTraffic(mover, movers);
    const seen = leads.map(({ room, speed }) => `${room.toFixed(1)}/v${speed.toFixed(1)}`).join(" ");
    advance(streets, mover, movers, leads, (tick % (PERIOD * 10)) / 10, 0.1);
    if ((before - mover.speed) / 0.1 > 8.5 && !hard.has(`${run.i}`)) hard.set(`${run.i}`, `${((before - mover.speed) / 0.1).toFixed(1)} from ${before.toFixed(1)}: ${label(run)} leads before ${seen} | all ${leads.map(({ room, speed }) => `${room.toFixed(1)}/v${speed.toFixed(1)}`).join(" ")}`);
    run.still = mover.speed < 0.1 && !(mover.stood > 0 && mover.stood < (mover.route.calls[mover.called]?.hold ?? 0)) ? run.still + 0.1 : 0;
    if (run.still > 120) isJammed = true;
  }
  const left = running.filter(({ mover }) => mover.at < mover.route.path.length);
  done += running.length - left.length;
  running = left;
  if (process.argv[4] && tick % 30 === 0 && tick / 10 > Number(process.argv[4]) && tick / 10 < Number(process.argv[4]) + 130) {
    const cycle = ((tick / 10) % PERIOD) % 24;
    const near = running.filter(({ mover }) => { const gate = mover.route.gates[mover.granted]; const inside = mover.route.gates[mover.granted - 1]; return (gate?.junction === 0 && gate.line - mover.at < 12) || (inside?.junction === 0 && mover.at - mover.build.length / 2 < inside.clear + 14); });
    console.log(`T ${(tick / 10).toFixed(0)} cycle ${cycle.toFixed(0)}: ` + near.map((run) => { const { mover } = run; const gate = mover.route.gates[mover.granted]; const inside = mover.route.gates[mover.granted - 1]; return `[${roster.vehicles[roster.services[run.i]!.vehicle]!.name.replace("car_", "")}#${run.i} ${mover.segment.id} ${gate?.junction === 0 ? `to ${(gate.line - mover.at).toFixed(1)} ${gate.turn} ${gate.movement}` : `in ${inside!.movement} clear ${(inside!.clear - mover.at).toFixed(1)}`} v${mover.speed.toFixed(1)}${gate?.junction === 0 ? " w" + mover.waited.toFixed(0) : ""}]`; }).join(" "));
  }
  if (isJammed) {
    console.log(`JAM after ${tick / 10} s`);
    for (const run of running.filter(({ still }) => still > 5).sort((a, b) => b.still - a.still).slice(0, 24)) {
      const near = findTraffic(run.mover, movers).map(({ room }) => room).sort((a, b) => a - b)[0];
      console.log(label(run), "next lead", near?.toFixed(1));
    }
  }
}
console.log(`rooms ${rooms} ${quarters.length}: arrived ${done}, refused ${refused}, running ${running.length}, hard brakers ${hard.size}`);
for (const line of [...hard.values()].slice(0, 5)) console.log("HARD", line);
