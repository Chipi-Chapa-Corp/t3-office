import type { Look } from "@t3-office/protocol";
import { type Vec, blend, mix } from "../world/sculptor.ts";
import { type Body, HAND_COLUMNS, SIDES, WRIST_DROP, armBind, fingerBind, fingersOf, handBind, handOf, steps, torsoBind, turns } from "./anatomy.ts";
import { type Fabric, type Form, type Ring, collapse, profile, rigid, smooth } from "./form.ts";
import { printOn } from "./prints.ts";
import { areSleevesRolled, coatOf, CUTS, fallOfSkirt, makeSkirt, type Paint, placeOn, ROLLED, Tailor } from "./tailor.ts";

const SLEEVELESS_ARM = 0.03;
const HAND_BEGINS = WRIST_DROP - 0.012;

function makeArms(form: Form, body: Body, from: number): void {
  const { skin } = body.look;
  for (const side of SIDES) {
    const [ofArm, ofHand] = [armBind(side, body), handBind(side, body)];
    const [, wrist] = body.arm(side, HAND_BEGINS, 0, 0);
    const paint: Paint = { color: skin, fabric: "skin", bind: (point) => (point[1] < wrist ? ofHand(point) : ofArm(point)) };
    const drops = [...[-0.036, -0.022, 0, 0.03, 0.08, 0.13, 0.18, 0.22, 0.255, 0.29, 0.33, 0.37].filter((drop) => drop > from - 0.045), HAND_BEGINS];
    form.sheet({ ...paint, rings: [...drops.map((drop) => turns(HAND_COLUMNS).map((turn) => body.arm(side, drop, 0, turn))), ...handOf(body, side)] });
    const [thumb, ...fingers] = fingersOf(body, side).toReversed();
    form.tube(thumb!.path, thumb!.radii, 7, { ...paint, bind: fingerBind(side, body, "Thumb") });
    for (const { path, radii } of fingers) form.tube(path, radii, 7, { ...paint, bind: fingerBind(side, body, "Fingers") });
  }
}

function printMark(tailor: Tailor, paint: Paint): void {
  const [low, high] = [0.978, 1.118];
  const curl = [0, 35, 70, 105, 140, 180, 220, 245].map((degrees): [number, number] => {
    const a = (-degrees * Math.PI) / 180;
    return [-0.06 + 0.036 * Math.sin(a), 1.021 + 0.042 * Math.cos(a)];
  });
  const strokes: readonly (readonly (readonly [number, number])[])[] = [
    [[0.108, high], [0.012, high]],
    [[0.06, high], [0.06, low]],
    [[-0.018, high], [-0.092, high], [-0.052, 1.063], ...curl],
  ];
  for (const stroke of strokes) tailor.strip(stroke, 0.0125, 0.0035, paint, true);
}

