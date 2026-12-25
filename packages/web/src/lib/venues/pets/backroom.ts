import type { Vec } from "../../world/sculptor.ts";
import type { Guest, LiveRoom, Moment, Piece } from "../venue.ts";
import { dayOf, sinceOf, turnAt } from "./clockwork.ts";
import type { Hands } from "./hands.ts";
import { type Manners, nearestTo } from "./manners.ts";
import { BOWL, growTrust, isNight, isShy, mossGoal, NEST, readTrust, TRUSTS } from "./moss.ts";
import { chime, click, hum, munch } from "./noises.ts";
import { DEN } from "./sizes.ts";
import { awayFrom, cast, News, perform, setDown, settle, several, Showing, troupe, Walker } from "./stage.ts";
import { lerp } from "./stroll.ts";

const NOTES = { lamp: "lamp", trust: "moss", bowl: "bowl", gift: "gift", touch: "touch" } as const;
const PEBBLES_FROM = 3;
const EATEN_AFTER = 6 * 3600;
const PULL: Vec = [DEN.x0 + 0.62, 1.4, DEN.z1 - 0.75];
export const BULB: Vec = [BOWL[0], 2.15, BOWL[2]];
const GIFT: Vec = [BOWL[0] - 0.3, 0.005, BOWL[2] + 0.1];
const CAPS: readonly Vec[] = [[DEN.x0 + 0.25, 0, DEN.z0 + 1.35], [DEN.x1 - 0.22, 0, DEN.z0 + 1.5], [DEN.x0 + 0.2, 0, DEN.z0 + 2.3], [DEN.x1 - 0.25, 0, DEN.z1 - 0.3], [DEN.x0 + 0.95, 0, DEN.z0 + 0.25]];
const HALVES = [-1, 1] as const;
const STIRS = { every: 41, lasts: 1.5 } as const;

export const DEN_LIGHT = { index: 3, strength: 5 } as const;
export const IN_THE_DARK: Record<string, Piece> = {
  ...troupe("moss", [{ body: { asset: "moss" }, eyes: { asset: "moss_eyes" }, ears: { asset: "moss_ears" }, feet: { asset: "moss_feet" } }]),
  ...several(CAPS.length, "glowcap", () => ({ asset: "glowcap" })),
  ...several(HALVES.length, "curtain", () => ({ asset: "curtain" })),
  ...cast({ bulb: { asset: "bulb" }, bulb_dark: { asset: "bulb_dark" }, gift: { asset: "pebble", tint: 0x9fd8c8 }, leaf: { asset: "lettuce" }, prints: { asset: "prints" } }),
};

const isInDen = ({ at: [x, , z] }: Guest): boolean => x > DEN.x0 && z < DEN.z1;

export class BackRoom {
  readonly #room: LiveRoom;
  readonly #hands: Hands;
  readonly #manners: Manners;
  readonly #showing: Showing;
  readonly #walker = new Walker();
  readonly #news = { lamp: new News(), trust: new News(), bowl: new News(), touch: new News() };
  #comes = 0;
  #eyes = 0;
  #opens = 0;

  constructor(room: LiveRoom, hands: Hands, manners: Manners) {
    this.#room = room;
    this.#hands = hands;
    this.#manners = manners;
    this.#showing = new Showing(room);
    for (const [i, at] of CAPS.entries()) setDown(room, `glowcap_${i}`, at, [0, i * 2, 0]);
    setDown(room, "bulb", BULB);
    setDown(room, "bulb_dark", BULB);
    setDown(room, "gift", GIFT, [0, 0.8, 0]);
    setDown(room, "leaf", [BOWL[0], 0.02, BOWL[2]], [0, 0.5, 0], [0.8, 0.8, 0.8]);
    setDown(room, "prints", [DEN.door.x - 0.1, 0, DEN.z1 + 2.2], [0, Math.PI, 0]);
  }

