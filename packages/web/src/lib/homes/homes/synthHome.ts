import type { LiveRoom, Piece, Ring } from "../../venues/venue.ts";
import type { Vec } from "../../world/sculptor.ts";
import { BEHIND_THE_RACK, UNISON } from "../flats/synth_builder/behind_the_rack/name.ts";
import { type Fitting, STILL } from "../fittings/fitting.ts";
import { beside } from "../fittings/household.ts";
import { plume } from "../fittings/plume.ts";
import { hiss, ringOf, tone } from "../../audio/rings.ts";
import { everyBeat, Glide, switchBy, whenRung } from "../fittings/switches.ts";
import { STEP_PADS } from "../props/sizes.ts";

export const PENTATONIC = [220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33] as const;
const TEMPI = [0.32, 0.24, 0.18, 0.44] as const;
const LEVELS = [0.5, 1, 0.12] as const;
const FIRST_PATTERN = 0b10010101;
const LEAF_NOTES = [523.25, 587.33, 659.25, 783.99] as const;
const SOLDERS_FOR = 6;
const LEAVE_ROOM = [0b01010101, 0b10101010] as const;
const RACK = { half: 0.6, deep: 0.25, opens: 0.6, seconds: 1.4 } as const;

const SMOKE = ringOf([], [hiss(5200, 0.05, 0.5), hiss(800, 0.03, 0.6)]);
const THUD = ringOf([tone(74, 0.05, 0.16, { shape: "triangle", to: 52 })]);
const HINGE = ringOf([tone(190, 0.05, 0.9, { shape: "sawtooth", to: 290 }), tone(96, 0.12, 0.2, { after: 0.85 })]);
const answers = PENTATONIC.map((pitch) => ringOf([tone(pitch * 1.5, 0.028, 0.6), tone(pitch * 3, 0.008, 0.3)]));
const BUTTON = ringOf([tone(900, 0.05, 0.04, { shape: "square", to: 500 })]);

function voice(pitch: number, level: number, isBright: boolean): Ring {
  return ringOf([
    tone(pitch, 0.11 * level, 0.3, { shape: isBright ? "sawtooth" : "triangle" }),
    tone(pitch / 2, 0.08 * level, 0.36),
    tone(pitch * 2.01, (isBright ? 0.035 : 0.012) * level, 0.16, { shape: "square" }),
  ]);
}

const numberIn = (live: LiveRoom, name: string, otherwise: number) => Number(live.notes.read(name)?.work ?? otherwise);

export interface Studio {
  readonly pads: readonly Piece[];
  readonly tempo: Vec;
  readonly filter: Vec;
  readonly speaker: Vec;
  readonly plant: Vec;
  readonly rack: Piece;
  readonly gap: Piece;
}

function swung(rack: Piece, share: number): Piece {
  const [hinge, turn] = [beside(rack, [RACK.half, 0, RACK.deep]), (rack.turn ?? 0) + share * RACK.opens];
  return { ...rack, at: beside({ at: hinge, turn }, [-RACK.half, 0, -RACK.deep]), turn };
}

export function sequencer({ pads, tempo, filter, speaker, plant, rack, gap }: Studio): Fitting {
  const lamp = (asset: string): Piece => ({ asset, at: beside(rack, [0, 2.26, 0.3]) });
  return {
    ...STILL,
    pieces: [gap],
    moving: { ...Object.fromEntries(pads.map((pad, i) => [`pad${i}`, pad])), rack, answer: lamp("synth_answer"), clash: lamp("synth_clash") },
    run(live) {
      const [beat, open] = [everyBeat(1), new Glide()];
      let isAjar = false;
      const [turned, touched] = [whenRung(live, "tempo"), whenRung(live, "leaf")];
      const heard = [whenRung(live, "steps"), whenRung(live, "bright"), whenRung(live, "level")];
      return ({ clock, dt, guests }) => {
        const pattern = numberIn(live, "steps", FIRST_PATTERN);
        const pace = numberIn(live, "tempo", 0);
        const loudness = numberIn(live, "level", 0);
        const isBright = numberIn(live, "bright", 0) === 1;
        const nth = Math.floor(clock / TEMPI[pace]!);
        const step = nth % STEP_PADS;
        const isSet = (pad: number) => ((pattern >> pad) & 1) === 1;
        pads.forEach((_, i) => live.move(`pad${i}`, { ...pads[i]!, asset: isSet(i) ? (i === step ? "synth_pad_now" : "synth_pad_on") : "synth_pad" }));
        const bar = Math.floor(nth / STEP_PADS);
        const isTogether = live.noteFrom(BEHIND_THE_RACK, String(live.room.seed), UNISON) !== null;
        const late = isTogether ? step : (step + STEP_PADS - 1) % STEP_PADS;
        const isClashing = !isTogether && isSet(step);
        beat(nth, () => {
          if (isSet(step)) live.play(voice(PENTATONIC[(step * 3 + bar * 2) % PENTATONIC.length]! / 2, LEVELS[loudness]!, isBright), speaker);
          if (isSet(late)) live.play(isClashing ? THUD : answers[(late * 3 + bar * 2) % PENTATONIC.length]!, rack.at);
        });
        live.show("answer", isSet(late) && !isClashing);
        live.show("clash", isSet(late) && isClashing);
        const isOpen = LEAVE_ROOM.some((loop) => loop === pattern);
        if (isOpen !== isAjar) live.play(HINGE, rack.at);
        isAjar = isOpen;
        live.move("rack", swung(rack, open.toward(isOpen ? 1 : 0, dt, RACK.seconds)));
        if (isOpen) {
          live.prepare(BEHIND_THE_RACK);
          live.offer({ at: beside(rack, [0, 1.2, 0.75]), verb: "Climb in behind the rack", press: () => live.enter(BEHIND_THE_RACK, String(live.room.seed)) });
        }
        for (const ring of heard) ring(() => live.play(BUTTON, tempo));
        turned(() => live.play(BUTTON, tempo));
        touched(() => {
          const note = LEAF_NOTES[Math.floor(clock * 4) % LEAF_NOTES.length]!;
          live.play(ringOf([tone(note, 0.12, 1.3), tone(note * 2, 0.04, 0.8)]), plant);
        });
        const you = guests.find(({ isYou }) => isYou);
        if (you) {
          const nearest = pads.reduce((best, pad, i) => (Math.abs(pad.at[2] - you.at[2]) < Math.abs(pads[best]!.at[2] - you.at[2]) ? i : best), 0);
          live.offer({ at: pads[nearest]!.at, verb: isSet(nearest) ? "Switch this step off" : "Switch this step on", press: () => live.notes.write("steps", String(pattern ^ (1 << nearest))) });
        }
        live.offer({ at: tempo, verb: "Change the tempo", press: () => live.notes.write("tempo", String((pace + 1) % TEMPI.length)) });
        live.offer({ at: filter, verb: isBright ? "Close the filter" : "Open the filter", press: () => live.notes.write("bright", isBright ? "0" : "1") });
        live.offer({ at: speaker, verb: "Turn the speakers", press: () => live.notes.write("level", String((loudness + 1) % LEVELS.length)) });
        live.offer({ at: plant, verb: "Touch a leaf", press: () => live.notes.write("leaf", "ding") });
      };
    },
  };
}

