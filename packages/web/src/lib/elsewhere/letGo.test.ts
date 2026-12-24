import { setTimeout as pause } from "node:timers/promises";
import v8 from "node:v8";
import vm from "node:vm";
import type { ElsewhereRequest } from "@t3-office/protocol";
import * as THREE from "three";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { bakeVenue } from "../../../bake/bakeVenue.ts";
import type { BenchStore } from "../benchStore.ts";
import { Crowd } from "../people/crowd.ts";
import { emptyFigure } from "../people/figures.ts";
import { createSkeleton } from "../people/skeleton.ts";
import type { OfficeSoundEngine } from "../soundEngine.ts";
import { CHAPTERS } from "../underneath/index.ts";
import { imagineOffice } from "../underneath/other_office/testing/offices.ts";
import type { Recipes } from "../venues/venue.ts";
import { Carver } from "../world/carver.ts";
import { ElsewhereStore } from "./chronicle.ts";
import { Elsewheres, type Traveller, type Visitor } from "./elsewheres.ts";

vi.mock("../world/kit.ts", () => ({ orderKit: () => Promise.resolve({}) }));

const MODELS = import.meta.glob<{ readonly MODELS: Recipes }>("../underneath/*/models.ts");
const YOU = "you";
const small = (): Carver => {
  const a = new Carver(1);
  a.box([0.1, 0.1, 0.1], [0, 0, 0], 0xffffff);
  return a.standAs([]);
};
const DT = 0.1;
const held = new Map<string, WeakRef<object>>();
const watch = <T extends object>(what: string, thing: T): T => {
  held.set(`${what} ${held.size}`, new WeakRef(thing));
  return thing;
};
const stillThere = () => [...held].filter(([, thing]) => thing.deref()).map(([what]) => what);

v8.setFlagsFromString("--expose-gc");
const collectGarbage = vm.runInNewContext("gc") as () => void;

class SilentWorker {
  onmessage: ((message: { readonly data: readonly [string, Float32Array, Float32Array] }) => void) | null = null;
  postMessage(scores: object): void {
    for (const name of Object.keys(scores)) this.onmessage!({ data: [name, new Float32Array(8), new Float32Array(8)] });
  }
  terminate(): void {}
}

class SilentBuffer {
  readonly duration = 1;
  constructor() {
    watch("sound", this);
  }
  copyToChannel(): void {}
}

const parameter = () => ({ value: 0, setTargetAtTime: () => undefined });
const context = {
  currentTime: 0,
  createBufferSource: () => watch("source", { connect: () => undefined, start: () => undefined, stop: () => undefined }),
  createGain: () => watch("gain", { gain: parameter(), context: { currentTime: 0 } }),
};

function watchDrawn(root: THREE.Object3D): void {
  root.traverse((thing) => {
    watch(thing.type, thing);
    if (thing instanceof THREE.Mesh) for (const [name, { array }] of Object.entries((thing.geometry as THREE.BufferGeometry).attributes)) watch(`${thing.type} ${name}`, array);
    if (thing instanceof THREE.Mesh) watch(`${thing.type} geometry`, thing.geometry as THREE.BufferGeometry);
    for (const value of Object.values(thing)) if (value instanceof THREE.Texture) watch("texture", value);
  });
}

function descend(): { readonly step: () => void; readonly elsewheres: Elsewheres; readonly store: ElsewhereStore } {
  const store: ElsewhereStore = new ElsewhereStore((request: ElsewhereRequest) => {
    if (request.type === "enter_elsewhere") store.hear({ type: "chronicle_opened", chronicle: { place: request.place, copy: request.copy, brief: request.brief, visit: 1, deeds: [] } });
  });
  const spot = new THREE.Vector3();
  const traveller = { put: (x: number, z: number) => void spot.set(x, 0, z), comeBack: () => undefined, upstairs: imagineOffice(7) } as unknown as Traveller;
  const elsewheres = new Elsewheres(store, { get: () => null, work: () => undefined } as unknown as BenchStore, traveller);
  const play = (ring: (ctx: typeof context) => unknown) => void ring(context);
  const sounds = { play, at: () => ({ play: () => undefined }) } as unknown as OfficeSoundEngine;
  const crowd = new Crowd(() => Promise.resolve(emptyFigure()));
  const skeleton = createSkeleton("");
  let clock = 1_000;
  const step = () => {
    clock += DT;
    const visitors: Visitor[] = [{ id: YOU, name: YOU, look: "", skeleton, elsewhere: store.where && { ...store.where, from: { x: 0, y: 0, floor: 0, facing: "up" } }, spot, turn: 0, seat: null, isSeen: true }];
    elsewheres.step({ dt: DT, clock, hour: 0, day: 0, visitors, selfId: YOU, overhead: [], sounds, crowd });
  };
  return { step, elsewheres, store };
}

beforeAll(() => {
  vi.stubGlobal("Worker", SilentWorker);
  vi.stubGlobal("AudioBuffer", SilentBuffer);
  vi.stubGlobal("CSSStyleSheet", class { replaceSync(): void {} });
  vi.stubGlobal("document", { adoptedStyleSheets: [] });
  vi.stubGlobal("window", { addEventListener: () => undefined, removeEventListener: () => undefined, clearTimeout: () => undefined });
});

describe.each(Object.keys(CHAPTERS))("whoever leaves %s", (chapter) => {
  it("leaves nothing of it in memory", async () => {
    held.clear();
    const complaints = vi.spyOn(console, "error");
    const recipes = await MODELS[`../underneath/${chapter.replace("place.ts", "models.ts").slice(2)}`]!();
    const models: Recipes = Object.fromEntries(Object.keys(recipes.MODELS).map((name) => [name, small]));
    vi.stubGlobal("fetch", () => {
      const pack = watch("pack", bakeVenue(models));
      return Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(pack) });
    });
    const { step, elsewheres, store } = descend();
    const goThrough = async () => {
      elsewheres.enter(chapter.split("/")[1]!, "party", "start");
      while (!elsewheres.living) {
        step();
        await pause(1);
      }
      for (let i = 0; i < 20; i += 1) step();
      watch("place", elsewheres.living);
      watchDrawn(elsewheres.living.root);
      expect(stillThere()).toEqual([...held.keys()]);
      elsewheres.leave();
      while (store.where) step();
      step();
    };
    await goThrough();
    for (let i = 0; i < 4; i += 1) {
      await pause(5);
      collectGarbage();
    }
    expect(held.size).toBeGreaterThan(5);
    expect(stillThere()).toEqual([]);
    expect(elsewheres.living).toBeNull();
    expect(complaints).not.toHaveBeenCalled();
  });
});
