import {
  colorForUser,
  reanchorPointForLayoutShift,
  type AvatarState,
  type Facing,
  type FurnitureKind,
  type HeldDrink,
  type OfficeLayout,
  type OfficeZone,
  type VoiceSourceKind,
} from "@t3-office/protocol";
import {
  type HostRoomMeta,
  buildOfficeLayout,
  findZoneAtPoint,
  isPointInOffice,
} from "./layout.ts";
import type { HostRegistry } from "./hostRegistry.ts";

interface RememberedUserState {
  x: number;
  y: number;
  facing: Facing;
  personalT3HostId: string | null;
}

export class OfficeState {
  readonly #hosts: HostRegistry;
  readonly #avatars = new Map<string, AvatarState>();
  readonly #externalIdByAvatar = new Map<string, string>();
  readonly #rememberedByExternalId = new Map<string, RememberedUserState>();
  readonly #slotByThreadKey = new Map<string, number>();
  #nextSlot = 0;
  #layout: OfficeLayout;

  constructor(hosts: HostRegistry) {
    this.#hosts = hosts;
    let maxSlot = -1;
    for (const [key, slot] of hosts.getRoomSlots()) {
      this.#slotByThreadKey.set(key, slot);
      if (slot > maxSlot) {
        maxSlot = slot;
      }
    }
    this.#nextSlot = maxSlot + 1;
    this.#layout = buildOfficeLayout([]);
  }

