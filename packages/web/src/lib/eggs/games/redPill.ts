import { encodeLook, lookOfIdentity } from "@t3-office/protocol";
import * as THREE from "three";
import { createGait, type Gait, swingArms, turnBetween } from "../../gait3d.ts";
import type { Person } from "../../people/crowd.ts";
import { gaitBodyOf } from "../../people/skeleton.ts";
import type { Placement } from "../../world/plan.ts";
import { above, awayFrom, type Egg, type EggFrame, headingTo, type Hud, isNear, type Lot, type Offer, type Spot, type Stage, type You } from "../egg.ts";
import { BLUE_PILL, GLITCH, PHONE, PICK_UP, RED_PILL, SHOT, WIN } from "../sounds.ts";
import { EGG_SPOTS } from "../spots.ts";

const LASTS = 90;
const RINGS_EVERY = 2.6;
const RINGS_FAR = 60;
const FARTHEST = 95;
const LEAST_WAY = 22;
const AGENTS = 2;
const PACE = 7.6;
const COMES_AT = { from: 11, to: 17 } as const;
const LOST = 24;
const STUCK_FOR = 1.1;
const SHOOTS = { within: 12, beyond: 3, aims: 0.75, every: 3.4 } as const;
const BULLET = { pace: 11, life: 1.8, hits: 0.42 } as const;
const GRABS = 0.85;
const SOULS = 600;
const CODE = [0x38ff7a, 0x129944, 0xd4ffe2] as const;
const { reach: REACH, up: UP } = EGG_SPOTS.matrix_pills;
const SUIT = encodeLook({ ...lookOfIdentity("smith"), skin: 0xf7d3ba, build: "medium", height: "tall", facialHair: "none", glasses: "sun", hair: "sidePart", hairColor: 0x33241c, top: "blazer", topColor: 0x22252c, topPattern: "plain", topAccent: 0xf5efe2, bottom: "chinos", bottomColor: 0x22252c, shoes: "loafers", shoesColor: 0x22252c, outer: "none", scarf: "none", bag: "none", headphones: "none", pin: "none", hat: "none", sleeves: "down", cuffs: "down", print: "none" });

interface Agent {
  readonly person: Person;
  readonly gait: Gait;
  at: Spot;
  turn: number;
  stuckFor: number;
  shootsAt: number;
  aimsFrom: number | null;
}

interface Bullet {
  readonly heading: number;
  readonly firedAt: number;
  at: Spot;
}

interface Run {
  readonly endsAt: number;
  readonly phone: Placement;
  readonly agents: readonly Agent[];
  rangAt: number;
  bullet: Bullet | null;
}

export class RedPill implements Egg {
  readonly #stage: Stage;
  readonly #lot: Lot;
  readonly #tray: Placement;
  #offers: readonly Offer[] = [];
  #run: Run | null = null;
  #clock = 0;