export function makeHood(tailor: Tailor): void {
  const { form, cloth, body } = tailor;
  const lining = body.look.topAccent;
  const collar = steps(-164, 164, 24).map((degrees): Ring => {
    const turn = (degrees * Math.PI) / 180;
    const behind = (1 + Math.cos(turn)) / 2;
    const center: Vec = [Math.sin(turn) * 0.092, 1.302 + 0.018 * behind - 0.012 * (1 - behind), -Math.cos(turn) * 0.084 - 0.004];
    const out: Vec = [Math.sin(turn), 0, -Math.cos(turn)];
    const [thick, tall] = [0.017 + 0.016 * behind, 0.03 + 0.022 * behind];
    return turns(10).map((a) => {
      const [across, up] = [Math.cos(a) * thick + 0.55 * behind * Math.sin(a) * tall, Math.sin(a) * tall];
      return [center[0] + out[0] * across, center[1] + up, center[2] + out[2] * across];
    });
  });
  form.sheet({ ...cloth, bind: torsoBind, rings: [collapse(collar[0]!), ...collar, collapse(collar.at(-1)!)] });
  const pouch = ([[1.158, 0.03, 0.012, 0.016, 0.128], [1.172, 0.068, 0.022, 0.03, 0.128], [1.205, 0.102, 0.034, 0.041, 0.126], [1.25, 0.12, 0.042, 0.043, 0.118], [1.292, 0.118, 0.046, 0.04, 0.102], [1.328, 0.096, 0.04, 0.032, 0.084], [1.346, 0.06, 0.022, 0.018, 0.074]] as const).map(
    ([height, wide, ahead, back, depth]) =>
      turns(18).map((turn): Vec => {
        const [s, c] = [Math.sin(turn), Math.cos(turn)];
        return [Math.sign(s) * Math.abs(s) ** 0.92 * wide, height, -depth + Math.sign(c) * Math.abs(c) ** 0.92 * (c > 0 ? ahead : back)];
      }),
  );
  form.sheet({ ...cloth, bind: torsoBind, rings: [collapse(pouch[0]!), ...pouch, collapse(pouch.at(-1)!)] });
  const mouth = ([[1.3, 0.082], [1.331, 0.08]] as const).map(([height, r]) => turns(16).map((turn): Vec => [Math.sin(turn) * r, height, Math.cos(turn) * r * 0.93 - 0.006]));
  form.sheet({ color: blend(lining, 0, 0.35), bind: torsoBind, rings: [...mouth, collapse(mouth[1]!)] });
  tailor.collarBand(0.063, 1.342, 0.011, 0.006, { color: 0xf5efe2, bind: torsoBind }, 0.003);
}

function buttonDown(tailor: Tailor): void {
  const { cut, body } = tailor;
  const trim = tailor.trim(0.06);
  tailor.strip([[0, cut.hem + 0.006], [0, 1.31]], 0.0135, 0.0035, trim);
  for (const height of [0.85, 0.93, 1.01, 1.09, 1.17, 1.25]) tailor.button(0, height, 0.0052, blend(body.look.topAccent, 0xffffff, 0.35), 0.0055);
  tailor.collarBand(0.066, 1.338, 0.017, 0.006, trim, 0.01);
  tailor.foldedCollar(0.0705, 0.1, 1);
}

function openFront(tailor: Tailor): void {
  const { form, body, cut } = tailor;
  const gap = profile([[0.73, 0.62], [0.8, 0.3], [0.88, 0.05], [0.96, 0.03], [1.05, 0.16], [1.15, 0.36], [1.25, 0.55], [1.31, 0.74], [1.34, 0.95]]);
  const heights = [...steps(cut.hem, 0.99, 9), ...steps(0.99, 1.17, 6).slice(1), 1.2, 1.226, 1.25, 1.272, 1.292, 1.308, 1.322, 1.338];
  tailor.shell(gap, heights);
  for (const side of SIDES) {
    const edge = heights.filter((height) => height > 0.93).map((height) => {
      const turn = side * gap(height)[0]!;
      const wide = 0.05 * smooth(0.935, 1.13, height) * (1 - 0.35 * smooth(1.24, 1.34, height));
      const reach = Math.max(0.12, body.torso(height, 0, Math.PI / 2)[0]);
      const spread = side * (wide / reach);
      const lift = cut.ease(height) + 0.0055;
      return [body.torso(height, lift - 0.007, turn), body.torso(height, lift + 0.001, turn - side * 0.012), body.torso(height, lift + 0.003, turn + spread * 0.5), body.torso(height, lift, turn + spread), body.torso(height, lift - 0.007, turn + spread * 1.02)];
    });
    form.sheet({ color: tailor.shade(0.09), bind: torsoBind, rings: edge, isOpen: true });
    const pocket: [number, number][] = [[side * 0.088, 0.885], [side * 0.152, 0.885]];
    tailor.strip(pocket, 0.011, 0.005, tailor.trim(0.09));
  }
  const nape = steps(-1, 1, 14).map((t): Ring => {
    const turn = Math.PI + t * 1.95;
    const center: Vec = [Math.sin(turn) * 0.078, 1.337 + 0.006 * Math.cos(turn), Math.cos(turn) * 0.074 - 0.012];
    return turns(8).map((a): Vec => [center[0] + Math.sin(turn) * (Math.cos(a) * 0.007 - Math.sin(a) * 0.007), center[1] + Math.sin(a) * 0.02, center[2] + Math.cos(turn) * (Math.cos(a) * 0.007 - Math.sin(a) * 0.007)]);
  });
  form.sheet({ color: tailor.shade(0.09), bind: torsoBind, rings: [collapse(nape[0]!), ...nape, collapse(nape.at(-1)!)] });
  for (const height of [0.905, 0.955]) tailor.button(-0.016, height, 0.0075, tailor.shade(0.45), 0.005);
}

