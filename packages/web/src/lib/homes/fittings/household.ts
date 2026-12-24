import type { Piece, Ring, RoomLight } from "../../venues/venue.ts";
import type { Vec } from "../../world/sculptor.ts";
import { GROUNDED, LYING, pose } from "../../world/seatPoses.ts";
import { DRAWER, FRIDGE, WARDROBE } from "../props/common.ts";
import { type Fitting, STILL } from "./fitting.ts";
import { CLANK, CLICK, CREAK, DRAWER_SLIDES, FLUSH, GAS, LATCH, RUNNING_WATER, RUSTLE, WHISTLE } from "./rings.ts";
import { eased, everyBeat, Glide, switchBy, whenRung } from "./switches.ts";

const [FRIDGE_OPENS, WARDROBE_OPENS] = [1.9, 1.75] as const;
const WATER_RUNS_FOR = 45;
const STOVE_BURNS_FOR = 120;
const BOILS_AFTER = 14;
const LAMP_WARMS_FOR = 0.25;
const HEAT_TURNS = 2.4;
const PIPES_KNOCK_EVERY = 11;
const PUFF = { every: 1.6, rises: 0.42 } as const;
const OPEN_CURTAIN = 0.11;
const CURTAIN_WIDTH = 0.54;
const BEHIND_CURTAINS = 0.25;
const [DAWN, MORNING, EVENING, DUSK] = [6, 8.5, 17, 19.5] as const;

export function dayAt(hour: number): number {
  return eased(Math.max(0, Math.min(1, (hour - DAWN) / (MORNING - DAWN), (DUSK - hour) / (DUSK - EVENING))));
}

export function beside({ at: [x, y, z], turn = 0 }: Pick<Piece, "at" | "turn">, [across, up, out]: Vec): Vec {
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  return [x + across * cos + out * sin, y + up, z - across * sin + out * cos];
}

export function stand(...pieces: readonly Piece[]): Fitting {
  return { ...STILL, pieces };
}

export const SEATS = {
  home_chair: [pose([0, 0.47, 0.02])],
  home_bed: [pose([0, 0.62, 1.12], 0, LYING)],
  home_tub: [pose([-0.22, 0.34, 0.41], Math.PI / 2, GROUNDED)],
  home_toilet: [pose([0, 0.43, 0.36])],
} as const;

export function sitOn(seats: Fitting["seats"], ...pieces: readonly Piece[]): Fitting {
  return { ...STILL, pieces, seats };
}

export function fridge(body: Piece, food: readonly Pick<Piece, "asset" | "tint">[]): Fitting {
  const turn = body.turn ?? 0;
  const hinge = beside(body, [-FRIDGE.wide / 2, 0, 0.59]);
  const door = (share: number): Piece => ({ asset: "home_fridge_door", at: hinge, turn: turn - share * FRIDGE_OPENS, ...(body.tint === undefined ? {} : { tint: body.tint }) });
  return {
    ...STILL,
    pieces: [body, ...food.map((one, i): Piece => ({ ...one, at: beside(body, [-0.15 + (i % 3) * 0.15, FRIDGE.shelves[Math.floor(i / 3) % FRIDGE.shelves.length]! + 0.006, 0.3]), turn }))],
    moving: { door: door(0) },
    run(live) {
      const leaf = switchBy(live, { at: beside(body, [0, 1.05, 0.62]), verbs: ["Open the fridge", "Shut the fridge"], rings: [LATCH, LATCH], lasts: Infinity });
      return (moment) => live.move("door", door(leaf(moment).share));
    },
  };
}

export function wardrobe(body: Piece, clothes: readonly number[]): Fitting {
  const turn = body.turn ?? 0;
  const tint = body.tint === undefined ? {} : { tint: body.tint };
  const leaf = (side: -1 | 1, share: number): Piece => ({
    ...tint,
    asset: "home_wardrobe_door",
    at: beside(body, [side * WARDROBE.leaf, 0, 0.545]),
    turn: turn + (side > 0 ? Math.PI : 0) + side * share * WARDROBE_OPENS,
  });
  return {
    ...STILL,
    pieces: [body, ...clothes.map((color, i): Piece => ({ asset: "home_clothes", at: beside(body, [((i + 0.5) / clothes.length - 0.5) * 0.84, 1.76, 0.28]), turn: turn + Math.PI / 2, tint: color }))],
    moving: { left: leaf(-1, 0), right: leaf(1, 0) },
    run(live) {
      const doors = switchBy(live, { at: beside(body, [0, 1.1, 0.6]), verbs: ["Open the wardrobe", "Shut the wardrobe"], rings: [CREAK, LATCH], lasts: Infinity });
      return (moment) => {
        const { share } = doors(moment);
        live.move("left", leaf(-1, share));
        live.move("right", leaf(1, share));
      };
    },
  };
}

