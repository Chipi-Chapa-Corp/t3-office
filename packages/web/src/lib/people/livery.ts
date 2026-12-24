import { type Vec, along, blend, cross, mix, unit } from "../world/sculptor.ts";
import { type Body, EYE_HEIGHT, NECK_BASE, SIDES, type Side, WRIST_DROP, armBind, steps, torsoBind, turns } from "./anatomy.ts";
import { headPoint, onFace, stroke } from "./face.ts";
import { type Bind, type Form, type Sheet, collapse, profile, rigid, smooth, trace } from "./form.ts";
import { GOLD } from "./hats.ts";
import { CUTS, type Paint, placeOn, Tailor } from "./tailor.ts";
import { makeArms, makeShirtFront } from "./tops.ts";

const HEAD = rigid("head");
const TIE = 0x7b2632;
const BELLY = 0.044;
const SLEEVE = { end: WRIST_DROP - 0.02, folds: 1.25, braid: [0.4, 0.412], buttons: [0.36, 0.373, 0.386] } as const;
const CLOSED = { from: 0.84, to: 1.045 } as const;
const OPENING = profile([[0.73, 0.1], [0.79, 0.035], [CLOSED.from, 0], [CLOSED.to, 0], [1.09, 0.07], [1.15, 0.155], [1.22, 0.255], [1.28, 0.375], [1.32, 0.56], [1.34, 0.84]]);
const FRONT = (height: number): number[] => [Math.max(0.003, OPENING(height)[0]!)];
const HEIGHTS = [...steps(CUTS.blazer.hem, 0.99, 9), ...steps(0.99, 1.17, 8).slice(1), 1.2, 1.226, 1.25, 1.272, 1.292, 1.308, 1.322, 1.338];

const metal = (bind: Paint["bind"]): Paint => ({ color: GOLD, fabric: "gloss", bind });

function stud(form: Form, { point, out }: { readonly point: Vec; readonly out: Vec }, size: number, bind: Paint["bind"]): void {
  const dome = [[-0.002, 1], [0.0022, 1], [0.0038, 0.84], [0.0032, 0.66], [0.005, 0.5], [0.0056, 0.2]] as const;
  const up: Vec = [0, 1, 0];
  const across = unit(cross(up, out));
  const over = cross(out, across);
  const rings = dome.map(([lift, share]) => {
    const center = along(point, out, lift * (size / 0.01));
    return turns(14).map((turn) => along(along(center, across, Math.cos(turn) * size * share), over, Math.sin(turn) * size * share));
  });
  form.sheet({ ...metal(bind), rings: [...rings, collapse(rings.at(-1)!)] });
}

function portly(body: Body): Body {
  return {
    ...body,
    torso(height, ease, turn, squareness) {
      const [x, y, z] = body.torso(height, ease, turn, squareness);
      const belly = Math.exp(-(((height - 0.955) / 0.115) ** 2));
      return [x * (1 + 0.09 * belly), y, z + BELLY * belly * Math.max(0, Math.cos(turn)) ** 0.8];
    },
  };
}

class Outfitter {
  readonly #tailor: Tailor;
  readonly #form: Form;
  readonly #body: Body;

  constructor(form: Form, figure: Body) {
    const body = portly(figure);
    this.#form = form;
    this.#body = body;
    this.#tailor = new Tailor(form, body, { color: body.look.topColor, fabric: "cloth", bind: torsoBind }, CUTS.blazer);
  }

  dress(): void {
    this.#shirtAndTie();
    this.#jacket();
    for (const side of SIDES) {
      this.#lapel(side);
      this.#pocket(side, [0.076, 0.156], 0.9, 0.04, 0.004, null);
      this.#pocket(side, [0.069, 0.131], 1.118, 0.026, 0.009, 0.066);
      this.#epaulette(side);
      this.#arm(side);
    }
    for (const height of [0.868, 0.926, 0.984, 1.04]) stud(this.#form, this.#lifted(0.002, height, 0.0026), 0.0098, torsoBind);
    this.#chain();
    this.#namePlate();
  }

  #on(x: number, height: number): { readonly point: Vec; readonly out: Vec } {
    return this.#tailor.spotOn(x, height);
  }