const MAKERS: Readonly<Record<Look["top"], (tailor: Tailor) => void>> = {
  tee(tailor) {
    tailor.bodice({ slack: 0.004, neck: 0.012 });
    tailor.collarBand(0.0665, 1.332, 0.0125, 0.0062, tailor.trim(0.1), 0.011);
    printOn(tailor);
    for (const side of SIDES) tailor.sleeve(side);
  },
  shirt(tailor) {
    tailor.bodice({ slack: 0.004 });
    buttonDown(tailor);
    for (const side of SIDES) {
      tailor.sleeve(side, WRIST_DROP - 0.045, 0.004);
      tailor.cuff(side, WRIST_DROP - 0.05, WRIST_DROP - 0.004, 0.0115, false, tailor.shade(0.05));
    }
  },
  hoodie(tailor) {
    const { body } = tailor;
    tailor.bodice({ slack: 0.007 });
    tailor.ribs(0.77, 0.842, 0.0175);
    makeHood(tailor);
    const [dark, pale] = [tailor.shade(0.62), 0xf5efe2];
    tailor.strip([[0, 0.842], [0, 1.27]], 0.0055, 0.0042, { color: dark, bind: torsoBind });
    for (const side of SIDES) {
      const [length, eyelet] = [side < 0 ? 0.128 : 0.108, [side * 0.04, 1.292, 0.098] as Vec];
      const fall = ([[0.03, 0.004], [0.07, 0.006], [length, 0.003]] as const).map(([drop, sway]) => {
        const { point } = placeOn(body, tailor.cut.ease, side * (0.04 + sway), 1.292 - drop, false);
        return [point[0], point[1], point[2] + 0.006] as Vec;
      });
      tailor.form.tube([eyelet, ...fall], [0.0042, 0.0042, 0.0042, 0.0042], 6, { color: pale, bind: torsoBind });
      const tip = fall.at(-1)!;
      tailor.form.tube([[tip[0], tip[1] + 0.004, tip[2]], [tip[0], tip[1] - 0.02, tip[2]]], [0.0058, 0.0052], 6, { color: 0xcfd7e2, fabric: "gloss", bind: torsoBind });
      tailor.strip([[side * 0.146, 0.868], [side * 0.112, 0.99]], 0.0072, 0.005, { color: dark, bind: torsoBind });
      tailor.strip([[side * 0.1, 0.99], [side * 0.04, 0.99], [side * 0.034, 0.982], [side * 0.034, 0.85]], 0.0028, 0.002, tailor.trim(0.3));
      tailor.sleeve(side, 0.425, 0.009);
      tailor.cuff(side, 0.418, WRIST_DROP + 0.004, 0.0105, true);
    }
    if (body.look.topPattern !== "plain") return;
    const print: Paint = { color: body.look.topAccent, bind: torsoBind };
    printMark(tailor, print);
    tailor.strip([[0.084, 1.166], [0.1, 1.155], [0.084, 1.144]], 0.0032, 0.0022, print);
    tailor.strip([[0.107, 1.143], [0.127, 1.143]], 0.0032, 0.0022, print);
  },
  knit(tailor) {
    tailor.bodice({ slack: 0.005 });
    tailor.ribs(0.768, 0.832, 0.0175);
    tailor.collarBand(0.0685, 1.34, 0.0155, 0.0095, tailor.trim(0.07), 0.009);
    printOn(tailor);
    for (const side of SIDES) {
      tailor.sleeve(side, 0.425, 0.008);
      tailor.cuff(side, 0.418, WRIST_DROP + 0.004, 0.0105, true);
    }
  },
  blazer(tailor) {
    const { form, body } = tailor;
    const { topAccent } = body.look;
    const under: Paint = { color: topAccent, bind: torsoBind };
    const rows = [...steps(0.775, 1.17, 9), 1.22, 1.262, 1.294, 1.318, 1.334].map((height) =>
      turns(36).map((turn) => body.torso(height - 0.012 * Math.max(0, Math.cos(turn)) ** 3 * smooth(1.27, 1.334, height), height < 0.86 ? 0.0065 : 0.0045, turn)),
    );
    form.sheet({ ...under, rings: rows });
    tailor.collarBand(0.0655, 1.334, 0.0085, 0.0058, { ...under, color: blend(topAccent, 0, 0.1) });
    if (tailor.sewsSleeves) openFront(tailor);
    for (const side of SIDES) {
      tailor.sleeve(side);
      tailor.cuff(side, WRIST_DROP - 0.03, WRIST_DROP - 0.004, 0.0075, false, topAccent);
    }
  },
  dress(tailor) {
    const { form, body } = tailor;
    tailor.bodice({ from: 0.955, neck: 0.03 });
    tailor.collarBand(0.0665, 1.33, 0.006, 0.0055, tailor.trim(0.1), 0.02);
    dressSkirt(tailor);
    const belt = ([[0.95, 0.006], [0.952, 0.0125], [0.978, 0.0125], [0.98, 0.006]] as const).map(([height, ease]) => turns(40).map((turn) => body.torso(height, ease, turn)));
    form.sheet({ color: body.look.topAccent, bind: torsoBind, rings: belt });
    for (const side of SIDES) tailor.sleeve(side);
  },
};