export function lamp(body: Piece, light: RoomLight, handle: Vec, bulb = "home_bulb"): Fitting {
  return {
    ...STILL,
    pieces: [body],
    moving: { bulb: { asset: bulb, at: body.at, turn: body.turn ?? 0 } },
    lights: [light],
    run(live) {
      const glide = new Glide();
      const pressed = whenRung(live, "on");
      return ({ hour, dt }) => {
        const wants = dayAt(hour) < 0.5 ? "on" : "off";
        const now = live.notes.read("on")?.work ?? wants;
        live.show("bulb", now === "on");
        live.shine(0, light.strength * eased(glide.toward(now === "on" ? 1 : 0, dt, LAMP_WARMS_FOR)));
        pressed(() => live.play(CLICK, handle));
        const next = now === "on" ? "off" : "on";
        live.offer({ at: handle, verb: now === "on" ? "Switch the light off" : "Switch the light on", press: () => live.notes.write("on", next) });
      };
    },
  };
}

export function tap(body: Piece, spout: Vec, fall: number, handle: Vec): Fitting {
  return {
    ...STILL,
    pieces: [body],
    moving: { stream: { asset: "home_stream", at: beside(body, spout), scale: [1, fall, 1] } },
    run(live) {
      const at = beside(body, handle);
      const water = switchBy(live, { at, verbs: ["Turn the tap on", "Turn the tap off"], rings: [CLICK, CLICK], lasts: WATER_RUNS_FOR });
      const beat = everyBeat(1);
      return (moment) => {
        const { isOn } = water(moment);
        live.show("stream", isOn);
        beat(moment.clock, () => isOn && live.play(RUNNING_WATER, at));
      };
    },
  };
}

export function stove(body: Piece, kettle: Pick<Piece, "asset" | "tint">): Fitting {
  const plate: Vec = [-0.15, 0.91, 0.41];
  const pot = (wobble: number): Piece => ({ ...kettle, at: beside(body, [plate[0], plate[1] + 0.012, plate[2]]), turn: (body.turn ?? 0) + 2.4, roll: wobble });
  const puff = (share: number): Piece => {
    const size = 0.5 + share;
    return { asset: "home_steam", at: beside(body, [plate[0] + 0.12, plate[1] + 0.2 + share * PUFF.rises, plate[2]]), scale: [size, size, size] };
  };
  return {
    ...STILL,
    pieces: [body],
    moving: { burner: { asset: "home_burner", at: beside(body, plate) }, kettle: pot(0), steam: puff(0) },
    run(live) {
      const at = beside(body, [0, 0.95, 0.6]);
      const flame = switchBy(live, { at, verbs: ["Put the kettle on", "Turn the stove off"], rings: [GAS, CLICK], lasts: STOVE_BURNS_FOR });
      const beat = everyBeat(0.6);
      return (moment) => {
        const { isOn, since } = flame(moment);
        const isBoiling = isOn && since > BOILS_AFTER;
        live.show("burner", isOn);
        live.show("steam", isBoiling);
        live.move("kettle", pot(isBoiling ? Math.sin(moment.clock * 47) * 0.02 : 0));
        live.move("steam", puff((moment.clock / PUFF.every) % 1));
        beat(moment.clock, () => isBoiling && live.play(WHISTLE, at));
      };
    },
  };
}

