import { FULL_RACK, LANE, ROLL_STEPS_PER_SECOND } from "@t3-office/protocol/bowling";
import * as THREE from "three";
import type { Vec } from "../../world/sculptor.ts";
import type { Furnishing, Guest, LiveRoom, Moment, Piece, Venue } from "../venue.ts";
import { ballInHands, bendBowler, SWING_ENDS } from "./bowler.ts";
import { BALL_TONES, furnishHall, RACK_OUT, RIB_PIECES, SCREENS } from "./furnish.ts";
import { APPROACH, FOUL_LINE, HALL, LANES, PAIRS } from "./hall.ts";
import { LaneGame } from "./laneGame.ts";
import { createLaneScene, poseLane } from "./machine.ts";
import { polishLanes } from "./polish.ts";
import { RETURN } from "./loungeModels.ts";
import { BOARD } from "./roomModels.ts";
import { type LanePage, ScoreScreen } from "./scoreScreen.ts";
import { fanfare, rumble, soundOf } from "./sounds.ts";
import { shotOf, SWING } from "./swing.ts";

const SEATS = [0, 1] as const;
const HAND = /^([01])([0-2])([hs])$/;
const VERBS = ["Take the light ball", "Take the middle ball", "Take the heavy ball"] as const;
const WALKS_AWAY = 5.5;
const AT_THE_RACK = 0.85;
const LEAVES_HAND = 0.3;
const COMES_BACK = { after: 1.6, rolls: 1.3 } as const;
const HEARD_WITHIN = 0.2;
const CARRIES_TO = FOUL_LINE - 4;
const LIGHTS_RUN = { ribsPerSecond: 9, seconds: 2.6, apart: 5, lit: 2.4 } as const;
const SMOOTHS = 9;
const FULL = new Set(FULL_RACK.map(({ spot }) => spot));

interface Grip {
  readonly bowler: Guest;
  readonly seat: number;
  readonly ball: number;
  readonly swing: number | null;
}

const slotOf = (ball: number) => RACK_OUT + RETURN.length / 2 - 0.22 - ball * 0.26;
const rackedAt = (pair: number, ball: number, out: number): Piece => ({ asset: "ball", at: [PAIRS[pair]! + (ball % 2 ? 1 : -1) * RETURN.lane * 0.94, RETURN.deck + 0.08, out], turn: ball * 1.3 + pair, tint: BALL_TONES[ball]! });

function moving(): Readonly<Record<string, Piece>> {
  const waiting = (asset: string): Piece => ({ asset, at: [0, 0, FOUL_LINE] });
  return Object.fromEntries([
    ...RIB_PIECES.map((piece, i) => [`rib-${i}`, piece] as const),
    ...LANES.flatMap((_, lane) => [
      ...FULL_RACK.map(({ spot }) => [`pin-${lane}-${spot}`, waiting("pin")] as const),
      [`sweep-${lane}`, waiting("pin_sweep")] as const,
      [`table-${lane}`, waiting("pin_table")] as const,
      [`ball-${lane}`, { ...waiting("ball"), tint: BALL_TONES[0] }] as const,
    ]),
    ...PAIRS.flatMap((_, pair) => BALL_TONES.map((__, ball) => [`rack-${pair}-${ball}`, rackedAt(pair, ball, slotOf(ball))] as const)),
  ]);
}

class LiveLane {
  readonly game = new LaneGame();
  readonly #room: LiveRoom;
  readonly #index: number;
  readonly #across: number;
  readonly #scene = createLaneScene();
  readonly #carried = new THREE.Vector3();
  readonly #rolling = new THREE.Vector3();
  readonly #place = new THREE.Matrix4();
  #heard = { throw: 0, knocks: 0, isCalled: false };
  grip: Grip | null = null;

  constructor(room: LiveRoom, index: number) {
    this.#room = room;
    this.#index = index;
    this.#across = LANES[index]!;
  }

  read({ clock, guests }: Moment): void {
    const { notes } = this.#room;
    const cards = SEATS.map((seat) => notes.read(`lane-${this.#index}-${seat}`));
    this.game.step(cards, clock);
    const hand = notes.read(`hand-${this.#index}`);
    const [, seat, ball, does] = HAND.exec(hand?.work ?? "") ?? [];
    const bowler = guests.find(({ id }) => id === hand?.by);
    const isThrown = hand && cards.some((card) => card && card.at >= hand.at);
    this.grip = null;
    if (!hand || !bowler || !seat || !ball) return;
    const swing = does === "s" ? clock - hand.at / 1000 : null;
    if (!isThrown && Math.abs(bowler.at[2] - FOUL_LINE) < WALKS_AWAY) this.grip = { bowler, seat: Number(seat), ball: Number(ball), swing };
    else if (isThrown && swing !== null && swing < SWING_ENDS) this.#room.bend(bowler, (skeleton) => bendBowler(skeleton, swing));
  }

