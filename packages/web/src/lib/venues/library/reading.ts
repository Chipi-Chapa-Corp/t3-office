import type { KeeperPose } from "../../world/keeper.ts";

const WORD = 0.48;
const DRAWS_BREATH = 2.2;
const LETS_IT_REST = 4;

export interface Reading {
  readonly spoken: number;
  readonly isOver: boolean;
}

export function readingAt(words: number, since: number): Reading {
  const spoken = Math.max(0, Math.min(words, Math.floor((since - DRAWS_BREATH) / WORD) + 1));
  return { spoken, isOver: since > DRAWS_BREATH + words * WORD + LETS_IT_REST };
}

export function poseOfReading(since: number, spoken: number): KeeperPose {
  const beat = Math.sin((since / WORD) * Math.PI);
  const isLookingUp = spoken % 9 === 8;
  return {
    yaw: 0,
    headYaw: 0.16 * Math.sin(since * 0.9),
    headPitch: isLookingUp ? 0.05 : 0.46 + 0.03 * beat,
    isWaving: false,
    right: [-0.82 + 0.05 * beat, 0.06, -0.8],
    left: [-0.78, -0.82],
  };
}
