import { z } from "zod";
import { MAX_ROBOTS } from "./meetings.js";
const RequestSchema = z.discriminatedUnion("action", [
    z.object({ action: z.literal("convene"), robots: z.array(z.string().trim().min(1)), topic: z.string().trim().min(1).max(500) }),
    z.object({ action: z.literal("read") }),
    z.object({ action: z.literal("say"), text: z.string().trim().min(1).max(4_000) }),
    z.object({ action: z.literal("dismiss"), minutes: z.boolean().default(false) }),
]);
export const MEETING_TOOL = {
    name: "office_meeting",
    description: [
        `Hold a meeting of 2 to ${MAX_ROBOTS} robots at a table in the office, for a person who asks for it. They come to the table and share one chat: each answers once in turn, hearing the others, then the round ends by itself.`,
        'action "convene": robots (names, room titles or thread ids) and topic, which is also the first question. "read": the chat so far. "say": one more message from the person, which starts one more round. "dismiss": everybody goes back; minutes=true also writes minutes, which reach each thread with its next message.',
        "Every round costs each robot one turn, so say only what the person wants said. Busy robots stay at their desks and join when they are free. Only robots this person may write to can be called.",
    ].join("\n"),
    inputSchema: {
        type: "object",
        properties: {
            action: { type: "string", enum: ["convene", "read", "say", "dismiss"] },
            robots: { type: "array", items: { type: "string" }, minItems: 2, maxItems: MAX_ROBOTS, description: "For convene." },
            topic: { type: "string", description: "For convene, up to 500 characters." },
            text: { type: "string", description: "For say, up to 4000 characters." },
            minutes: { type: "boolean", description: "For dismiss: also write minutes." },
        },
        required: ["action"],
        additionalProperties: false,
    },
};
function describe({ topic, robots, messages, isTalking }) {
    return {
        topic,
        robots: robots.map(({ name, state }) => ({ name, state })),
        chat: messages.map(({ author, text }) => `${author}: ${text}`),
        isRoundOver: !isTalking,
    };
}
export async function holdMeeting(meetings, person, args) {
    const request = RequestSchema.safeParse(args);
    if (!request.success) {
        return { ok: false, errorMessage: request.error.issues.map(({ path, message }) => `${path.join(".")}: ${message}`).join("; ") };
    }
    const own = meetings.listFor(person).find(({ convenerId }) => convenerId === person.id);
    try {
        if (request.data.action === "convene") {
            if (own)
                throw new Error(`${person.name} already holds a meeting. Dismiss it first.`);
            const { robots, topic } = request.data;
            return { ok: true, data: describe(meetings.convene({ convener: person, topic, names: robots, tableId: null })) };
        }
        if (!own)
            throw new Error(`${person.name} holds no meeting now.`);
        if (request.data.action === "read")
            return { ok: true, data: describe(own) };
        if (request.data.action === "say") {
            meetings.say(person, own.id, request.data.text);
            return { ok: true, data: { note: "The round has started. Read the chat in a while." } };
        }
        return { ok: true, data: { minutes: await meetings.dismiss(person, own.id, request.data.minutes) } };
    }
    catch (error) {
        return { ok: false, errorMessage: error instanceof Error ? error.message : String(error) };
    }
}