  hold(seat: number, ball: number, isSwinging: boolean): void {
    this.#room.notes.write(`hand-${this.#index}`, `${seat}${ball}${isSwinging ? "s" : "h"}`);
  }

  putBack(): void {
    this.#room.notes.write(`hand-${this.#index}`, "");
  }

  letGo({ bowler, seat, ball, swing }: Grip, pace: number, drift: number): void {
    const shot = shotOf({ aside: bowler.at[0] - this.#across, heading: -bowler.facing, pace, ball }, swing!, drift);
    this.#room.notes.write(`lane-${this.#index}-${seat}`, this.game.noteOf(seat, bowler.id, shot));
  }

  show(): void {
    const { game, grip } = this;
    poseLane(this.#scene, this.#across, game.roll, game.sinceRest, game.rack);
    this.#scene.pins.forEach((pin, spot) => this.#room.pose(`pin-${this.#index}-${spot}`, pin));
    this.#room.pose(`sweep-${this.#index}`, this.#scene.sweep);
    this.#room.pose(`table-${this.#index}`, this.#scene.table);
    const ball = `ball-${this.#index}`;
    this.#room.signal(ball, BALL_TONES[grip?.ball ?? game.ball ?? 0]!, 0);
    if (grip) {
      this.#room.bend(grip.bowler, (skeleton) => {
        bendBowler(skeleton, grip.swing);
        this.#carried.set(...this.#room.inRoom(ballInHands(skeleton, grip.swing, this.#carried)));
        this.#room.pose(ball, this.#place.makeRotationY(grip.bowler.facing).setPosition(this.#carried));
      });
      return;
    }
    const inHand = 1 - THREE.MathUtils.smoothstep(game.sinceThrow, 0, LEAVES_HAND);
    this.#place.copy(this.#scene.ball);
    if (inHand > 0) this.#place.setPosition(this.#rolling.setFromMatrixPosition(this.#scene.ball).lerp(this.#carried, inHand));
    this.#room.pose(ball, this.#place);
  }

  ring(): void {
    const { game } = this;
    const { roll, sinceThrow, call } = game;
    if (!roll) return;
    const at = (x: number, z: number): Vec => [this.#across - x, 0.4, Math.max(CARRIES_TO, FOUL_LINE - z)];
    if (sinceThrow < this.#heard.throw) {
      this.#heard = { throw: sinceThrow, knocks: 0, isCalled: false };
      const speed = roll.ball.vz;
      if (sinceThrow < HEARD_WITHIN) this.#room.play(rumble(LANE.headPin / speed, speed), at(0, 2));
    }
    this.#heard.throw = sinceThrow;
    for (const knock of roll.knocks.slice(this.#heard.knocks)) {
      if (sinceThrow - knock.step / ROLL_STEPS_PER_SECOND > HEARD_WITHIN) continue;
      const { ring, loudness } = soundOf(knock);
      this.#room.play((ctx, volume) => ring(ctx, volume * loudness), at(knock.x, knock.z));
    }
    this.#heard.knocks = roll.knocks.length;
    if (call && !this.#heard.isCalled && game.sinceOver < HEARD_WITHIN) this.#room.play(fanfare, at(0, 3));
    this.#heard.isCalled = call !== null;
  }

  pageOf(names: ReadonlyMap<string, string>, present: ReadonlySet<string>): LanePage {
    const { game } = this;
    return {
      bowlers: game.seats.length === 0 ? SEATS.map(() => null) : game.seats.map((seat) => seat && { name: names.get(seat.by) ?? "GUEST", rolls: seat.rolls }),
      due: game.dueSeat(present),
      standing: game.roll && !(game.isReady && game.rack === "fresh") ? new Set(game.roll.standing.map(({ spot }) => spot)) : FULL,
      call: game.call,
    };
  }
}

function runAlley(room: LiveRoom): { step(moment: Moment): void } {
  const lanes = LANES.map((_, i) => new LiveLane(room, i));
  const screens = SCREENS.map((at) => new ScoreScreen(BOARD.width, BOARD.height, at));
  const names = new Map<string, string>();
  const [pace, before, moved] = [new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2()];
  for (const fixture of [polishLanes(), ...screens]) room.hang(fixture);

  function offerTo(you: Guest, present: ReadonlySet<string>): void {
    const own = lanes.find(({ grip }) => grip?.bowler.id === you.id);
    if (own) {
      const grip = own.grip!;
      const letGo = () => own.letGo(grip, Math.max(0, -pace.y), pace.x);
      if (grip.swing !== null && (grip.swing > SWING.until || you.at[2] < FOUL_LINE)) letGo();
      else if (grip.swing !== null) room.offer({ at: you.at, verb: "Let go", press: letGo });
      else if (Math.abs(you.at[2] - RACK_OUT) < RETURN.length / 2 && Math.min(...PAIRS.map((across) => Math.abs(you.at[0] - across))) < AT_THE_RACK) room.offer({ at: you.at, verb: "Put the ball back", press: () => own.putBack() });
      else if (you.at[2] > FOUL_LINE && you.at[2] < FOUL_LINE + APPROACH) room.offer({ at: you.at, verb: "Swing", press: () => own.hold(grip.seat, grip.ball, true) });
      return;
    }
    lanes.forEach((lane, i) => {
      const seat = lane.grip ? null : lane.game.seatFor(you.id, present);
      if (seat === null) return;
      const pair = Math.floor(i / 2);
      BALL_TONES.forEach((_, ball) => {
        if (!isAway(pair, ball)) room.offer({ at: [PAIRS[pair]! + (i % 2 ? 0.55 : -0.55), RETURN.deck + 0.3, slotOf(ball)], verb: VERBS[ball]!, press: () => lane.hold(seat, ball, false) });
      });
    });
  }

  function backFor(pair: number, ball: number): number {
    return Math.min(...lanes.slice(pair * 2, pair * 2 + 2).map(({ grip, game }) => (grip?.ball === ball ? -1 : game.ball === ball ? game.sinceOver - COMES_BACK.after : Infinity)));
  }

  function isAway(pair: number, ball: number): boolean {
    return backFor(pair, ball) < COMES_BACK.rolls;
  }

  return {
    step(moment) {
      const { clock, dt, guests } = moment;
      const present = new Set(guests.map(({ id }) => id));
      for (const { id, name } of guests) names.set(id, name.toUpperCase());
      const you = guests.find(({ isYou }) => isYou);
      if (you) {
        const [across, , out] = you.at;
        pace.multiplyScalar(1 - dt * SMOOTHS).add(moved.set(across, out).sub(before).multiplyScalar(SMOOTHS));
        before.set(across, out);
      }
      for (const lane of lanes) lane.read(moment);
      if (you) offerTo(you, present);
      for (const lane of lanes) {
        lane.show();
        lane.ring();
      }
      PAIRS.forEach((_, pair) => {
        BALL_TONES.forEach((__, ball) => {
          const back = backFor(pair, ball);
          const name = `rack-${pair}-${ball}`;
          room.show(name, back >= 0);
          if (back >= 0) room.move(name, rackedAt(pair, ball, THREE.MathUtils.lerp(RACK_OUT - RETURN.length / 2 + 0.3, slotOf(ball), THREE.MathUtils.smoothstep(back, 0, COMES_BACK.rolls))));
        });
        screens[pair]!.show(lanes.slice(pair * 2, pair * 2 + 2).map((lane) => lane.pageOf(names, present)), clock);
      });
      const since = Math.min(...lanes.map(({ game }) => (game.call === "STRIKE!" ? game.sinceOver : Infinity)));
      RIB_PIECES.forEach((_, i) => {
        const behind = since * LIGHTS_RUN.ribsPerSecond - (RIB_PIECES.length - 1 - i);
        const isLit = since < LIGHTS_RUN.seconds && behind > 0 && behind % LIGHTS_RUN.apart < LIGHTS_RUN.lit;
        room.signal(`rib-${i}`, 0xffffff, isLit ? 3 : 1);
      });
    },
  };
}

export const ALLEY: Venue = {
  furnish(): Furnishing {
    return {
      pieces: furnishHall(),
      moving: moving(),
      panes: [],
      seats: {},
      keys: {},
      keeper: { at: [HALL.halfWidth - 0.75, HALL.drop, HALL.front - 1.75], turn: -Math.PI / 2 },
      lights: [
        { at: [0.6, 2.6, FOUL_LINE + APPROACH + 0.8], reach: 9, color: 0xffc890, strength: 3.4 },
        { at: [0.7, 2.2, FOUL_LINE - LANE.headPin + 2.6], reach: 9, color: 0xffb98a, strength: 3.4 },
      ],
    };
  },
  run: runAlley,
};
