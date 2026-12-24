import * as THREE from "three";
import { carriedGuitar, playedGuitar } from "../../guitar/grip.ts";
import { GUITAR_MODELS, type GuitarModel, lengthOf } from "../../guitar/models.ts";
import { phraseOf, rehearse } from "../../guitar/phrasebook.ts";
import { BAR, CHORD_NAMES } from "../../guitar/tunes.ts";
import { AT_REST, type ThingSpec } from "../thing.ts";

const STILL = new THREE.Matrix4();
const keys = Object.fromEntries(CHORD_NAMES.map((_, chord) => [`Digit${chord + 1}`, chord]));

function specFor(kind: string, model: GuitarModel): ThingSpec {
  const { name, voice, depth, paints } = model;
  const [tail, top] = lengthOf(model);
  const laid = { roll: 0, lift: depth, motion: AT_REST };
  return {
    name,
    model: kind,
    isSolid: false,
    pieces: () => [{ asset: kind, matrix: STILL }],
    paints,
    halfLength: (top - tail) / 2,
    rests: { put: laid, dropped: laid },
    hung: { roll: Math.PI / 2, lift: -tail, motion: AT_REST },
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