export function keyboard(body: Piece, at: Vec): Fitting {
  return {
    ...STILL,
    pieces: [body],
    run(live) {
      const played = whenRung(live, "note");
      return () => {
        const nth = numberIn(live, "note", 0);
        played(() => live.play(voice(PENTATONIC[(nth * 5) % PENTATONIC.length]!, 1.4, true), at));
        live.offer({ at, verb: "Play the next note", press: () => live.notes.write("note", String((nth + 1) % PENTATONIC.length)) });
      };
    },
  };
}

export function solderIron(iron: Piece, tip: Vec, handle: Vec): Fitting {
  const smoke = plume(tip, { rises: 0.3, wide: 0.03 });
  return {
    ...STILL,
    moving: { iron, ...smoke.moving },
    run(live) {
      const work = switchBy(live, { at: handle, verbs: ["Solder the board", "Put the iron down"], rings: [SMOKE, BUTTON], lasts: SOLDERS_FOR });
      const beat = everyBeat(1.4);
      return (moment) => {
        const { isOn, share } = work(moment);
        const dab = Math.abs(Math.sin(moment.clock * 3)) * 0.02 * share;
        live.move("iron", { ...iron, at: [iron.at[0] + (tip[0] - iron.at[0]) * share, iron.at[1] + (tip[1] - iron.at[1]) * share + dab, iron.at[2] + (tip[2] - iron.at[2]) * share] });
        smoke.blow(live, moment.clock, isOn && share > 0.9);
        beat(moment.clock, () => isOn && live.play(SMOKE, tip));
      };
    },
  };
}

export function glowing(body: Piece, handle: Vec, color: number, strength: number, name: string): Fitting {
  return {
    ...STILL,
    moving: { lamp: body },
    lights: [{ at: handle, color, strength, reach: 4.6 }],
    run(live) {
      const [glide, pressed] = [new Glide(), whenRung(live, "on")];
      return ({ dt }) => {
        const isOn = live.notes.read("on")?.work !== "off";
        const share = glide.toward(isOn ? 1 : 0, dt, 0.2);
        live.shine(0, strength * share);
        live.show("lamp", isOn);
        pressed(() => live.play(BUTTON, handle));
        live.offer({ at: handle, verb: `Switch the ${name} ${isOn ? "off" : "on"}`, press: () => live.notes.write("on", isOn ? "off" : "on") });
      };
    },
  };
}

export function partsWall(wall: Piece, drawerAt: (nth: number) => Vec, most: number, handle: Vec): Fitting {
  const drawer = (nth: number, share: number): Piece => {
    const [across, up, out] = drawerAt(nth);
    return { asset: "synth_drawer", at: [across, up, out + share * 0.11], turn: wall.turn ?? 0 };
  };
  return {
    ...STILL,
    pieces: [wall],
    moving: { drawer: drawer(0, 1) },
    run(live) {
      const pulled = whenRung(live, "nth");
      const glide = new Glide();
      let open = 0;
      return ({ dt }) => {
        const nth = numberIn(live, "nth", 0);
        pulled(() => live.play(BUTTON, handle));
        const share = glide.toward(open === nth ? 1 : 0, dt, 0.18);
        if (share === 0) open = nth;
        live.move("drawer", drawer(open, share));
        live.offer({ at: handle, verb: "Look for a part", press: () => live.notes.write("nth", String((nth * 7 + 11) % most)) });
      };
    },
  };
}
