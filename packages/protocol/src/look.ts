import { z } from "zod";
import { USER_COLORS, userColorOf } from "./userColor.ts";

const CLOTH = [
  0xf5efe2, 0xe4d3b4, 0xc9a26a, 0xe2a63d, 0xd77a45, 0xb9503c, 0x8c3a3f, 0xe59aa0, 0xb79bc9, 0x6f5a8c,
  0x9fc3dc, 0x4f7fb0, 0x2f4a78, 0x24304a, 0x9db79a, 0x5c8468, 0x2f5647, 0x4a9a96, 0x8a6a4f, 0x5a4336,
  0xb9bcc2, 0x767c88, 0x3c414c, 0x22252c,
] as const;

export const LOOK_OPTIONS = {
  skin: [
    0xf0c3a0, 0xfbe4d4, 0xf7d3ba, 0xe8b48c, 0xdba274, 0xc98d60, 0xb0754b, 0x955f3d, 0x7a4b31, 0x683f2c,
    0x5c3b2f, 0x51362f,
  ],
  build: ["medium", "slight", "slim", "curvy", "sturdy", "broad"],
  height: ["average", "short", "petite", "tall", "towering"],
  eyes: [0x6b4128, 0x3a2418, 0x8a6a35, 0x5f7f4a, 0x3f7f78, 0x4f83b5, 0x7f93a5, 0x6a5a8f],
  eyeShape: ["round", "almond", "sleepy", "wide"],
  brows: ["soft", "straight", "arched", "thick"],
  nose: ["button", "straight", "broad", "long"],
  freckles: ["none", "light", "many"],
  facialHair: ["none", "stubble", "moustache", "goatee", "beard", "fullBeard"],
  glasses: ["none", "round", "square", "sun"],
  hair: ["tousled", "crop", "buzz", "bald", "sidePart", "bob", "long", "ponytail", "bun", "curly", "afro", "braids", "hijab"],
  hairColor: [
    0x33241c, 0x17141a, 0x4e3324, 0x6f4629, 0x94602f, 0xb98546, 0xdcb676, 0xefdcb0, 0xa8482a, 0x7a2f2a,
    0x9b9aa0, 0xe4e2de, 0xd9839a, 0x5f8fb8, 0x6d9a80, 0x8a6bb0,
  ],
  top: ["hoodie", "tee", "shirt", "knit", "blazer", "dress"],
  topColor: [...CLOTH, ...USER_COLORS],
  topPattern: ["plain", "stripes", "check", "dots"],
  topAccent: CLOTH,
  bottom: ["jeans", "chinos", "shorts", "skirt", "overalls"],
  bottomColor: CLOTH,
  shoes: ["sneakers", "boots", "loafers"],
  shoesColor: CLOTH,
  outer: ["none", "denim", "puffer", "raincoat", "apron"],
  outerColor: [...CLOTH.slice(11), ...CLOTH.slice(0, 11)],
  scarf: ["none", "knitted"],
  scarfColor: [...CLOTH.slice(5), ...CLOTH.slice(0, 5)],
  bag: ["none", "backpack", "satchel"],
  bagColor: [...CLOTH.slice(18), ...CLOTH.slice(0, 18)],
  headphones: ["none", "over-ear"],
  headphonesColor: [...CLOTH.slice(22), ...CLOTH.slice(0, 22)],
  pin: ["none", "star", "heart", "smile", "leaf"],
  hat: ["none", "beanie", "cap", "bucket", "straw"],
  hatColor: [...CLOTH.slice(15), ...CLOTH.slice(0, 15)],
  sleeves: ["down", "rolled"],
  cuffs: ["down", "rolled"],
  print: ["none", "sunshine", "waves", "peaks", "mushroom", "cat", "bolt", "planet", "stonks", "triforce", "amogus", "answer42", "portal", "doge", "hallows", "deadlock", "valheim"],
} as const;

type LookOptions = typeof LOOK_OPTIONS;
export type LookSlot = keyof LookOptions;
export type Look = { readonly [Slot in LookSlot]: LookOptions[Slot][number] };

export const LOOK_SLOTS = Object.keys(LOOK_OPTIONS) as LookSlot[];

const DIGITS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_";

export const LookCodeSchema = z.string().regex(/^[\w-]{0,64}$/);

export function encodeLook(look: Look): string {
  return LOOK_SLOTS.map((slot) => DIGITS[(LOOK_OPTIONS[slot] as readonly unknown[]).indexOf(look[slot])]).join("");
}

export function decodeLook(code: string): Look {
  return Object.fromEntries(
    LOOK_SLOTS.map((slot, place) => {
      const options: readonly (string | number)[] = LOOK_OPTIONS[slot];
      return [slot, options[DIGITS.indexOf(code.charAt(place) || "0")] ?? options[0]];
    }),
  ) as Look;
}

export function defaultLook(name: string): Look {
  return { ...decodeLook(""), topColor: userColorOf(name), bottom: "chinos", bottomColor: 0x22252c, shoesColor: 0x24304a };
}

type Cloth = (typeof CLOTH)[number];

interface Harmony {
  readonly topColor: Cloth;
  readonly topAccent: Cloth;
  readonly bottomColor: Cloth;
  readonly shoesColor: Cloth;
}

