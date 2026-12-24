import type { Guest, LiveRoom, Piece, Venue } from "../venue.ts";
import { type Beat, Decks, ON_THE_DECKS } from "./decks.ts";
import { Digging, IN_THE_BINS } from "./digging.ts";
import { Drum, ON_THE_DRUM } from "./drum.ts";
import { CARRIED, Hands } from "./hands.ts";
import { DANCER, furnishRecords, KEEPER, REGISTER } from "./layout.ts";
import { ringTill } from "./noises.ts";
import { ListeningShells } from "./shells.ts";
import { PIT } from "./sizes.ts";

const FEELS_IT = 4.5;
const NOD = 0.16;
const SWAY = 0.05;
const FLOWER = { roll: 0.34, bob: 0.02 } as const;
const PULSE = { light: 3, by: 1.1 } as const;

const dancerAt = (roll: number, bob: number): Piece => ({ asset: "dancer", at: [DANCER[0], DANCER[1] + bob, DANCER[2]], turn: -Math.PI / 2, roll });

function moveToTheBeat(room: LiveRoom, { beats, loudness }: Beat, guests: readonly Guest[]): void {
  const [swing, hit] = [Math.sin(beats * Math.PI), Math.abs(Math.cos(beats * Math.PI)) ** 3];
  room.shine(0, PULSE.light + (hit - 0.5) * PULSE.by * loudness);
  room.move("dancer", dancerAt(swing * FLOWER.roll, hit * FLOWER.bob));
  for (const guest of guests) {
    if (Math.hypot(guest.at[0] - PIT.x, guest.at[2] - PIT.z) > FEELS_IT || guest.seat === null) continue;
    room.bend(guest, ({ head, spine }) => {
      head.rotation.x += hit * NOD;
      spine.rotation.z += swing * SWAY;
    });
  }
  room.direct(KEEPER.at, {
    yaw: KEEPER.turn,
    headYaw: swing * 0.12,
    headPitch: hit * NOD * 1.4,
    isWaving: false,
    right: [-0.62 - hit * 0.12, 0.06, -0.72],
    left: [-0.6, -0.74 - hit * 0.1],
  });
}

export default {
  furnish: () => ({ ...furnishRecords(), moving: { dancer: dancerAt(0, 0), ...ON_THE_DECKS, ...ON_THE_DRUM, ...CARRIED, ...IN_THE_BINS } }),
  run(room) {
    const hands = new Hands(room);
    const [digging, decks, drum, shells] = [new Digging(room, hands), new Decks(room, hands), new Drum(room, hands), new ListeningShells(room)];
    return {
      step(moment) {
        hands.step(moment);
        digging.step(moment);
        drum.step(moment);
        room.offer({ at: REGISTER, verb: "Ring the till", press: () => room.play(ringTill, REGISTER) });
        const beat = decks.step(moment, shells.step(moment));
        if (beat) moveToTheBeat(room, beat, moment.guests);
      },
    };
  },
} satisfies Venue;
