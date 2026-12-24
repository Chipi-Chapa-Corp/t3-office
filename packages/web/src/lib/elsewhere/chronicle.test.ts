import type { Chronicle, ElsewhereRequest } from "@t3-office/protocol";
import { describe, expect, it } from "vitest";
import { ElsewhereStore } from "./chronicle.ts";

const AT = { x: 0, y: 0, floor: 1, facing: "up" } as const;
const enter = (copy: string) => ({ type: "enter_elsewhere", place: "landings", copy, brief: "", at: AT }) as const;
const chronicle = (copy: string, visit = 0): Chronicle => ({ place: "landings", copy, brief: "", visit, deeds: [] });
const told = (copy: string, what: string, visit = 0) => ({ type: "deed_told", place: "landings", copy, visit, deed: { who: "ann", what, at: 1 } }) as const;

describe("what a client knows of the place it is in", () => {
  it("hears only its own copy, and nothing of the copy it has just left", () => {
    const store = new ElsewhereStore(() => undefined);
    store.enter(enter("one"));
    store.hear({ type: "chronicle_opened", chronicle: chronicle("one") });
    store.hear(told("one", "down"));
    store.hear(told("two", "up"));
    expect(store.read().map(({ what }) => what)).toEqual(["down"]);
    store.enter(enter("two"));
    expect(store.read()).toEqual([]);
    store.hear({ type: "chronicle_opened", chronicle: chronicle("one") });
    expect(store.brief).toBeNull();
  });

  it("forgets deeds of the visit before, and tells nothing before it knows the visit", () => {
    const sent: ElsewhereRequest[] = [];
    const store = new ElsewhereStore((request) => sent.push(request));
    store.enter(enter("one"));
    store.tell("early");
    store.hear({ type: "chronicle_opened", chronicle: chronicle("one", 4) });
    store.hear(told("one", "late", 3));
    store.tell("now");
    expect(store.read()).toEqual([]);
    expect(sent.map(({ type }) => type)).toEqual(["enter_elsewhere", "tell_deed"]);
    expect(sent[1]).toMatchObject({ visit: 4, what: "now" });
  });

  it("finds its place again after a reload", () => {
    const store = new ElsewhereStore(() => undefined);
    store.settle({ place: "landings", copy: "one" });
    store.hear({ type: "chronicle_opened", chronicle: { ...chronicle("one"), deeds: [{ who: "ann", what: "down", at: 1 }] } });
    expect(store.read()).toHaveLength(1);
    store.settle(null);
    expect(store.where).toBeNull();
    expect(store.read()).toEqual([]);
  });
});