export function curtains(window: { readonly x: number; readonly z: number; readonly w: number }, tint: number, daylight: RoomLight, handle: Vec): Fitting {
  const cloth = (side: -1 | 1, drawn: number): Piece => {
    const wide = OPEN_CURTAIN + (window.w / 4 + 0.05 - OPEN_CURTAIN) * drawn;
    return { asset: "home_curtain", at: [window.x + side * (window.w / 2 + 0.05 - wide), 0, window.z], turn: Math.PI, tint, scale: [(wide * 2) / CURTAIN_WIDTH, 1, 1] };
  };
  return {
    ...STILL,
    moving: { left: cloth(-1, 0), right: cloth(1, 0) },
    lights: [daylight],
    run(live) {
      const drawn = switchBy(live, { at: handle, verbs: ["Draw the curtains", "Open the curtains"], rings: [RUSTLE, RUSTLE], lasts: Infinity });
      return (moment) => {
        const { share } = drawn(moment);
        live.move("left", cloth(-1, share));
        live.move("right", cloth(1, share));
        live.shine(0, daylight.strength * dayAt(moment.hour) * (1 - (1 - BEHIND_CURTAINS) * share));
      };
    },
  };
}

export function bareWindow(daylight: RoomLight): Fitting {
  return { ...STILL, lights: [daylight], run: (live) => ({ hour }) => live.shine(0, daylight.strength * dayAt(hour)) };
}

export function steady(light: RoomLight): Fitting {
  return { ...STILL, lights: [light] };
}

export function pressable(at: Vec, verb: string, ring: Ring): Fitting["run"] {
  return (live) => {
    const pressed = whenRung(live, "press");
    return ({ clock }) => {
      pressed(() => live.play(ring, at));
      live.offer({ at, verb, press: () => live.notes.write("press", String(Math.floor(clock) % 1000)) });
    };
  };
}

export function toilet(body: Piece): Fitting {
  return { ...sitOn({ home_toilet: SEATS.home_toilet }, body), run: pressable(beside(body, [0, 0.8, 0.1]), "Flush", FLUSH) };
}

export function radiator(body: Piece): Fitting {
  const size = body.scale?.[0] ?? 1;
  const at = beside(body, [0.44 * size, 0.56 * size, 0.08 * size]);
  const valve = (share: number): Piece => ({ asset: "home_valve", at, turn: body.turn ?? 0, pitch: share * HEAT_TURNS });
  return {
    ...STILL,
    pieces: [body],
    moving: { valve: valve(0) },
    run(live) {
      const heat = switchBy(live, { at, verbs: ["Turn the heating up", "Turn the heating down"], rings: [CLICK, CLICK], lasts: Infinity });
      const beat = everyBeat(PIPES_KNOCK_EVERY);
      return (moment) => {
        const { isOn, share } = heat(moment);
        live.move("valve", valve(share));
        beat(moment.clock, () => isOn && live.play(CLANK, at));
      };
    },
  };
}

export function drawers(body: Piece, fronts: readonly { readonly at: Vec; readonly scale: Vec; readonly tint: number }[], handle: Vec): Fitting {
  const slid = ({ at: [across, up, out], scale, tint }: (typeof fronts)[number], share: number, i: number): Piece => ({
    asset: "home_drawer",
    at: beside(body, [across, up, out + share * DRAWER.deep * scale[2] * (0.75 - i * 0.22)]),
    turn: body.turn ?? 0,
    scale,
    tint,
  });
  return {
    ...STILL,
    pieces: [body],
    moving: Object.fromEntries(fronts.map((front, i) => [`drawer${i}`, slid(front, 0, i)])),
    run(live) {
      const pulled = switchBy(live, { at: beside(body, handle), verbs: ["Pull the drawer open", "Push the drawer shut"], rings: [DRAWER_SLIDES, LATCH], lasts: Infinity });
      return (moment) => {
        const { share } = pulled(moment);
        fronts.forEach((front, i) => live.move(`drawer${i}`, slid(front, share, i)));
      };
    },
  };
}

export function doormat(mat: Piece): Fitting {
  const lifted = (share: number): Piece => ({ ...mat, at: beside(mat, [0, share * 0.16, 0]), roll: share * 0.8 });
  return {
    ...STILL,
    pieces: [{ asset: "home_key", at: mat.at, turn: (mat.turn ?? 0) + 0.6 }],
    moving: { mat: lifted(0) },
    run(live) {
      const lift = switchBy(live, { at: beside(mat, [0, 0.2, 0]), verbs: ["Look under the mat", "Put the mat back"], rings: [RUSTLE, RUSTLE], lasts: Infinity });
      return (moment) => live.move("mat", lifted(lift(moment).share));
    },
  };
}
