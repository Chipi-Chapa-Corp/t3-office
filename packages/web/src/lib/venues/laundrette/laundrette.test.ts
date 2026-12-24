import { gzipSync } from "node:zlib";
import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { bakeVenue } from "../../../../bake/bakeVenue.ts";
import { KIT_UNIT } from "../../world/kitFormat.ts";
import type { Piece } from "../venue.ts";
import { VoxelShade } from "../../world/voxelShade.ts";
import { EMPTY_DRUM, MOST_IN_A_DRUM, MOST_SPOONS, pourSoap, putIn, readDrum, start, washOf, writeDrum } from "./drum.ts";
import { DYES, dyedTogether } from "./dye.ts";
import { MODELS } from "./models.ts";
import { HINGE, INSIDE, PORTHOLE, PORTHOLES, ROOM, SIGN, STAND } from "./sizes.ts";
import { furnish, moving, type Wash } from "./room.ts";
import { CYCLE, drumAngle, foamAt, phaseAt, pressAt, rattleAt } from "./washCycle.ts";

const STEP = 1 / 60;
const shapes = new Map<string, THREE.Box3>();

function shapeOf(asset: string): THREE.Box3 {
  const known = shapes.get(asset);
  if (known) return known;
  const { position } = MODELS[asset as keyof typeof MODELS]().build();
  const points = Array.from({ length: position.length / 4 }, (_, i) => new THREE.Vector3(position[i * 4]!, position[i * 4 + 1]!, position[i * 4 + 2]!).divideScalar(32767));
  const shape = new THREE.Box3().setFromPoints(points);
  shapes.set(asset, shape);
  return shape;
}

const PLAINLY_BEHIND = 0.25;
const moments = Array.from({ length: Math.ceil((CYCLE.end + 2) / STEP) }, (_, i) => i * STEP);

describe("a wash", () => {
  it("turns the drum without a jump and leaves it still at the end", () => {
    for (const at of moments) expect(Math.abs(drumAngle(at + STEP) - drumAngle(at))).toBeLessThan(0.3);
    expect(drumAngle(CYCLE.end + 60)).toBe(drumAngle(CYCLE.end));
    expect(phaseAt(CYCLE.end + 60)).toBe("done");
  });

  it("rocks both ways while washing and turns one way while spinning", () => {
    const turns = (from: number, to: number) => moments.filter((at) => at > from && at < to).map((at) => Math.sign(drumAngle(at + STEP) - drumAngle(at)));
    expect(new Set(turns(CYCLE.fill, CYCLE.wash))).toEqual(new Set([1, -1]));
    expect(new Set(turns(CYCLE.rinse + STEP, CYCLE.end - STEP))).toEqual(new Set([1]));
  });

  it("has neither foam nor a rattle nor pressed clothes once it is done", () => {
    for (const at of [0, CYCLE.end, CYCLE.end + 5]) expect([foamAt(at, 1), rattleAt(at), pressAt(at)]).toEqual([0, 0, 0]);
    expect(Math.max(...moments.map((at) => foamAt(at, 1)))).toBe(1);
  });
});

describe("the dye", () => {
  const isClose = (a: THREE.Color, b: THREE.Color) => Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b) < 0.02;

  it("keeps whites white among whites and colours true among their own", () => {
    expect(isClose(dyedTogether([0, 0, 0]), new THREE.Color(DYES[0]))).toBe(true);
    for (let dye = 1; dye < DYES.length; dye += 1) expect(isClose(dyedTogether([dye, dye]), new THREE.Color(DYES[dye]))).toBe(true);
  });

  it("turns whites pink with one red sock, whatever the order", () => {
    const pink = dyedTogether([0, 0, 0, 1]);
    expect(pink.r).toBeGreaterThan(pink.g * 1.15);
    expect(isClose(pink, dyedTogether([1, 0, 0, 0]))).toBe(true);
  });

  it("makes green of blue and yellow", () => {
    const green = dyedTogether([6, 3]);
    expect(green.g).toBeGreaterThan(green.r);
    expect(green.g).toBeGreaterThan(green.b);
  });
});

