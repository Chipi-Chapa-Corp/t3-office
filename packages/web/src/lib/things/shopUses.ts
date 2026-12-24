import type { Vec } from "../world/sculptor.ts";
import * as heard from "./shopSounds.ts";
import { TOY_TRAIN } from "./toyTrain.ts";
import type { Moment, Motion, MovingPart, Use, UseState } from "./uses.ts";

const TAU = Math.PI * 2;
const TICKS = 44;
const SPOKES = 18;
const WHEEL = { turns: 6, lasts: 6.5 } as const;
const REAR_WHEEL = { turns: 8, lasts: 6 } as const;
const PEDALS = { turns: 3, lasts: 2.2 } as const;
const DRAWER = { out: 0.17, stays: 2.55, shuts: 0.2 } as const;
const GRAMOPHONE = { turns: 8, lasts: 6.8 } as const;
const METRONOME = { beat: 0.5, swing: 0.48, starts: 0.6 } as const;
const PENDULUM = 0.085;
const ROPE = { hangs: 1.42, lasts: 2.4, hooks: 0.4 } as const;
const KEYS = { first: 13, count: 6, apart: 0.09, lasts: 2.6 } as const;
const RECEIVER = { lasts: 0.55, lies: [-0.24, -0.08, 0.08], lifted: 0.09, askew: 0.55, straight: -0.12 } as const;
const SMALL_DRAWERS = [0.7, 0.46, 0.2].flatMap((up) => [-0.41, 0, 0.41].map((across) => [across, up] as const));
const POPS = [[-0.17, 0.2], [0.02, 0], [0.18, 0.38]] as const;

const ease = (share: number): number => {
  const part = Math.min(1, Math.max(0, share));
  return part * part * (3 - 2 * part);
};
const runOut = (share: number): number => 1 - (1 - Math.min(1, share)) ** 3;
const momentsOf = (lasts: number, count = TICKS): readonly number[] => Array.from({ length: count }, (_, i) => lasts * (1 - (1 - i / count) ** (1 / 3)));
const again = (state: UseState): readonly [UseState, UseState] => [state, state];
const spinning = ({ turns, lasts }: { readonly turns: number; readonly lasts: number }) => ({ seconds }: Moment): Motion => ({ turn: [0, 0, -TAU * turns * runOut(seconds / lasts)] });
const trembling = (seconds: number, lasts: number, pace: number, wide: number): number => (seconds >= lasts ? 0 : Math.sin(seconds * pace) * wide * (1 - seconds / lasts) ** 2);

const tickWheel = heard.clicksAt(momentsOf(WHEEL.lasts), 3400);
const rattleOnSpokes = heard.clicksAt(momentsOf(WHEEL.lasts, SPOKES * WHEEL.turns), 950);
const pedal = heard.chainOf(momentsOf(REAR_WHEEL.lasts), REAR_WHEEL.lasts - 0.3);

function receiver({ state, seconds }: Moment): Motion {
  const { lasts, lies, lifted, askew, straight } = RECEIVER;
  const share = ease(seconds / lasts);
  const away = state ? 1 - share : share;
  const [across, up, out] = lies;
  return { shift: [across * away, up * away + Math.sin(share * Math.PI) * lifted, out * away], turn: [0, straight + (askew - straight) * away, 0] };
}

const till = (across: number, front: number): Use => ({
  title: "Till",
  centre: [across, 1.12, 0],
  size: [0.4, 0.36, 0.36],
  states: again({ action: "Ring it" }),
  sound: (sounds, _, loudness) => sounds.play(heard.KA_CHING, loudness),
  moves: {
    lasts: DRAWER.stays + DRAWER.shuts,
    parts: [{ asset: "till_counter#drawer", at: [across, 1.03, front], pose: ({ seconds }) => ({ shift: [0, 0, DRAWER.out * (runOut(seconds / 0.12) - ease((seconds - DRAWER.stays) / DRAWER.shuts))] }) }],
  },
});