const HARMONIES: readonly Harmony[] = [
  { topColor: 0xe2a63d, topAccent: 0xf5efe2, bottomColor: 0x2f4a78, shoesColor: 0xf5efe2 },
  { topColor: 0x5c8468, topAccent: 0xe4d3b4, bottomColor: 0x5a4336, shoesColor: 0x8a6a4f },
  { topColor: 0xb9503c, topAccent: 0xf5efe2, bottomColor: 0x24304a, shoesColor: 0xe4d3b4 },
  { topColor: 0xf5efe2, topAccent: 0x2f4a78, bottomColor: 0x4f7fb0, shoesColor: 0xb9503c },
  { topColor: 0x9fc3dc, topAccent: 0xf5efe2, bottomColor: 0xe4d3b4, shoesColor: 0x8a6a4f },
  { topColor: 0x24304a, topAccent: 0xe2a63d, bottomColor: 0xc9a26a, shoesColor: 0xf5efe2 },
  { topColor: 0xe59aa0, topAccent: 0x8c3a3f, bottomColor: 0x3c414c, shoesColor: 0xf5efe2 },
  { topColor: 0xb79bc9, topAccent: 0xf5efe2, bottomColor: 0x6f5a8c, shoesColor: 0x22252c },
  { topColor: 0x4a9a96, topAccent: 0xf5efe2, bottomColor: 0x22252c, shoesColor: 0xe2a63d },
  { topColor: 0xe4d3b4, topAccent: 0x8a6a4f, bottomColor: 0x2f5647, shoesColor: 0x5a4336 },
  { topColor: 0x8c3a3f, topAccent: 0xe59aa0, bottomColor: 0xb9bcc2, shoesColor: 0x22252c },
  { topColor: 0xd77a45, topAccent: 0xf5efe2, bottomColor: 0x2f5647, shoesColor: 0xe4d3b4 },
  { topColor: 0x9db79a, topAccent: 0xf5efe2, bottomColor: 0x24304a, shoesColor: 0xc9a26a },
  { topColor: 0x3c414c, topAccent: 0x9fc3dc, bottomColor: 0x767c88, shoesColor: 0xf5efe2 },
];

const DARK_HAIR = LOOK_OPTIONS.hairColor.slice(0, 4);
const NATURAL_HAIR = LOOK_OPTIONS.hairColor.slice(0, 12);
const CHOSEN_ON_PURPOSE: ReadonlySet<string> = new Set(["hijab", "bald"] satisfies Look["hair"][]);

export function randomLook(random: () => number): Look {
  const pick = <T>(options: readonly T[]): T => options[Math.floor(random() * options.length)]!;
  const mostly = <T>(share: number, usual: T, options: readonly T[]): T => (random() < share ? usual : pick(options));
  const { build, height, eyes, eyeShape, brows, nose, freckles, facialHair, glasses, hair, hairColor, top, topPattern, bottom, shoes } = LOOK_OPTIONS;
  const { outer, outerColor, scarf, bag, headphones, pin, hat, sleeves, cuffs, print } = LOOK_OPTIONS;
  const harmony = pick(HARMONIES);
  const skin = pick(LOOK_OPTIONS.skin);
  const isDeep = LOOK_OPTIONS.skin.indexOf(skin) >= 5;
  return {
    skin,
    build: pick(build),
    height: pick(height),
    eyes: isDeep ? pick(eyes.slice(0, 3)) : pick(eyes),
    eyeShape: pick(eyeShape),
    brows: pick(brows),
    nose: pick(nose),
    freckles: mostly(0.7, "none", freckles),
    facialHair: mostly(0.62, "none", facialHair),
    glasses: mostly(0.62, "none", glasses.slice(0, 3)),
    hair: pick(hair.filter((style) => !CHOSEN_ON_PURPOSE.has(style))),
    hairColor: random() < 0.08 ? pick(hairColor) : pick(isDeep ? DARK_HAIR : NATURAL_HAIR),
    top: pick(top),
    topPattern: mostly(0.45, "plain", topPattern),
    bottom: pick(bottom),
    shoes: pick(shoes),
    ...harmony,
    outer: mostly(0.6, "none", outer.filter((coat) => coat !== "apron")),
    outerColor: pick(outerColor),
    scarf: mostly(0.8, "none", scarf),
    scarfColor: harmony.topAccent,
    bag: mostly(0.6, "none", bag),
    bagColor: harmony.shoesColor,
    headphones: mostly(0.8, "none", headphones),
    headphonesColor: harmony.shoesColor,
    pin: mostly(0.7, "none", pin),
    hat: mostly(0.72, "none", hat),
    hatColor: harmony.topAccent,
    sleeves: mostly(0.6, "down", sleeves),
    cuffs: mostly(0.5, "down", cuffs),
    print: mostly(0.4, "none", print),
  };
}

export function lookOfShopkeeper(seed: string, apronColor: Look["outerColor"]): Look {
  return { ...lookOfIdentity(seed), outer: "apron", outerColor: apronColor, scarf: "none", bag: "none", headphones: "none" };
}

export function randomOf(identity: string): () => number {
  let state = 2166136261;
  for (const letter of identity) state = Math.imul(state ^ letter.codePointAt(0)!, 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

export function lookOfIdentity(externalUserId: string): Look {
  return randomLook(randomOf(externalUserId));
}
