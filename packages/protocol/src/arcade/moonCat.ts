import type { Game } from "./game.ts";

export const JUMP = 1;
export const CAT_EVENTS = { jumped: 1, landed: 2, star: 4, bounced: 8, startled: 16, crashed: 32 } as const;
export const SIGHT = 160;
export const CAT_AT = 38;

const PACE = { least: 1.3, most: 2.7, gain: 0.00022 } as const;
const LEAP = 2.9;
const PULL = { held: 0.1, free: 0.24 } as const;
const APEX = LEAP / PULL.held;
const GRACE = 6;
const HALF_CAT = 5;
const STEP_UP = 5;
const ROOF = { lowest: 14, highest: 62, rise: 20, drop: 26, first: 260 } as const;
const GAP = { least: 12, spread: 8, harder: 12 } as const;
const LENGTH = { least: 60, spread: 80 } as const;
const HARDEST_AT = 6000;
const CHIMNEY = { width: 8, height: 12, from: 700, room: 105, after: 45, before: 50, chance: 0.55 } as const;
const PIGEON = { chance: 0.45, room: 70, reach: 9, height: 10, bounce: 3.1, reward: 50 } as const;
const STAR = { perGap: 5, reach: 9, above: 5, lost: 14, reward: 10, perRow: 4, spacing: 11 } as const;
const STREAK_STEP = 8;
const BEST_MULTIPLIER = 5;
const PIXELS_PER_POINT = 10;
const TUMBLE = 2.4;
const GONE = -30;
const BEHIND = 70;
const AHEAD = 240;
const LUCK = 48271;
const LARGEST = 2147483647;

export interface Block {
  readonly x: number;
  readonly width: number;
  readonly top: number;
  readonly kind: "roof" | "chimney";
}

export interface Star {
  readonly x: number;
  readonly height: number;
}

export interface Pigeon extends Star {
  readonly leftAt: number | null;
}

function paceAt(x: number): number {
  return Math.min(PACE.most, PACE.least + x * PACE.gain);
}

function leapHeight(ticks: number): number {
  const past = Math.max(0, ticks - APEX);
  const rising = Math.min(ticks, APEX);
  return LEAP * rising - (PULL.held / 2) * rising * rising - (PULL.free / 2) * past * past;
}

export class MoonCat implements Game {
  readonly blocks: Block[] = [{ x: -BEHIND, width: ROOF.first, top: 30, kind: "roof" }];
  stars: Star[] = [];
  pigeons: Pigeon[] = [];
  tick = 0;
  events = 0;
  x = 0;
  height = 30;
  climb = 0;
  streak = 0;
  isGrounded = true;
  isDown = false;
  isOver = false;
  #bonus = 0;
  #wasHeld = false;
  #wish = 0;
  #footing = GRACE;
  #luck: number;

  constructor(seed: number) {
    this.#luck = seed;
    this.#build();
  }

  get score(): number {
    return Math.floor(this.x / PIXELS_PER_POINT) + this.#bonus;
  }

  get multiplier(): number {
    return Math.min(BEST_MULTIPLIER, 1 + Math.floor(this.streak / STREAK_STEP));
  }

  step(buttons: number): void {
    if (this.isOver) return;
    this.tick += 1;
    this.events = 0;
    const isHeld = (buttons & JUMP) !== 0;
    this.#wish = isHeld && !this.#wasHeld ? GRACE : this.#wish - 1;
    this.#wasHeld = isHeld;
    if (this.isDown) return this.#tumble();
    this.#footing = this.isGrounded ? GRACE : this.#footing - 1;
    if (this.#wish > 0 && this.#footing > 0) {
      this.climb = LEAP;
      this.isGrounded = false;
      this.#wish = this.#footing = 0;
      this.events |= CAT_EVENTS.jumped;
    }
    this.climb -= isHeld && this.climb > 0 ? PULL.held : PULL.free;
    const before = this.height;
    this.x += paceAt(this.x);
    this.height += this.climb;
    this.#meetBlocks(before);
    this.#meetPigeons(isHeld);
    this.#collect();
    this.#build();
    if (this.height < GONE) this.isOver = true;
  }

