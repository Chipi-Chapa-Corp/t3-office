import * as THREE from "three";
import type { Skeleton } from "../../people/skeleton.ts";
import type { Guest, LiveRoom, Moment, Piece } from "../venue.ts";
import { CHEST } from "./layout.ts";
import { readRecording, type Recording, sleeveFor, writeRecording } from "./recording.ts";
import { ALBUMS, sleeveOf } from "./sizes.ts";

const MOST_CARRIERS = 8;
const AHEAD = 0.38;
const UP = 1.05;
const TILTS = -0.62;
const ARM = { forward: -0.66, inward: 0.1, elbow: -0.78 } as const;
const HIDDEN: Piece = { asset: sleeveOf(ALBUMS[0]!), at: [0, 0, -1] };

export const CARRIED = Object.fromEntries(Array.from({ length: MOST_CARRIERS }, (_, i) => [`carried_${i}`, HIDDEN]));

function holdSleeve({ rightArm, rightElbow, leftArm, leftElbow }: Skeleton): void {
  rightArm.rotation.set(ARM.forward, 0, ARM.inward);
  leftArm.rotation.set(ARM.forward, 0, -ARM.inward);
  rightElbow.rotation.x = ARM.elbow;
  leftElbow.rotation.x = ARM.elbow;
}

const noteOf = (id: string) => `hand-${[...id].reduce((key, letter) => (Math.imul(key, 31) + letter.charCodeAt(0)) >>> 0, 7).toString(36)}`;

export class Hands {
  readonly #room: LiveRoom;
  readonly #shown = new Set<string>();
  #you: Guest | null = null;

  constructor(room: LiveRoom) {
    this.#room = room;
    for (const name of Object.keys(CARRIED)) room.show(name, false);
  }

  get recording(): Recording | null {
    return this.#you && this.#heldBy(this.#you);
  }

  take(recording: Recording): void {
    this.#room.notes.write(noteOf(this.#you!.id), writeRecording(recording));
  }

  empty(): void {
    this.#room.notes.write(noteOf(this.#you!.id), "");
  }

  step({ guests }: Moment): void {
    this.#you = guests.find(({ isYou }) => isYou) ?? null;
    const carriers = guests.flatMap((guest) => {
      const recording = guest.seat ? null : this.#heldBy(guest);
      return recording ? [{ guest, recording }] : [];
    });
    Object.keys(CARRIED).forEach((name, i) => {
      const carrier = carriers[i];
      if (Boolean(carrier) !== this.#shown.has(name)) this.#show(name, Boolean(carrier));
      if (carrier) this.#carry(name, carrier.guest, carrier.recording);
    });
  }

  #show(name: string, isShown: boolean): void {
    this.#room.show(name, isShown);
    if (isShown) this.#shown.add(name);
    else this.#shown.delete(name);
  }

  #carry(name: string, guest: Guest, recording: Recording): void {
    const { at: [across, up, out], facing } = guest;
    const lie = new THREE.Vector3(0, CHEST, 0).applyEuler(new THREE.Euler(TILTS, facing + Math.PI, 0, "YXZ"));
    this.#room.move(name, { ...sleeveFor(recording), at: [across + Math.sin(facing) * AHEAD - lie.x, up + UP - lie.y, out + Math.cos(facing) * AHEAD - lie.z], turn: facing + Math.PI, pitch: TILTS });
    this.#room.bend(guest, holdSleeve);
  }

  #heldBy({ id }: Guest): Recording | null {
    const note = this.#room.notes.read(noteOf(id));
    return note && readRecording(note.work);
  }
}