describe("the room", () => {
  const doorX = 2.04;
  const load = [0, 1, 6, 3, 0, 8];
  const washes = PORTHOLES.map((_, i): Wash => ({ since: -i * 3, load, soap: 2, dyed: 0xffffff }));
  const pieces = [...furnish(doorX), ...[0, 9, 18, 27, 40].flatMap((clock) => Object.values(moving(clock, washes, clock, [[3, 0, -9]])))];

  it("uses only its own models and keeps everything within its walls", () => {
    for (const { asset, at: [across, up, out] } of pieces) {
      expect(Object.keys(MODELS)).toContain(asset);
      expect(Math.abs(across)).toBeLessThanOrEqual(INSIDE.side);
      expect(-out).toBeLessThanOrEqual(INSIDE.back);
      expect(up).toBeGreaterThanOrEqual(0);
      expect(up).toBeLessThanOrEqual(ROOM.height);
    }
  });

  it("fits under the ceiling with everything in it", () => {
    const tops = pieces.filter(({ scale }) => scale![0] > 0).map(({ asset, at: [, up], scale }) => [asset, up + shapeOf(asset).max.y * KIT_UNIT * scale![1]] as const);
    expect([...new Set(tops.filter(([, top]) => top > ROOM.height + 0.001).map(([asset, top]) => `${asset} reaches ${top.toFixed(2)}`))]).toEqual([]);
  });

  it("leaves the way in open wherever the door is", () => {
    for (const door of [-4.08, -2.04, 0, 2.04, 4.08]) {
      const inTheWay = furnish(door).filter(({ asset, at: [across, up, out] }) => !asset.startsWith("tiles") && up < 2 && -out < 1.8 && Math.abs(across - door) < 0.95 + (asset === "folding_table" ? 1.45 : 0));
      expect(inTheWay.map(({ asset }) => asset)).toEqual([]);
    }
  });

  it("shuts every door over its own porthole and opens it into the room", () => {
    const middleOf = (piece: ReturnType<typeof moving>[string]) => [piece.at[0] + Math.cos(piece.turn!) * HINGE, piece.at[1], piece.at[2] - Math.sin(piece.turn!) * HINGE];
    const [shut, open] = [moving(10, washes.map((wash) => ({ ...wash, since: 0 })), 0, []), moving(0, washes.map(() => null), 0, [])];
    PORTHOLES.forEach(({ x, into, up }, k) => {
      const [across, height, out] = middleOf(shut[`door${k}`]!);
      expect(Math.hypot(across! - x, height! - up, -out! - into)).toBeLessThan(0.02);
      expect(middleOf(open[`door${k}`]!)[0]).toBeGreaterThan(x + 0.2);
    });
  });

  it("shows nobody the back of a surface, which a cut wall would paint dark", () => {
    const shapes = new Map(Object.entries(MODELS).map(([name, make]) => {
      const { position, normal, index } = make().build();
      const shape = new THREE.BufferGeometry().setIndex(new THREE.BufferAttribute(index, 1));
      shape.setAttribute("position", new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(position, 4), 3, 0, true));
      return [name, shape.setAttribute("facing", new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(normal, 4), 3, 0, true))] as const;
    }));
    const seenFrom = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    const standing = [...furnish(doorX), ...Object.values(moving(9, washes.map((wash, i) => (i % 3 === 0 ? null : { ...wash, since: 0 })), 0, []))].filter(({ scale }) => scale![0] > 0);
    const meshes = standing.map(({ asset, at, turn = 0, pitch = 0, roll = 0, scale = [1, 1, 1] }) => {
      const mesh = new THREE.Mesh(shapes.get(asset), seenFrom);
      mesh.name = asset;
      mesh.position.set(...at);
      mesh.rotation.set(pitch, turn, roll, "YXZ");
      mesh.scale.set(...scale).multiplyScalar(KIT_UNIT);
      mesh.updateMatrixWorld();
      return mesh;
    });
    const caster = new THREE.Raycaster();
    const backs = new Map<string, number>();
    for (const [across, into] of [[-2.6, 5], [-1.8, 8.4], [1.3, 3.4], [3.9, 9.2], [0.4, 1.2]] as const) {
      for (let i = 0; i < 600; i += 1) {
        const height = -0.85 + (1.1 * (i + 0.5)) / 600;
        const flat = Math.sqrt(1 - height * height);
        const angle = i * 2.39996;
        caster.set(new THREE.Vector3(across, 1.6, -into), new THREE.Vector3(Math.cos(angle) * flat, height, Math.sin(angle) * flat));
        const [hit] = caster.intersectObjects(meshes);
        if (!hit || hit.point.y > 2.3) continue;
        const { a, b, c } = hit.face!;
        const around = [a, b, c].map((corner) => new THREE.Vector3().fromBufferAttribute(shapes.get(hit.object.name)!.getAttribute("facing"), corner));
        const facing = around[0]!.multiplyScalar(hit.barycoord!.x).addScaledVector(around[1]!, hit.barycoord!.y).addScaledVector(around[2]!, hit.barycoord!.z);
        if (facing.transformDirection(hit.object.matrixWorld).dot(caster.ray.direction) > PLAINLY_BEHIND) backs.set(hit.object.name, (backs.get(hit.object.name) ?? 0) + 1);
      }
    }
    expect(Object.fromEntries(backs)).toEqual({});
  });

  it("hangs no garment before the sign for those who stand, before a porthole for those who sit, or into a face", () => {
    const nobody = PORTHOLES.map(() => null);
    const garments = Array.from({ length: 40 }, (_, i) => moving(i * 2.3, nobody, 0, [])).flatMap((now) => Object.values(now).filter(({ asset }) => asset.startsWith("hung_")));
    const lowest = (garment: Piece) => garment.at[1] + shapeOf(garment.asset).min.y * KIT_UNIT * garment.scale![1];
    for (const garment of garments) expect(lowest(garment)).toBeGreaterThan(1.95);
    const seats = Array.from({ length: STAND.tiers }, (_, tier) => [INSIDE.side - (STAND.tiers - tier - 0.5) * STAND.tread, STAND.rise * (tier + 1) + 0.8] as const);
    const [signAcross, signLow] = [-INSIDE.side + 0.1, SIGN.up - 0.1];
    const topOfThePortholes = Math.max(...PORTHOLES.map(({ up }) => up)) + PORTHOLE.radius;
    const standing = [[1.5, 1.6], [0.5, 1.6]] as const;
    for (const [eyeAcross, eyeUp, wanted] of [...seats.map(([x, up]) => [x, up, topOfThePortholes] as const), ...standing.map(([x, up]) => [x, up, signLow] as const)]) {
      for (const garment of garments) {
        const share = (eyeAcross - garment.at[0]) / (eyeAcross - signAcross);
        expect(lowest(garment), `${garment.asset} seen from ${eyeAcross.toFixed(1)}, ${eyeUp.toFixed(1)}`).toBeGreaterThan(eyeUp + (wanted - eyeUp) * share);
      }
    }
  });

  it("fits the budget of a venue", () => {
    const shaded = vi.spyOn(VoxelShade.prototype, "openness");
    const kilobytes = gzipSync(new Uint8Array(bakeVenue(MODELS))).length / 1024;
    console.info(`laundrette: ${kilobytes.toFixed(0)} kB, ${shaded.mock.calls.length} shaded corners`);
    expect(kilobytes).toBeLessThan(400);
    expect(shaded.mock.calls.length).toBeLessThan(48_000);
    shaded.mockRestore();
  });

  it("keeps the washing inside its drum", () => {
    for (let clock = 0; clock < CYCLE.end; clock += 0.1) {
      const now = moving(clock, [{ since: 0, load, soap: 1, dyed: 0xffffff }, ...PORTHOLES.slice(1).map(() => null)], 0, []);
      load.forEach((_, i) => {
        const [, up, out] = now[`lump0_${i}`]!.at;
        expect(Math.hypot(up - PORTHOLES[0]!.up, -out - PORTHOLES[0]!.into)).toBeLessThan(0.29);
      });
    }
  });

  it("swings a sheet away from whoever pushes through it", () => {
    const tilt = (into: number) => moving(0, PORTHOLES.map(() => null), 0, [[3.28, 0, -into]]).sheet0!.pitch!;
    expect(tilt(8.5)).toBeGreaterThan(0.2);
    expect(tilt(8.9)).toBeLessThan(-0.2);
  });
});

