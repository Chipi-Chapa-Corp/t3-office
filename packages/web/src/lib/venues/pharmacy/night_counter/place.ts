import type { Air, Companion, Elsewhere, LiveElsewhere, Now } from "../../../elsewhere/elsewhere.ts";
import { type Stance, toLocalSpot } from "../../../world/plan.ts";
import type { Vec } from "../../../world/sculptor.ts";
import type { Piece } from "../../venue.ts";
import { ease, FLASK_AT, MORTAR_AT, raised } from "../placing.ts";
import { MIDNIGHT } from "../secret.ts";
import { blowBubble, blowFlask } from "../glassware.ts";
import { FLASK } from "../sizes.ts";
import { chirp, fallAsleep, firstEver, pourPowder } from "../sounds.ts";
import { backdrop, borrowed, CANDLE_TOP, CANDLES, LAMP_GLOW, pieces, SMALL_FLASK, WALLS } from "./furnishing.ts";
import { big, GROWN, grown, stand } from "./growth.ts";
import { VOICES } from "./score.ts";
import { BOWL, BUBBLE_FLOOR, BUBBLE_FOOT, bubbleUp, CLIMB, CRICKET, CRICKET_HOME, FLOORS, HOME, intoHome, isHome, MIRROR, MORTAR_FOOT, START, THIMBLE, throughTheWindow } from "./sizes.ts";
import { DEEDS, LAPS, wakingOf, type Waking } from "./waking.ts";

const NIGHT: Air = { dark: 1, moon: 0.4, colour: 1, fog: { color: 0x13233a, from: 45, to: 210 }, ambient: { color: 0x8ea6cc, strength: 0.85 }, edge: { color: 0xa9c4ff, strength: 0.6 } };
const HEARTH: Air = { dark: 1, moon: 0.25, colour: 1, fog: { color: 0x1c2233, from: 45, to: 210 }, ambient: { color: 0xb08a6a, strength: 0.75 }, edge: { color: 0xa9c4ff, strength: 0.25 } };
const PAINT = 0x4d7d68;
const EMBER = { cold: 0x3a1712, hot: 0xff6a2a } as const;
const [DROPS, FOAM, NOTES] = [14, 9, 3];
const DROP = { seconds: 9, size: 0.5, over: 0.4, aside: 0.55 } as const;
const HOP = { seconds: 0.9, high: 0.7 } as const;
const RETRY = 6;
const TIPPED = 1.75;
const PESTLE = { reach: 1.5, lean: 0.36, up: 1.7 } as const;
const HUSHED = 0.001;
const FILM = { radius: 1.32, up: 1.2 } as const;
const RESTARTS_AFTER = 1200;
const NEIGHBOURHOOD = 9;
const FLASK_OF_HOME = intoHome(grown(raised(FLASK_AT, 0.3)));
const SUDS_WAY = Array.from({ length: FOAM }, (_, i): Vec => {
  const share = i / (FOAM - 1);
  return [THIMBLE[0] + (BUBBLE_FOOT[0] - THIMBLE[0]) * share, 0, THIMBLE[2] + (BUBBLE_FOOT[2] - THIMBLE[2]) * share + Math.sin(share * Math.PI * 2) * 0.7];
});

const LIGHTS = [
  { at: [4, 27, 52], reach: 105, color: 0x9dbcff, strength: 60 },
  { at: LAMP_GLOW[0]!, reach: 60, color: 0xffc27a, strength: 22 },
  { at: [0, HOME.kettle - 2, 0], reach: 36, color: 0xff9a58, strength: 26 },
  { at: raised(grown(FLASK_AT), 5), reach: 16, color: 0x8f96ff, strength: 9 },
  { at: [0, HOME.up + 4.1, 0], reach: 11, color: 0xffb468, strength: 9 },
  { at: raised(MORTAR_FOOT, BOWL.floor + 1.6), reach: 9, color: 0xff7a3a, strength: 0 },
  { at: raised(CANDLES[0]!, CANDLE_TOP), reach: 13, color: 0xffc27a, strength: 9 },
  { at: raised(CANDLES[1]!, CANDLE_TOP), reach: 13, color: 0xffc27a, strength: 9 },
] as const;
const MORTAR_LIGHT = 5;
const SHAFTS = [
  ...[-30, -8, 16].map((across) => ({ from: [across * 1.25, 40, 100], to: [across * 0.45 - 6, 0, 13], wide: 5, color: 0xa9c4ff, strength: 0.2 }) as const),
  { from: [0, HOME.up + 1.6, 4.6], to: [-7, 0, 21], wide: 2.2, color: 0xffa860, strength: 0.26 },
] as const;