  step(moment: Moment): void {
    const { clock, hour, dt, guests } = moment;
    const { notes } = this.#room;
    const [lamp, trust, bowl, touch] = [notes.read(NOTES.lamp), notes.read(NOTES.trust), notes.read(NOTES.bowl), notes.read(NOTES.touch)];
    const isLit = lamp?.work !== "off";
    const { level } = readTrust(trust);
    const watchers = guests.filter(isInDen);
    const still = watchers.length > 0 ? Math.min(...watchers.map((guest) => this.#manners.stillFor(guest))) : 0;
    const isOut = !isLit && watchers.length > 0 && !isShy(still);
    this.#eyes = settle(this.#eyes, isOut ? 1 : 0, isOut ? 2 : 12, dt);
    this.#comes = settle(this.#comes, isOut ? 1 : 0, isOut ? 0.45 : 5, dt);
    this.#draw(moment, level, nearestTo(BOWL, watchers, Infinity), sinceOf(touch, clock) < 3);
    const today = dayOf(clock, hour);
    for (const i of CAPS.keys()) this.#showing.set(`glowcap_${i}`, i < level);
    this.#showing.set("bulb", isLit);
    this.#showing.set("bulb_dark", !isLit);
    this.#showing.set("leaf", bowl !== null && sinceOf(bowl, clock) < EATEN_AFTER);
    this.#showing.set("prints", isNight(hour));
    const isGiftThere = level >= PEBBLES_FROM && notes.read(NOTES.gift)?.work !== String(today);
    this.#showing.set("gift", isGiftThere);
    this.#room.shine(DEN_LIGHT.index, isLit ? DEN_LIGHT.strength : 0);
    this.#part(moment);
    if (this.#news.lamp.isFresh(lamp, clock)) this.#room.play(click, PULL);
    if (this.#news.trust.isFresh(trust, clock)) this.#room.play(chime, BOWL);
    if (this.#news.bowl.isFresh(bowl, clock)) this.#room.play(munch, BOWL);
    if (this.#news.touch.isFresh(touch, clock)) this.#room.play(hum, BOWL);
    this.#serve(isLit, isGiftThere, bowl === null || sinceOf(bowl, clock) > EATEN_AFTER, today, level, isOut ? still : 0);
  }

  #draw({ clock, dt }: Moment, level: number, sitter: Guest | null, isPurring: boolean): void {
    const at = lerp(NEST, mossGoal(level, clock, sitter && sitter.at), this.#comes);
    const { heading, speed, way } = this.#walker.step(at, sitter ? Math.atan2(sitter.at[0] - at[0], sitter.at[2] - at[2]) : -0.6, dt);
    const [waddle, blink] = [Math.sin(way * 30) * Math.min(1, speed * 5), clock % 4.7 < 0.14 ? 0.1 : 1];
    const breath = 1 + Math.sin(clock * (isPurring ? 16 : 1.8)) * 0.022;
    for (const part of ["body", "eyes", "ears", "feet"]) this.#showing.set(`moss_0_${part}`, this.#eyes > 0.02);
    perform(this.#room, "moss_0", "moss", { at, heading, roll: waddle * 0.12 }, {
      body: { size: [breath, 2 - breath, breath] },
      eyes: { size: [1, Math.max(0.01, this.#eyes * blink * (isPurring ? 0.35 : 1)), 1] },
      ears: { turn: [Math.sin(clock * 0.8) * 0.08 - (1 - this.#eyes) * 0.5, 0, Math.sin(clock * 5.3) * 0.05] },
      feet: { turn: [waddle * 0.5, 0, 0] },
    });
  }

  #part({ clock, dt, guests }: Moment): void {
    const isPassing = nearestTo([DEN.door.x, 0, DEN.z1], guests, 0.95) !== null;
    this.#opens = settle(this.#opens, isPassing ? 1 : 0, 8, dt);
    const { since } = turnAt(clock, STIRS.every);
    const stir = since < STIRS.lasts ? Math.sin((since / STIRS.lasts) * Math.PI * 3) * 0.16 : 0;
    for (const [i, side] of HALVES.entries()) {
      const wide = 1 - this.#opens * 0.72;
      setDown(this.#room, `curtain_${i}`, [DEN.door.x + side * DEN.door.w * (0.5 - 0.25 * wide), 0, DEN.z1], [side > 0 ? stir : stir * 0.3, 0, 0], [wide, 1, 1 + this.#opens]);
    }
  }

  #serve(isLit: boolean, isGiftThere: boolean, isBowlEmpty: boolean, today: number, level: number, still: number): void {
    const { you, yours } = this.#hands;
    const { notes } = this.#room;
    if (!you || !isInDen(you)) return;
    const grown = growTrust(readTrust(notes.read(NOTES.trust)), today, still);
    if (grown) notes.write(NOTES.trust, grown);
    this.#room.offer({ at: PULL, verb: isLit ? "Pull the cord" : "Light the lamp", press: () => notes.write(NOTES.lamp, isLit ? "off" : "on") });
    if (yours === "lettuce" && isBowlEmpty) this.#room.offer({ at: [BOWL[0], 0.1, BOWL[2]], verb: "Leave a leaf in the bowl", press: () => notes.write(NOTES.bowl, "leaf") });
    if (yours === null && isGiftThere) this.#room.offer({ at: GIFT, verb: "Pick up the pebble", press: () => {
      notes.write(NOTES.gift, String(today));
      this.#hands.fill("pebble");
    } });
    if (level === TRUSTS && this.#comes > 0.85 && yours === null) {
      const [x, , z] = mossGoal(level, 0, you.at);
      if (awayFrom(you.at, [x, 0, z]) < 1.2) this.#room.offer({ at: [x, 0.3, z], verb: "Hold out your hand", press: () => notes.write(NOTES.touch, "1") });
    }
  }
}
