import { carveGuitars } from "../guitar/luthier.ts";
import { assemble } from "../world/assembly.ts";
import type { Carver } from "../world/carver.ts";
import type { PackedGeometry } from "../world/kitFormat.ts";
import { apple, carveApple } from "./kinds/apple.ts";
import { ball, basketball, carveBall } from "./kinds/ball.ts";
import { bicycle, carveBicycle } from "./kinds/bicycle.ts";
import { book, carveBook } from "./kinds/book.ts";
import { boombox, carveBoombox } from "./kinds/boombox.ts";
import { boule, carveBoule, jack } from "./kinds/boule.ts";
import { bread, carveBread } from "./kinds/bread.ts";
import { bubbleHoop, carveBubbleHoop } from "./kinds/bubbleHoop.ts";
import { bucket, carveBucket } from "./kinds/bucket.ts";
import { bubbles, carveBubbles } from "./kinds/bubbles.ts";
import { carveChalk, chalk } from "./kinds/chalk.ts";
import { carveCoffee, carvePaperCup, coffee, water } from "./kinds/coffee.ts";
import { carveCoin, coin } from "./kinds/coin.ts";
import { carveFlower, flower } from "./kinds/flower.ts";
import { carveFrisbee, frisbee } from "./kinds/frisbee.ts";
import { guitars } from "./kinds/guitars.ts";
import { carveInstantCamera, instantCamera } from "./kinds/instantCamera.ts";
import { carveKite, kite } from "./kinds/kite.ts";
import { carvePage, page } from "./kinds/page.ts";
import { carvePaperPlane, paperPlane } from "./kinds/paperPlane.ts";
import { carvePartyBalloon, partyBalloon } from "./kinds/partyBalloon.ts";
import { carvePhoto, photo } from "./kinds/photo.ts";
import { carvePlushes, plushes } from "./kinds/plush.ts";
import { carvePopcorn, popcorn } from "./kinds/popcorn.ts";
import { carvePopper, popper } from "./kinds/popper.ts";
import { carveRecords, records } from "./kinds/records.ts";
import { carveRollerblades, rollerblades } from "./kinds/rollerblades.ts";
import { carveScooter, scooter } from "./kinds/scooter.ts";
import { carveSkateboard, skateboard } from "./kinds/skateboard.ts";
import { carveSoftIce, softIce } from "./kinds/softIce.ts";
import { carveSprayCan, sprayCans } from "./kinds/sprayCans.ts";
import { carveSparkler, sparkler } from "./kinds/sparkler.ts";
import { carveStrawHat, strawHat } from "./kinds/strawHat.ts";
import { carveTally, tally } from "./kinds/tally.ts";
import { carveTomato, tomato } from "./kinds/tomato.ts";
import { carveTrafficCone, trafficCone } from "./kinds/trafficCone.ts";
import { carveTugRope, tugRope } from "./kinds/tugRope.ts";
import { carveUmbrella, umbrella } from "./kinds/umbrella.ts";
import { carveWaterBalloon, waterBalloon } from "./kinds/waterBalloon.ts";
import { carveWateringCan, wateringCan } from "./kinds/wateringCan.ts";
import { carveNet } from "./nets.ts";
import { GOODS, goodSpec } from "./goods.ts";
import type { ThingSpec } from "./thing.ts";

export const KINDS: Readonly<Record<string, ThingSpec>> = {
  apple,
  ball,
  basketball,
  bicycle,
  book,
  boombox,
  boule,
  bread,
  bubble_hoop: bubbleHoop,
  bubbles,
  bucket,
  chalk,
  coffee,
  coin,
  flower,
  frisbee,
  instant_camera: instantCamera,
  jack,
  kite,
  page,
  paper_plane: paperPlane,
  party_balloon: partyBalloon,
  photo,
  popcorn,
  popper,
  rollerblades,
  scooter,
  skateboard,
  soft_ice: softIce,
  sparkler,
  straw_hat: strawHat,
  tally,
  tomato,
  traffic_cone: trafficCone,
  tug_rope: tugRope,
  umbrella,
  water,
  water_balloon: waterBalloon,
  watering_can: wateringCan,
  ...guitars,
  ...plushes,
  ...records,
  ...sprayCans,
};
export const GROWING: ReadonlySet<ThingSpec> = new Set([flower, tomato]);

export const carveShopThings = (): Readonly<Record<string, () => Carver>> => ({
  ...carveInstantCamera(),
  ...carveKite(),
  ...carvePage(),
  ...carvePaperCup(),
  ...carvePhoto(),
  ...carveSoftIce(),
});

export const carveTownThings = (): Readonly<Record<string, () => Carver>> => ({
  ...carveApple(),
  ...carveBall(),
  ...carveBicycle(),
  ...carveBook(),
  ...carveBoombox(),
  ...carveBoule(),
  ...carveBread(),
  ...carveBubbleHoop(),
  ...carveBubbles(),
  ...carveBucket(),
  ...carveChalk(),
  ...carveCoffee(),
  ...carveCoin(),
  ...carveFlower(),
  ...carveFrisbee(),
  ...carveGuitars(),
  ...carveNet(),
  ...carvePage(),
  ...carvePaperPlane(),
  ...carvePartyBalloon(),
  ...carvePlushes(),
  ...carvePopcorn(),
  ...carvePopper(),
  ...carveRecords(),
  ...carveRollerblades(),
  ...carveScooter(),
  ...carveSkateboard(),
  ...carveSparkler(),
  ...carveSprayCan(),
  ...carveStrawHat(),
  ...carveTally(),
  ...carveTomato(),
  ...carveTrafficCone(),
  ...carveTugRope(),
  ...carveUmbrella(),
  ...carveWaterBalloon(),
  ...carveWateringCan(),
});

export const carveThings = (): Readonly<Record<string, () => Carver>> => ({ ...carveTownThings(), ...carveShopThings() });

export function assembleThings(carved: readonly (readonly [string, PackedGeometry])[]): [string, PackedGeometry][] {
  const parts = new Map(carved);
  const recipes = carveThings();
  const whole = Object.values(KINDS).filter(({ model }) => !(model in recipes));
  return [
    ...parts,
    ...whole.map(({ model, pieces, rests }): [string, PackedGeometry] => {
      const shown = pieces(rests.put.motion).filter(({ matrix }) => matrix !== null);
      return [model, assemble(shown.map(({ asset, matrix }) => ({ geometry: parts.get(asset)!, matrix })))];
    }),
  ];
}

export const kindOf = (id: string): string => id.slice(0, id.indexOf(":"));

export function specOf(id: string): ThingSpec | null {
  return kindOf(id) === GOODS ? goodSpec(id) : (KINDS[kindOf(id)] ?? null);
}

export function paintOf(id: string, { paints }: ThingSpec): number {
  let hash = 7;
  for (const letter of id) hash = (hash * 31 + letter.charCodeAt(0)) >>> 0;
  return paints[hash % paints.length]!;
}
