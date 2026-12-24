export type DeskKey = "key" | "space" | "enter" | "mouse";
export type HandSide = "Left" | "Right";
export type RhythmMode = "typing" | "waiting" | "idle";

export interface KeyboardReach {
  readonly homeColumn: number;
  readonly innerColumn: number;
  readonly lastColumn: number;
}

export interface TypingHand {
  readonly column: number;
  readonly row: number;
  readonly lift: number;
  readonly isIndexDown: boolean;
  readonly isFingersDown: boolean;
}

export interface DeskRhythm {
  readonly hands: Readonly<Record<HandSide, TypingHand>>;
  readonly isOnMouse: boolean;
  readonly isLookingDown: boolean;
  readonly isWindingUp: boolean;
  readonly hasSlammed: boolean;
  readonly energy: number;
  readonly gaze: number;
  readonly strokeCount: number;
  readonly lastKey: DeskKey;
  random(): number;
  step(dt: number, mode: RhythmMode, mouseHeld: number): void;
}

interface Pattern {
  readonly strokes: readonly [number, number];
  readonly interval: readonly [number, number];
  readonly lift: number;
  readonly energy: number;
  readonly enterChance: number;
  readonly hands: "alternating" | "both" | "one";
}

const PATTER: Pattern = {
  strokes: [9, 20],
  interval: [0.078, 0.112],
  lift: 0.4,
  energy: 0.6,
  enterChance: 0.35,
  hands: "alternating",
};
const FRENZY: Pattern = {
  strokes: [22, 40],
  interval: [0.062, 0.076],
  lift: 0.72,
  energy: 1,
  enterChance: 0.9,
  hands: "alternating",
};
const MASH: Pattern = {
  strokes: [4, 8],
  interval: [0.17, 0.21],
  lift: 1,
  energy: 0.9,
  enterChance: 0.6,
  hands: "both",
};
const PECK: Pattern = {
  strokes: [3, 6],
  interval: [0.22, 0.38],
  lift: 0.85,
  energy: 0.12,
  enterChance: 0.5,
  hands: "one",
};

const PRESS_SECONDS = 0.045;
const TRAVEL_SECONDS = 0.055;
const DROP_SECONDS = 0.045;
const ENTER_DROP_SECONDS = 0.075;
const DRUM_SECONDS = 0.11;
const ENTER_LIFT = 2.3;
const ENTER_ROW = 2;
const SPACE_ROW = 4;

interface MovingHand {
  column: number;
  row: number;
  lift: number;
  isIndexDown: boolean;
  isFingersDown: boolean;
  pressIn: number;
  releaseIn: number;
  nextLift: number;
  isIndexNext: boolean;
  nextKey: DeskKey;
}

