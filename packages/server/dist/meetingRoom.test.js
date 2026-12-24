import { beforeEach, describe, expect, it } from "vitest";
import { MAX_FOLLOW_UPS, MeetingRoom } from "./meetingRoom.js";
describe("a meeting of robots", () => {
    let room;
    let busy;
    let asked;
    let answer;
    const speakers = () => asked.map(({ name }) => name);
    const chat = () => room.state.messages.map(({ author, text }) => `${author}: ${text}`);
    beforeEach(() => {
        busy = new Set();
        asked = [];
        answer = (name) => `${name} agrees`;
        room = new MeetingRoom({
            topic: "Release",
            convenerId: "ann",
            convenerName: "Ann",
            tableId: "table",
            robots: ["Red", "Green", "Blue"].map((name) => ({ hostId: "host", threadId: name, zoneId: name, name })),
        }, {
            findPlace: (taken) => ({ x: taken.length, y: 0, seatSlot: taken.length }),
            isBusy: async ({ name }) => busy.has(name),
            ask: async ({ name }, text, signal) => {
                asked.push({ name, text });
                return answer(name, text, signal);
            },
        }, () => { });
    });
    it("goes round once per message, everybody hearing who said what before them", async () => {
        await room.say("Ann", "Ship today?");
        expect(chat()).toEqual(["Ann: Ship today?", "Red: Red agrees", "Green: Green agrees", "Blue: Blue agrees"]);
        expect(asked[2].text).toContain("Ann: Ship today?\n\nRed: Red agrees\n\nGreen: Green agrees");
        await room.inviteBusy();
        expect(asked).toHaveLength(3);
        await room.say("Ann", "Who does it?");
        expect(asked).toHaveLength(6);
        expect(asked[3].text).toContain("Green: Green agrees\n\nBlue: Blue agrees\n\nAnn: Who does it?");
        expect(asked[3].text).not.toContain("Ship today?");
    });
    it("keeps silent robots out of the chat", async () => {
        answer = (name) => (name === "Green" ? "PASS" : "Yes");
        await room.say("Ann", "Ship today?");
        expect(chat()).toEqual(["Ann: Ship today?", "Red: Yes", "Blue: Yes"]);
    });
    it("ends by itself even when robots keep asking each other", async () => {
        answer = (name) => `Hm\nASK ${name === "Red" ? "Green" : "Red"}: why?`;
        await room.say("Ann", "Ship today?");
        expect(speakers()).toEqual(["Red", "Green", "Blue", "Red", "Green"]);
        expect(speakers()).toHaveLength(3 + MAX_FOLLOW_UPS);
        expect(asked[3].text).toContain("Green asks you: why?");
    });
    it("does not disturb a busy robot and lets it catch up once it is free", async () => {
        busy.add("Green");
        await room.say("Ann", "Ship today?");
        expect(speakers()).toEqual(["Red", "Blue"]);
        expect(room.state.robots.map(({ state }) => state)).toEqual(["listening", "busy", "listening"]);
        expect(room.state.robots.map(({ place }) => place?.seatSlot ?? null)).toEqual([0, null, 1]);
        await room.inviteBusy();
        expect(speakers()).toEqual(["Red", "Blue"]);
        busy.clear();
        await room.inviteBusy();
        expect(speakers()).toEqual(["Red", "Blue", "Green"]);
        expect(asked[2].text).toContain("Blue: Blue agrees");
        expect(room.state.robots[1].place?.seatSlot).toBe(2);
    });
    it("asks nobody twice when a person adds something during the round", async () => {
        let added;
        answer = (name) => {
            if (name === "Red" && !added)
                added = room.say("Ann", "And test it");
            return "Yes";
        };
        await room.say("Ann", "Ship today?");
        await added;
        expect(speakers()).toEqual(["Red", "Green", "Blue", "Red"]);
    });
    it("goes on when a robot fails", async () => {
        answer = (name) => (name === "Red" ? Promise.reject(new Error("offline")) : "Yes");
        await room.say("Ann", "Ship today?");
        expect(chat()).toEqual(["Ann: Ship today?", "Green: Yes", "Blue: Yes"]);
        expect(room.state.robots[0].state).toBe("failed");
    });
    it("stops at once when dismissed, and then writes minutes with one robot", async () => {
        answer = (name, _, signal) => name === "Red" ? "Yes" : new Promise((_, reject) => signal.addEventListener("abort", () => reject(new Error("dismissed"))));
        const talk = room.say("Ann", "Ship today?");
        while (asked.length < 2)
            await Promise.resolve();
        await room.dismiss();
        await talk;
        expect(speakers()).toEqual(["Red", "Green"]);
        busy.add("Red");
        answer = () => "We ship.";
        expect(await room.writeMinutes()).toBe("We ship.");
        expect(speakers()).toEqual(["Red", "Green", "Green"]);
        expect(room.state.minutes).toBe("We ship.");
    });
    it("charges nobody for the minutes of a meeting where no robot spoke", async () => {
        expect(await room.writeMinutes()).toBeNull();
        expect(asked).toEqual([]);
    });
});
