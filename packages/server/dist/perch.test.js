import { expect, it } from "vitest";
import { startOfficeServer } from "./index.js";
import { TestSocket } from "./testSocket.js";
it("somebody dancing on a car goes on dancing while it drives, is seen there by those who come later, and stops to walk", async () => {
    const office = await startOfficeServer({ port: 0 });
    const enter = async (name) => {
        const socket = await TestSocket.connect(office.port);
        socket.send({ type: "join", name });
        return { socket, welcome: await socket.waitFor("welcome") };
    };
    const { socket, welcome: { selfId } } = await enter("Ann");
    const roof = { vehicle: "trip-12-7345123-0", ahead: -0.4, side: 0.1 };
    const move = async (x, perch) => {
        socket.send({ type: "move", x, y: 400, facing: "down", elev: perch ? 1.4 : 0, perch });
        return (await socket.waitFor("avatar_updated", ({ avatar }) => avatar.id === selfId && avatar.x === x)).avatar;
    };
    await move(600, roof);
    socket.send({ type: "take_stance", stance: "dance" });
    await socket.waitFor("avatar_updated", ({ avatar }) => avatar.stance === "dance");
    expect(await move(640, roof)).toMatchObject({ perch: roof, stance: "dance" });
    const late = await enter("Bob");
    expect(late.welcome.avatars.find(({ id }) => id === selfId)).toMatchObject({ perch: roof, stance: "dance" });
    expect(await move(650, { ...roof, ahead: 0.2 })).toMatchObject({ stance: null });
    expect(await move(700, null)).toMatchObject({ perch: null });
    for (const one of [socket, late.socket])
        one.close();
    await office.close();
});
