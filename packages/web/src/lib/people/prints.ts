import type { Look } from "@t3-office/protocol";
import { type Vec, along, blend } from "../world/sculptor.ts";
import { SIDES, steps, torsoBind, turns } from "./anatomy.ts";
import { type Ring, collapse } from "./form.ts";
import { type Tailor, placeOn } from "./tailor.ts";

type Spot = readonly [across: number, up: number];
type Motif = Exclude<Look["print"], "none">;

const SIZE = 0.086;
const HEIGHT = 1.095;
const LIFT = 0.0022;

function oval(x: number, y: number, wide: number, tall = wide): Spot[] {
  return turns(14).map((turn) => [x + Math.sin(turn) * wide, y + Math.cos(turn) * tall]);
}

class Printer {
  readonly ink: number;
  readonly deep: number;
  readonly pale: number;

  constructor(readonly tailor: Tailor) {
    const { topAccent, topColor } = tailor.body.look;
    this.ink = topAccent;
    this.deep = blend(topAccent, topColor, 0.42);
    this.pale = blend(topAccent, 0xffffff, 0.6);
  }

  patch(outline: readonly Spot[], color = this.ink, layer = 1): void {
    const { form, body, cut } = this.tailor;
    const [x, y] = [0, 1].map((axis) => outline.reduce((sum, spot) => sum + spot[axis]!, 0) / outline.length) as [number, number];
    const ring = (scale: number, lift: number): Ring =>
      outline.map(([across, up]): Vec => {
        const { point, out } = placeOn(body, cut.ease, (x + (across - x) * scale) * SIZE, HEIGHT + (y + (up - y) * scale) * SIZE, false);
        return along(point, out, lift);
      });
    const lift = LIFT * layer;
    const inner = ring(0.5, lift);
    form.sheet({ color, bind: torsoBind, rings: [ring(1, -0.001), ring(1, lift), inner, collapse(inner)] });
  }

  line(path: readonly Spot[], width: number, color = this.ink, layer = 1): void {
    this.tailor.strip(path.map(([x, y]) => [x * SIZE, HEIGHT + y * SIZE] as const), width * SIZE, LIFT * layer, { color, bind: torsoBind });
  }
}

const MOTIFS: Readonly<Record<Motif, (printer: Printer) => void>> = {
  sunshine(printer) {
    printer.patch(oval(0, 0, 0.44));
    for (const turn of turns(9)) printer.line([[Math.sin(turn) * 0.62, Math.cos(turn) * 0.62], [Math.sin(turn) * 0.98, Math.cos(turn) * 0.98]], 0.075);
  },
  waves(printer) {
    [0.5, 0, -0.5].forEach((up, row) => {
      printer.line(steps(-1, 1, 16).map((x): Spot => [x, up + 0.17 * Math.sin(x * 7 + row * 0.9)]), 0.1, [printer.pale, printer.ink, printer.deep][row]!);
    });
  },
  peaks(printer) {
    printer.patch(oval(0.5, 0.62, 0.22), printer.pale);
    printer.patch([[0.02, -0.6], [0.56, 0.2], [1.08, -0.6]], printer.deep);
    printer.patch([[-1.08, -0.6], [-0.28, 0.72], [0.52, -0.6]], printer.ink, 1.7);
    printer.patch([[-0.52, 0.32], [-0.28, 0.72], [-0.04, 0.32], [-0.18, 0.2], [-0.28, 0.32], [-0.4, 0.18]], printer.pale, 2.4);
  },
  mushroom(printer) {
    printer.patch([[-0.2, 0.05], [0.2, 0.05], [0.26, -0.72], [0, -0.82], [-0.26, -0.72]], printer.pale);
    printer.patch([...steps(-1, 1, 12).map((t): Spot => [Math.sin((t * Math.PI) / 2) * 0.86, Math.cos((t * Math.PI) / 2) * 0.86 - 0.04]), [0, -0.12]], printer.ink, 1.7);
    for (const [x, y, size] of [[-0.42, 0.24, 0.13], [0.06, 0.5, 0.16], [0.46, 0.18, 0.11]] as const) printer.patch(oval(x, y, size), printer.pale, 2.4);
  },
  cat(printer) {
    const { topColor } = printer.tailor.body.look;
    const face = steps(-1, 1, 14).map((t): Spot => [-Math.sin(t * 2.45) * 0.78, -0.12 - Math.cos(t * 2.45) * 0.62]);
    printer.patch([...face, [-0.66, 0.88], [-0.24, 0.5], [0.24, 0.5], [0.66, 0.88]]);
    for (const side of SIDES) {
      printer.patch(oval(side * 0.3, -0.04, 0.085, 0.13), topColor, 1.8);
      for (const up of [-0.3, -0.42]) printer.line([[side * 0.36, up], [side * 0.98, up * 1.25 + 0.1]], 0.03, printer.deep, 1.8);
    }
    printer.patch([[-0.09, -0.24], [0.09, -0.24], [0, -0.36]], topColor, 1.8);
  },
  bolt(printer) {
    printer.patch([[0.3, 1], [-0.5, -0.12], [-0.08, -0.12], [-0.3, -1], [0.52, 0.2], [0.1, 0.2]]);
  },
  planet(printer) {
    printer.patch(oval(0, 0, 0.6));
    printer.patch(oval(-0.2, 0.24, 0.14), printer.deep, 1.7);
    printer.line(steps(-1.75, 1.75, 16).map((turn): Spot => [Math.sin(turn) * 1.08, -Math.cos(turn) * 0.24 + Math.sin(turn) * 0.32]), 0.075, printer.pale, 2);
  },
};

export function canShowPrint({ top, bottom, outer }: Look): boolean {
  return (top === "tee" || top === "knit") && bottom !== "overalls" && (outer === "none" || outer === "denim");
}

export function printOn(tailor: Tailor): void {
  const { look } = tailor.body;
  const { print } = look;
  if (print !== "none" && canShowPrint(look)) MOTIFS[print](new Printer(tailor));
}
