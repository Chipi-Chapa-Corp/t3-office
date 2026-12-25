import type { QuarterName } from "@t3-office/protocol";
import type { GroundSurvey, QuarterPlan } from "../cityPlan.ts";
import type { FloorPlan } from "../floors.ts";
import { OpenHouses } from "../houses/open/openHouses.ts";
import type { Quad } from "../plan.ts";
import { Shops } from "../shops.ts";
import { Ward } from "../ward.ts";
import type { QuarterBlueprint } from "./quarterBlueprint.ts";

const ORDER_WITHIN = 310;
const FORGET_BEYOND = 340;
const OPEN_WITHIN = 40;
const CLOSE_BEYOND = 54;

export interface StandingQuarter {
  readonly blueprint: QuarterBlueprint;
  readonly ward: Ward;
  readonly survey: GroundSurvey;
  readonly floors: readonly FloorPlan[];
}

export interface QuarterOffice {
  readonly draw: () => Promise<QuarterBlueprint>;
  readonly survey: (plan: QuarterPlan) => GroundSurvey;
}

function* settle(name: QuarterName, blueprint: QuarterBlueprint, survey: QuarterOffice["survey"]): Generator<void, StandingQuarter> {
  const { plan, solids, fittings } = blueprint;
  const shops = new Shops(plan.buildings, fittings, `${name}-`);
  yield;
  const houses = OpenHouses.among(plan.buildings);
  const ward = new Ward({ ...plan, solids, pond: null, indoors: [] }, shops, houses);
  yield;
  const floors = [...houses.planFloors(), ...shops.planFloors()];
  yield;
  return { blueprint, ward, survey: survey(plan), floors };
}

export function gapTo({ x0, x1, z0, z1 }: Quad, x: number, z: number): number {
  return Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
}

export class Quarter {
  #order: object | null = null;
  #works: Generator<void, StandingQuarter> | null = null;
  #standing: StandingQuarter | null = null;
  #isOpen = false;

  constructor(
    readonly name: QuarterName,
    readonly ground: Quad,
    readonly office: QuarterOffice,
  ) {}

  get standing(): StandingQuarter | null {
    return this.#standing;
  }

  get isAwaited(): boolean {
    return this.#order !== null && this.#standing === null;
  }

  get open(): Ward | null {
    return this.#isOpen ? this.#standing!.ward : null;
  }

  approach(x: number, z: number): void {
    const gap = gapTo(this.ground, x, z);
    if (gap > FORGET_BEYOND) this.#order = this.#works = this.#standing = null;
    else if (gap < ORDER_WITHIN && !this.#order) this.#send();
    const step = this.#works?.next();
    if (step?.done) [this.#works, this.#standing] = [null, step.value];
    this.#isOpen = this.#standing !== null && gap < (this.#isOpen ? CLOSE_BEYOND : OPEN_WITHIN);
  }

  #send(): void {
    const order = (this.#order = {});
    void this.office.draw().then((blueprint) => {
      if (this.#order === order) this.#works = settle(this.name, blueprint, this.office.survey);
    });
  }
}