const wheel = (across: number, asset: string, rolls: typeof tickWheel): Use => ({
  title: "Wheel",
  centre: [across, 1.72, -0.08],
  size: [0.56, 0.56, 0.12],
  states: again({ action: "Spin it" }),
  sound: (sounds, _, loudness) => sounds.play(rolls, loudness),
  moves: { lasts: WHEEL.lasts, parts: [{ asset, at: [across, 1.72, -0.08], pose: spinning(WHEEL) }] },
});

const smallDrawer = ([across, up]: readonly [number, number], i: number): Use => ({
  title: "Drawer",
  centre: [across, up, 0.17],
  size: [0.36, 0.2, 0.06],
  states: [{ action: "Pull it open" }, { action: "Push it shut" }],
  sound: (sounds, _, loudness) => sounds.play(heard.DRAWER_NOTES[i]!, loudness),
  moves: { lasts: 0.35, parts: [{ asset: "guitar_wall_small#drawer", at: [across, up, 0.165], pose: ({ state, seconds }) => ({ shift: [0, 0, 0.2 * (state ? ease(seconds / 0.35) : 1 - ease(seconds / 0.35))] }) }] },
});

const drum = (title: string, voice: keyof typeof heard.DRUMS, centre: Vec, size: Vec, parts: readonly MovingPart[] = []): Use => ({
  title,
  centre,
  size,
  states: again({ action: "Hit it" }),
  sound: (sounds, _, loudness) => sounds.play(heard.DRUMS[voice], loudness),
  moves: { lasts: 1.8, parts },
});

const cymbal = (across: number, up: number): MovingPart => ({
  asset: "drum_kit#cymbal",
  at: [across, up, -0.22],
  pose: ({ seconds }) => ({ turn: [trembling(seconds, 1.8, 15, 0.34), 0, trembling(seconds, 1.8, 11, 0.16)] }),
});

const handOf = (asset: string, out: number, turnsAt: (hour: number) => number): MovingPart => ({ asset, at: [0, 1.67, out], pose: ({ hour }) => ({ turn: [0, 0, -TAU * turnsAt(hour)] }) });

const hangingRope = ({ state, seconds }: Moment): Motion => {
  const fallen = 1 - Math.exp(-3.2 * seconds) * Math.cos(6.5 * seconds);
  return { turn: [0, 0, -ROPE.hangs * (state ? fallen : 1 - ease(seconds / ROPE.hooks))] };
};

