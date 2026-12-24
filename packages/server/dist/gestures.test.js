import { expect, it } from "vitest";
import { HAND_WAITS_MS } from "@t3-office/protocol";
import { Gestures, WITHIN_REACH } from "./gestures.js";
import { startOfficeServer } from "./index.js";
import { TestSocket } from "./testSocket.js";
const person = (id, x) => ({ id, x, y: 0, holdingMop: false, carriedFurnitureKind: null, carriedAgentZoneId: null });
const [ann, bob, far] = [person("ann", 0), person("bob", WITHIN_REACH - 1), person("far", WITHIN_REACH * 3)];
const PEOPLE = [ann, bob, far];
it("a high five needs two hands near each other within a few seconds", () => {
    const gestures = new Gestures();
    expect(gestures.make(ann, "highFive", PEOPLE, 0)).toMatchObject([{ avatarId: "ann", partnerId: null }]);
    expect(gestures.make(far, "highFive", PEOPLE, 600)).toMatchObject([{ avatarId: "far", partnerId: null }]);
    expect(gestures.make(bob, "highFive", PEOPLE, 1_000)).toMatchObject([
        { avatarId: "bob", partnerId: "ann", at: 1_000 },
        { avatarId: "ann", partnerId: "bob", at: 1_000 },
    ]);
    expect(gestures.make(bob, "highFive", PEOPLE, 2_000)).toMatchObject([{ partnerId: null }]);
    expect(gestures.make(ann, "highFive", PEOPLE, 2_000 + HAND_WAITS_MS)).toMatchObject([{ partnerId: null }]);
});
it("a hand that went on to do something else no longer waits", () => {
    const gestures = new Gestures();
    gestures.make(ann, "highFive", PEOPLE, 0);
    gestures.make(ann, "wave", PEOPLE, 600);
    expect(gestures.make(bob, "highFive", PEOPLE, 1_000)).toMatchObject([{ partnerId: null }]);
});
it("nobody gestures with full hands or faster than a person can", () => {
    const gestures = new Gestures();
    expect(gestures.make({ ...ann, holdingMop: true }, "clap", PEOPLE, 0)).toEqual([]);
    expect(gestures.make(ann, "clap", PEOPLE, 0)).toHaveLength(1);
    expect(gestures.make(ann, "clap", PEOPLE, 100)).toEqual([]);
});
it("everybody in the office sees who waved, and both hands of a high five", async () => {
    const office = await startOfficeServer({ port: 0 });
    const enter = async (name) => {
        const socket = await TestSocket.connect(office.port);
        socket.send({ type: "join", name });
        return { socket, id: (await socket.waitFor("welcome")).selfId };
    };
    const [first, second, watcher] = [await enter("Ann"), await enter("Bob"), await enter("Cat")];
    for (const { socket } of [first, second])
        socket.send({ type: "move", x: 600, y: 400, facing: "down" });
    await watcher.socket.waitFor("avatar_updated", ({ avatar }) => avatar.id === second.id);
    first.socket.send({ type: "gesture", gesture: "highFive" });
    await watcher.socket.waitFor("gestured", ({ avatarId, partnerId }) => avatarId === first.id && partnerId === null);
    second.socket.send({ type: "gesture", gesture: "highFive" });
    await watcher.socket.waitFor("gestured", ({ avatarId, partnerId }) => avatarId === second.id && partnerId === first.id);
    await watcher.socket.waitFor("gestured", ({ avatarId, partnerId }) => avatarId === first.id && partnerId === second.id);
    for (const { socket } of [first, second, watcher])
        socket.close();
    await office.close();
});
it("somebody on the floor stays there while looking around, is seen by those who come later, and gets up to walk", async () => {
    const office = await startOfficeServer({ port: 0 });
    const enter = async (name) => {
        const socket = await TestSocket.connect(office.port);
        socket.send({ type: "join", name });
        return { socket, welcome: await socket.waitFor("welcome") };
    };
    const { socket, welcome: { selfId } } = await enter("Ann");
    const move = async (x, facing, stance) => {
        socket.send({ type: "move", x, y: 400, facing });
        const { avatar } = await socket.waitFor("avatar_updated", ({ avatar }) => avatar.id === selfId && avatar.x === x && avatar.facing === facing);
        expect(avatar.stance).toBe(stance);
    };
    const take = async (stance, becomes) => {
        socket.send({ type: "take_stance", stance });
        await socket.waitFor("avatar_updated", ({ avatar }) => avatar.id === selfId && avatar.stance === becomes);
    };
    await move(600, "up", null);
    await take("floor", "floor");
    await move(600, "left", "floor");
    const late = await enter("Bob");
    expect(late.welcome.avatars.find(({ id }) => id === selfId)?.stance).toBe("floor");
    await take("dance", "dance");
    await take("dance", null);
    await take("floor", "floor");
    await move(620, "right", null);
    for (const one of [socket, late.socket])
        one.close();
    await office.close();
});