  #shirtAndTie(): void {
    const { look } = this.#body;
    makeShirtFront(this.#tailor);
    const shirt = new Tailor(this.#form, this.#body, { color: look.topAccent, fabric: "cloth", bind: torsoBind }, { ...CUTS.blazer, ease: () => 0.0055 });
    const silk: Paint = { color: TIE, fabric: "cloth", bind: torsoBind };
    const blade = steps(1.322, 1.03, 10).map((height) => shirt.spotOn(0, height));
    this.#form.tube(blade.map(({ point, out }) => along(point, out, 0.0035)), blade.map((_, i) => mix(0.0115, 0.024, (i / 10) ** 0.8)), 10, silk, 0.24, blade.map(({ out }) => out));
    for (const height of [1.262, 1.222, 1.182, 1.142, 1.102]) {
      const reach = mix(0.0225, 0.013, (height - 1.03) / 0.276);
      const stripe = steps(-1, 1, 4).map((t) => {
        const { point, out } = shirt.spotOn(t * reach, height + t * 0.0075);
        return along(point, out, 0.0098 - 0.0045 * t * t);
      });
      this.#form.tube(stripe, stripe.map(() => 0.0014), 4, { ...silk, color: GOLD });
    }
    const knot = shirt.spotOn(0, 1.328);
    const rows = [[0.017, 0.0145, 0.007], [0.008, 0.0165, 0.0105], [-0.004, 0.0138, 0.0105], [-0.013, 0.0108, 0.008]] as const;
    const rings = rows.map(([up, wide, deep]) => turns(12).map((turn): Vec => [Math.sin(turn) * wide, knot.point[1] + up, knot.point[2] + 0.0095 + Math.cos(turn) * deep - up * 0.5]));
    this.#form.sheet({ ...silk, rings: [collapse(rings[0]!), ...rings, collapse(rings.at(-1)!)] });
    shirt.collarBand(0.0615, 1.35, 0.019, 0.006, shirt.trim(0.05), 0.01);
    shirt.foldedCollar(0.0675, 0.62, 0.92);
    for (const side of SIDES) this.#collarPoint(shirt, side);
  }

  #collarPoint(shirt: Tailor, side: Side): void {
    const [neck, edge] = [trace([[0.005, 1.329, 0], [0.03, 1.331, 0], [0.058, 1.338, 0]]), trace([[0.036, 1.262, 0], [0.056, 1.29, 0], [0.074, 1.316, 0]])];
    const row = (share: number, lift: number) =>
      steps(0, 1, 8).map((t) => {
        const [from, to] = [neck(t), edge(t)];
        const { point, out } = shirt.spotOn(side * mix(from[0], to[0], share), mix(from[1], to[1], share));
        return along(point, out, lift);
      });
    const crease = (radius: number, height: number) => steps(0.07, 0.95, 8).map((turn): Vec => [side * Math.sin(turn) * radius, height - 0.01 * Math.cos(turn), Math.cos(turn) * radius * 0.94 - 0.007]);
    const rings = [crease(0.0635, 1.367), crease(0.0685, 1.369), crease(0.072, 1.362), row(0.12, 0.0112), row(0.5, 0.0104), row(0.97, 0.0092), row(1, 0.0076), row(0.96, 0.001)];
    this.#form.sheet({ bind: torsoBind, color: (ring) => shirt.shade(ring < 6 ? 0 : 0.42), rings, isOpen: true });
    const stitches = [...steps(0.16, 0.88, 6).map((share) => row(share, 0.0106)[1]!), ...row(0.88, 0.0102).slice(2)];
    this.#form.tube(stitches, stitches.map(() => 0.0009), 4, shirt.trim(0.3));
  }