export const SHOP_USES = {
  till_counter: [till(0.45, 0.13)],
  bread_counter: [till(0.45, 0.13)],
  gift_counter: [till(0.45, 0.13)],
  reception_desk: [
    {
      title: "Telephone",
      centre: [0.3, 1.08, -0.06],
      size: [0.46, 0.2, 0.3],
      states: [{ action: "Put the receiver back" }, { action: "Pick it up" }],
      sound: (sounds, state, loudness) => sounds.play(state ? heard.HANG_UP : heard.ENGAGED, loudness),
      moves: { lasts: RECEIVER.lasts, parts: [{ asset: "reception_desk#receiver", at: [0.4, 1.108, -0.1], pose: receiver }] },
    },
    {
      title: "Bell",
      centre: [-0.02, 1.03, 0.17],
      size: [0.12, 0.12, 0.12],
      states: again({ action: "Ring for service" }),
      sound: (sounds, _, loudness) => sounds.play(heard.FOR_SERVICE, loudness),
      moves: { lasts: 0.5, parts: [{ asset: "reception_desk#bell", at: [-0.02, 0.99, 0.17], pose: ({ seconds }) => ({ turn: [trembling(seconds, 0.5, 70, 0.05), 0, 0] }) }] },
    },
  ],
  wheel_wall: [wheel(-0.32, "wheel_wall#wheel", tickWheel), wheel(0.32, "wheel_wall#wheel_with_card", rattleOnSpokes)],
  repair_stand: [{
    title: "Bicycle on the stand",
    isWhole: true,
    centre: [-0.2, 0.95, 0],
    size: [1, 0.8, 0.3],
    states: again({ action: "Turn the pedals" }),
    sound: (sounds, _, loudness) => sounds.play(pedal, loudness),
    moves: {
      lasts: REAR_WHEEL.lasts,
      parts: [
        { asset: "repair_stand#wheel", at: [-0.53, 0.89, 0], pose: spinning(REAR_WHEEL) },
        { asset: "repair_stand#pedals", at: [-0.08, 0.83, 0], pose: spinning(PEDALS) },
      ],
    },
  }],
  window_records: [{
    title: "Gramophone",
    centre: [0, 0.98, 0],
    size: [0.44, 0.5, 0.44],
    states: again({ action: "Drop the needle" }),
    sound: (sounds, _, loudness) => sounds.play(heard.GRAMOPHONE, loudness),
    moves: { lasts: GRAMOPHONE.lasts, parts: [{ asset: "window_records#disc", at: [0, 0.86, 0], pose: ({ seconds }) => ({ turn: [0, -TAU * GRAMOPHONE.turns * ease(seconds / GRAMOPHONE.lasts), 0] }) }] },
  }],
  guitar_bench: [{
    title: "Tuning fork",
    centre: [0.08, 1.02, 0.08],
    size: [0.14, 0.24, 0.12],
    states: again({ action: "Strike it" }),
    sound: (sounds, _, loudness) => sounds.play(heard.CONCERT_PITCH, loudness),
    moves: { lasts: 4, parts: [{ asset: "guitar_bench#fork", at: [0.08, 0.955, 0.08], pose: ({ seconds }) => ({ turn: [0, 0, trembling(seconds, 4, 95, 0.07)] }) }] },
  }],
  guitar_wall_small: SMALL_DRAWERS.map(smallDrawer),
  guitar_counter: [{
    title: "Metronome",
    centre: [0.86, 1.1, 0.04],
    size: [0.14, 0.24, 0.14],
    states: [{ action: "Start it" }, { action: "Stop it", isRunning: true }],
    sound: (sounds, _, loudness) => sounds.play(heard.TICK, loudness),
    moves: {
      lasts: METRONOME.starts,
      parts: [{
        asset: "guitar_counter#arm",
        at: [0.86, 1.03, 0.085],
        pose: ({ state, seconds, clock }) => ({ turn: [0, 0, METRONOME.swing * (state ? ease(seconds / METRONOME.starts) : 1 - ease(seconds / METRONOME.starts)) * Math.cos((clock / METRONOME.beat) * Math.PI)] }),
      }],
    },
    beat: { every: METRONOME.beat, sound: (sounds, count, loudness) => sounds.play(count % 4 ? heard.TICK : heard.FIRST_BEAT, loudness) },
  }],
  drum_kit: [
    drum("Kick drum", "kick", [0, 0.3, 0.17], [0.5, 0.5, 0.1]),
    drum("Snare drum", "snare", [-0.46, 0.55, -0.14], [0.34, 0.16, 0.34]),
    drum("High tom", "high", [-0.2, 0.71, -0.05], [0.3, 0.2, 0.3]),
    drum("Middle tom", "middle", [0.18, 0.72, -0.05], [0.32, 0.2, 0.32]),
    drum("Floor tom", "floor", [0.46, 0.42, -0.18], [0.4, 0.3, 0.4]),
    drum("Crash cymbal", "crash", [-0.42, 0.92, -0.22], [0.38, 0.08, 0.38], [cymbal(-0.42, 0.9)]),
    drum("Ride cymbal", "ride", [0.46, 0.98, -0.22], [0.38, 0.08, 0.38], [cymbal(0.46, 0.96)]),
  ],
  grand_clock: [{
    title: "Grandfather clock",
    isWhole: true,
    centre: [0, 1.1, 0.05],
    size: [0.5, 2.1, 0.4],
    states: again({ action: "Let it strike the hour", isRunning: true }),
    sound: (sounds, _, loudness, hour) => sounds.play(heard.strikesOf(hour), loudness),
    moves: {
      lasts: 0,
      parts: [
        { asset: "grand_clock#pendulum", at: [0, 1.25, 0.15], pose: ({ clock }) => ({ turn: [0, 0, PENDULUM * Math.cos(clock * Math.PI)] }) },
        handOf("grand_clock#hour", 0.18, (hour) => hour / 12),
        handOf("grand_clock#minute", 0.19, (hour) => hour % 1),
      ],
    },
    beat: { every: 1, sound: (sounds, count, loudness) => sounds.play(heard.PENDULUM[count % 2]!, loudness * loudness) },
  }],
  window_train: [TOY_TRAIN],
  rope: [{
    title: "Velvet rope",
    centre: [-0.3, 0.74, 0],
    size: [0.6, 0.34, 0.1],
    states: [{ action: "Unhook it" }, { action: "Hook it back" }],
    sound: (sounds, state, loudness) => sounds.play(heard.CLASP[state ? 0 : 1], loudness),
    moves: { lasts: ROPE.lasts, parts: [{ asset: "rope#rope", at: [-0.6, 0.82, 0], pose: hangingRope }] },
  }],
  snack_counter: [{
    title: "Soda fountain",
    centre: [0.18, 1.2, -0.02],
    size: [0.24, 0.46, 0.32],
    states: again({ action: "Pour a soda", lends: "soda" }),
    sound: (sounds, _, loudness) => sounds.play(heard.FIZZ, loudness),
  }],
  popcorn: [{
    title: "Popcorn machine",
    isWhole: true,
    centre: [0, 1.1, 0],
    size: [0.8, 1.2, 0.46],
    states: again({ action: "Fill a tub", lends: "popcorn" }),
    sound: (sounds, _, loudness) => sounds.play(heard.POPPING, loudness),
    moves: {
      lasts: 1.8,
      parts: POPS.map(([across, waits]) => ({ asset: "popcorn#puffs", at: [across, 0.9, 0], pose: ({ seconds }) => ({ shift: [0, Math.abs(trembling(Math.max(0, seconds - waits), 1.8 - waits, 13, 0.26)), 0] }) })),
    },
  }],
  key_wall: [{
    title: "Room keys",
    centre: [0, 1.6, -0.05],
    size: [1.2, 0.2, 0.1],
    states: again({ action: "Run a finger along" }),
    sound: (sounds, _, loudness) => sounds.play(heard.JINGLE, loudness),
    moves: {
      lasts: KEYS.lasts,
      parts: Array.from({ length: KEYS.count }, (_, i) => ({
        asset: `key_wall#key${KEYS.first + i}`,
        at: [((i + 0.5) / KEYS.count - 0.5) * 1.2, 1.635, -0.045],
        pose: ({ seconds }) => ({ turn: [0, 0, trembling(Math.max(0, seconds - i * KEYS.apart), KEYS.lasts - i * KEYS.apart, 12, 0.7)] }),
      })),
    },
  }],
  gelato_case: [{
    title: "Ice cream",
    isWhole: true,
    centre: [0, 0.82, 0],
    size: [1.5, 0.3, 0.66],
    states: again({ action: "Scoop a cone", lends: "soft_ice" }),
    sound: (sounds, _, loudness) => sounds.play(heard.SCOOP, loudness),
    moves: { lasts: 0.6, parts: [{ asset: "gelato_case#scoop", at: [0.58, 0.9, 0.12], pose: ({ seconds }) => ({ shift: [0, -0.07 * Math.sin(Math.PI * Math.min(1, seconds / 0.6)), 0], turn: [1.1 * Math.sin(Math.PI * Math.min(1, seconds / 0.6)), 0, 0] }) }] },
  }],
  espresso_counter: [{
    title: "Espresso machine",
    centre: [-0.4, 1.22, -0.06],
    size: [0.76, 0.5, 0.44],
    states: again({ action: "Pull a coffee", lends: "coffee" }),
    sound: (sounds, _, loudness) => sounds.play(heard.STEAM, loudness),
  }],
} as const satisfies Readonly<Record<string, readonly Use[]>>;
