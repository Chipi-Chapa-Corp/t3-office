import { hiss, ringOf, tone } from "../../audio/rings.ts";
import type { Piece } from "../../venues/venue.ts";
import { type Fitting, STILL } from "../fittings/fitting.ts";
import { beside } from "../fittings/household.ts";
import { CREAK, LATCH } from "../fittings/rings.ts";
import { switchBy, whenRung } from "../fittings/switches.ts";
import { glow } from "../furnishing.ts";
import { SIGNAL, TRUNK } from "../props/sizes.ts";

const RED = 0xff5a44;
const LID_OPENS = 1.42;
const TAPPED = ringOf([tone(988, 0.11, 2.6), tone(2660, 0.05, 1.5), tone(5180, 0.02, 0.6)], [hiss(5200, 0.05, 0.02)]);
const RELAY = ringOf([tone(1500, 0.05, 0.03, { shape: "square", to: 800 }), tone(140, 0.12, 0.08, { shape: "triangle", after: 0.05 })]);

export function tramWheel(wheel: Piece): Fitting {
  return {
    ...STILL,
    pieces: [wheel],
    run(live) {
      const tapped = whenRung(live, "tapped");
      return () => {
        tapped(() => live.play(TAPPED, wheel.at));
        live.offer({ at: beside(wheel, [0, 0.6, 0.45]), verb: "Tap the wheel", press: () => live.notes.write("tapped", "ding") });
      };
    },
  };
}

export function stopSignal(post: Piece): Fitting {
  const lens = (asset: string, up: number): Piece => ({ ...post, asset, at: beside(post, [0, up, 0]) });
  const [x, y, z] = beside(post, [0, SIGNAL.stop, 0.3]);
  const light = glow(x, y, z, RED, 1.3, 1.8);
  return {
    ...STILL,
    pieces: [post],
    moving: { stop: lens("tram_signal_stop", SIGNAL.stop), go: lens("tram_signal_go", SIGNAL.go) },
    lights: [light],
    run(live) {
      const cleared = switchBy(live, { at: beside(post, [0, 1, 0.4]), verbs: ["Clear the signal", "Set the signal to stop"], rings: [RELAY, RELAY], lasts: Infinity });
      return (moment) => {
        const { isOn } = cleared(moment);
        live.show("stop", !isOn);
        live.show("go", isOn);
        live.shine(0, isOn ? 0 : light.strength);
      };
    },
  };
}

export function trunk(body: Piece): Fitting {
  const lid = (share: number): Piece => ({ asset: "tram_trunk_lid", at: beside(body, [0, TRUNK.high, 0]), turn: body.turn ?? 0, pitch: -share * LID_OPENS });
  return {
    ...STILL,
    pieces: [body],
    moving: { lid: lid(0) },
    run(live) {
      const opened = switchBy(live, { at: beside(body, [0, 0.6, TRUNK.deep + 0.1]), verbs: ["Open the trunk", "Shut the trunk"], rings: [CREAK, LATCH], lasts: Infinity });
      return (moment) => live.move("lid", lid(opened(moment).share));
    },
  };
}
