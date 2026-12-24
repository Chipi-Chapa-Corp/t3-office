export const STORE = { w: 24, d: 26, wall: 0.35 } as const;
export const FLOORS = [0, 5, 9.4, 13.8] as const;
export const ROOF = 17.8;
export const PARAPET = 0.9;
export const CORNER = { x: 7, z: -5, reach: 5, facets: 8 } as const;
export const STAGE = { y: 0.55, h: 3.3, deep: 1.5 } as const;
export const DOORS = { x: -2.5, w: 3, h: 3.55 } as const;

export interface Front {
  readonly x: number;
  readonly z: number;
  readonly turn: number;
  readonly w: number;
  readonly bays: number;
  readonly isStreet: boolean;
}

const street = STORE.w / 2 + CORNER.x;
const flank = STORE.d + CORNER.z;

export const FRONT: Front = { x: CORNER.x - street / 2, z: 0, turn: 0, w: street, bays: 5, isStreet: true };
export const FLANK: Front = { x: STORE.w / 2, z: CORNER.z - flank / 2, turn: Math.PI / 2, w: flank, bays: 5, isStreet: true };
export const FRONTS: readonly Front[] = [
  FRONT,
  FLANK,
  { x: -STORE.w / 2, z: -STORE.d / 2, turn: -Math.PI / 2, w: STORE.d, bays: 6, isStreet: false },
  { x: 0, z: -STORE.d, turn: Math.PI, w: STORE.w, bays: 6, isStreet: false },
];

export const bayOf = ({ w, bays }: Front, i: number): number => ((i + 0.5) * w) / bays - w / 2;
export const isEntrance = (front: Front, i: number): boolean => front === FRONT && Math.abs(front.x + bayOf(front, i) - DOORS.x) < 1;

export interface Stage {
  readonly x: number;
  readonly z: number;
  readonly turn: number;
}

export const STAGES: readonly Stage[] = [FRONT, FLANK].flatMap((front) =>
  Array.from({ length: front.bays }, (_, i) => i).flatMap((i) => {
    if (isEntrance(front, i)) return [];
    const [along, out] = [bayOf(front, i), -STORE.wall - STAGE.deep / 2];
    const [cos, sin] = [Math.cos(front.turn), Math.sin(front.turn)];
    return [{ x: front.x + along * cos + out * sin, z: front.z - along * sin + out * cos, turn: front.turn }];
  }),
);
export const CORNER_STAGE: Stage = { x: CORNER.x + 2, z: CORNER.z + 2, turn: Math.PI / 4 };