const HIDDEN: Piece = { asset: "foam", at: [0, -30, 0], scale: [HUSHED, HUSHED, HUSHED] };
const names = (name: string, count: number): string[] => Array.from({ length: count }, (_, i) => `${name}${i}`);
const sized = (asset: string, at: Vec, size: number, rest: Pick<Piece, "turn" | "tint" | "pitch" | "roll"> = {}): Piece => ({ asset, at, scale: [size, size, size], ...rest });
const away = ([ax, , az]: Vec, [bx, , bz]: Vec): number => Math.hypot(ax - bx, az - bz);

const flaskFoot = raised(FLASK_AT, FLASK.foot);
const moving: Readonly<Record<string, Piece>> = {
  ...Object.fromEntries(backdrop().map((piece, i) => [`still${i}`, piece])),
  liquid: big("flask_liquid", flaskFoot, { tint: MIDNIGHT }),
  pestle: big("stone_pestle", raised(MORTAR_AT, 0.12)),
  embers: { asset: "ember_bed", at: raised(MORTAR_FOOT, BOWL.floor - 0.03), tint: EMBER.cold },
  cricket: { asset: "cricket", at: CRICKET_HOME },
  thimble: { asset: "thimble", at: THIMBLE },
  bubble: HIDDEN,
  ...Object.fromEntries([...names("drop", DROPS), ...names("foam", FOAM), ...names("note", NOTES)].map((name) => [name, HIDDEN])),
};

class NightCounter {
  readonly #live: LiveElsewhere;
  readonly #askedAt = new Map<string, number>();
  readonly #cast = new Set<string>();
  readonly #stance: Stance | null;
  readonly #bubble = blowBubble(FILM.radius);
  #before: Waking | null = null;
  #stillFor = 0;
  #chirpedAt = 0;
  #pestle = 0.6;
  #turned: { readonly angle: number; readonly total: number } | null = null;
  #isAtHome = false;

