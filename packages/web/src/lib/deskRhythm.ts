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
  readonly isIndexDown: boolean;
  readonly isFingersDown: boolean;
}

export interface DeskRhythm {
  readonly hands: Readonly<Record<HandSide, TypingHand>>;
  readonly isOnMouse: boolean;
  readonly isLookingDown: boolean;
  readonly gaze: number;
  readonly drift: number;
  readonly focus: number;
  readonly strokeCount: number;
  readonly lastKey: DeskKey;
  random(): number;
  step(dt: number, mode: RhythmMode, mouseHeld: number): void;
}

const PRESS_SECONDS = 0.062;
const TRAVEL_SECONDS = 0.07;
const DRUM_SECONDS = 0.13;
const ENTER_ROW = 2;
const SPACE_ROW = 4;

interface MovingHand {
  column: number;
  row: number;
  isIndexDown: boolean;
  isFingersDown: boolean;
  pressIn: number;
  releaseIn: number;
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
    isIndexDown: false,
    isFingersDown: false,
    pressIn: Infinity,
    releaseIn: Infinity,
    isIndexNext: false,
    nextKey: "key",
  });
  const hands = { Left: createHand(-1), Right: createHand(1) };

  let isLeftNext = random() < 0.5;
  let strokesLeft = Math.floor(between(3, 14));
  let nextStrokeIn = between(0.1, 1.2);
  let tempo = between(0.11, 0.15);
  let mouseLeft = 0;
  let glanceIn = between(0.4, 2.5);
  let drumLeft = 0;

  const rhythm = {
    hands,
    isOnMouse: false,
    isLookingDown: false,
    gaze: random() < 0.5 ? -1 : 1,
    drift: 0,
    focus: 0,
    strokeCount: 0,
    lastKey: "key" as DeskKey,
    random,
    step(dt: number, mode: RhythmMode, mouseHeld: number): void {
      movePressedKeys(dt);
      if (mode === "typing") {
        glance(dt);
        if (rhythm.isOnMouse) useMouse(dt, mouseHeld);
        else type(dt, mouseHeld);
        return;
      }
      hands.Left.pressIn = Infinity;
      hands.Right.pressIn = Infinity;
      rhythm.isOnMouse = false;
      rhythm.focus = 0;
      if (mode === "waiting") drum(dt);
    },
  };

  const aim = (hand: MovingHand, key: DeskKey, isIndex: boolean, delay: number): void => {
    hand.isIndexNext = isIndex;
    hand.nextKey = key;
    hand.pressIn = delay;
  };

  const movePressedKeys = (dt: number): void => {
    for (const hand of [hands.Left, hands.Right]) {
      hand.pressIn -= dt;
      hand.releaseIn -= dt;
      if (hand.releaseIn <= 0) {
        hand.isIndexDown = false;
        hand.isFingersDown = false;
        hand.releaseIn = Infinity;
      }
      if (hand.pressIn <= 0) {
        hand.isIndexDown = hand.isIndexNext;
        hand.isFingersDown = !hand.isIndexNext;
        hand.pressIn = Infinity;
        hand.releaseIn = PRESS_SECONDS;
        rhythm.lastKey = hand.nextKey;
        rhythm.strokeCount += 1;
      }
    }
  };

  const glance = (dt: number): void => {
    glanceIn -= dt;
    if (glanceIn > 0) return;
    rhythm.isLookingDown = !rhythm.isLookingDown && random() < 0.4;
    if (!rhythm.isLookingDown && random() < 0.35) rhythm.gaze = random() < 0.5 ? -1 : 1;
    glanceIn = rhythm.isLookingDown ? between(0.5, 1.1) : between(1.2, 3.6);
  };

  const pause = (): void => {
    strokesLeft = Math.floor(between(4, 19));
    tempo = between(0.105, 0.15);
    const mood = random();
    if (mood < 0.16) {
      rhythm.isOnMouse = true;
      mouseLeft = between(1.8, 3.6);
      nextStrokeIn = between(0.5, 0.9);
    } else if (mood < 0.34) {
      nextStrokeIn = between(1.3, 2.6);
      rhythm.focus = 1;
      rhythm.isLookingDown = false;
    } else {
      nextStrokeIn = between(0.28, 0.75);
    }
  };

  const type = (dt: number, mouseHeld: number): void => {
    nextStrokeIn -= dt;
    if (nextStrokeIn > 0 || mouseHeld > 0.04) return;
    rhythm.focus = 0;
    strokesLeft -= 1;
    const isLast = strokesLeft <= 0;
    const isEnter = isLast && random() < 0.55;
    const isSpace = !isEnter && (isLast || random() < 0.15);
    if (random() < 0.74) isLeftNext = !isLeftNext;
    const isLeft = isEnter || isLeftNext;
    const hand = isLeft ? hands.Left : hands.Right;
    const sign = isLeft ? -1 : 1;
    if (isEnter) {
      hand.column = sign * (reach.lastColumn - 1);
      hand.row = ENTER_ROW;
    } else if (isSpace) {
      hand.column = sign * reach.innerColumn;
      hand.row = SPACE_ROW;
    } else {
      const farthest = Math.min(reach.lastColumn - 1, reach.homeColumn + 2);
      hand.column = sign * Math.round(between(reach.innerColumn, farthest));
      hand.row = Math.round(between(1, 3));
    }
    rhythm.drift = between(-1, 1);
    aim(hand, isEnter ? "enter" : isSpace ? "space" : "key", isSpace || random() < 0.42, TRAVEL_SECONDS);
    if (isLast) pause();
    else nextStrokeIn = tempo * between(0.75, 1.45);
  };

  const useMouse = (dt: number, mouseHeld: number): void => {
    mouseLeft -= dt;
    if (mouseLeft <= 0) {
      rhythm.isOnMouse = false;
      nextStrokeIn = between(0.1, 0.3);
      return;
    }
    nextStrokeIn -= dt;
    if (nextStrokeIn > 0 || mouseHeld < 0.98) return;
    aim(hands.Left, "mouse", true, 0);
    nextStrokeIn = between(0.35, 1.3);
  };

  const drum = (dt: number): void => {
    nextStrokeIn -= dt;
    if (nextStrokeIn > 0) return;
    if (drumLeft <= 0) {
      drumLeft = 2 + 2 * Math.floor(between(1, 3));
      nextStrokeIn = between(2.4, 5.5);
      return;
    }
    drumLeft -= 1;
    const hand = isLeftNext ? hands.Left : hands.Right;
    hand.isIndexDown = drumLeft % 2 === 0;
    hand.isFingersDown = !hand.isIndexDown;
    hand.releaseIn = PRESS_SECONDS;
    nextStrokeIn = DRUM_SECONDS;
    if (drumLeft === 0) isLeftNext = !isLeftNext;
  };

  return rhythm;
}
