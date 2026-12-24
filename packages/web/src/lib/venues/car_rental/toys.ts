import type { CarvedMotor } from "../../motoring/carving.ts";
import { carvePickup } from "../../motoring/pickup.ts";
import { carveRiviera } from "../../motoring/riviera.ts";
import { carveScooter } from "../../motoring/scooter.ts";
import { carveSpider } from "../../motoring/spider.ts";
import { carveWoody } from "../../motoring/woody.ts";
import type { Carver } from "../../world/carver.ts";
import type { Recipes } from "../venue.ts";
import { STAND } from "./sizes.ts";

const toyOf = (carve: (isFar: boolean) => CarvedMotor) => (): Carver => carve(true).body.asModel("toy_car", STAND.toy);

export const TOYS = {
  toy_spider: toyOf(carveSpider),
  toy_riviera: toyOf(carveRiviera),
  toy_woody: toyOf(carveWoody),
  toy_pickup: toyOf(carvePickup),
  toy_scooter: toyOf(carveScooter),
} satisfies Recipes;
