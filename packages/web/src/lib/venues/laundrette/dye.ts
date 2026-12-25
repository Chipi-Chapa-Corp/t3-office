import { Color } from "three";

export const DYES = [0xf6f1e6, 0xd8433c, 0xee8a3c, 0xf3c545, 0x6fae5a, 0x3fa39a, 0x3d79c2, 0x7a5bb5, 0xe88aa8, 0x3a4256, 0x9a6b4a, 0xb9c4c9] as const;
const WHITE = 0;
const FAST_COLOURS = 0.22;

const [mixed, one] = [new Color(), new Color()];

export function dyedTogether(load: readonly number[]): Color {
  const colours = load.filter((dye) => dye !== WHITE);
  const strength = Math.max(FAST_COLOURS, colours.length / load.length);
  mixed.setRGB(0, 0, 0);
  for (const dye of colours) {
    one.set(DYES[dye]!);
    mixed.r += Math.log(one.r + 0.02) / colours.length;
    mixed.g += Math.log(one.g + 0.02) / colours.length;
    mixed.b += Math.log(one.b + 0.02) / colours.length;
  }
  if (colours.length === 0) return new Color(DYES[WHITE]);
  const dyed = new Color(Math.exp(mixed.r) - 0.02, Math.exp(mixed.g) - 0.02, Math.exp(mixed.b) - 0.02);
  return new Color(DYES[WHITE]).lerp(dyed, strength);
}
