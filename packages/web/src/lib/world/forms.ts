const TAU = Math.PI * 2;

export interface Form {
  readonly corners: readonly number[];
  readonly ends: readonly number[];
}

interface BoxForm extends Form {
  readonly directions: readonly (readonly [number, number, number])[];
}

interface BallForm extends Form {
  readonly directions: Float64Array;
}

const circles = new Map<number, Float64Array>();
const boxes = new Map<number, BoxForm>();
const balls = new Map<number, BallForm>();

function kept<Value>(shelf: Map<number, Value>, key: number, make: () => Value): Value {
  const known = shelf.get(key);
  if (known) return known;
  const made = make();
  shelf.set(key, made);
  return made;
}

function formOf(faces: readonly (readonly number[])[]): Form {
  let end = 0;
  return { corners: faces.flat(), ends: faces.map((face) => (end += face.length)) };
}

export function sidesFor(radius: number, slack: number, least: number, most: number): number {
  if (radius <= slack) return least;
  return Math.min(most, Math.max(least, Math.ceil(Math.PI / Math.acos(1 - slack / radius))));
}

export function circleOf(sides: number): Float64Array {
  return kept(circles, sides, () => Float64Array.from({ length: sides * 2 }, (_, i) => (i % 2 ? Math.sin : Math.cos)(((i >> 1) / sides) * TAU)));
}

export function boxForm(steps: number): BoxForm {
  return kept(boxes, steps, () => (steps === 0 ? sharpen(shapeBox(1)) : shapeBox(steps)));
}

const SIDES_OF_A_BOX = 6;

function sharpen({ corners, ends, directions }: BoxForm): BoxForm {
  return { corners: corners.slice(0, ends[SIDES_OF_A_BOX - 1]), ends: ends.slice(0, SIDES_OF_A_BOX), directions };
}

function shapeBox(steps: number): BoxForm {
  const shares = Array.from({ length: steps + 1 }, (_, i) => Array.from({ length: i + 1 }, (__, z) => [steps - i, i - z, z] as const)).flat();
  const places = new Map(shares.map((share, i) => [share.join(), i]));
  const directions = shares.map((share) => {
    const [x, y, z] = share.map((part) => Math.sin((part / steps) * (Math.PI / 2))) as [number, number, number];
    const length = Math.hypot(x, y, z);
    return [x / length, y / length, z / length] as const;
  });
  const placed = (corner: number, share: readonly number[]) => corner * shares.length + places.get(share.join())!;
  const spot = (corner: number, axis: number, share: number, other: number): number => placed(corner, [0, 1, 2].map((each) => (each === axis ? share : each === other ? steps - share : 0)));
  const tip = (corner: number, axis: number) => spot(corner, axis, steps, (axis + 1) % 3);
  const sides: number[][] = [];
  const rounding: number[][] = [];
  for (let axis = 0; axis < 3; axis += 1) {
    const [b, c] = [(axis + 1) % 3, (axis + 2) % 3];
    const ring = [0, 1 << b, (1 << b) | (1 << c), 1 << c];
    sides.push(ring.toReversed().map((corner) => tip(corner, axis)), ring.map((corner) => tip(corner | (1 << axis), axis)));
    for (const corner of ring) {
      const isOutward = corner === 0 || corner === ((1 << b) | (1 << c));
      for (let step = steps; step > 0; step -= 1) {
        const far = corner | (1 << axis);
        const edge = [spot(corner, b, step, c), spot(far, b, step, c), spot(far, b, step - 1, c), spot(corner, b, step - 1, c)];
        rounding.push(isOutward ? edge.toReversed() : edge);
      }
    }
  }
  for (let corner = 0; corner < 8; corner += 1) {
    const isOutward = [0, 1, 2].filter((axis) => (corner >> axis) & 1).length % 2 === 1;
    const at = (x: number, y: number) => placed(corner, [x, y, steps - x - y]);
    for (let x = 0; x < steps; x += 1) {
      for (let y = 0; y < steps - x; y += 1) {
        const patches = [[at(x + 1, y), at(x, y + 1), at(x, y)]];
        if (x + y < steps - 1) patches.push([at(x + 1, y), at(x + 1, y + 1), at(x, y + 1)]);
        for (const patch of patches) rounding.push(isOutward ? patch : patch.toReversed());
      }
    }
  }
  return { ...formOf([...sides, ...rounding]), directions };
}

export function ballForm(sides: number): BallForm {
  return kept(balls, sides, () => shapeBall(sides, Math.max(3, Math.round(sides * 0.56))));
}

function shapeBall(sides: number, rows: number): BallForm {
  const directions: number[] = [];
  const rings = Array.from({ length: rows + 1 }, (_, row) => {
    const angle = (row / rows - 0.5) * Math.PI;
    const count = row === 0 || row === rows ? 1 : sides;
    return Array.from({ length: count }, (__, i) => {
      const turn = ((i + (row % 2) / 2) / sides) * TAU;
      return directions.push(Math.cos(turn) * Math.cos(angle), Math.sin(turn) * Math.cos(angle), Math.sin(angle)) / 3 - 1;
    });
  });
  const faces: number[][] = [];
  for (let row = 1; row <= rows; row += 1) {
    const [low, high] = [rings[row - 1]!, rings[row]!];
    for (let i = 0; i < sides; i += 1) {
      const j = (i + 1) % sides;
      if (low.length === 1) faces.push([low[0]!, high[j]!, high[i]!]);
      else if (high.length === 1) faces.push([low[i]!, low[j]!, high[0]!]);
      else if (row % 2) faces.push([low[i]!, low[j]!, high[i]!], [low[j]!, high[j]!, high[i]!]);
      else faces.push([low[i]!, low[j]!, high[j]!], [low[i]!, high[j]!, high[i]!]);
    }
  }
  return { ...formOf(faces), directions: Float64Array.from(directions) };
}
