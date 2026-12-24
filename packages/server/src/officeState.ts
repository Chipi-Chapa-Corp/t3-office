import {
  CAR_FLIGHT_MS,
  CAR_KNOCKDOWN_MS,
  colorForUser,
  ELSEWHERE_REACH,
  ELSEWHERE_X,
  type Elsewhere,
  getOfficeExteriorBounds,
  getSkateparkBounds,
  isTownSeat,
  reanchorPointForLayoutShift,
  type AvatarState,
  type EnterElsewhere,
  type Facing,
  type FurnitureKind,
  type HeldDrink,
  type OfficeLayout,
  type OfficeZone,
  type Perch,
  type Stance,
  type VoiceSourceKind,
} from "@t3-office/protocol";
import {
  type HostRoomMeta,
  buildOfficeLayout,
  findZoneAtPoint,
  isPointInOffice,
} from "./layout.ts";
import { canGesture } from "./gestures.ts";
import type { HostRegistry } from "./hostRegistry.ts";
import { LookBook } from "./lookBook.ts";

interface RememberedUserState {
  x: number;
  y: number;
  floor: number;
  elsewhere: Elsewhere | null;
  facing: Facing;
  personalT3HostId: string | null;
}

export class OfficeState {
  readonly #hosts: HostRegistry;
  readonly #onAgentDropped: (carrier: AvatarState, zoneId: string) => void;
  readonly #looks: LookBook;
  readonly #avatars = new Map<string, AvatarState>();
  readonly #flungUntil = new Map<string, number>();
  readonly #externalIdByAvatar = new Map<string, string>();
  readonly #rememberedByExternalId = new Map<string, RememberedUserState>();
  readonly #slotByThreadKey = new Map<string, number>();
  #nextSlot = 0;
  #layout: OfficeLayout;