  #jacket(): void {
    const tailor = this.#tailor;
    const seam = tailor.trim(0.42);
    tailor.shell(FRONT, HEIGHTS);
    tailor.strip([[0.005, CUTS.blazer.hem + 0.004], [0.005, 1.05]], 0.0165, 0.0022, tailor.trim(0));
    tailor.strip([[0.021, CUTS.blazer.hem + 0.012], [0.021, 1.0], [0.013, 1.052]], 0.0021, 0.0024, seam);
    for (const side of SIDES) {
      tailor.strip([[side * 0.072, 0.905], [side * 0.078, 0.97], [side * 0.088, 1.05]], 0.0014, 0.0014, seam);
      for (const height of [1.02, 1.2]) tailor.strip([[side * 0.07, height - 0.12], [side * 0.066, height]], 0.0014, 0.0014, seam, true);
    }
    tailor.strip([[0, CUTS.blazer.hem + 0.006], [0, 1.3]], 0.0018, 0.0018, seam, true);
    tailor.strip([[-0.085, 0.985], [0.085, 0.985]], 0.0165, 0.006, tailor.trim(0.06), true);
    for (const side of SIDES) stud(this.#form, placeOn(this.#body, (height) => CUTS.blazer.ease(height) + 0.006, side * 0.074, 0.985, true), 0.0088, torsoBind);
    const hem = turns(48).map((turn) => this.#body.torso(CUTS.blazer.hem + 0.016, CUTS.blazer.ease(CUTS.blazer.hem) + 0.0006, turn));
    this.#form.tube([...hem, hem[0]!], Array.from({ length: hem.length + 1 }, () => 0.0011), 4, seam);
  }

  #lapel(side: Side): void {
    const tailor = this.#tailor;
    const cloth = tailor.shade(0.16);
    const widthOf = { lapel: (height: number) => 0.006 + 0.056 * smooth(1.03, 1.205, height), collar: (height: number) => mix(0.04, 0.034, smooth(1.22, 1.33, height)) };
    tailor.facing(side, FRONT, steps(1.046, 1.212, 10), widthOf.lapel, 0.001, cloth);
    tailor.facing(side, FRONT, [...steps(1.217, 1.32, 6), 1.338], widthOf.collar, 0.0022, cloth);
    for (const [heights, wideAt] of [[steps(1.05, 1.212, 8), widthOf.lapel], [steps(1.217, 1.335, 6), widthOf.collar]] as const) {
      const roll = heights.map((height) => {
        const turn = FRONT(height)[0]! + wideAt(height) / Math.max(0.12, this.#body.torso(height, 0, Math.PI / 2)[0]);
        return this.#body.torso(height, CUTS.blazer.ease(height) + 0.0036, side * turn);
      });
      this.#form.tube(roll, roll.map(() => 0.0036), 8, { color: cloth, bind: torsoBind });
    }
    const nape = turns(12, Math.PI * 0.62, Math.PI).map((turn): Vec => [side * Math.sin(turn) * 0.0795, 1.334 + 0.007 * Math.cos(turn), Math.cos(turn) * 0.076 - 0.012]);
    this.#form.tube(nape, nape.map(() => 0.019), 8, { color: cloth, bind: torsoBind }, 0.42, nape.map(([x, , z]) => unit([x, 0.4, z + 0.012])));
  }

  #pocket(side: Side, [inner, outer]: readonly [number, number], top: number, drop: number, point: number, body: number | null): void {
    const tailor = this.#tailor;
    const columns = steps(inner, outer, 8);
    const middle = (inner + outer) / 2;
    const flap = (share: number, lift: number) =>
      columns.map((x) => {
        const aside = Math.abs(x - middle) / ((outer - inner) / 2);
        const spot = this.#on(side * x, top - (drop + point * (1 - aside) - 0.006 * aside ** 6) * share);
        return along(spot.point, spot.out, lift);
      });
    this.#form.sheet({ ...tailor.trim(0.1), rings: [flap(-0.06, 0), flap(0, 0.0052), flap(0.5, 0.0072), flap(1, 0.0058), flap(1.015, 0)], isOpen: true });
    stud(this.#form, this.#lifted(side * middle, top - drop * 0.72, 0.0062), 0.0066, torsoBind);
    if (body === null) return;
    const seam = tailor.trim(0.42);
    tailor.strip([[side * inner, top - 0.02], [side * inner, top - body], [side * (inner + 0.008), top - body - 0.008], [side * (outer - 0.008), top - body - 0.008], [side * outer, top - body], [side * outer, top - 0.02]], 0.0016, 0.002, seam);
    for (const x of [middle - 0.007, middle + 0.007]) tailor.strip([[side * x, top - 0.03], [side * x, top - body - 0.006]], 0.0011, 0.0016, seam);
  }

  #lifted(x: number, height: number, lift: number): { readonly point: Vec; readonly out: Vec } {
    const { point, out } = this.#on(x, height);
    return { point: along(point, out, lift), out };
  }