  constructor(live: LiveElsewhere) {
    this.#live = live;
    for (const glass of [blowFlask(grown(FLASK_AT), GROWN), blowFlask(SMALL_FLASK), this.#bubble]) live.hang(glass);
    const [x, y, z, rotY] = live.brief.split(" ").map(Number);
    this.#stance = live.brief === "" ? null : { x: x!, y: y!, z: z!, rotY: rotY! };
  }

  step(now: Now): void {
    const { clock, guests } = now;
    const you = guests.find(({ isYou }) => isYou);
    this.#sleepAgain(clock, guests);
    const waking = wakingOf(this.#live.log.read());
    this.#announce(waking);
    this.#growFigures(now);
    this.#still(clock);
    this.#sing(waking, now);
    this.#grind(waking, now);
    this.#lather(waking, clock);
    this.#float(waking, clock);
    if (you) this.#serve(you, waking, now);
  }

  #tell(what: string, clock: number): void {
    if (clock - (this.#askedAt.get(what) ?? -Infinity) < RETRY) return;
    this.#askedAt.set(what, clock);
    this.#live.log.tell(what);
  }

  #sleepAgain(clock: number, guests: readonly Companion[]): void {
    if (this.#before !== null) return;
    const last = this.#live.log.read().at(-1);
    if (last && guests.length === 1 && clock - last.at / 1000 > RESTARTS_AFTER) this.#live.log.restart(this.#live.brief);
  }

  #announce(waking: Waking): void {
    const { play } = this.#live;
    const before = this.#before;
    this.#before = waking;
    if (!before) return;
    if (before.suds === null && waking.suds !== null) play(pourPowder, THIMBLE);
    if (before.awake === null && waking.awake !== null) play(firstEver, BUBBLE_FOOT);
  }

  #growFigures({ guests, upstairs }: Now): void {
    const { cast } = this.#live;
    const wanted = new Set<string>();
    const show = (key: string, like: string, at: Vec, turn: number, size: number) => {
      wanted.add(key);
      cast(key, { like, place: stand(at, turn, size) });
    };
    for (const { id, at, turn } of guests) {
      if (isHome(at)) show(`giant_${id}`, id, throughTheWindow(at), 2 * Math.atan2(at[0], at[2]) + Math.PI - turn, MIRROR.size);
      else show(`small_${id}`, id, intoHome(at), turn, 1 / GROWN);
    }
    const stance = this.#stance;
    if (stance) {
      for (const { id, at: [x, y, z], turn } of upstairs) {
        if (Math.hypot(x - stance.x, z - stance.z) > NEIGHBOURHOOD) continue;
        const { across, out } = toLocalSpot(stance, x, z);
        show(`giant_${id}`, id, grown([across, y - stance.y, out]), turn - stance.rotY, GROWN);
      }
    }
    for (const key of this.#cast) if (!wanted.has(key)) cast(key, null);
    this.#cast.clear();
    for (const key of wanted) this.#cast.add(key);
  }

  #still(clock: number): void {
    const { move } = this.#live;
    for (let i = 0; i < DROPS; i += 1) {
      const share = (clock / DROP.seconds + i / DROPS) % 1;
      const at = CLIMB[Math.floor(share * (CLIMB.length - 1))]!;
      const next = CLIMB[Math.min(CLIMB.length - 1, Math.floor(share * (CLIMB.length - 1)) + 1)]!;
      const length = Math.hypot(next[0] - at[0], next[2] - at[2]) || 1;
      const side = i % 2 ? DROP.aside : -DROP.aside;
      const spot: Vec = [at[0] + ((next[2] - at[2]) / length) * side, at[1] + DROP.over, at[2] - ((next[0] - at[0]) / length) * side];
      const swollen = 1 + Math.sin(clock * 7 + i) * 0.08;
      move(`drop${i}`, { asset: "coil_drop", at: spot, scale: [DROP.size * GROWN * swollen, (DROP.size * GROWN) / swollen, DROP.size * GROWN * swollen], tint: MIDNIGHT });
    }
  }

  #sing({ song }: Waking, { clock, dt, guests }: Now): void {
    const { move, play } = this.#live;
    const you = guests.find(({ isYou }) => isYou);
    const isDisturbed = guests.some(({ at, speed }) => speed > CRICKET.still && at[1] < 1 && away(at, CRICKET_HOME) < CRICKET.hears);
    const isListening = you !== undefined && you.at[1] < 1 && !isDisturbed && away(you.at, CRICKET_HOME) < CRICKET.comes;
    this.#stillFor = isListening ? this.#stillFor + dt : 0;
    if (song === null && this.#stillFor > CRICKET.patience) this.#tell(DEEDS.song, clock);
    const isSinging = song !== null || !isDisturbed;
    if (song === null && isSinging && clock - this.#chirpedAt > 1.7) {
      this.#chirpedAt = clock;
      play(chirp, CRICKET_HOME);
    }
    const hop = song === null ? 0 : (clock - song) % 5;
    const up = hop < HOP.seconds && song !== null ? Math.sin((hop / HOP.seconds) * Math.PI) * HOP.high : 0;
    const fiddling = isSinging ? Math.sin(clock * 38) * 0.02 : 0;
    move("cricket", { asset: "cricket", at: raised(CRICKET_HOME, up), turn: Math.atan2(-CRICKET_HOME[0], -CRICKET_HOME[2]) + (song === null ? 0 : Math.sin(clock * 0.7) * 0.5), scale: [1 + fiddling, isSinging ? 1 : 0.72, 1 - fiddling] });
    for (let i = 0; i < NOTES; i += 1) {
      const age = (clock * 0.4 + i / NOTES) % 1;
      const size = song === null ? HUSHED : Math.sin(age * Math.PI) * 5;
      move(`note${i}`, sized("music_note", [CRICKET_HOME[0] + Math.sin(age * 5 + i * 2) * 0.6, 0.9 + age * 2.4, CRICKET_HOME[2] + Math.cos(i * 2) * 0.5], size, { turn: Math.PI / 4, roll: Math.sin(clock * 3 + i) * 0.3 }));
    }
  }

  #grind({ laps, heat }: Waking, { clock, dt, guests }: Now): void {
    const { move, signal, shine } = this.#live;
    const inBowl = guests.filter(({ at }) => away(at, MORTAR_FOOT) < BOWL.reach && at[1] > BOWL.floor - 0.6 && at[1] < BOWL.rim + 1);
    const angleOf = ({ at }: Companion) => Math.atan2(at[0] - MORTAR_FOOT[0], at[2] - MORTAR_FOOT[2]);
    const [first] = inBowl.toSorted((a, b) => (a.id < b.id ? -1 : 1));
    const you = inBowl.find(({ isYou }) => isYou);
    const heading = first ? angleOf(first) + 0.75 : this.#pestle;
    this.#pestle += Math.atan2(Math.sin(heading - this.#pestle), Math.cos(heading - this.#pestle)) * Math.min(1, dt * 7);
    if (!you) this.#turned = null;
    else {
      const angle = angleOf(you);
      const step = this.#turned ? Math.atan2(Math.sin(angle - this.#turned.angle), Math.cos(angle - this.#turned.angle)) : 0;
      const total = (this.#turned?.total ?? 0) + step;
      const isRound = Math.abs(total) >= Math.PI * 2;
      if (isRound && heat === null) this.#live.log.tell(DEEDS.lap);
      this.#turned = { angle, total: isRound ? 0 : total };
    }
    const at: Vec = [MORTAR_FOOT[0] + Math.sin(this.#pestle) * PESTLE.reach, PESTLE.up, MORTAR_FOOT[2] + Math.cos(this.#pestle) * PESTLE.reach];
    move("pestle", sized("stone_pestle", at, GROWN, { turn: this.#pestle, pitch: PESTLE.lean }));
    const warmth = laps / LAPS;
    signal("embers", warmth > 0 ? EMBER.hot : EMBER.cold, warmth * (0.72 + 0.2 * Math.sin(clock * 2.3)));
    shine(MORTAR_LIGHT, warmth * (11 + Math.sin(clock * 3.1) * 1.6));
  }

  #lather({ suds }: Waking, clock: number): void {
    const { move } = this.#live;
    const since = suds === null ? 0 : clock - suds;
    const tipped = ease(Math.min(1, since / 0.8));
    move("thimble", { asset: "thimble", at: raised(THIMBLE, tipped * 0.62), turn: Math.atan2(BUBBLE_FOOT[0] - THIMBLE[0], BUBBLE_FOOT[2] - THIMBLE[2]), pitch: tipped * TIPPED });
    SUDS_WAY.forEach((at, i) => {
      const share = ease(Math.min(1, Math.max(0, (since - 0.5 - i * 0.28) / 1.2)));
      const size = Math.max(HUSHED, share * (0.8 + (i % 3) * 0.18 + Math.sin(clock * 1.4 + i) * 0.04));
      move(`foam${i}`, { asset: "foam", at, turn: i * 1.7, scale: [size, size * 0.55, size] });
    });
  }

  #float({ awake }: Waking, clock: number): void {
    const { move, lay } = this.#live;
    lay("bubble", awake === null ? null : BUBBLE_FLOOR);
    const grownBy = awake === null ? HUSHED : ease(Math.min(1, (clock - awake) / 2));
    const { root } = this.#bubble;
    root.visible = awake !== null;
    root.position.set(...raised(BUBBLE_FOOT, bubbleUp(clock) - 0.2 + FILM.up * grownBy));
    root.scale.setScalar(grownBy);
    move("bubble", { asset: "great_bubble", at: raised(BUBBLE_FOOT, bubbleUp(clock) - 0.2), turn: clock * 0.4, scale: [grownBy, grownBy * (1 + Math.sin(clock * 3) * 0.03), grownBy] });
  }

  #serve(you: Companion, { laps, song, suds, awake }: Waking, { clock }: Now): void {
    const { offer, sing, breathe, play } = this.#live;
    const isIn = isHome(you.at);
    if (isIn && !this.#isAtHome) play(firstEver, you.at);
    this.#isAtHome = isIn;
    sing("still", 0.8);
    sing("cricket", song === null || isIn ? 0 : 0.75);
    sing("mortar", isIn ? 0 : (laps / LAPS) * 0.8);
    sing("suds", suds === null || isIn ? 0 : 0.7);
    sing("home", isIn ? 0.95 : awake === null ? 0 : 0.3);
    breathe(isIn ? HEARTH : NIGHT, 1.2);
    if (suds === null) offer({ at: raised(THIMBLE, 0.9), verb: "Tip the thimble", press: () => this.#tell(DEEDS.suds, clock) });
    if (isIn) {
      offer({
        at: FLASK_OF_HOME,
        verb: "Drink, and grow",
        press: () => {
          play(fallAsleep, you.at);
          this.#live.leave();
        },
      });
    }
  }
}

export default {
  lender: "pharmacy",
  next: [],
  brief: ({ door }) => (door ? [door.x, door.y, door.z, door.rotY].map((value) => value.toFixed(3)).join(" ") : ""),
  furnish: () => ({
    arrivals: { start: { at: START, turn: Math.PI } },
    air: NIGHT,
    spaces: [
      { from: [-HOME.wall, HOME.up - 0.2, -HOME.wall], to: [HOME.wall, HOME.up + 5.2, HOME.wall], echo: 0.7 },
      { from: [-58, -18, -54], to: [58, 36, 64], echo: 2.4 },
    ],
    floors: FLOORS,
    walls: WALLS,
    gates: {},
    footings: { bubble: BUBBLE_FLOOR },
    pieces: pieces(),
    borrowed: borrowed(PAINT),
    moving,
    panes: [],
    seats: {},
    keys: {},
    lights: LIGHTS,
    shafts: SHAFTS,
    voices: VOICES,
  }),
  run(live) {
    const counter = new NightCounter(live);
    return { step: (now) => counter.step(now) };
  },
} satisfies Elsewhere;