  rebuildLayout(
    reanchorFurniture?: (
      prevLayout: OfficeLayout,
      nextLayout: OfficeLayout,
    ) => ReadonlyMap<string, { readonly dx: number; readonly dy: number }>,
    minHallwayWidth?: number,
  ): OfficeLayout {
    const prevLayout = this.#layout;
    const rawThreads = this.#hosts.getVisibleThreads();
    let activeTop = 0;
    let activeBottom = 0;
    for (const thread of rawThreads) {
      const existing = this.#slotByThreadKey.get(`${thread.hostId}:${thread.id}`);
      if (existing !== undefined) {
        if (existing % 2 === 0) activeTop += 1;
        else activeBottom += 1;
      }
    }
    for (const thread of rawThreads) {
      const key = `${thread.hostId}:${thread.id}`;
      if (!this.#slotByThreadKey.has(key)) {
        const wantTop = activeTop <= activeBottom;
        if ((this.#nextSlot % 2 === 0) !== wantTop) {
          this.#nextSlot += 1;
        }
        const assigned = this.#nextSlot;
        this.#nextSlot += 1;
        this.#slotByThreadKey.set(key, assigned);
        this.#hosts.setRoomSlot(key, assigned);
        if (wantTop) activeTop += 1;
        else activeBottom += 1;
      }
    }
    const stableThreads = [...rawThreads].sort((a, b) => {
      const slotA = this.#slotByThreadKey.get(`${a.hostId}:${a.id}`) ?? Number.MAX_SAFE_INTEGER;
      const slotB = this.#slotByThreadKey.get(`${b.hostId}:${b.id}`) ?? Number.MAX_SAFE_INTEGER;
      return slotA - slotB;
    });
    const colorByHostId = new Map<string, string>();
    const hostMetaById = new Map<string, HostRoomMeta>();
    for (const host of this.#hosts.getHostSummaries()) {
      const ownerColor = colorForUser(host.ownerName);
      colorByHostId.set(host.id, ownerColor);
      hostMetaById.set(host.id, {
        ownerColor,
        ownerName: host.ownerName,
        ownerUserId: host.ownerUserId ?? null,
        hostEnabled: host.enabled,
      });
    }
    this.#layout = buildOfficeLayout(
      stableThreads,
      colorByHostId,
      this.#slotByThreadKey,
      hostMetaById,
      this.#hosts.getUnlockedKeys(),
      minHallwayWidth,
    );
    const furnitureShifts = reanchorFurniture
      ? reanchorFurniture(prevLayout, this.#layout)
      : null;
    const nextRoomById = new Map(this.#layout.rooms.map((r) => [r.id, r]));
    const hallway = this.#layout.hallwayRect;
    for (const avatar of this.#avatars.values()) {
      let shifted = false;
      if (avatar.sittingOnId) {
        const delta = furnitureShifts?.get(avatar.sittingOnId);
        if (delta) {
          avatar.x = Math.max(24, Math.min(this.#layout.width - 24, Math.round(avatar.x + delta.dx)));
          avatar.y = Math.max(24, Math.min(this.#layout.height - 24, Math.round(avatar.y + delta.dy)));
        }
        shifted = true;
      }
      if (!shifted) {
        const nextPos = reanchorPointForLayoutShift(
          avatar.x,
          avatar.y,
          prevLayout,
          this.#layout,
          nextRoomById,
        );
        if (nextPos) {
          avatar.x = Math.max(24, Math.min(this.#layout.width - 24, nextPos.x));
          avatar.y = Math.max(24, Math.min(this.#layout.height - 24, nextPos.y));
          shifted = true;
        }
      }
      if (!isPointInOffice(this.#layout, avatar.x, avatar.y, 12)) {
        avatar.x = Math.round(hallway.x + Math.min(180, hallway.w / 2));
        avatar.y = Math.round(hallway.y + hallway.h / 2);
        avatar.sittingOnId = null;
        avatar.seatSlot = null;
        avatar.seatRotation = null;
        shifted = true;
      }
      if (shifted) {
        this.#remember(avatar.id, avatar);
      }
      const zone = findZoneAtPoint(this.#layout, avatar.x, avatar.y);
      avatar.activeZoneId = zone ? zone.id : null;
    }
    return this.#layout;
  }

  getLayout(): OfficeLayout {
    return this.#layout;
  }

  getAvatars(): AvatarState[] {
    return Array.from(this.#avatars.values());
  }

  getAvatar(id: string): AvatarState | null {
    return this.#avatars.get(id) ?? null;
  }

  getZoneById(zoneId: string): OfficeZone | null {
    if (this.#layout.newRoomDoor.id === zoneId) {
      return this.#layout.newRoomDoor;
    }
    return this.#layout.zones.find((z) => z.id === zoneId) ?? null;
  }

  addAvatar(options: {
    id: string;
    name: string;
    color?: string;
    voiceSource?: VoiceSourceKind;
    externalUserId?: string;
  }): AvatarState {
    const existing = this.#avatars.get(options.id);
    if (existing) {
      existing.name = options.name;
      existing.color = options.color ?? colorForUser(options.name);
      if (options.voiceSource) {
        existing.voiceSource = options.voiceSource;
      }
      if (options.externalUserId) {
        this.#externalIdByAvatar.set(existing.id, options.externalUserId);
      }
      return existing;
    }
    const remembered = options.externalUserId
      ? this.#rememberedByExternalId.get(options.externalUserId)
      : undefined;
    const hallway = this.#layout.hallwayRect;
    const offset = (this.#avatars.size % 6) * 44;
    const rememberedValid =
      remembered !== undefined && isPointInOffice(this.#layout, remembered.x, remembered.y, 8);
    const x = rememberedValid
      ? Math.max(24, Math.min(this.#layout.width - 24, remembered.x))
      : hallway.x + 120 + offset;
    const y = rememberedValid
      ? Math.max(24, Math.min(this.#layout.height - 24, remembered.y))
      : hallway.y + Math.floor(hallway.h / 2);
    const facing = remembered?.facing ?? "down";
    const zone = findZoneAtPoint(this.#layout, x, y);
    const color = options.color ?? colorForUser(options.name);
    const avatar: AvatarState = {
      id: options.id,
      name: options.name,
      color,
      x,
      y,
      facing,
      activeZoneId: zone ? zone.id : null,
      holdingPtt: false,
      smoking: false,
      typing: false,
      drinking: false,
      heldDrink: null,
      sittingOnId: null,
      seatSlot: null,
      seatRotation: null,
      crouching: false,
      carriedFurnitureKind: null,
      stunnedUntil: null,
      voiceSource: options.voiceSource ?? "browser",
      personalT3HostId: remembered?.personalT3HostId ?? null,
    };
    this.#avatars.set(avatar.id, avatar);
    if (options.externalUserId) {
      this.#externalIdByAvatar.set(avatar.id, options.externalUserId);
    }
    return avatar;
  }

  #remember(id: string, avatar: AvatarState): void {
    const extId = this.#externalIdByAvatar.get(id);
    if (!extId) return;
    this.#rememberedByExternalId.set(extId, {
      x: avatar.x,
      y: avatar.y,
      facing: avatar.facing,
      personalT3HostId: avatar.personalT3HostId,
    });
  }

  moveAvatar(id: string, x: number, y: number, facing: Facing): AvatarState | null {
    const avatar = this.#avatars.get(id);
    if (!avatar) return null;
    const clampedX = Math.max(24, Math.min(this.#layout.width - 24, x));
    const clampedY = Math.max(24, Math.min(this.#layout.height - 24, y));
    avatar.x = clampedX;
    avatar.y = clampedY;
    avatar.facing = facing;
    avatar.sittingOnId = null;
    avatar.seatSlot = null;
    avatar.seatRotation = null;
    const zone = findZoneAtPoint(this.#layout, clampedX, clampedY);
    avatar.activeZoneId = zone ? zone.id : null;
    this.#remember(id, avatar);
    return avatar;
  }

  sitAvatar(
    id: string,
    furnitureId: string | null,
    x: number,
    y: number,
    rotation: number | null,
    seatSlot: number | null = null,
  ): AvatarState | null {
    const avatar = this.#avatars.get(id);
    if (!avatar) return null;
    const clampedX = Math.max(24, Math.min(this.#layout.width - 24, x));
    const clampedY = Math.max(24, Math.min(this.#layout.height - 24, y));
    avatar.x = clampedX;
    avatar.y = clampedY;
    avatar.sittingOnId = furnitureId;
    avatar.seatSlot = furnitureId ? seatSlot : null;
    avatar.seatRotation = furnitureId ? rotation : null;
    if (furnitureId) {
      avatar.crouching = false;
    }
    const zone = findZoneAtPoint(this.#layout, clampedX, clampedY);
    avatar.activeZoneId = zone ? zone.id : null;
    return avatar;
  }

  setHoldingPtt(id: string, active: boolean): AvatarState | null {
    const avatar = this.#avatars.get(id);
    if (!avatar) return null;
    avatar.holdingPtt = active;
    return avatar;
  }

  setSmoking(id: string, active: boolean): AvatarState | null {
    const avatar = this.#avatars.get(id);
    if (!avatar) return null;
    avatar.smoking = active;
    return avatar;
  }

  setTyping(id: string, active: boolean): AvatarState | null {
    const avatar = this.#avatars.get(id);
    if (!avatar) return null;
    avatar.typing = active;
    return avatar;
  }

  setCrouching(id: string, crouching: boolean): AvatarState | null {
    const avatar = this.#avatars.get(id);
    if (!avatar) return null;
    if (crouching && (avatar.sittingOnId !== null || this.isStunned(id))) {
      avatar.crouching = false;
      return avatar;
    }
    avatar.crouching = crouching;
    return avatar;
  }

  setCarriedFurniture(id: string, kind: FurnitureKind | null): AvatarState | null {
    const avatar = this.#avatars.get(id);
    if (!avatar) return null;
    avatar.carriedFurnitureKind = kind;
    if (kind !== null) {
      avatar.crouching = false;
      avatar.sittingOnId = null;
      avatar.seatSlot = null;
      avatar.seatRotation = null;
    }
    return avatar;
  }

  isStunned(id: string, now = Date.now()): boolean {
    const avatar = this.#avatars.get(id);
    if (!avatar || avatar.stunnedUntil === null) return false;
    return now < avatar.stunnedUntil;
  }

  stunAvatar(
    id: string,
    untilMs: number,
  ): { readonly avatar: AvatarState; readonly droppedKind: FurnitureKind | null } | null {
    const avatar = this.#avatars.get(id);
    if (!avatar) return null;
    const droppedKind = avatar.carriedFurnitureKind;
    avatar.stunnedUntil = untilMs;
    avatar.crouching = false;
    avatar.carriedFurnitureKind = null;
    avatar.sittingOnId = null;
    avatar.seatSlot = null;
    avatar.seatRotation = null;
    return { avatar, droppedKind };
  }

  giveDrink(id: string, drink: HeldDrink | null): AvatarState | null {
    const avatar = this.#avatars.get(id);
    if (!avatar) return null;
    avatar.heldDrink = drink;
    avatar.drinking = false;
    return avatar;
  }

  setDrinkState(
    id: string,
    active: boolean,
    sipsLeft?: number,
  ): AvatarState | null {
    const avatar = this.#avatars.get(id);
    if (!avatar) return null;
    if (!avatar.heldDrink) {
      avatar.drinking = false;
      return avatar;
    }
    const nextSips =
      sipsLeft !== undefined
        ? Math.max(0, Math.min(100, Math.round(sipsLeft)))
        : avatar.heldDrink.sipsLeft;
    if (nextSips <= 0) {
      avatar.heldDrink = null;
      avatar.drinking = false;
      return avatar;
    }
    avatar.heldDrink = { ...avatar.heldDrink, sipsLeft: nextSips };
    avatar.drinking = active;
    return avatar;
  }

  startDrinkSip(id: string): { avatar: AvatarState; finished: boolean } | null {
    const avatar = this.#avatars.get(id);
    if (!avatar || !avatar.heldDrink) return null;
    const nextSips = Math.max(0, avatar.heldDrink.sipsLeft - 1);
    if (nextSips <= 0) {
      avatar.heldDrink = null;
      avatar.drinking = false;
      return { avatar, finished: true };
    }
    avatar.heldDrink = { ...avatar.heldDrink, sipsLeft: nextSips };
    avatar.drinking = true;
    return { avatar, finished: false };
  }

  finishDrinkSip(id: string): AvatarState | null {
    const avatar = this.#avatars.get(id);
    if (!avatar) return null;
    avatar.drinking = false;
    if (avatar.heldDrink && avatar.heldDrink.sipsLeft <= 0) {
      avatar.heldDrink = null;
    }
    return avatar;
  }

  setPersonalT3(id: string, hostId: string | null): AvatarState | null {
    const avatar = this.#avatars.get(id);
    if (!avatar) return null;
    avatar.personalT3HostId = hostId;
    this.#remember(id, avatar);
    return avatar;
  }

  removeAvatar(id: string): boolean {
    this.#externalIdByAvatar.delete(id);
    return this.#avatars.delete(id);
  }
}