export function createDeskRhythm(seed: number, reach: KeyboardReach): DeskRhythm {
  let noise = (Math.floor(seed * 0x7fffffff) ^ 0x5f3759df) >>> 0 || 1;
  const random = (): number => {
    noise ^= noise << 13;
    noise ^= noise >>> 17;
    noise ^= noise << 5;
    noise >>>= 0;
    return noise / 0x100000000;
  };
  const between = (from: number, to: number): number => from + (to - from) * random();

  const createHand = (sign: number): MovingHand => ({
    column: sign * reach.homeColumn,
    row: 2,
    lift: 0,
    isIndexDown: false,
    isFingersDown: false,
    pressIn: Infinity,
    releaseIn: Infinity,
    nextLift: 0,
    isIndexNext: false,
    nextKey: "key",
  });
  const hands = { Left: createHand(-1), Right: createHand(1) };
  const bothHands = [hands.Left, hands.Right] as const;

  let pattern = PATTER;
  let isLeftNext = random() < 0.5;
  let strokesLeft = Math.floor(between(5, 14));
  let nextStrokeIn = between(0.1, 0.8);
  let mouseLeft = 0;
  let glanceIn = between(0.4, 2);
  let drumLeft = 0;

  const rhythm = {
    hands,
    isOnMouse: false,
    isLookingDown: false,
    isWindingUp: false,
    hasSlammed: false,
    energy: 0,
    gaze: random() < 0.5 ? -1 : 1,
    strokeCount: 0,
    lastKey: "key" as DeskKey,
    random,
    step(dt: number, mode: RhythmMode, mouseHeld: number): void {
      rhythm.hasSlammed = false;
      moveHands(dt);
      if (mode === "typing") {
        glance(dt);
        if (rhythm.isOnMouse) useMouse(dt, mouseHeld);
        else type(dt, mouseHeld);
        return;
      }
      for (const hand of bothHands) {
        hand.pressIn = Infinity;
        hand.lift = 0;
      }
      rhythm.isOnMouse = false;
      rhythm.isWindingUp = false;
      rhythm.energy = 0;
      if (mode === "waiting") drum(dt);
    },
  };

  const aim = (hand: MovingHand, key: DeskKey, isIndex: boolean, lift: number, delay: number): void => {
    hand.nextKey = key;
    hand.isIndexNext = isIndex;
    hand.nextLift = lift;
    hand.pressIn = delay;
  };

  const press = (hand: MovingHand): void => {
    hand.isIndexDown = hand.isIndexNext;
    hand.isFingersDown = !hand.isIndexNext;
    hand.pressIn = Infinity;
    hand.releaseIn = PRESS_SECONDS;
    rhythm.lastKey = hand.nextKey;
    rhythm.strokeCount += 1;
    if (hand.nextKey !== "enter") return;
    rhythm.hasSlammed = true;
    rhythm.isWindingUp = false;
  };

  const moveHands = (dt: number): void => {
    for (const hand of bothHands) {
      hand.pressIn -= dt;
      hand.releaseIn -= dt;
      if (hand.releaseIn <= 0) {
        hand.isIndexDown = false;
        hand.isFingersDown = false;
        hand.releaseIn = Infinity;
        hand.lift = rhythm.energy * pattern.lift;
      }
      const dropSeconds = hand.nextKey === "enter" ? ENTER_DROP_SECONDS : DROP_SECONDS;
      if (hand.pressIn !== Infinity) hand.lift = hand.pressIn > dropSeconds ? hand.nextLift : 0;
      if (hand.pressIn <= 0) press(hand);
    }
  };

  const glance = (dt: number): void => {
    glanceIn -= dt;
    if (glanceIn > 0) return;
    rhythm.isLookingDown = !rhythm.isLookingDown && random() < 0.3;
    if (!rhythm.isLookingDown) rhythm.gaze = -rhythm.gaze;
    glanceIn = rhythm.isLookingDown ? between(0.3, 0.7) : between(0.6, 1.7);
  };

  const startPattern = (): void => {
    const mood = random();
    pattern = mood < 0.42 ? FRENZY : mood < 0.72 ? PATTER : mood < 0.87 ? MASH : PECK;
    strokesLeft = Math.floor(between(...pattern.strokes));
    isLeftNext = random() < 0.5;
    if (pattern !== PECK) return;
    rhythm.isLookingDown = true;
    glanceIn = 1.5;
  };

  const pause = (): void => {
    const mood = random();
    rhythm.energy = 0;
    for (const hand of bothHands) hand.lift = 0;
    if (mood < 0.12) {
      rhythm.isOnMouse = true;
      mouseLeft = between(1.1, 2.2);
      nextStrokeIn = between(0.3, 0.5);
    } else {
      nextStrokeIn = mood < 0.27 ? between(1, 1.7) : rhythm.lastKey === "enter" ? between(0.4, 0.65) : between(0.2, 0.42);
    }
    startPattern();
  };

  const aimAtKey = (hand: MovingHand, sign: number): void => {
    const isSpace = random() < 0.15;
    const farthest = Math.min(reach.lastColumn - 1, reach.homeColumn + 2);
    hand.column = sign * (isSpace ? reach.innerColumn : Math.round(between(reach.innerColumn, farthest)));
    hand.row = isSpace ? SPACE_ROW : Math.round(between(1, 3));
    const isIndex = isSpace || pattern === PECK || random() < 0.42;
    aim(hand, isSpace ? "space" : "key", isIndex, pattern.lift, TRAVEL_SECONDS);
  };

  const windUpForEnter = (): void => {
    const windUp = between(0.3, 0.42);
    hands.Left.column = -(reach.lastColumn - 1);
    hands.Left.row = ENTER_ROW;
    hands.Right.lift = 0;
    aim(hands.Left, "enter", false, ENTER_LIFT, windUp);
    rhythm.isWindingUp = true;
    rhythm.energy = 0.3;
    nextStrokeIn = windUp + PRESS_SECONDS;
    strokesLeft = -1;
  };

  const type = (dt: number, mouseHeld: number): void => {
    nextStrokeIn -= dt;
    if (nextStrokeIn > 0 || mouseHeld > 0.04) return;
    if (strokesLeft < 0) {
      pause();
      return;
    }
    if (strokesLeft === 0) {
      if (random() < pattern.enterChance) windUpForEnter();
      else pause();
      return;
    }
    strokesLeft -= 1;
    rhythm.energy = pattern.energy;
    if (pattern.hands === "both") {
      aimAtKey(hands.Left, -1);
      aimAtKey(hands.Right, 1);
    } else {
      if (pattern.hands === "alternating") isLeftNext = !isLeftNext;
      if (isLeftNext) aimAtKey(hands.Left, -1);
      else aimAtKey(hands.Right, 1);
    }
    nextStrokeIn = strokesLeft > 0 ? between(...pattern.interval) : TRAVEL_SECONDS + PRESS_SECONDS * 2;
  };

  const useMouse = (dt: number, mouseHeld: number): void => {
    mouseLeft -= dt;
    if (mouseLeft <= 0) {
      rhythm.isOnMouse = false;
      nextStrokeIn = between(0.05, 0.15);
      return;
    }
    nextStrokeIn -= dt;
    if (nextStrokeIn > 0 || mouseHeld < 0.98) return;
    aim(hands.Left, "mouse", true, 0, 0);
    nextStrokeIn = random() < 0.6 ? 0.13 : between(0.3, 0.6);
  };

  const drum = (dt: number): void => {
    nextStrokeIn -= dt;
    if (nextStrokeIn > 0) return;
    if (drumLeft <= 0) {
      drumLeft = 4 + 2 * Math.floor(between(0, 4));
      nextStrokeIn = between(0.9, 2.4);
      return;
    }
    drumLeft -= 1;
    const hand = isLeftNext ? hands.Left : hands.Right;
    hand.isIndexDown = drumLeft % 2 === 0;
    hand.isFingersDown = !hand.isIndexDown;
    hand.releaseIn = DRUM_SECONDS * 0.6;
    nextStrokeIn = DRUM_SECONDS;
    if (drumLeft === 0) isLeftNext = !isLeftNext;
  };

  return rhythm;
}