  #tumble(): void {
    this.climb -= PULL.free;
    this.height += this.climb;
    if (this.height < GONE) this.isOver = true;
  }

  #meetBlocks(before: number): void {
    const wasGrounded = this.isGrounded;
    this.isGrounded = false;
    for (const { x, width, top } of this.blocks) {
      if (this.x + HALF_CAT <= x || this.x - HALF_CAT >= x + width || this.height > top) continue;
      if (this.climb <= 0 && before >= top - STEP_UP) {
        this.height = top;
        this.climb = 0;
        this.isGrounded = true;
        if (!wasGrounded) this.events |= CAT_EVENTS.landed;
      } else if (this.height < top) {
        this.isDown = true;
        this.climb = TUMBLE;
        this.events |= CAT_EVENTS.crashed;
        return;
      }
    }
  }

  #meetPigeons(isHeld: boolean): void {
    this.pigeons = this.pigeons.map((pigeon) => {
      const above = this.height - pigeon.height;
      if (pigeon.leftAt !== null || Math.abs(pigeon.x - this.x) > PIGEON.reach || above > PIGEON.height || above < 0) return pigeon;
      if (this.climb < 0 && !this.isGrounded) {
        this.climb = isHeld ? PIGEON.bounce : PIGEON.bounce * 0.75;
        this.#bonus += PIGEON.reward * this.multiplier;
        this.events |= CAT_EVENTS.bounced;
      } else if (this.isGrounded) {
        this.streak = 0;
        this.events |= CAT_EVENTS.startled;
      } else return pigeon;
      return { ...pigeon, leftAt: this.tick };
    });
  }

  #collect(): void {
    const middle = this.height + STAR.above;
    this.stars = this.stars.filter(({ x, height }) => {
      if (Math.abs(x - this.x) < STAR.reach && Math.abs(height - middle) < STAR.reach) {
        this.#bonus += STAR.reward * this.multiplier;
        this.streak += 1;
        this.events |= CAT_EVENTS.star;
        return false;
      }
      if (x > this.x - STAR.lost) return true;
      this.streak = 0;
      return false;
    });
  }

  #build(): void {
    while (this.blocks[0]!.x + this.blocks[0]!.width < this.x - BEHIND) this.blocks.shift();
    this.pigeons = this.pigeons.filter(({ x }) => x > this.x - BEHIND);
    let last = this.blocks.findLast(({ kind }) => kind === "roof")!;
    while (last.x + last.width < this.x + AHEAD) last = this.#addRoof(last);
  }

  #addRoof(previous: Block): Block {
    const edge = previous.x + previous.width;
    const pace = paceAt(edge);
    const hardness = Math.min(1, edge / HARDEST_AT);
    const gap = GAP.least + this.#roll() * (GAP.spread + GAP.harder * hardness);
    const top = Math.min(ROOF.highest, Math.max(ROOF.lowest, previous.top - ROOF.drop + this.#roll() * (ROOF.rise + ROOF.drop)));
    const ticks = LENGTH.least + this.#roll() * LENGTH.spread;
    const roof: Block = { x: edge + gap * pace, width: ticks * pace, top, kind: "roof" };
    this.blocks.push(roof);
    for (let i = 0; i < STAR.perGap; i += 1) {
      const at = 5 + (i / (STAR.perGap - 1)) * (gap + 4);
      this.stars.push({ x: edge + at * pace, height: previous.top + leapHeight(at) + STAR.above });
    }
    this.#dress(roof, ticks, pace);
    return roof;
  }

  #dress({ x, width, top }: Block, ticks: number, pace: number): void {
    const [chance, place] = [this.#roll(), this.#roll()];
    if (x > CHIMNEY.from && ticks > CHIMNEY.room && chance < CHIMNEY.chance) {
      const at = CHIMNEY.before + place * (ticks - CHIMNEY.before - CHIMNEY.after - CHIMNEY.width / pace);
      this.blocks.push({ x: x + at * pace, width: CHIMNEY.width, top: top + CHIMNEY.height, kind: "chimney" });
    } else if (ticks > PIGEON.room && chance > 1 - PIGEON.chance) {
      this.pigeons.push({ x: x + width * (0.55 + place * 0.2), height: top, leftAt: null });
    } else {
      for (let i = 0; i < STAR.perRow; i += 1) this.stars.push({ x: x + width * 0.55 + i * STAR.spacing, height: top + STAR.above });
    }
  }

  #roll(): number {
    this.#luck = (this.#luck * LUCK) % LARGEST;
    return this.#luck / LARGEST;
  }
}
