import type { Bench } from "@t3-office/protocol";
import type { Vec } from "../../world/sculptor.ts";
import type { Piece, Room } from "../venue.ts";
import { MIDNIGHT } from "./secret.ts";
import { BREWS, colorOf, INGREDIENTS, MIXTURES, NEEDED, phaseOf, readMortar, SECRET, SIPS } from "./mixtures.ts";
import { coilAt, CORNICE, FLASK, JARS, MORTAR, onCounter, phialSpot, RING, WALL } from "./sizes.ts";

const DROPS = 5;
const HOP = { seconds: 1.1, high: 0.4, tilt: 2.1 } as const;
const GRIND_SECONDS = 0.85;
const GONE: Vec = [0, 0, 0];

export const [MORTAR_AT, FLASK_AT] = [onCounter(MORTAR.angle), onCounter(FLASK.angle)];
export const jarAngle = (jar: number): number => JARS.from + jar * JARS.step;
export const ease = (share: number): number => share * share * (3 - 2 * share);
export const raised = ([across, up, out]: Vec, by: number): Vec => [across, up + by, out];

export function hideAway(asset: string): Piece {
  return { asset, at: [0, RING.top, RING.out], scale: GONE };
}

function placeJar(jar: number, since: number): Piece {
  const [home, angle] = [onCounter(jarAngle(jar)), jarAngle(jar)];
  const tint = INGREDIENTS[jar]!.color;
  if (since >= HOP.seconds) return { asset: "counter_jar", at: home, turn: angle, tint };
  const share = since / HOP.seconds;
  const away = ease(Math.min(1, share * 3.2, (1 - share) * 3.2));
  const tipped = ease(Math.min(1, Math.max(0, Math.min(share - 0.26, 0.76 - share) * 8)));
  const [across, out] = [MORTAR_AT[0] - home[0], MORTAR_AT[2] - home[2]];
  const heading = Math.atan2(across, out);
  const turned = angle + Math.atan2(Math.sin(heading - angle), Math.cos(heading - angle)) * away;
  const reach = 1 - 0.2 / Math.hypot(across, out);
  return { asset: "counter_jar", at: [home[0] + across * reach * away, home[1] + HOP.high * away, home[2] + out * reach * away], turn: turned, pitch: HOP.tilt * tipped, tint };
}

function placePestle(grinds: number, since: number): Piece {
  const isTurning = grinds > 0 && since < GRIND_SECONDS;
  const turn = isTurning ? 0.9 + (since / GRIND_SECONDS) * Math.PI * 4 : 0.9;
  const at: Vec = [MORTAR_AT[0] + Math.sin(turn) * 0.05, MORTAR_AT[1] + 0.12, MORTAR_AT[2] + Math.cos(turn) * 0.05];
  return { asset: "stone_pestle", at, turn, pitch: isTurning ? 0.34 : 0.42 };
}

function placeLiquid(level: number, tint: number): Record<"liquid" | "glass", Piece> {
  const foot = raised(FLASK_AT, FLASK.foot);
  return {
    liquid: { asset: "flask_liquid", at: foot, scale: [1, level, 1], tint },
    glass: { asset: "flask_glass", at: raised(foot, level * FLASK.tall), scale: [1, 1 - level, 1] },
  };
}

export function placeMixture(note: Bench | null, clock: number): Record<string, Piece> {
  const mortar = readMortar(note);
  const since = note ? Math.max(0, clock - note.at / 1000) : Infinity;
  const phase = phaseOf(mortar, since);
  const { jars, grinds, sips, isSecret } = mortar;
  const isMixing = phase === "filling" || phase === "grinding";
  const last = grinds === 0 && jars.length > 0 ? Number(jars.at(-1)) : null;
  const tint = colorOf(jars);
  const brewed = phase === "brewing" ? since / BREWS : 1;
  const heap = isMixing ? jars.length / NEEDED : phase === "brewing" ? 1 - brewed : 0;
  return {
    ...Object.fromEntries(INGREDIENTS.map((_, jar) => [`jar${jar}`, placeJar(jar, jar === last ? since : Infinity)])),
    pestle: placePestle(isMixing || phase === "brewing" ? grinds : 0, since),
    powder: { asset: "mortar_powder", at: raised(MORTAR_AT, 0.105), scale: heap > 0 ? [0.75 + heap * 0.3, 0.3 + heap, 0.75 + heap * 0.3] : GONE, tint },
    ...placeLiquid(isMixing ? 0 : (sips / SIPS) * ease(brewed), isSecret ? MIDNIGHT : tint),
    ...Object.fromEntries(Array.from({ length: DROPS }, (_, i) => {
      const share = phase === "brewing" ? (since - i * 0.42) / 2.1 : -1;
      return [`drop${i}`, share > 0 && share < 1 ? { asset: "coil_drop", at: coilAt(isSecret ? 1 - share : share), tint: isSecret ? MIDNIGHT : tint } : hideAway("coil_drop")];
    })),
  };
}

export function placePhial(room: Room, i: number, size: number): Piece {
  const isSecret = i === SECRET;
  return { asset: "phial", at: isSecret ? [CORNICE.across, CORNICE.up, room.back + WALL.out] : phialSpot(i, room), scale: [size, size, size], tint: isSecret ? MIDNIGHT : colorOf(MIXTURES[i]!) };
}