  constructor(stage: Stage, tray: Placement, lot: Lot) {
    [this.#stage, this.#tray, this.#lot] = [stage, tray, lot];
  }

  get offers(): readonly Offer[] {
    return this.#offers;
  }

  get hud(): Hud | null {
    return this.#run && { title: "Somewhere a phone is ringing", lines: [{ text: "Find it by ear and pick it up" }, { text: "Sidestep the bullets. Never let them touch you" }], bars: [{ label: "Before they trace the call", share: (this.#run.endsAt - this.#clock) / LASTS, color: "#30ff72" }] };
  }

  get fx(): { readonly matrix: number } {
    return { matrix: this.#run ? 1 : 0 };
  }

  step(frame: EggFrame): void {
    const { clock, you } = frame;
    this.#clock = clock;
    this.#offers = isNear(you, this.#tray, REACH) ? [{ at: above(this.#tray, UP), reach: REACH, verb: this.#run ? "Take the blue pill" : "Take the red pill", press: () => (this.#run ? this.#blue() : this.#red(you, clock)) }] : [];
    const run = this.#run;
    if (!run) return;
    if (!you || clock > run.endsAt) return this.#end("CALL TRACED", "You wake up in your bed and believe whatever you want to believe");
    if (clock - run.rangAt > RINGS_EVERY) {
      run.rangAt = clock;
      this.#stage.play(PHONE, above(run.phone, 1.4), RINGS_FAR);
    }
    if (isNear(you, run.phone, EGG_SPOTS.payphone.reach)) this.#offers = [{ at: above(run.phone, EGG_SPOTS.payphone.up), reach: EGG_SPOTS.payphone.reach, verb: "Pick up the phone", press: () => this.#escape(you, run) }];
    for (const agent of run.agents) this.#hunt(agent, you, run, frame);
    if (this.#run) this.#flyBullet(run, you, frame.dt);
  }

  fell(): void {
    if (this.#run) this.#end("UNPLUGGED", "The body cannot live without the mind");
  }

  dispose(): void {
    this.#dismiss();
  }

  #red(you: You, clock: number): void {
    const phones = this.#lot.all("payphone").filter((phone) => awayFrom(phone, you) < FARTHEST && awayFrom(phone, you) > LEAST_WAY);
    const phone = phones[Math.floor(Math.random() * phones.length)];
    if (!phone) return this.#stage.say("NO CARRIER", "There is no exit near here");
    const agents = Array.from({ length: AGENTS }, (_, i): Agent => {
      const person = this.#stage.crowd.enter(SUIT, () => undefined);
      return { person, gait: createGait(gaitBodyOf(person.skeleton.root, person.skeleton)), at: { x: this.#tray.x, y: -50, z: this.#tray.z }, turn: 0, stuckFor: Infinity, shootsAt: clock + 6 + i * 1.7, aimsFrom: null };
    });
    this.#run = { endsAt: clock + LASTS, phone, agents, rangAt: clock, bullet: null };
    this.#stage.play(RED_PILL, this.#tray);
    this.#stage.burst(above(this.#tray, 1), 26, CODE);
    this.#stage.say("WELCOME TO THE REAL WORLD", "Operator, I need an exit");
  }

  #blue(): void {
    this.#stage.play(BLUE_PILL, this.#tray);
    this.#end("THE STORY ENDS", "You wake up in your bed");
  }

  #escape(you: You, run: Run): void {
    this.#stage.play(PICK_UP, run.phone);
    this.#stage.play(WIN, you);
    this.#stage.purse.earn(SOULS, you);
    this.#end("YOU ARE THE ONE", `${Math.round(run.endsAt - this.#clock)} s before they would have had you`);
  }

  #end(title: string, subtitle: string): void {
    this.#dismiss();
    this.#stage.say(title, subtitle);
  }

  #dismiss(): void {
    for (const { person } of this.#run?.agents ?? []) person.leave();
    this.#run = null;
    this.#stage.troupe.show("bullet", null);
  }

  #hunt(agent: Agent, you: You, run: Run, { clock, dt }: EggFrame): void {
    const away = awayFrom(agent.at, you);
    if (agent.stuckFor > STUCK_FOR || away > LOST) this.#arrive(agent, you);
    const heading = headingTo(agent.at, you);
    agent.turn += turnBetween(agent.turn, heading) * Math.min(1, dt * 7);
    const isAiming = agent.aimsFrom !== null;
    if (isAiming && clock - agent.aimsFrom! > SHOOTS.aims) {
      [agent.aimsFrom, agent.shootsAt] = [null, clock + SHOOTS.every];
      run.bullet = { heading, firedAt: clock, at: above({ x: agent.at.x + Math.sin(heading) * 0.7, y: agent.at.y, z: agent.at.z + Math.cos(heading) * 0.7 }, 1.35) };
      this.#stage.play(SHOT, agent.at, 30);
    } else if (!isAiming && !run.bullet && clock > agent.shootsAt && away < SHOOTS.within && away > SHOOTS.beyond) agent.aimsFrom = clock;
    if (!isAiming) this.#stride(agent, heading, dt);
    this.#pose(agent, isAiming, clock, dt);
    if (away < GRABS && Math.abs(agent.at.y - you.y) < 1) {
      this.#stage.fling({ x: Math.sin(heading) * 6, y: 3.2, z: Math.cos(heading) * 6 });
      if (this.#run) this.#end("MR. ANDERSON", "Goodbye");
    }
  }

  #arrive(agent: Agent, you: You): void {
    for (let tries = 0; tries < 12; tries += 1) {
      const heading = you.turn + Math.PI + (Math.random() - 0.5) * 2.6;
      const far = COMES_AT.from + Math.random() * (COMES_AT.to - COMES_AT.from);
      const [x, z] = [you.x + Math.sin(heading) * far, you.z + Math.cos(heading) * far];
      if (!this.#lot.isFree(x, z)) continue;
      agent.at = { x, y: this.#lot.groundAt(x, z), z };
      [agent.turn, agent.stuckFor, agent.aimsFrom] = [headingTo(agent.at, you), 0, null];
      agent.gait.release();
      this.#stage.play(GLITCH, agent.at, 24);
      this.#stage.burst(above(agent.at, 1), 18, CODE);
      return;
    }
  }

  #stride(agent: Agent, heading: number, dt: number): void {
    const free = [0, 0.6, -0.6, 1.2, -1.2].map((aside) => ({ x: agent.at.x + Math.sin(heading + aside) * PACE * dt, z: agent.at.z + Math.cos(heading + aside) * PACE * dt })).find(({ x, z }) => this.#lot.isFree(x, z));
    agent.stuckFor = free ? 0 : agent.stuckFor + dt;
    if (free) agent.at = { ...free, y: this.#lot.groundAt(free.x, free.z) };
  }

  #pose({ person, gait, at, turn }: Agent, isAiming: boolean, clock: number, dt: number): void {
    const { root, body, leftArm, rightArm, leftElbow, rightElbow } = person.skeleton;
    root.position.set(at.x, at.y, at.z);
    body.rotation.y = turn;
    root.updateMatrixWorld(true);
    const { leftLead, running } = gait.step(dt, true);
    swingArms({ leftArm, rightArm, leftElbow, rightElbow }, leftLead, running);
    if (isAiming) [rightArm.rotation.x, rightElbow.rotation.x] = [-1.5 + Math.sin(clock * 40) * 0.01, 0];
    root.updateMatrixWorld(true);
  }

  #flyBullet(run: Run, you: You, dt: number): void {
    const { bullet } = run;
    if (!bullet) return this.#stage.troupe.show("bullet", null);
    const { heading } = bullet;
    bullet.at = { x: bullet.at.x + Math.sin(heading) * BULLET.pace * dt, y: bullet.at.y, z: bullet.at.z + Math.cos(heading) * BULLET.pace * dt };
    this.#stage.troupe.show("bullet", new THREE.Matrix4().makeRotationY(heading).setPosition(bullet.at.x, bullet.at.y, bullet.at.z));
    const isOver = this.#clock - bullet.firedAt > BULLET.life || !this.#lot.isFree(bullet.at.x, bullet.at.z);
    if (awayFrom(bullet.at, you) < BULLET.hits && you.y < bullet.at.y && you.y + 1.8 > bullet.at.y) {
      this.#stage.fling({ x: Math.sin(heading) * 5, y: 2.8, z: Math.cos(heading) * 5 });
      if (this.#run) this.#end("DODGE THIS", "You are not that fast yet");
    } else if (isOver) run.bullet = null;
  }
}