  constructor(
    hosts: HostRegistry,
    onAgentDropped: (carrier: AvatarState, zoneId: string) => void = () => {},
    looks = new LookBook(null),
  ) {
    this.#hosts = hosts;
    this.#onAgentDropped = onAgentDropped;
    this.#looks = looks;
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
      this.#hosts.getPrivateKeys(),
      this.#hosts.getCubicleSeats(),
    );
    const furnitureShifts = reanchorFurniture
      ? reanchorFurniture(prevLayout, this.#layout)
      : null;
    const nextRoomById = new Map(this.#layout.rooms.map((r) => [r.id, r]));
    const hallway = this.#layout.hallwayRect;
    const ext = getOfficeExteriorBounds(this.#layout);
    for (const avatar of this.#avatars.values()) {
      if (avatar.elsewhere) continue;
      let shifted = false;
      if (avatar.sittingOnId && !isTownSeat(avatar.sittingOnId)) {
        const delta = furnitureShifts?.get(avatar.sittingOnId);
        if (delta) {
          avatar.x = Math.max(ext.x, Math.min(ext.x + ext.w, Math.round(avatar.x + delta.dx)));
          avatar.y = Math.max(ext.y, Math.min(ext.y + ext.h, Math.round(avatar.y + delta.dy)));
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
          avatar.x = Math.max(ext.x, Math.min(ext.x + ext.w, nextPos.x));
          avatar.y = Math.max(ext.y, Math.min(ext.y + ext.h, nextPos.y));
          shifted = true;
        }
      }
      const skate = getSkateparkBounds(this.#layout);
      const inExterior =
        (avatar.x >= ext.x &&
          avatar.x <= ext.x + ext.w &&
          avatar.y >= ext.y &&
          avatar.y <= ext.y + ext.h) ||
        (avatar.x >= skate.x &&
          avatar.x <= skate.x + skate.w &&
          avatar.y >= skate.y &&
          avatar.y <= skate.y + skate.h);
      if (!isPointInOffice(this.#layout, avatar.x, avatar.y, 12) && !inExterior) {
        avatar.x = Math.round(hallway.x + Math.min(180, hallway.w / 2));
        avatar.y = Math.round(hallway.y + hallway.h / 2);
        this.#getUp(avatar);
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
      existing.look = this.#looks.lookOf(options.externalUserId ?? options.id, options.name);
      existing.doNotDisturb = this.#looks.isUndisturbed(options.externalUserId ?? options.id);
      return existing;
    }
    const remembered = options.externalUserId
      ? this.#rememberedByExternalId.get(options.externalUserId)
      : undefined;
    const hallway = this.#layout.hallwayRect;
    const ext = getOfficeExteriorBounds(this.#layout);
    const offset = (this.#avatars.size % 6) * 44;
    const rememberedValid =
      remembered !== undefined &&
      (isPointInOffice(this.#layout, remembered.x, remembered.y, 8) ||
        (remembered.x >= ext.x &&
          remembered.x <= ext.x + ext.w &&
          remembered.y >= ext.y &&
          remembered.y <= ext.y + ext.h));
    const elsewhere = remembered?.elsewhere ?? null;
    const { x, y } = elsewhere
      ? remembered!
      : rememberedValid
        ? { x: Math.max(ext.x, Math.min(ext.x + ext.w, remembered.x)), y: Math.max(ext.y, Math.min(ext.y + ext.h, remembered.y)) }
        : { x: hallway.x + 120 + offset, y: hallway.y + Math.floor(hallway.h / 2) };
    const facing = remembered?.facing ?? "down";
    const zone = findZoneAtPoint(this.#layout, x, y);
    const color = options.color ?? colorForUser(options.name);
    const avatar: AvatarState = {
      id: options.id,
      name: options.name,
      color,
      look: this.#looks.lookOf(options.externalUserId ?? options.id, options.name),
      x,
      y,
      elev: 0,
      perch: null,
      floor: remembered?.floor ?? 0,
      elsewhere,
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
      stance: null,
      atBoard: null,
      isReading: false,
      carriedFurnitureKind: null,
      carriedAgentZoneId: null,
      holdingMop: false,
      stunnedUntil: null,
      fallsForward: false,
      doNotDisturb: this.#looks.isUndisturbed(options.externalUserId ?? options.id),
      voiceSource: options.voiceSource ?? "browser",
      personalT3HostId: remembered?.personalT3HostId ?? null,
    };
    this.#avatars.set(avatar.id, avatar);
    if (options.externalUserId) {
      this.#externalIdByAvatar.set(avatar.id, options.externalUserId);
    }
    return avatar;
  }

  getSignedInAvatars(): { externalUserId: string; avatar: AvatarState }[] {
    return Array.from(this.#externalIdByAvatar, ([id, externalUserId]) => ({
      externalUserId,
      avatar: this.#avatars.get(id)!,
    }));
  }

  restoreAvatar(externalUserId: string, saved: AvatarState): void {
    const avatar: AvatarState = {
      ...saved,
      look: this.#looks.lookOf(externalUserId, saved.name),
      doNotDisturb: this.#looks.isUndisturbed(externalUserId),
      holdingPtt: false,
      typing: false,
      drinking: false,
      carriedFurnitureKind: null,
      carriedAgentZoneId: null,
    };
    this.#avatars.set(avatar.id, avatar);
    this.#externalIdByAvatar.set(avatar.id, externalUserId);
    this.#remember(avatar.id, avatar);
  }

  #remember(id: string, avatar: AvatarState): void {
    const extId = this.#externalIdByAvatar.get(id);
    if (!extId) return;
    this.#rememberedByExternalId.set(extId, {
      x: avatar.x,
      y: avatar.y,
      floor: avatar.floor,
      elsewhere: avatar.elsewhere,
      facing: avatar.facing,
      personalT3HostId: avatar.personalT3HostId,
    });
  }

  moveAvatar(id: string, x: number, y: number, facing: Facing, elev = 0, floor = 0, perch: Perch | null = null): AvatarState | null {
    const avatar = this.#avatars.get(id);
    if (!avatar) return null;
    const { minX, maxX, minY, maxY } = this.#reachOf(avatar);
    const clampedX = Math.max(minX, Math.min(maxX, x));
    const clampedY = Math.max(minY, Math.min(maxY, y));
    const { stance, perch: was } = avatar;
    const isStaying = perch && was
      ? perch.vehicle === was.vehicle && perch.ahead === was.ahead && perch.side === was.side
      : perch === was && avatar.x === clampedX && avatar.y === clampedY && elev === avatar.elev && floor === avatar.floor;
    avatar.x = clampedX;
    avatar.y = clampedY;
    avatar.elev = Number.isFinite(elev) ? Math.max(0, Math.min(12, elev)) : 0;
    avatar.floor = floor;
    avatar.facing = facing;
    this.#getUp(avatar);
    avatar.perch = perch;
    if (isStaying) avatar.stance = stance;
    const zone = findZoneAtPoint(this.#layout, clampedX, clampedY);
    avatar.activeZoneId = zone ? zone.id : null;
    this.#remember(id, avatar);
    return avatar;
  }

  enterElsewhere(id: string, { place, copy, at }: EnterElsewhere): AvatarState | null {
    const avatar = this.#avatars.get(id);
    if (!avatar) return null;
    const { x, y, floor, facing } = avatar;
    avatar.elsewhere = { place, copy, from: avatar.elsewhere?.from ?? { x, y, floor, facing } };
    return this.moveAvatar(id, at.x, at.y, at.facing, 0, at.floor);
  }

  leaveElsewhere(id: string): AvatarState | null {
    const avatar = this.#avatars.get(id);
    if (!avatar?.elsewhere) return null;
    const { x, y, floor, facing } = avatar.elsewhere.from;
    avatar.elsewhere = null;
    return this.moveAvatar(id, x, y, facing, 0, floor);
  }

  #reachOf({ elsewhere }: AvatarState): { readonly minX: number; readonly maxX: number; readonly minY: number; readonly maxY: number } {
    if (elsewhere) return { minX: ELSEWHERE_X - ELSEWHERE_REACH, maxX: ELSEWHERE_X + ELSEWHERE_REACH, minY: -ELSEWHERE_REACH, maxY: ELSEWHERE_REACH };
    const ext = getOfficeExteriorBounds(this.#layout);
    const skate = getSkateparkBounds(this.#layout);
    return { minX: Math.min(ext.x, skate.x), maxX: Math.max(ext.x + ext.w, skate.x + skate.w), minY: Math.min(ext.y, skate.y), maxY: Math.max(ext.y + ext.h, skate.y + skate.h) };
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
    const { minX, maxX, minY, maxY } = this.#reachOf(avatar);
    const clampedX = Math.max(minX, Math.min(maxX, x));
    const clampedY = Math.max(minY, Math.min(maxY, y));
    avatar.x = clampedX;
    avatar.y = clampedY;
    this.#getUp(avatar);
    avatar.sittingOnId = furnitureId;
    avatar.atBoard = null;
    avatar.seatSlot = furnitureId ? seatSlot : null;
    avatar.seatRotation = furnitureId ? rotation : null;
    const zone = findZoneAtPoint(this.#layout, clampedX, clampedY);
    avatar.activeZoneId = zone ? zone.id : null;
    return avatar;
  }

  takeStance(id: string, stance: Stance): AvatarState | null {
    const avatar = this.#avatars.get(id);
    if (!avatar || !canGesture(avatar) || avatar.sittingOnId !== null || this.isStunned(id)) return null;
    avatar.stance = avatar.stance === stance ? null : stance;
    return avatar;
  }

  stepToBoard(id: string, board: string | null): AvatarState | null {
    const avatar = this.#avatars.get(id);
    if (!avatar || avatar.atBoard === board || (board !== null && (!canGesture(avatar) || this.isStunned(id)))) return null;
    if (board !== null) this.#getUp(avatar);
    avatar.atBoard = board;
    return avatar;
  }

  setReading(id: string, isReading: boolean): AvatarState | null {
    const avatar = this.#avatars.get(id);
    if (!avatar || avatar.isReading === isReading) return null;
    avatar.isReading = isReading;
    return avatar;
  }

  #getUp(avatar: AvatarState): void {
    avatar.sittingOnId = null;
    avatar.seatSlot = null;
    avatar.seatRotation = null;
    avatar.stance = null;
    avatar.perch = null;
  }

  setHoldingPtt(id: string, active: boolean): AvatarState | null {
    const avatar = this.#avatars.get(id);
    if (!avatar) return null;
    avatar.holdingPtt = active;
    return avatar;
  }

  changeLook(id: string, look: string): AvatarState | null {
    const avatar = this.#avatars.get(id);
    if (!avatar) return null;
    avatar.look = look;
    const externalUserId = this.#externalIdByAvatar.get(id);
    if (externalUserId) this.#looks.remember(externalUserId, look);
    return avatar;
  }

  setDoNotDisturb(id: string, active: boolean): AvatarState | null {
    const avatar = this.#avatars.get(id);
    if (!avatar) return null;
    avatar.doNotDisturb = active;
    this.#looks.setUndisturbed(this.#externalIdByAvatar.get(id) ?? id, active);
    return avatar;
  }

  isNewToWardrobe(id: string): boolean {
    const externalUserId = this.#externalIdByAvatar.get(id);
    return externalUserId !== undefined && this.#looks.isNewToWardrobe(externalUserId);
  }

  noticeWardrobe(id: string): void {
    const externalUserId = this.#externalIdByAvatar.get(id);
    if (externalUserId) this.#looks.noticeWardrobe(externalUserId);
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

  setCarriedFurniture(id: string, kind: FurnitureKind | null): AvatarState | null {
    const avatar = this.#avatars.get(id);
    if (!avatar) return null;
    avatar.carriedFurnitureKind = kind;
    if (kind !== null) {
      avatar.carriedAgentZoneId = null;
      avatar.holdingMop = false;
      this.#getUp(avatar);
    }
    return avatar;
  }

  #dropCarriedAgent(avatar: AvatarState): void {
    if (avatar.carriedAgentZoneId !== null) {
      this.#onAgentDropped(avatar, avatar.carriedAgentZoneId);
    }
  }

  setCarriedAgent(id: string, zoneId: string | null): AvatarState | null {
    const avatar = this.#avatars.get(id);
    if (!avatar) return null;
    avatar.carriedAgentZoneId = zoneId;
    if (zoneId !== null) {
      avatar.carriedFurnitureKind = null;
      avatar.holdingMop = false;
      this.#getUp(avatar);
    }
    return avatar;
  }

  setHoldingMop(id: string, active: boolean): AvatarState | null {
    const avatar = this.#avatars.get(id);
    if (!avatar) return null;
    avatar.holdingMop = active;
    if (active) {
      this.#dropCarriedAgent(avatar);
      avatar.heldDrink = null;
      avatar.drinking = false;
      avatar.carriedFurnitureKind = null;
      avatar.carriedAgentZoneId = null;
    }
    return avatar;
  }

  emptyHands(id: string): AvatarState | null {
    const avatar = this.#avatars.get(id);
    if (!avatar || avatar.carriedFurnitureKind || avatar.carriedAgentZoneId) return null;
    avatar.heldDrink = null;
    avatar.drinking = false;
    avatar.holdingMop = false;
    return avatar;
  }

  canMove(id: string, now = Date.now()): boolean {
    return !this.isStunned(id, now) || now < (this.#flungUntil.get(id) ?? 0);
  }

  flingAvatar(id: string, fallsForward: boolean, now = Date.now()) {
    const avatar = this.#avatars.get(id);
    if (!avatar || this.isStunned(id, now)) return null;
    this.#flungUntil.set(id, now + CAR_FLIGHT_MS);
    return this.stunAvatar(id, now + CAR_KNOCKDOWN_MS, fallsForward);
  }

  isStunned(id: string, now = Date.now()): boolean {
    const avatar = this.#avatars.get(id);
    if (!avatar || avatar.stunnedUntil === null) return false;
    return now < avatar.stunnedUntil;
  }

  stunAvatar(
    id: string,
    untilMs: number,
    fallsForward = false,
  ): {
    readonly avatar: AvatarState;
    readonly droppedKind: FurnitureKind | null;
    readonly droppedAgentZoneId: string | null;
  } | null {
    const avatar = this.#avatars.get(id);
    if (!avatar) return null;
    const droppedKind = avatar.carriedFurnitureKind;
    const droppedAgentZoneId = avatar.carriedAgentZoneId;
    this.#dropCarriedAgent(avatar);
    avatar.stunnedUntil = untilMs;
    avatar.fallsForward = fallsForward;
    avatar.carriedFurnitureKind = null;
    avatar.carriedAgentZoneId = null;
    this.#getUp(avatar);
    return { avatar, droppedKind, droppedAgentZoneId };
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
    const avatar = this.#avatars.get(id);
    if (avatar) this.#dropCarriedAgent(avatar);
    this.#externalIdByAvatar.delete(id);
    this.#flungUntil.delete(id);
    return this.#avatars.delete(id);
  }
}
