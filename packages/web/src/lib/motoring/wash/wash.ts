import type { Bench } from "@t3-office/protocol";
import type { BenchStore } from "../../benchStore.ts";
import { type Footing, toLocalSpot, toWorldSpot } from "../../world/plan.ts";
import type { Motor } from "../motor.ts";
import { BRUSH, BUTTON, HALL, PORTAL, portalAt } from "./plan.ts";
import { type Pass, passAt, PROGRAM_SECONDS } from "./program.ts";

const NOTE = "car-wash";
const ASIDE = 0.75;
const ASKEW = 0.22;
const PEEKS_OUT = 0.35;

type Notes = Pick<BenchStore, "get" | "work">;

export interface Washing extends Pass {
  readonly motor: Motor;
  readonly seconds: number;
  readonly out: number;
  readonly heading: 1 | -1;
}

export class Wash {
  readonly at: Footing;
  readonly #notes: Notes;
  #rinsed: Bench | null = null;
  washing: Washing | null = null;

  constructor(at: Footing, notes: Notes) {
    this.at = at;
    this.#notes = notes;
  }

  get button(): { readonly x: number; readonly z: number } {
    return toWorldSpot(this.at, BUTTON.across, BUTTON.out);
  }

  standsReady(motor: Motor): boolean {
    return !this.washing && motor.isStanding && this.#holds(motor);
  }

  start(motor: Motor): void {
    this.#notes.work(NOTE, motor.slug);
  }

  step(motors: readonly Motor[], isDriving: (motor: Motor) => boolean, now: number): void {
    if (this.washing) this.washing.motor.lather = this.washing = null;
    const note = this.#notes.get(NOTE);
    const motor = note && motors.find(({ slug }) => slug === note.work);
    if (!motor) return;
    const seconds = (now - note.at) / 1000;
    const pass = passAt(seconds);
    if (pass.isClean) this.#rinse(motor, note);
    if (seconds >= PROGRAM_SECONDS) return;
    if (!this.#holds(motor)) {
      if (isDriving(motor)) this.#notes.work(NOTE, "");
      return;
    }
    const { out, heading } = this.#stanceOf(motor);
    const reach = pass.work === "brush" ? BRUSH.out : PORTAL.arch;
    const ahead = (portalAt(pass.portal) + reach - out) * heading;
    this.washing = { ...pass, motor, seconds, heading, out };
    motor.lather = pass.isLathered ? { edge: ahead, side: heading > 0 ? -1 : 1 } : null;
  }

  #rinse(motor: Motor, note: Bench): void {
    if (this.#rinsed === note) return;
    this.#rinsed = note;
    const grime = this.#notes.get(motor.grimeNote);
    if (grime && grime.at > note.at) return;
    motor.grime.rinse();
    if (grime) this.#notes.work(motor.grimeNote, "");
  }

  #stanceOf({ pose: { x, z, yaw } }: Motor): { readonly across: number; readonly out: number; readonly heading: 1 | -1; readonly askew: number } {
    const turned = yaw - this.at.rotY;
    return { ...toLocalSpot(this.at, x, z), heading: Math.cos(turned) > 0 ? 1 : -1, askew: Math.abs(Math.sin(turned)) };
  }

  #holds(motor: Motor): boolean {
    const { across, out, askew } = this.#stanceOf(motor);
    const { halfLength } = motor.model.handling;
    return Math.abs(across) < ASIDE && askew < ASKEW && out + halfLength < PEEKS_OUT && out - halfLength > -HALL.deep;
  }
}
