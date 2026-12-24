import * as THREE from "three";
import { carriedGuitar, playedGuitar } from "../../guitar/grip.ts";
import { GUITAR_MODELS, type GuitarModel, lengthOf } from "../../guitar/models.ts";
import { phraseOf, rehearse } from "../../guitar/phrasebook.ts";
import { BAR, CHORD_NAMES } from "../../guitar/tunes.ts";
import { boxCorners } from "../spots.ts";
import { AT_REST, CALM, type ThingSpec } from "../thing.ts";

const LEANS = Math.PI / 2 - 0.22;
const STILL = new THREE.Matrix4();
const keys = Object.fromEntries(CHORD_NAMES.map((_, chord) => [`Digit${chord + 1}`, chord]));

function specFor(kind: string, model: GuitarModel): ThingSpec {
  const { name, voice, depth, paints } = model;
  const [tail, top] = lengthOf(model);
  const aside = Math.max(...model.outline.map((spot) => Math.abs(spot[1])));
  const bodyTop = Math.max(...model.outline.map(([along]) => along));
  const laid = { roll: 0, lift: depth, motion: AT_REST };
  return {
    name,
    model: kind,
    isSolid: false,
    afloat: CALM,
    pieces: () => [{ asset: kind, matrix: STILL }],
    paints,
    halfLength: (top - tail) / 2,
    rests: { put: laid, fallen: [laid] },
    leaning: [{ toward: Math.PI / 2, rest: { roll: LEANS, lift: depth * Math.cos(LEANS) - tail * Math.sin(LEANS), motion: AT_REST }, hold: [0, 0] }],
    hung: { roll: Math.PI / 2, lift: -tail, motion: AT_REST },
    body: {
      type: "rigid",
      centre: [(tail + top) / 2, -depth / 2, 0],
      size: [top - tail, depth, aside * 2],
      corners: [...boxCorners([(tail + bodyTop) / 2, -depth / 2, 0], [bodyTop - tail, depth, aside * 1.6]), [top, 0, 0]],
      bounce: 0.2,
      friction: 0.6,
      sparks: false,
    },
    carry: { type: "held", ...carriedGuitar(model) },
    use: {
      type: "play",
      start: "Play",
      stop: "Stop playing",
      seconds: BAR,
      hold: playedGuitar(model),
      hush: (sounds, id) => sounds.hushInstrument(id),
      signals: {
        keys,
        hint: [`1-${CHORD_NAMES.length}`, "Strum"],
        sound: (sounds, chord, loudness, id) => sounds.playInstrument(id, phraseOf(voice, chord), loudness),
      },
    },
    sound: (sounds, moment, loudness) => {
      if (moment === "take") rehearse(voice);
      sounds.playBallKnock(loudness * 0.25);
    },
  };
}

export const guitars: Readonly<Record<string, ThingSpec>> = Object.fromEntries(Object.entries(GUITAR_MODELS).map(([kind, model]) => [kind, specFor(kind, model)]));