describe("a drum everybody shares", () => {
  const full = DYES.reduce((drum, _, dye) => pourSoap(putIn(drum, dye)), EMPTY_DRUM);

  it("survives the way through the server, running or not, with every dye", () => {
    for (const load of DYES.map((_, dye) => [dye])) for (const isRunning of [true, false]) expect(readDrum(writeDrum({ isRunning, spoons: 3, load }))).toEqual({ isRunning, spoons: 3, load });
    expect(readDrum(writeDrum(EMPTY_DRUM))).toEqual(EMPTY_DRUM);
    expect(writeDrum(start(full)).length).toBeLessThanOrEqual(64);
  });

  it("takes only what fits and stays shut while it runs", () => {
    expect(full.load).toHaveLength(MOST_IN_A_DRUM);
    expect(full.spoons).toBe(MOST_SPOONS);
    expect(start(EMPTY_DRUM).isRunning).toBe(false);
    const running = start(putIn(EMPTY_DRUM, 1));
    expect([putIn(running, 2), pourSoap(running)]).toEqual([running, running]);
  });

  it("foams over only when somebody poured too much", () => {
    const foamOf = (spoons: number) => foamAt(12, washOf({ isRunning: true, spoons, load: [0] }, 0)!.soap);
    expect(foamOf(2)).toBeLessThan(1.2);
    expect(foamOf(3)).toBeGreaterThan(1.2);
  });
});
