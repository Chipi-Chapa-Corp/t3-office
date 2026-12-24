export const WHEEL_STYLES = ["dish", "steel", "van"] as const;
export type WheelStyle = (typeof WHEEL_STYLES)[number];

export interface Axle {
  readonly at: number;
  readonly track: number;
}

export interface Undercarriage {
  readonly style: WheelStyle;
  readonly radius: number;
  readonly width: number;
  readonly front: Axle;
  readonly rear: Axle;
}

export interface VehicleKind {
  readonly length: number;
  readonly halfWidth: number;
  readonly speed: number;
  readonly softness: number;
  readonly wheels: Undercarriage;
  readonly paints: readonly number[];
}

export const FLEET = {
  car_bambino: {
    length: 2.97,
    halfWidth: 0.66,
    speed: 8.4,
    softness: 1.1,
    wheels: { style: "dish", radius: 0.265, width: 0.15, front: { at: 0.93, track: 0.555 }, rear: { at: -0.89, track: 0.565 } },
    paints: [0xa9cdb8, 0xf2e3c2, 0xe98b7e, 0xb8402f],
  },
  car_escargot: {
    length: 3.7,
    halfWidth: 0.74,
    speed: 7.8,
    softness: 2.2,
    wheels: { style: "dish", radius: 0.31, width: 0.14, front: { at: 1.17, track: 0.63 }, rear: { at: -1.17, track: 0.63 } },
    paints: [0xaab6bd, 0x8fae9a, 0xe7d3a6, 0x9c3b34],
  },
  car_cooper: {
    length: 3.05,
    halfWidth: 0.7,
    speed: 9.8,
    softness: 0.6,
    wheels: { style: "steel", radius: 0.255, width: 0.17, front: { at: 1.02, track: 0.6 }, rear: { at: -1, track: 0.595 } },
    paints: [0x3f6b52, 0xb8402f, 0x2f5d74, 0xf0e4cb],
  },
  car_teardrop: {
    length: 4.05,
    halfWidth: 0.79,
    speed: 9.4,
    softness: 1,
    wheels: { style: "dish", radius: 0.31, width: 0.16, front: { at: 1.18, track: 0.655 }, rear: { at: -1.24, track: 0.655 } },
    paints: [0x5f8f86, 0xd9a13a, 0x8c3a35, 0xe9dfc8],
  },
  car_quatrelle: {
    length: 3.6,
    halfWidth: 0.74,
    speed: 8.6,
    softness: 1.8,
    wheels: { style: "steel", radius: 0.3, width: 0.15, front: { at: 1.17, track: 0.625 }, rear: { at: -1.2, track: 0.62 } },
    paints: [0x7fa7c4, 0xd77b4b, 0xe8dcc0, 0x7d9a62],
  },
  car_wagon: {
    length: 4.5,
    halfWidth: 0.85,
    speed: 9.2,
    softness: 0.9,
    wheels: { style: "steel", radius: 0.325, width: 0.19, front: { at: 1.33, track: 0.7 }, rear: { at: -1.24, track: 0.7 } },
    paints: [0xc9a45c, 0x7d2f2c, 0x36587a, 0x56704f],
  },
  car_taxi: {
    length: 4.5,
    halfWidth: 0.85,
    speed: 10.2,
    softness: 0.9,
    wheels: { style: "steel", radius: 0.325, width: 0.19, front: { at: 1.33, track: 0.7 }, rear: { at: -1.24, track: 0.7 } },
    paints: [0xf2b23a],
  },
  car_camper: {
    length: 4.35,
    halfWidth: 0.86,
    speed: 7.6,
    softness: 1.4,
    wheels: { style: "van", radius: 0.33, width: 0.18, front: { at: 1.13, track: 0.69 }, rear: { at: -1.2, track: 0.7 } },
    paints: [0xe07b3c, 0x5f9d98, 0xc94b3e, 0x8ba65a],
  },
  car_baker: {
    length: 4.26,
    halfWidth: 0.97,
    speed: 7.4,
    softness: 1.2,
    wheels: { style: "van", radius: 0.33, width: 0.18, front: { at: 1.27, track: 0.79 }, rear: { at: -1.2, track: 0.8 } },
    paints: [0x8fa9b5, 0x35607a, 0xe6d7b4],
  },
} as const satisfies Readonly<Record<string, VehicleKind>>;

export const TWO_WHEELERS = {
  bicycle: { length: 1.8, halfWidth: 0.3, speed: 4.8 },
  cargo_bike: { length: 2.45, halfWidth: 0.36, speed: 4.1 },
  scooter: { length: 1.8, halfWidth: 0.36, speed: 7.8 },
} as const;

export type CarName = keyof typeof FLEET;
export const CARS = Object.keys(FLEET) as CarName[];
export const TRAM = "tram";
export const TRAM_TAIL = "tram_tail";
export const TRAM_SPEED = 6.6;
export const TRAM_COUPLING = 0.16;
export const TRAM_SECTION = {
  length: 6.1,
  halfWidth: 1.1,
  wheels: { style: "steel", radius: 0.31, width: 0.1, front: { at: -0.05, track: 0.78 }, rear: { at: -1.75, track: 0.78 } },
} as const satisfies { readonly length: number; readonly halfWidth: number; readonly wheels: Undercarriage };
export const WHEEL_RADIUS = 0.3;
export const WHEEL_WIDTH = 0.16;
export const WHEEL = "wheel#";
export const GROUND = "#ground";
export const FAR = "#distant";
export const GLAZING = "#glass";
