import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BOX, LONGEST_FLIGHT, type Parting, writeParting, writeSighting } from "./box/ports.ts";
import { headingTo } from "./egg.ts";
import { Chassis } from "../motoring/chassis.ts";
import { TIME_MACHINE } from "../motoring/homes.ts";
import { MODELS } from "../motoring/models.ts";
import { Bonfire } from "./games/bonfire.ts";
import { CodeTracker } from "./games/cheat.ts";
import { Chocolates } from "./games/chocolates.ts";
import { Debate } from "./games/debate.ts";
import { Drain } from "./games/drain.ts";
import { Exchange, priceAt } from "./games/exchange.ts";
import { Goose } from "./games/goose.ts";
import { Lodge, songOf } from "./games/lodge.ts";
import { LonelyBench } from "./games/lonelyBench.ts";
import { Monolith } from "./games/monolith.ts";
import { OnFire } from "./games/onFire.ts";
import { PoliceBox } from "./games/policeBox.ts";
import { Portals } from "./games/portals.ts";
import { RedPill } from "./games/redPill.ts";
import { Runes, wordFor } from "./games/runes.ts";
import { Safe } from "./games/safe.ts";
import { Saucer } from "./games/saucer.ts";
import { School } from "./games/school.ts";
import { Swamp } from "./games/swamp.ts";
import { JUMPS_AT, TimeMachine } from "./games/timeMachine.ts";
import { Trooper } from "./games/trooper.ts";
import { Urn } from "./games/urn.ts";
import { ALL_STAR } from "./sounds.ts";
import { place, Playground } from "./testing/playground.ts";

const RUNNING = 13;

