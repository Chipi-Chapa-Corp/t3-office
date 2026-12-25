import type { BearerBody } from "../../things/bearerBody.ts";
import { bearerBodyOf, gaitBodyOf, type Skeleton } from "../../people/skeleton.ts";
import { lowerOnto } from "../../sitting3d.ts";
import type { KeeperPose } from "../../world/keeper.ts";
import type { Vec } from "../../world/sculptor.ts";
import { STILL } from "../../world/sways.ts";
import type { Guest, LiveRoom, Moment, Piece, Running } from "../venue.ts";
import { depthOf, pullChain } from "../old_kiln/lift.ts";
import { DOOR, kilnAt } from "./firing.ts";
import { type Places, PotShelves } from "./ownPot.ts";
import { AT_THE_WHEEL, leanOverWheel, standStraight, throwPot } from "./potter.ts";
import { BESIDE_THE_WHEELS, KILN, KILN_AT, WHEELS } from "./sizes.ts";
import { Ear, hertzOf, hummedAt, STEP_SECONDS } from "./song.ts";
import { clankIron, crackle, hum } from "./sounds.ts";
import { PottersWheel, type WheelHead } from "./wheel.ts";

export type Moving = "kilnDoor" | "kilnFire" | "kilnFloor" | WheelHead;

const LEFT_ALONE_FOR = 90;
const SEES_WITHIN = 4;
const FURTHEST_GLANCE = 1.1;
const CRACKLES_EVERY = 0.31;
const MOUTH: Vec = [KILN_AT[0], 1, KILN_AT[2] + KILN.radius];
const SEAT = { floor: 0, height: AT_THE_WHEEL.at[1], posture: AT_THE_WHEEL.posture } as const;
const BUSY: KeeperPose = { yaw: 0, headYaw: 0, headPitch: 0.42, isWaving: false, right: [-0.6, 0.1, -0.8], left: [-0.6, -0.8] };
const LOOKING_ON: KeeperPose = { ...BUSY, headPitch: 0.36, right: [-0.1, 0.1, -0.3], left: [-0.06, -0.34] };

export function placeKilnDoor(turn: number): Piece {
  const [across, up, out] = KILN_AT;
  return { asset: "kiln_door", at: [across - KILN.mouth.half, up + KILN.sill, out + KILN.radius - 0.08], turn };
}

export function placeKilnFloor(sunk: number): Piece {
  const [across, up, out] = KILN_AT;
  return { asset: "kiln_floor", at: [across, up + KILN.floor - sunk, out] };
}

const yawTo = (from: Vec, to: Vec) => Math.atan2(to[0] - from[0], to[2] - from[2]);
const awayFrom = (from: Vec) => ({ at }: Guest) => Math.hypot(at[0] - from[0], at[2] - from[2]);

function glanceFrom(from: Vec, guests: readonly Guest[]): number {
  const away = awayFrom(from);
  const [nearest] = guests.filter((guest) => away(guest) < SEES_WITHIN).toSorted((a, b) => away(a) - away(b));
  return nearest ? Math.max(-FURTHEST_GLANCE, Math.min(FURTHEST_GLANCE, yawTo(from, nearest.at))) : 0;
}

export function openWorkshop(live: LiveRoom<Moving>, firelight: { readonly nth: number; readonly strength: number }, places: Places): Running {
  const shelves = new PotShelves(live, places);
  const wheels = [new PottersWheel(live, 1), new PottersWheel(live, 2)] as const;
  const [masters] = wheels;
  const bodies = new WeakMap<Skeleton, BearerBody>();
  let wasBurning = false;

  const work = (wheel: PottersWheel, skeleton: Skeleton, clock: number, isWorking: boolean, glance: number) => {
    leanOverWheel(skeleton, isWorking, clock, glance);
    skeleton.root.updateMatrixWorld(true);
    if (!bodies.has(skeleton)) bodies.set(skeleton, bearerBodyOf(gaitBodyOf(skeleton.root, skeleton), skeleton));
    if (isWorking) wheel.reach(bodies.get(skeleton)!);
    skeleton.root.updateMatrixWorld(true);
  };

  const mind = ({ clock, guests }: Moment, sitters: readonly (Guest | null)[], isThrowing: boolean, isWorking: boolean) => {
    const [across, up, out] = WHEELS[0]!;
    if (isThrowing) {
      const seat: Vec = [across, up, out + AT_THE_WHEEL.at[2]];
      const glance = isWorking ? 0 : glanceFrom(seat, guests);
      live.direct(seat, BUSY, (skeleton) => {
        lowerOnto(SEAT, skeleton, 0, STILL);
        work(masters, skeleton, clock, isWorking, glance);
      });
      return;
    }
    const watched = WHEELS[sitters[0] || !sitters[1] ? 0 : 1]!;
    live.direct(BESIDE_THE_WHEELS, { ...LOOKING_ON, yaw: yawTo(BESIDE_THE_WHEELS, watched) }, standStraight);
  };

  const ear = new Ear();
  const humAlong = (clock: number) => {
    const hummed = hummedAt(clock);
    const note = hummed && ear.catches(hummed.name, hummed.song, hummed.second);
    if (note) live.play(hum(hertzOf(note.pitch), note.steps * STEP_SECONDS), WHEELS[0]!);
  };

  const heat = ({ clock, dt, guests }: Moment) => {
    const { door, fire, isFiring } = kilnAt(live.notes.read("kiln"), clock * 1000);
    live.move("kilnDoor", placeKilnDoor(door));
    live.show("kilnFire", fire > 0);
    live.shine(firelight.nth, firelight.strength * fire);
    const isBurning = door === DOOR.shut;
    if (isBurning !== wasBurning) live.play(clankIron, MOUTH);
    if (isBurning && clock % CRACKLES_EVERY < dt) live.play(crackle, MOUTH);
    wasBurning = isBurning;
    const sunk = depthOf(live.notes, clock);
    live.move("kilnFloor", placeKilnFloor(sunk));
    const isEmpty = sunk === 0 && guests.every((guest) => awayFrom(KILN_AT)(guest) > KILN.radius);
    shelves.step({ isLoadable: !isFiring && sunk === 0, isFireable: !isFiring && isEmpty });
    const chain = pullChain(live.notes, clock, "shop");
    if (chain) live.offer(chain);
  };

  return {
    step(moment) {
      const { clock, guests } = moment;
      const sitters = wheels.map((wheel) => wheel.sitterAmong(guests));
      const isThrowing = !sitters[0] && clock - masters.leftAt() / 1000 > LEFT_ALONE_FOR;
      const master = isThrowing ? throwPot(clock, live.room.seed) : null;
      for (const [i, wheel] of wheels.entries()) {
        const sitter = sitters[i]!;
        wheel.step(moment, sitter, i === 0 ? master : null);
        if (sitter) live.bend(sitter, (skeleton) => work(wheel, skeleton, clock, true, 0));
      }
      mind(moment, sitters, isThrowing, master?.isWorking === true);
      if (isThrowing) humAlong(clock);
      heat(moment);
    },
  };
}
