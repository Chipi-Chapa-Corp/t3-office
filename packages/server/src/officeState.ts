import {
  colorForUser,
  type AvatarState,
  type Facing,
  type OfficeLayout,
  type OfficeZone,
  type VoiceSourceKind,
} from "@t3-office/protocol";
import { buildOfficeLayout, findZoneAtPoint } from "./layout.ts";
import type { HostRegistry } from "./hostRegistry.ts";

export class OfficeState {
  readonly #hosts: HostRegistry;
  readonly #avatars = new Map<string, AvatarState>();
  readonly #slotByThreadKey = new Map<string, number>();
  #nextSlot = 0;
  #layout: OfficeLayout;

  constructor(hosts: HostRegistry) {
    this.#hosts = hosts;
    this.#layout = buildOfficeLayout([]);
  }

  rebuildLayout(): OfficeLayout {
    const rawThreads = this.#hosts.getVisibleThreads();
    for (const thread of rawThreads) {
      const key = `${thread.hostId}:${thread.id}`;
      if (!this.#slotByThreadKey.has(key)) {
        this.#slotByThreadKey.set(key, this.#nextSlot++);
      }
    }
    const stableThreads = [...rawThreads].sort((a, b) => {
      const slotA = this.#slotByThreadKey.get(`${a.hostId}:${a.id}`) ?? Number.MAX_SAFE_INTEGER;
      const slotB = this.#slotByThreadKey.get(`${b.hostId}:${b.id}`) ?? Number.MAX_SAFE_INTEGER;
      return slotA - slotB;
    });
    const colorByHostId = new Map<string, string>();
    for (const host of this.#hosts.getHostSummaries()) {
      colorByHostId.set(host.id, colorForUser(host.ownerName));
    }
    this.#layout = buildOfficeLayout(stableThreads, colorByHostId);
    for (const avatar of this.#avatars.values()) {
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
  }): AvatarState {
    const hallway = this.#layout.hallwayRect;
    const offset = (this.#avatars.size % 6) * 44;
    const x = hallway.x + 120 + offset;
    const y = hallway.y + Math.floor(hallway.h / 2);
    const color = options.color ?? colorForUser(options.name);
    const avatar: AvatarState = {
      id: options.id,
      name: options.name,
      color,
      x,
      y,
      facing: "down",
      activeZoneId: null,
      holdingPtt: false,
      smoking: false,
      sittingOnId: null,
      seatRotation: null,
      voiceSource: options.voiceSource ?? "browser",
      personalT3HostId: null,
    };
    this.#avatars.set(avatar.id, avatar);
    return avatar;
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
    avatar.seatRotation = null;
    const zone = findZoneAtPoint(this.#layout, clampedX, clampedY);
    avatar.activeZoneId = zone ? zone.id : null;
    return avatar;
  }

  sitAvatar(
    id: string,
    furnitureId: string | null,
    x: number,
    y: number,
    rotation: number | null,
  ): AvatarState | null {
    const avatar = this.#avatars.get(id);
    if (!avatar) return null;
    const clampedX = Math.max(24, Math.min(this.#layout.width - 24, x));
    const clampedY = Math.max(24, Math.min(this.#layout.height - 24, y));
    avatar.x = clampedX;
    avatar.y = clampedY;
    avatar.sittingOnId = furnitureId;
    avatar.seatRotation = furnitureId ? rotation : null;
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

  setPersonalT3(id: string, hostId: string | null): AvatarState | null {
    const avatar = this.#avatars.get(id);
    if (!avatar) return null;
    avatar.personalT3HostId = hostId;
    return avatar;
  }

  removeAvatar(id: string): boolean {
    return this.#avatars.delete(id);
  }
}