  #epaulette(side: Side): void {
    const { ease } = CUTS.blazer;
    const crestAt = (reach: number): Vec => {
      let [low, high] = [1.2, 1.338];
      for (let i = 0; i < 16; i += 1) {
        const middle = (low + high) / 2;
        if (this.#body.torso(middle, ease(middle), Math.PI / 2)[0] > reach) low = middle;
        else high = middle;
      }
      return [side * reach, low, -0.004];
    };
    const path = steps(0.104, 0.206, 9);
    const crest = path.map(crestAt);
    const boards = crest.map((center, i) => {
      const [before, after] = [crest[Math.max(0, i - 1)]!, crest[Math.min(crest.length - 1, i + 1)]!];
      const outward = unit([after[0] - before[0], after[1] - before[1], 0]);
      return { center, up: [-side * outward[1], Math.abs(outward[0]), 0] as Vec, half: 0.028 * Math.min(1, 0.36 + i * 0.32) };
    });
    const row = ({ center, up, half }: (typeof boards)[number], depth: number, lift: number): Vec => along([center[0], center[1], center[2] + depth * half], up, lift);
    const across = [[-1, 0], [-1, 0.0075], [-0.84, 0.0095], [0.84, 0.0095], [1, 0.0075], [1, 0]] as const;
    this.#form.sheet({ ...this.#tailor.trim(0.3), rings: boards.map((board) => across.map(([depth, lift]) => row(board, depth, lift))) });
    const gold = metal(torsoBind);
    const rim = [...boards.map((board) => row(board, -0.93, 0.0095)).toReversed(), ...boards.map((board) => row(board, 0.93, 0.0095))];
    this.#form.tube(rim, rim.map(() => 0.0026), 6, gold);
    const outerEdge = steps(-0.95, 0.95, 9).map((depth) => row(boards.at(-1)!, depth, 0.007));
    this.#form.tube(outerEdge, outerEdge.map(() => 0.0048), 8, gold);
    for (const strand of outerEdge) this.#form.tube([strand, [strand[0] + side * 0.006, strand[1] - 0.009, strand[2]], [strand[0] + side * 0.007, strand[1] - 0.021, strand[2]]], [0.0027, 0.0027, 0.0024], 5, gold);
    for (const at of [5, 7]) {
      const bar = [-0.62, 0, 0.62].map((depth) => row(boards[at]!, depth, 0.0102));
      this.#form.tube(bar, bar.map(() => 0.0024), 5, gold);
    }
    stud(this.#form, { point: row(boards[1]!, 0, 0.0092), out: boards[1]!.up }, 0.0066, torsoBind);
  }

  #arm(side: Side): void {
    const tailor = this.#tailor;
    const bind = armBind(side, this.#body);
    tailor.sleeve(side, SLEEVE.end, 0.0016, SLEEVE.folds);
    for (const from of SLEEVE.braid) tailor.cuff(side, from, from + 0.0062, CUTS.blazer.sleeveEase + 0.0026, false, GOLD);
    tailor.cuff(side, WRIST_DROP - 0.03, WRIST_DROP - 0.003, 0.0075, false, this.#body.look.topAccent);
    const turn = side * 2.2;
    for (const drop of SLEEVE.buttons) stud(this.#form, { point: this.#body.arm(side, drop, CUTS.blazer.sleeveEase + 0.0005, turn), out: [Math.sin(turn), 0, Math.cos(turn)] }, 0.0052, bind);
  }

  #chain(): void {
    const hang = trace([[0.004, 1.036, 0], [0.026, 1.008, 0], [0.056, 1.012, 0], [0.084, 1.05, 0], [0.096, 1.088, 0]]);
    const links = steps(0, 1, 26).map((t) => {
      const [x, height] = hang(t);
      const { point, out } = this.#on(x, height);
      return along(point, out, 0.0045);
    });
    this.#form.tube(links, links.map((_, i) => (i % 2 ? 0.0024 : 0.0013)), 5, metal(torsoBind));
  }

  #namePlate(): void {
    const corner = (x: number, height: number, lift: number) => {
      const { point, out } = this.#on(x, height);
      return along(point, out, lift);
    };
    const [left, right, low, high] = [-0.153, -0.105, 1.146, 1.1625];
    const ring = (inset: number, lift: number) => ([[left, low], [right, low], [right, high], [left, high]] as const).map(([x, height]) => corner(x + (x === left ? inset : -inset), height + (height === low ? inset : -inset), lift));
    const rings = [ring(0, 0), ring(0, 0.005), ring(0.0014, 0.0062)];
    this.#form.sheet({ ...metal(torsoBind), rings: [...rings, collapse(rings.at(-1)!)] });
    const ink: Paint = { color: 0x3a2a12, bind: torsoBind };
    for (const [height, from, to] of [[1.157, -0.148, -0.11], [1.151, -0.143, -0.115]] as const) {
      const line = steps(from, to, 3).map((x) => corner(x, height, 0.0064));
      this.#form.tube(line, line.map(() => 0.0011), 4, ink);
    }
  }
}

export function makeLivery(form: Form, body: Body): void {
  new Outfitter(form, body).dress();
  makeArms(form, body, SLEEVE.end - 0.03);
}

const THROAT = [[1.318, 0.0575, 0.0515, 0.0635], [1.35, 0.0572, 0.053, 0.062], [1.364, 0.0585, 0.062, 0.058], [1.376, 0.061, 0.0755, 0.053], [1.388, 0.064, 0.085, 0.046], [1.4, 0.065, 0.088, 0.038], [1.411, 0.061, 0.083, 0.03]] as const;

type Knot = readonly [x: number, height: number, lift: number];

function strand(form: Form, knots: readonly Knot[], width: number, paint: Paint): void {
  const path = trace(knots);
  const points = steps(0, 1, 6).map((t) => {
    const [x, height, lift] = path(t);
    const { point, out } = onFace(x, height);
    return along(point, out, lift);
  });
  form.tube(points, points.map((_, i) => width * (0.62 + 0.38 * Math.sin((i / 6) * Math.PI)) * (1 - 0.8 * (i / 6) ** 3)), 5, paint);
}

const widthAt = (height: number) => headPoint(Math.PI / 2, height, 0).point[0];

function swell(form: Form, [x, height]: readonly [number, number], [wide, tall]: readonly [number, number], lift: number, paintAt: (share: number) => Omit<Sheet, "rings">): void {
  const shares = steps(0, 1, 7);
  const middle = Math.asin(x / widthAt(height));
  const rings = shares.map((share) =>
    turns(22).map((turn) => {
      const reach = 1.02 - share;
      const { point, out } = headPoint(middle + (Math.cos(turn) * wide * reach) / widthAt(height), height + Math.sin(turn) * tall * reach, 0);
      return along(point, out, lift * smooth(0, 1, share) - 0.0004);
    }),
  );
  form.sheet({ ...paintAt(0), color: (ring) => paintAt(shares[Math.min(ring, 7)]!).color as number, rings: [...rings, collapse(rings.at(-1)!)] });
}

function smilingLid(form: Form, side: Side, lid: Omit<Sheet, "rings">, crease: Paint): void {
  const across = steps(-0.0245, 0.0245, 10);
  const edgeAt = (x: number) => EYE_HEIGHT - 0.0098 - 13 * x * x;
  const row = (drop: number, lift: number) =>
    across.map((x) => {
      const { point, out } = onFace(side * (0.0415 + x), mix(edgeAt(x), EYE_HEIGHT - 0.029, drop));
      return along(point, out, lift);
    });
  form.sheet({ ...lid, rings: [row(0, 0.004), row(0, 0.0066), row(0.35, 0.0062), row(0.75, 0.0026), row(1, -0.0003)], isOpen: true });
  const edge = row(0, 0.0064);
  form.tube(edge, edge.map(() => 0.001), 5, crease);
}

export function makeWhiskers(form: Form, { look }: Body): void {
  const { skin, hairColor } = look;
  const flesh = (share: number, color = 0xc8553d): Omit<Sheet, "rings"> => ({ color: blend(skin, color, share), fabric: "skin", bind: HEAD as Bind });
  const hair = (i: number): Paint => ({ color: blend(hairColor, i % 3 === 0 ? 0xffffff : 0x3a3c44, i % 3 === 0 ? 0.2 : 0.16 * (i % 3)), fabric: "hair", bind: HEAD });
  const at = (x: number, height: number, depth: number): Vec => [x, NECK_BASE + height, depth];
  const throat = THROAT.map(([height, aside, front, back]) => turns(26).map((turn): Vec => [Math.sin(turn) * aside, height, Math.cos(turn) * (Math.cos(turn) > 0 ? front : back) - 0.004]));
  form.sheet({ ...flesh(0.03), bind: torsoBind, rings: throat });
  swell(form, [0, 0.0185], [0.036, 0.0165], 0.0075, (share) => flesh(0.05 * share));
  for (const side of SIDES) {
    swell(form, [side * 0.056, 0.0745], [0.037, 0.029], 0.0095, (share) => flesh(0.3 * share ** 1.5));
    swell(form, [side * 0.057, 0.034], [0.036, 0.024], 0.0085, (share) => flesh(0.07 * share));
    strand(form, [[side * 0.0465, 0.069, 0.0055], [side * 0.0545, 0.0595, 0.0066], [side * 0.0575, 0.0485, 0.0066], [side * 0.0535, 0.038, 0.0058]], 0.0017, flesh(0.3, 0x8a4a3a));
    smilingLid(form, side, flesh(0.03), flesh(0.36, 0x8a4a3a));
    form.ball(at(side * 0.0142, 0.0755, 0.1085), [0.0088, 0.0078, 0.0095], 6, 10, flesh(0.24));
    stroke(form, [[side * 0.024, 0.0885], [side * 0.036, 0.0855], [side * 0.05, 0.0865], [side * 0.06, 0.0915]], 0.0016, 0.0016, flesh(0.24, 0x8a4a3a));
    for (const [rise, reach] of [[0.0035, 0.0125], [-0.003, 0.0135], [-0.0095, 0.0105]] as const) stroke(form, [[side * 0.0675, 0.114 + rise * 0.5], [side * (0.0675 + reach * 0.5), 0.114 + rise], [side * (0.0675 + reach), 0.114 + rise * 1.9]], 0.0011, 0.001, flesh(0.3, 0x8a4a3a));
    steps(0, 1, 9).forEach((t, i) => {
      const root = mix(0.0205, 0.0665, t);
      const height = 0.1585 - 9 * (root - 0.026) ** 2;
      strand(form, [[side * root, height - 0.0035, 0.004], [side * (root + 0.0045), height + 0.0035, 0.0085], [side * (root + 0.0125), height + 0.003 - t * 0.0065, 0.0065]], 0.0031, hair(i + 1));
    });
    stroke(form, [[side * 0.0015, 0.063], [side * 0.012, 0.0625], [side * 0.023, 0.0585], [side * 0.034, 0.053], [side * 0.043, 0.0505]], 0.0082, 0.0075, { ...hair(2), color: blend(hairColor, 0x2a2c33, 0.3) });
    for (const [layer, count] of [[0, 9], [1, 8]] as const) {
      steps(0, 1, count).forEach((t, i) => {
        const lift = 0.0095 + layer * 0.0042 - t * 0.002;
        const [root, tip] = [mix(0.0012, 0.0225, t), mix(0.008, 0.0525, t ** 1.15) - layer * 0.002];
        const [high, low] = [0.0695 - t * 0.0032 + layer * 0.0008, mix(0.0455, 0.0535, t ** 2) + layer * 0.004];
        strand(form, [[side * root, high, lift * 0.6], [side * mix(root, tip, 0.34), mix(high, low, 0.2), lift], [side * mix(root, tip, 0.72), mix(high, low, 0.72), lift], [side * tip, low + t * 0.0028, lift * 0.62]], 0.0037 - layer * 0.0006, hair(i + layer));
      });
    }
    steps(0, 1, 4).forEach((t, i) => {
      const x = side * mix(0.099, 0.1105, t);
      strand(form, [[x, 0.158, 0.004], [x, 0.138, 0.0075], [x, 0.112 + (i % 2) * 0.005, 0.0035]], 0.0052, hair(i));
    });
  }
}
