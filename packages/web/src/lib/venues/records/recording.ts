import { VINYL_TRACKS, type VinylTrackId, VinylTrackIdSchema } from "@t3-office/protocol";
import type { Piece } from "../venue.ts";
import { type Pins, readPins, STEP_SECONDS, writePins } from "./pins.ts";
import { sleeveOf } from "./sizes.ts";

const OWN = "own:";
const PAINTS = [0xd9503a, 0x2f8a85, 0xf0b34a, 0x7a5fb0, 0x4d8f5a, 0xd9709a, 0x3f78b5, 0xe88a4a] as const;
const FIRST = ["Copper", "Paper", "Sunday", "Tin", "Velvet", "Little", "Backyard", "Rooftop"] as const;
const LAST = ["Rain", "Parade", "Waltz", "Clockwork", "Fireflies", "Kettle", "Postcard", "Tram"] as const;

export type Recording = { readonly kind: "album"; readonly album: VinylTrackId } | { readonly kind: "own"; readonly pins: Pins };

export const TEMPOS: Readonly<Record<VinylTrackId, number>> = {
  new_year: 96,
  lofi_chill: 79,
  november_snow: 124.8,
  bossa_cafe: 86.01,
  jazz_blues: 74.84,
  synth_drive: 80.17,
  snowfall_piano: 160,
  funk_jam: 112.3,
  acoustic_cider: 100,
  retro_arcade: 123,
};

const LABELS: Readonly<Record<VinylTrackId, number>> = {
  new_year: 0xc7432f,
  lofi_chill: 0xf0a63c,
  november_snow: 0x9fc3dd,
  bossa_cafe: 0x3f8f6a,
  jazz_blues: 0x3f6fb5,
  synth_drive: 0xff6b7d,
  snowfall_piano: 0xe9edf2,
  funk_jam: 0xf5c945,
  acoustic_cider: 0xc7432f,
  retro_arcade: 0x57d18a,
};

const keyOf = (pins: Pins): number => pins.reduce((key, row) => (key * 31 + row) % 1_000_003, 7);

export const writeRecording = (recording: Recording): string => (recording.kind === "album" ? recording.album : OWN + writePins(recording.pins));

export function readRecording(work: string): Recording | null {
  if (work.startsWith(OWN)) {
    const pins = readPins(work.slice(OWN.length));
    return pins && { kind: "own", pins };
  }
  const { data: album } = VinylTrackIdSchema.safeParse(work);
  return album ? { kind: "album", album } : null;
}

export function titleOf(recording: Recording): string {
  if (recording.kind === "album") return VINYL_TRACKS.find(({ id }) => id === recording.album)!.title;
  const key = keyOf(recording.pins);
  return `${FIRST[key % FIRST.length]} ${LAST[Math.floor(key / FIRST.length) % LAST.length]}`;
}

export const labelOf = (recording: Recording): number => (recording.kind === "album" ? LABELS[recording.album] : PAINTS[keyOf(recording.pins) % PAINTS.length]!);

export const sleeveFor = (recording: Recording): Pick<Piece, "asset" | "tint"> => (recording.kind === "album" ? { asset: sleeveOf(recording.album) } : { asset: "sleeve_own", tint: labelOf(recording) });

export const beatSecondsOf = (recording: Recording): number => (recording.kind === "album" ? 60 / TEMPOS[recording.album] : STEP_SECONDS * 2);
