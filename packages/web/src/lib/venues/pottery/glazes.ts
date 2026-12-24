export interface Glaze {
  readonly name: string;
  readonly raw: number;
  readonly fired: number;
  readonly thin: number;
}

export const GLAZES = [
  { name: "Celadon", raw: 0xd9d3c4, fired: 0x7fb59c, thin: 0xc9dcc4 },
  { name: "Cobalt", raw: 0xb9b4c4, fired: 0x23418f, thin: 0x6f86bd },
  { name: "Tenmoku", raw: 0xa88f7d, fired: 0x2e1d1a, thin: 0xa4552a },
  { name: "Shino", raw: 0xe2d6cb, fired: 0xf0dfc6, thin: 0xd98a55 },
  { name: "Copper red", raw: 0xc7bdb2, fired: 0x9c2430, thin: 0xe2c9b4 },
  { name: "Honey", raw: 0xd3bf98, fired: 0xc98a2c, thin: 0x8a4f1f },
] as const satisfies readonly Glaze[];

export const CLAY_TONES = { wet: 0x8d5a45, dry: 0xc99a80, fired: 0xb9694a } as const;
export const EMBER = 0xff7a2a;