function dressSkirt({ form, body, cloth }: Tailor): void {
  makeSkirt(form, body, cloth, { hem: 0.5, ...fallOfSkirt(body.look, { waist: 0.968, flare: 0.098 }), opens: 0.86, ease: 0.0085, pleats: 11 });
}

function peekFromCoat(tailor: Tailor): void {
  const { top, outer } = tailor.body.look;
  if (top === "dress") dressSkirt(tailor);
  if (top === "hoodie" && outer === "puffer") makeHood(tailor);
  else tailor.collarBand(0.0655, 1.336, 0.012, 0.0058, tailor.trim(0.06));
}

const WEAVES: Readonly<Record<Look["topPattern"], Fabric>> = { plain: "cloth", stripes: "stripes", check: "check", dots: "dots" };

export function makeTop(form: Form, body: Body): void {
  const { top, topColor, topPattern } = body.look;
  const fabric = top === "knit" && topPattern === "plain" ? "knit" : WEAVES[topPattern];
  const coat = coatOf(body.look);
  const isCovered = coat !== null;
  const tailor = new Tailor(form, body, { color: topColor, fabric, accent: 0, bind: torsoBind }, CUTS[top], !isCovered);
  if (coat === "puffer" || coat === "raincoat") peekFromCoat(tailor);
  else MAKERS[top](tailor);
  const sleeve = isCovered ? WRIST_DROP : tailor.cut.sleeve;
  makeArms(form, body, (areSleevesRolled(body.look) ? ROLLED : sleeve) - SLEEVELESS_ARM);
}
