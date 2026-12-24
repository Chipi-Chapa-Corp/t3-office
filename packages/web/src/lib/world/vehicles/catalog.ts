export const WHEEL_STYLES = ["dish", "steel", "van"] as const;
export type WheelStyle = (typeof WHEEL_STYLES)[number] | "spoke";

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

export interface VehicleSize {
  readonly length: number;
  readonly halfWidth: number;
}

export interface Chassis extends VehicleSize {
  readonly softness: number;
  readonly wheels: Undercarriage;
}

export interface VehicleKind extends Chassis {
  readonly speed: number;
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

export interface Pedals {
  readonly hip: readonly [ahead: number, up: number];
  readonly crank: readonly [ahead: number, up: number];
  readonly metresPerTurn: number;
  readonly trousers: number;
}

export interface TwoWheelerKind extends VehicleKind {
  readonly pedals: Pedals | null;
}

const BICYCLE = {
  length: 1.8,
  halfWidth: 0.3,
  softness: 0,
  wheels: { style: "spoke", radius: 0.34, width: 0.09, front: { at: 0.56, track: 0 }, rear: { at: -0.53, track: 0 } },
} as const;
const UPRIGHT = { hip: [-0.27, 0.985], crank: [-0.08, 0.28], metresPerTurn: 5.4 } as const;

export const TWO_WHEELERS = {
  cyclist_student: { ...BICYCLE, speed: 5.2, paints: [0x2f6f73], pedals: { ...UPRIGHT, trousers: 0x39435e } },
  cyclist_nurse: { ...BICYCLE, speed: 4.7, paints: [0xc8553d], pedals: { ...UPRIGHT, trousers: 0xe7dcc6 } },
  cyclist_professor: { ...BICYCLE, speed: 4.3, paints: [0x3d5a80], pedals: { ...UPRIGHT, trousers: 0x6b5a4a } },
  cargo_father: {
    length: 2.5,
    halfWidth: 0.36,
    speed: 4.2,
    softness: 0,
    wheels: { style: "spoke", radius: 0.3, width: 0.1, front: { at: 0.98, track: 0 }, rear: { at: -0.86, track: 0 } },
    paints: [0xe0a63a],
    pedals: { hip: [-0.6, 0.97], crank: [-0.41, 0.27], metresPerTurn: 4.6, trousers: 0x39435e },
  },
  scooter_diva: {
    length: 1.75,
    halfWidth: 0.36,
    speed: 7.8,
    softness: 0,
    wheels: { style: "dish", radius: 0.21, width: 0.11, front: { at: 0.62, track: 0 }, rear: { at: -0.6, track: 0 } },
    paints: [0x9fc7b4],
    pedals: null,
  },
} as const satisfies Readonly<Record<string, TwoWheelerKind>>;

export const HIRED = {
  robot_cab: {
    length: 3.98,
    halfWidth: 1,
    softness: 1.6,
    count: 8,
    wheels: { style: "dish", radius: 0.36, width: 0.18, front: { at: 1.22, track: 0.8 }, rear: { at: -1.22, track: 0.84 } },
  },
  robot_bus: {
    length: 7.4,
    halfWidth: 1.22,
    softness: 1,
    count: 3,
    wheels: { style: "dish", radius: 0.46, width: 0.22, front: { at: 2.2, track: 0.98 }, rear: { at: -2.2, track: 1.04 } },
  },
} as const satisfies Readonly<Record<string, Chassis & { readonly count: number }>>;
export const LEAN_PER_ACCELERATION = 0.006;
export const HIRED_PAINT = 0xf6bd45;

export type HiredName = keyof typeof HIRED;
export type TwoWheelerName = keyof typeof TWO_WHEELERS;
export type CarName = keyof typeof FLEET;
export const CARS = Object.keys(FLEET) as CarName[];
export const kindOf = (name: CarName | TwoWheelerName): VehicleKind => (name in FLEET ? FLEET[name as CarName] : TWO_WHEELERS[name as TwoWheelerName]);
export const TRAM = "tram";
export const TRAM_SPEED = 6.6;
export const TRAM_CRUISE = 13;
export const TRAM_COUPLING = 0.16;
export const TRAM_SECTION = {
  length: 6.1,
  doors: [1.19, -1.54],
  halfWidth: 1.1,
  wheels: { style: "steel", radius: 0.31, width: 0.1, front: { at: -0.05, track: 0.78 }, rear: { at: -1.75, track: 0.78 } },
} as const satisfies { readonly length: number; readonly doors: readonly [number, number]; readonly halfWidth: number; readonly wheels: Undercarriage };
export const TRAM_DOOR = "tram#door";
export const TRAM_CREWS = ["tram#front", "tram#rear"] as const;
export const TRAM_COACHES = [
  { crew: "tram#front", ahead: TRAM_SECTION.length / 2 + TRAM_COUPLING, isTurned: false },
  { crew: "tram#rear", ahead: -TRAM_SECTION.length / 2 - TRAM_COUPLING, isTurned: true },
] as const satisfies readonly { readonly crew: (typeof TRAM_CREWS)[number]; readonly ahead: number; readonly isTurned: boolean }[];
export const TRAM_DOOR_LEAF = 0.205;
export const WHEEL_RADIUS = 0.3;
export const WHEEL_WIDTH = 0.16;
export const WHEEL = "wheel#";
export const THIGH = "leg#thigh";
export const SHIN = "leg#shin";
export const LEG = { thigh: 0.45, shin: 0.45, hipSide: 0.09, ankleUp: 0.1 } as const;
export const GROUND = "vehicle#ground";
export const GROUND_SIZE = { length: 4, halfWidth: 0.8, spread: 0.3 } as const;
export const FAR = "#distant";
export const DRIVER = "#driver";
export const PORTER = "porter";
const PORTER_SIZE: VehicleSize = { length: 0.34, halfWidth: 0.16 };
const RIDER_WIDTH = 0.6;
const SIZES: ReadonlyMap<string, VehicleSize> = new Map<string, VehicleSize>([
  ...Object.entries(FLEET),
  ...Object.entries(HIRED),
  ...Object.entries(TWO_WHEELERS).map(([name, { length, halfWidth }]) => [name, { length, halfWidth: halfWidth * RIDER_WIDTH }] as const),
  [TRAM, TRAM_SECTION],
  [PORTER, PORTER_SIZE],
]);
export const sizeOf = (asset: string): VehicleSize => SIZES.get(asset)!;
export const CRATE = "crate";
export const SIGNAL_LAMPS = { stop: "traffic_light#stop", clear: "traffic_light#clear", go: "traffic_light#go" } as const;
export const GLAZING = "#glass";