beforeEach(() => {
  let seed = 7;
  vi.spyOn(Math, "random").mockImplementation(() => {
    seed = (Math.imul(seed, 48_271) >>> 0) % 2_147_483_647;
    return seed / 2_147_483_647;
  });
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("the fire", () => {
  const light = () => {
    const ground = new Playground([]);
    ground.open(new Bonfire(ground.stage, place("fire")));
    ground.stand(1, 0);
    ground.press("Kindle");
    ground.press("Rest");
    return ground;
  };

  it("sells a longer stride and refuses who cannot pay", () => {
    const ground = light();
    ground.choose(1);
    expect(ground.egg.bearing?.pace).toBe(1);
    ground.purse.refund(400, ground.you);
    ground.choose(1);
    expect(ground.purse.souls).toBe(0);
    expect(ground.egg.bearing?.pace).toBeGreaterThan(1);
  });

  it("wakes whoever rested, and their souls wait where they fell, once", () => {
    const ground = light();
    ground.purse.refund(300, ground.you);
    ground.stand(20, 5);
    ground.egg.fell!();
    expect(ground.purse.souls).toBe(0);
    ground.wait(3);
    expect(Math.hypot(ground.you.x, ground.you.z)).toBeLessThan(2);
    ground.stand(20, 5);
    expect(ground.purse.souls).toBe(300);
    ground.egg.fell!();
    ground.wait(3);
    ground.stand(-30, 0);
    ground.egg.fell!();
    ground.wait(3);
    ground.stand(20, 5);
    expect(ground.purse.souls).toBe(0);
  });
});

describe("the urn", () => {
  const lift = () => {
    const ground = new Playground([place("altar", 40, 0), place("telescope")]);
    ground.open(new Urn(ground.stage, place("altar", 40, 0), ground.lot));
    ground.stand(0, 1.6);
    ground.press("Lift the urn");
    return ground;
  };

  it("is worth souls at the altar, and slows its bearer down", () => {
    const ground = lift();
    expect(ground.egg.bearing?.pace).toBeLessThan(1);
    ground.wait(5);
    ground.stand(39, 0);
    ground.press("Give it to the patron");
    expect(ground.purse.souls).toBeGreaterThan(0);
    expect(Number(ground.notes.get("urn-record")!.work)).toBeCloseTo(5, 0);
    expect(ground.verbs).toEqual([]);
  });

  it("can be knocked out of somebody's hands, and lies there for the next one", () => {
    const ground = lift();
    const round = ground.notes.get("urn")!.work.split(":")[0];
    ground.others = [{ id: "other", name: "Other", x: 10, y: 0, z: 0 }];
    ground.as("other", () => ground.stage.notes.write("urn", `${round}:up:${Math.round(ground.clock)}`));
    ground.stand(10.8, 0);
    ground.press("Knock it out of their hands");
    ground.press("Lift the urn");
    expect(ground.egg.bearing?.pace).toBeLessThan(1);
    ground.egg.fell!();
    ground.wait(0.1);
    expect(ground.egg.bearing?.pace).toBe(1);
  });
});

describe("the trooper", () => {
  it("counts souls shot as the ring closes, and denies the rest", () => {
    const ground = new Playground([]);
    ground.open(new Trooper(ground.stage, place("trooper")));
    ground.stand(1, 0);
    for (let shot = 0; shot < 4; shot += 1) {
      ground.press("Land the last hit");
      ground.wait(1.5 * 0.94 ** shot);
      ground.press("Secure the soul");
    }
    expect(ground.kept.get("secured")).toBe("4");
    ground.press("Land the last hit");
    ground.press("Secure the soul");
    expect(ground.said.at(-1)).toBe("SOUL DENIED");
    ground.press("Land the last hit");
    ground.wait(3);
    expect(ground.said).toHaveLength(2);
  });
});

describe("the briefcase", () => {
  it("opens for the right number only, scrambles after three tries, and doubles souls while it is open", () => {
    const ground = new Playground([]);
    let luck = 1;
    const safe = ground.open(new Safe(ground.stage, place("case"), (now) => (luck = now)));
    ground.stand(1, 0);
    for (let i = 0; i < 3; i += 1) ground.press("Try the latch");
    expect(ground.said).toEqual(["SCRAMBLED"]);
    const wheels = () => safe.hud!.title.split("  ").map(Number);
    for (const wheel of [0, 1, 2]) while (wheels()[wheel] !== 6) ground.choose(wheel + 1);
    ground.press("Try the latch");
    ground.wait(0.1);
    expect(luck).toBe(2);
    ground.wait(61);
    expect(luck).toBe(1);
  });
});

describe("the goose", () => {
  const meet = () => {
    const ground = new Playground([]);
    const goose = ground.open(new Goose(ground.stage, ground.lot, { x: 0, y: 0, z: 0 }, 3));
    ground.stand(30, 0);
    return { ground, goose };
  };
  const creepUp = ({ ground }: ReturnType<typeof meet>) => {
    for (let i = 0; i < 40 && !ground.verbs.includes("Take the bell"); i += 1) {
      const goose = ground.shown.get("goose")!;
      ground.stand(goose.x + 1, goose.z);
    }
    ground.waitUntil(() => {
      const goose = ground.shown.get("goose")!;
      Object.assign(ground.you, { x: goose.x + 1, z: goose.z });
      return ground.verbs.includes("Take the bell");
    });
  };

  it("loses its bell to somebody quiet, and gives up on somebody fast", () => {
    const met = meet();
    creepUp(met);
    met.ground.press("Take the bell");
    met.ground.wait(26, () => Object.assign(met.ground.you, { vx: RUNNING, vz: 0 }));
    expect(met.ground.purse.souls).toBe(300);
    expect(met.ground.flung).toEqual([]);
  });

  it("knocks down a thief who stops, and has its bell again", () => {
    const met = meet();
    creepUp(met);
    met.ground.press("Take the bell");
    met.ground.waitUntil(() => met.ground.flung.length > 0, 5);
    expect(met.ground.purse.souls).toBe(0);
    met.ground.wait(0.1);
    expect(met.ground.shown.has("goose_bell")).toBe(true);
  });

  it("hears whoever runs at it", () => {
    const { ground } = meet();
    ground.waitUntil(() => {
      const goose = ground.shown.get("goose")!;
      const heading = headingTo(ground.you, goose);
      Object.assign(ground.you, { vx: Math.sin(heading) * RUNNING, vz: Math.cos(heading) * RUNNING });
      return ground.flung.length > 0;
    }, 10);
  });
});

describe("the school", () => {
  const enrol = () => {
    const ground = new Playground([place("sorting_hat_stand", 50, 0)]);
    const school = ground.open(new School(ground.stage, ground.lot, place("wall"), place("hat", 50, 0)));
    return { ground, school };
  };
  const runInto = (ground: Playground, speed: number) => {
    ground.stand(0, 4);
    ground.you.vz = -speed;
    ground.waitUntil(() => ground.said.length > 0, 3);
    ground.you.vz = 0;
  };

  it("sorts four consistent answers into each of the four houses", () => {
    const houses = [0, 1, 2, 3].map((house) => {
      const { ground } = enrol();
      ground.stand(51, 0);
      ground.press("Put on the hat");
      for (let question = 0; question < 4; question += 1) ground.choose(((house - question + 8) % 4) + 1);
      return ground.kept.get("house");
    });
    expect(houses).toEqual(["0", "1", "2", "3"]);
  });

  it("lets a runner through the wall and throws back whoever hesitates", () => {
    const { ground } = enrol();
    runInto(ground, RUNNING);
    expect(ground.you.z).toBeLessThan(-1);
    expect(ground.shown.has("snitch")).toBe(true);
    const other = enrol().ground;
    runInto(other, 5);
    expect(other.flung).toHaveLength(1);
    expect(other.shown.has("snitch")).toBe(false);
  });

  it("gives points to your house for the ball that tires after its darts", () => {
    const { ground } = enrol();
    ground.kept.set("house", "2");
    runInto(ground, RUNNING);
    ground.waitUntil(() => {
      const ball = ground.shown.get("snitch");
      if (ball) Object.assign(ground.you, { x: ball.x + 0.6, z: ball.z });
      return ground.verbs.includes("Catch it");
    }, 60);
    ground.press("Catch it");
    expect(Number(ground.notes.get("house-cup-2")!.work)).toBe(155);
    expect(ground.purse.souls).toBe(400);
  });
});

describe("the portals", () => {
  it("carry you through, chain, and add up to three passed tests", () => {
    const ground = new Playground([]);
    const portals = ground.open(new Portals(ground.stage, place("cube", 0, -5), ground.lot));
    ground.stand(0, -4);
    ground.press("Take the portal device");
    ground.stand(0, 0, 0);
    ground.choose(1);
    ground.stand(12, 0, 0);
    ground.choose(2);
    ground.stand(0, 0, 0);
    ground.you.vz = RUNNING;
    ground.waitUntil(() => ground.you.x > 10, 2);
    expect(ground.kept.get("tests")).toBe("1");
    for (let pass = 0; pass < 5; pass += 1) {
      ground.wait(0.4, () => Object.assign(ground.you, { vx: 0, vz: 0 }));
      ground.stand(pass % 2 ? 12 : 0, 1.7);
    }
    expect(ground.kept.get("tests")).toBe("2");
    expect(portals.bearing.pace).toBeGreaterThan(1.3);
    ground.wait(3);
    ground.stand(0, 0, 0);
    ground.you.vz = 24;
    ground.wait(2);
    expect(ground.kept.get("tests")).toBe("3");
  });

  it("do not open inside a wall", () => {
    const ground = new Playground([]);
    ground.open(new Portals(ground.stage, place("cube", 0, -5), ground.lot));
    ground.stand(0, -4);
    ground.press("Take the portal device");
    ground.walls = (_, z) => z > 0.5;
    ground.stand(0, 0, 0);
    ground.choose(1);
    expect(ground.notes.size).toBe(0);
  });
});

describe("the red pill", () => {
  const swallow = () => {
    const ground = new Playground([place("payphone", 40, 0)]);
    const pill = ground.open(new RedPill(ground.stage, place("tray"), ground.lot));
    ground.stand(1, 0);
    ground.press("Take the red pill");
    return { ground, pill };
  };

  it("ends well at the ringing phone", () => {
    const { ground, pill } = swallow();
    expect(pill.fx.matrix).toBe(1);
    ground.stand(39, 0);
    ground.press("Pick up the phone");
    expect(ground.purse.souls).toBe(600);
    expect(pill.fx.matrix).toBe(0);
  });

  it("ends badly for somebody who stands still, by a bullet or by a hand", () => {
    const { ground, pill } = swallow();
    ground.stand(-20, 10);
    ground.waitUntil(() => ground.flung.length > 0, 30);
    expect(pill.fx.matrix).toBe(0);
    expect(ground.purse.souls).toBe(0);
  });

  it("can be survived by dodging, until the call is traced", () => {
    const { ground } = swallow();
    ground.stand(-20, 10);
    ground.wait(91, (clock) => Object.assign(ground.you, { vx: Math.cos(clock * 0.5) * RUNNING, vz: Math.sin(clock * 0.5) * RUNNING }));
    expect(ground.flung).toEqual([]);
    expect(ground.said.at(-1)).toBe("CALL TRACED");
  });
});

describe("the exchange", () => {
  const trade = () => {
    const ground = new Playground([]);
    const exchange = ground.open(new Exchange(ground.stage, place("board"), place("shrine", 20, 0)));
    ground.stand(1, 0);
    return { ground, exchange };
  };

  it("has one price for everybody, never free and never absurd", () => {
    const prices = Array.from({ length: 5000 }, (_, i) => priceAt(i * 1.7, 0, 0));
    expect(Math.min(...prices)).toBeGreaterThan(50);
    expect(Math.max(...prices)).toBeLessThan(200);
  });

  it("rewards buying low, and takes a fee from who only clicks", () => {
    const { ground, exchange } = trade();
    ground.purse.refund(1000, ground.you);
    ground.choose(1);
    ground.choose(2);
    expect(ground.purse.souls).toBeLessThan(1000);
    const before = ground.purse.souls;
    ground.waitUntil(() => exchange.price < 72);
    ground.choose(1);
    ground.waitUntil(() => exchange.price > 130);
    ground.choose(2);
    expect(ground.purse.souls).toBeGreaterThan(before * 1.6);
  });

  it("goes up after pats in time with the tail", () => {
    const { ground, exchange } = trade();
    ground.stand(21, 0);
    for (let pat = 0; pat < 8; pat += 1) {
      const next = Math.ceil(ground.clock / 0.62 + 0.3) * 0.62;
      ground.wait(next - ground.clock);
      ground.press("Pat");
    }
    ground.wait(1.5);
    expect(exchange.price).toBeGreaterThan(priceAt(ground.clock, 0, 0) * 1.15);
  });
});

describe("the outhouse", () => {
  const knock = () => {
    const ground = new Playground([]);
    ground.open(new Swamp(ground.stage, place("outhouse")));
    ground.stand(1, 0);
    for (let i = 0; i < 3; i += 1) ground.press("Knock");
    return ground;
  };

  it("pays for a song sung in time", () => {
    const ground = knock();
    const from = ground.clock + 2 - 1 / 60;
    for (const [, after] of ALL_STAR) {
      ground.wait(from + after * 1.55 - ground.clock);
      ground.press("Sing");
    }
    expect(ground.said.at(-1)).toBe("YOU'RE AN ALL STAR");
    expect(ground.purse.souls).toBe(250);
  });

  it("throws out who does not sing", () => {
    const ground = knock();
    ground.wait(6);
    expect(ground.flung).toHaveLength(1);
  });
});

describe("the dog", () => {
  const sit = () => {
    const ground = new Playground([]);
    const dog = ground.open(new OnFire(ground.stage, place("dog")));
    ground.stand(1, 0);
    ground.press("Sit with the dog");
    return { ground, dog };
  };

  it("is fine with somebody who saves the coffee for later", () => {
    const { ground, dog } = sit();
    ground.wait(45.2, () => {
      const calm = dog.hud?.bars?.[1]!.share ?? 1;
      if (calm < 0.3) ground.egg.offers[0]!.press();
    });
    expect(ground.said).toEqual(["THIS WAS FINE"]);
  });

  it("is not fine with somebody who drinks it all at once", () => {
    const { ground } = sit();
    for (let i = 0; i < 9; i += 1) ground.press("Sip");
    ground.wait(45);
    expect(ground.said).toEqual(["THIS IS NOT FINE"]);
  });
});

describe("the desk", () => {
  it("cannot be beaten at first, teaches what beat you, and loses in the end", () => {
    const ground = new Playground([]);
    const desk = ground.open(new Debate(ground.stage, place("desk")));
    ground.stand(1, 0);
    const claims = new Map<string, string>();
    for (let match = 0; match < 12 && ground.purse.souls === 0; match += 1) {
      ground.press("Change their mind");
      if (match === 0) expect(desk.choices).toHaveLength(1);
      while (desk.hud) {
        const { title, lines } = desk.hud;
        const right = lines!.find(({ text }) => text === claims.get(title));
        const said = ground.said.length;
        ground.stage.say = (what, how) => {
          ground.said.push(what);
          if (what === "THE DESK ANSWERS ITSELF") claims.set(title, how);
        };
        ground.choose(Number((right ?? lines![0]!).key));
        expect(ground.said.length).toBeGreaterThanOrEqual(said);
      }
    }
    expect(ground.purse.souls).toBe(280);
  });
});

describe("the box of chocolates", () => {
  it("never repeats a filling before all of them were tasted, and one of them makes you run", () => {
    const ground = new Playground([]);
    const box = ground.open(new Chocolates(ground.stage, place("box")));
    const names = new Set<string>();
    while (names.size < 6) {
      ground.stand(1, 0);
      ground.press("Take one, unseen");
      names.add(ground.said.at(-1)!);
      if (ground.said.at(-1) === "ESPRESSO") {
        ground.wait(60, () => (ground.you.vx = RUNNING));
        expect(box.bearing.pace).toBeGreaterThan(1.7);
        ground.you.vx = 0;
        ground.wait(2);
        expect(parseInt(ground.notes.get("run-record")!.work, 10)).toBeGreaterThan(700);
      } else ground.wait(26);
    }
    expect(ground.purse.souls).toBeGreaterThan(300);
  });
});

describe("the lonely bench", () => {
  it("wants four different things", () => {
    const ground = new Playground([]);
    ground.open(new LonelyBench(ground.stage, place("snack")));
    ground.stand(1, 0);
    for (const thing of ["apple:1", "coffee:4", "book:2", "flower:9"]) {
      ground.you.holding = thing;
      ground.wait(0.1);
      ground.press("Leave it here to share");
      ground.you.holding = thing;
      ground.wait(0.1);
      expect(ground.verbs).toEqual([]);
    }
    expect(ground.usedUp).toHaveLength(4);
    expect(ground.said.at(-1)).toBe("YOU'RE BREATHTAKING");
  });
});

describe("the drain", () => {
  const look = () => {
    const ground = new Playground([]);
    ground.open(new Drain(ground.stage, place("grate"), ground.lot));
    ground.stand(1, 0, 0);
    ground.press("Look inside");
    return ground;
  };

  it("loses to somebody who faces it every time", () => {
    const ground = look();
    for (let balloon = 0; balloon < 3; balloon += 1) {
      const { x, z } = ground.shown.get("red_balloon") ?? { x: 1, z: -11 };
      ground.stand(ground.you.x, ground.you.z, headingTo(ground.you, { x, z }));
      const before = ground.shown.get("red_balloon")!.clone();
      ground.wait(3);
      expect(ground.shown.get("red_balloon")!.distanceTo(before)).toBeLessThan(0.01);
      ground.stand(before.x, before.z + 1, Math.PI);
      ground.press("Pop it");
    }
    expect(ground.purse.souls).toBe(400);
  });

  it("gets whoever turns their back", () => {
    const ground = look();
    ground.wait(6);
    expect(ground.flung).toHaveLength(1);
    expect(ground.shown.has("red_balloon")).toBe(false);
  });
});

describe("the slab", () => {
  const tap = (counts: readonly number[]) => {
    const ground = new Playground([]);
    const slab = ground.open(new Monolith(ground.stage, place("slab")));
    ground.stand(1, 0);
    for (const count of counts) {
      for (let i = 0; i < count; i += 1) {
        ground.press("Touch");
        ground.wait(0.2);
      }
      ground.wait(1);
    }
    return { ground, slab };
  };

  it("answers to one, four and nine only, with lightness", () => {
    expect(tap([1, 4, 8]).slab.bearing.gravity).toBe(1);
    const { ground, slab } = tap([1, 4, 9]);
    expect(slab.bearing.gravity).toBeLessThan(0.3);
    ground.wait(80);
    expect(slab.bearing.gravity).toBe(1);
  });
});

describe("the runes", () => {
  it("give every way its own word in any week", () => {
    for (let week = 0; week < 600; week += 1) expect(new Set([0, 1, 2, 3, 4].map((way) => wordFor(way, week).join(""))).size).toBe(5);
  });

  it("open the way that the stone shows, but not for metal", () => {
    const ground = new Playground([place("fountain", 60, 0), place("valheim_runestone", 5, 0)]);
    const runes = ground.open(new Runes(ground.stage, place("portal"), place("stone", 6, 0), ground.lot));
    ground.stand(6, 1);
    ground.press("Read the runes");
    const word = runes.hud!.title;
    ground.wait(4);
    expect(runes.hud).toBeNull();
    ground.stand(0, 2);
    const signs = runes.hud!.lines!.map(({ text }) => text);
    for (const sign of word.split("  ")) ground.choose(signs.indexOf(sign) + 1);
    ground.wait(1);
    ground.you.holding = "bucket:1";
    ground.stand(0, 0.3);
    expect(ground.said.at(-1)).toBe("YOU CANNOT TELEPORT WITH METAL");
    ground.you.holding = null;
    ground.wait(2.1);
    expect(ground.you.x).toBeGreaterThan(50);
  });
});

describe("the log", () => {
  it("is repeated from the end, longer each time, until the red room", () => {
    const ground = new Playground([]);
    const lodge = ground.open(new Lodge(ground.stage, place("sign", 100, 0), place("log", 30, 0), place("shrine")));
    for (let length = 3; length <= 6; length += 1) {
      ground.stand(1, 0);
      for (const thing of songOf(Math.floor(ground.clock / 86_400), length)) ground.choose(thing + 1);
    }
    expect(lodge.fx.wasted).toBeGreaterThan(0);
    expect(ground.notes.get("population")!.work).toBe("1");
    ground.stand(100, 1);
    ground.press("Read the small print");
    expect(ground.said.at(-1)).toBe("POPULATION 51,200");
  });
});

describe("the police box", () => {
  const open = () => {
    const ground = new Playground([place("telescope", 80, 0), place("bandstand", 0, 80), place("fountain", -80, 0)]);
    ground.open(new PoliceBox(ground.stage, place("box"), ground.lot));
    return ground;
  };
  const comeOut = (ground: Playground, parting: Parting) => {
    ground.farewell = writeParting(parting);
    ground.wait(0.1);
  };

  it("fetches its inside only for somebody near, and lets them in", () => {
    const ground = open();
    ground.stand(40, 0);
    expect(ground.prepared).toBeNull();
    ground.stand(1, 0);
    expect(ground.prepared).toBe(BOX.place);
    expect(ground.entered).toBeNull();
    ground.press("Step inside");
    expect(ground.entered).toBe(`${BOX.place}:${BOX.copy}`);
  });

  it("puts whoever flew where the box has landed, and pays for every flight they were aboard", () => {
    const ground = open();
    ground.stand(1, 0);
    ground.press("Step inside");
    comeOut(ground, { port: 0, isCrash: false, wins: [ground.clock - 500, ground.clock + 1] });
    expect(Math.hypot(ground.you.x - 80, ground.you.z)).toBeLessThan(3);
    const souls = ground.purse.souls;
    expect(souls).toBeGreaterThan(0);
    comeOut(ground, { port: 1, isCrash: false, wins: [ground.clock - 500] });
    expect(Math.hypot(ground.you.x, ground.you.z - 80)).toBeLessThan(3);
    expect(ground.purse.souls).toBe(souls);
  });

  it("throws out the crew of a crash with nothing", () => {
    const ground = open();
    comeOut(ground, { port: 2, isCrash: true, wins: [] });
    expect(Math.hypot(ground.you.x + 80, ground.you.z)).toBeLessThan(3);
    expect(ground.flung).toHaveLength(1);
    expect(ground.purse.souls).toBe(0);
  });

  it("fades in and out for people outside while it flies, and stops by itself", () => {
    const ground = open();
    const seen = new Set<boolean>();
    ground.notes.set(`${BOX.place}-${BOX.copy}-${BOX.flightNote}`, { id: "", work: writeSighting({ isUp: true, since: ground.clock }), by: "other", at: 0 });
    ground.stand(1, 0);
    ground.wait(5, () => void seen.add(ground.faded > 0.5));
    expect([...seen].toSorted()).toEqual([false, true]);
    expect(ground.verbs).toEqual(["Jump aboard, it is leaving"]);
    ground.wait(LONGEST_FLIGHT);
    expect(ground.faded).toBe(0);
    expect(ground.verbs).toEqual(["Step inside"]);
  });
});

describe("the time machine", () => {
  const arrive = () => {
    const ground = new Playground([place("telescope", 40, 0)]);
    const machine = ground.open(new TimeMachine(ground.stage, place("skid_marks"), ground.lot));
    const car = { id: TIME_MACHINE, x: 0, y: 0, z: 0, yaw: 0, speed: 0, isYours: false };
    ground.cars = [car];
    const drive = (speed: number, seconds: number) => {
      Object.assign(car, { speed, isYours: true });
      ground.you.isSeated = true;
      ground.wait(seconds);
      Object.assign(car, { speed: 0, isYours: false });
      ground.you.isSeated = false;
    };
    return { ground, machine, car, drive };
  };
  const fuel = () => {
    const all = arrive();
    all.ground.stand(0, -2.8);
    expect(all.ground.verbs).toEqual([]);
    all.ground.you.holding = "apple:1";
    all.ground.wait(0.1);
    all.ground.press("Feed Mr. Fusion");
    return all;
  };
  const leave = () => {
    const all = fuel();
    all.drive(JUMPS_AT + 0.5, 1);
    return all;
  };

  it("needs both the fuel and the whole of 88 miles per hour, held for a moment", () => {
    const { machine, drive } = arrive();
    drive(JUMPS_AT + 1, 3);
    expect(machine.bearing.hours).toBe(0);
    const fuelled = fuel();
    fuelled.drive(JUMPS_AT - 0.5, 5);
    fuelled.drive(JUMPS_AT + 0.5, 0.3);
    expect(fuelled.machine.bearing.hours).toBe(0);
    fuelled.drive(JUMPS_AT + 0.5, 1);
    expect(fuelled.machine.bearing.hours).toBeGreaterThan(0);
  });

  it("goes to the year the driver dialled, leaving fire that everybody sees", () => {
    const { ground, machine, car } = fuel();
    Object.assign(car, { speed: 5, isYours: true });
    ground.wait(0.1);
    ground.choose(3);
    car.speed = JUMPS_AT + 1;
    ground.wait(1);
    expect(machine.hud?.title).toBe("1885");
    expect(ground.notes.has("time-trail")).toBe(true);
    const watcher = new Playground([]);
    for (const [name, note] of ground.notes) watcher.notes.set(name, note);
    watcher.clock = ground.clock;
    watcher.open(new TimeMachine(watcher.stage, place("skid_marks"), watcher.lot));
    expect(watcher.stage.root.children.some(({ visible }) => visible)).toBe(true);
    watcher.wait(12);
    expect(watcher.stage.root.children.some(({ visible }) => visible)).toBe(false);
  });

  it("hides a book, and pays whoever drives it home in time", () => {
    const { ground, machine, drive } = leave();
    const book = ground.shown.get("almanac")!;
    ground.stand(book.x, book.z);
    ground.press("Take the almanac");
    drive(JUMPS_AT + 0.5, 1);
    expect(machine.bearing.hours).toBe(0);
    expect(ground.purse.souls).toBeGreaterThan(0);
    expect(Number(ground.kept.get("almanac-until"))).toBeGreaterThan(ground.clock);
  });

  it("erases who is late", () => {
    const { ground, machine } = leave();
    ground.stand(40, 0);
    ground.wait(140);
    expect(machine.bearing.head).toBeLessThan(0.6);
    ground.wait(12);
    expect(ground.said.at(-1)).toBe("ERASED FROM EXISTENCE");
    expect(ground.purse.souls).toBe(0);
  });

  it("takes lightning at four minutes past ten instead of rubbish", () => {
    const { ground } = arrive();
    ground.air.clockMinute = 22 * 60 + 4;
    ground.stand(0, -2.8);
    expect(ground.verbs).toEqual(["Hook up the cable"]);
  });

  it("reaches that speed within one block of the town", () => {
    const chassis = new Chassis(MODELS.delorean.handling, { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 });
    const road = { heightAt: () => 0, gripAt: () => 1, dragAt: () => 0, still: [], moving: [] };
    while (chassis.body.vz < JUMPS_AT && chassis.body.z < 500) chassis.drive({ drive: 1, steer: 0, isHandbrakeOn: false }, road, 1 / 60);
    expect(chassis.body.z).toBeLessThan(45);
  });
});

describe("the saucer", () => {
  const watch = () => {
    const ground = new Playground([]);
    ground.open(new Saucer(ground.stage, ground.lot, { x: 0, y: 0, z: 0 }));
    ground.stand(6, 0);
    return ground;
  };

  it("comes at night and leaves without the cow after three hits", () => {
    const ground = watch();
    expect(ground.shown.has("saucer")).toBe(false);
    ground.air.night = 1;
    for (let hit = 0; hit < 3; hit += 1) {
      ground.wait(0.1);
      const { x, y, z } = ground.shown.get("saucer")!;
      ground.flying = [{ id: `ball:${hit}`, x, y, z }];
      ground.wait(0.3);
      ground.flying = [];
    }
    expect(ground.purse.souls).toBe(450);
    ground.wait(10);
    expect(ground.shown.has("saucer")).toBe(false);
  });

  it("lifts whoever walks into the light, and throws them back", () => {
    const ground = watch();
    ground.air.night = 1;
    ground.waitUntil(() => {
      const saucer = ground.shown.get("saucer");
      if (saucer) Object.assign(ground.you, { x: saucer.x, z: saucer.z });
      return ground.flung.length > 0;
    }, 10);
    expect(ground.you.y).toBeGreaterThan(3);
  });
});

describe("the old code", () => {
  it("is heard after any number of extra first keys", () => {
    const tracker = new CodeTracker();
    const code = ["ArrowUp", "ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "KeyB"];
    expect(code.some((key) => tracker.push(key))).toBe(false);
    expect(tracker.push("KeyA")).toBe(true);
    expect(tracker.push("KeyA")).toBe(false);
  });
});
