import { type RoomIdentity, defaultLook, encodeLook } from "@t3-office/protocol";
import { orderFigure } from "./figures.ts";

const STORAGE_LOOK_KEY = "t3-office:look";

export function rememberOwnLook(lookCode: string): void {
  localStorage.setItem(STORAGE_LOOK_KEY, lookCode);
}

export function orderOwnFigure(identity: RoomIdentity | null): void {
  const lookCode = localStorage.getItem(STORAGE_LOOK_KEY) ?? (identity && encodeLook(defaultLook(identity.displayName)));
  if (lookCode) void orderFigure(lookCode);
}
