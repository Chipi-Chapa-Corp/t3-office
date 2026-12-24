import { type RoomIdentity, encodeLook, lookOfIdentity } from "@t3-office/protocol";
import { orderFigure } from "./figures.ts";

const STORAGE_LOOK_KEY = "t3-office:look";

export function rememberOwnLook(lookCode: string): void {
  localStorage.setItem(STORAGE_LOOK_KEY, lookCode);
}

export function orderOwnFigure(identity: RoomIdentity | null): void {
  const lookCode = localStorage.getItem(STORAGE_LOOK_KEY) ?? (identity && encodeLook(lookOfIdentity(identity.externalUserId)));
  if (lookCode) void orderFigure(lookCode);
}
