import { CAT } from "../../cat/beast.ts";
import type { Moment } from "../../cat/journey.ts";
import { Leading, type Route } from "../../cat/leading.ts";
import type { Vec } from "../../world/sculptor.ts";
import type { Way } from "./descent.ts";
import { ROOM, STOREY } from "./sizes.ts";

const TOWARDS = { down: -1, up: 1 } as const satisfies Record<Way, number>;
const [BESIDE_THE_DOOR, ROUND_THE_TABLE] = [{ across: 1.05, short: 0.7 }, { across: 1.3, short: 3.2 }] as const;
const ON_THE_STAIRS = ROOM.halfDepth + 0.6;

export const shiftOf = (way: Way): Vec => [0, -TOWARDS[way] * STOREY.down, -TOWARDS[way] * STOREY.out];
const moved = ([x, y, z]: Vec, [across, up, out]: Vec): Vec => [x + across, y + up, z + out];
const inTheNextRoom = (at: Vec, way: Way): Vec => moved(at, shiftOf(way === "down" ? "up" : "down"));

function waitsBy(way: Way): Vec {
  return [BESIDE_THE_DOOR.across, 0, TOWARDS[way] * (ROOM.halfDepth - BESIDE_THE_DOOR.short)];
}

function routeOf(way: Way, isOpen: boolean): Route {
  const door = TOWARDS[way] * ROOM.halfDepth;
  const waits = waitsBy(way);
  const room: Vec[] = [[0, 0, -door], [ROUND_THE_TABLE.across, 0, door - TOWARDS[way] * ROUND_THE_TABLE.short], waits];
  const doorway: Vec = [0, 0, door];
  const onwards = isOpen ? [doorway, ...room.map((at) => inTheNextRoom(at, way))] : [];
  return { points: [moved(doorway, shiftOf(way)), ...room, ...onwards], waitsAt: room.length, turn: Math.atan2(-waits[0], door - waits[2]) };
}

export class OneDoorAhead {
  #way: Way = "down";
  #isOpen = false;
  #wasOnTheStairs = true;
  #leading = new Leading(CAT, routeOf("down", false));
  #at: Vec = waitsBy("down");

  step(guests: readonly Vec[], you: Vec, isOpen: Readonly<Record<Way, boolean>>, dt: number): Moment {
    const way = you[2] < 0 ? "down" : "up";
    const isOnTheStairs = Math.abs(you[2]) > ON_THE_STAIRS;
    const isTurning = isOnTheStairs && !this.#wasOnTheStairs && way !== this.#way && isOpen[way];
    this.#wasOnTheStairs = isOnTheStairs;
    if (isTurning) this.#setOff(way, true, inTheNextRoom(waitsBy(way), way));
    else if (isOpen[this.#way] !== this.#isOpen) this.#setOff(this.#way, isOpen[this.#way], this.#at);
    const cat = this.#leading.step(guests, dt);
    this.#at = [cat.x, cat.y, cat.z];
    return cat;
  }

  shift(by: Vec): void {
    this.#setOff(this.#way, this.#isOpen, moved(this.#at, by));
  }

  #setOff(way: Way, isOpen: boolean, from: Vec): void {
    [this.#way, this.#isOpen] = [way, isOpen];
    this.#leading = new Leading(CAT, routeOf(way, isOpen), from);
  }
}
