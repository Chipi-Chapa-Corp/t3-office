import { z } from "zod";
import type { Person } from "./launchPermissions.ts";
import { type CallResult, QUICK_ANSWER_MS, type RobotCalls } from "./robotCalls.ts";

const RequestSchema = z.object({
  threadId: z.string().trim().min(1),
  person: z.string().trim().min(1),
  about: z.string().trim().min(1).max(200),
  context: z.string().trim().max(2_000).default(""),
  choices: z.array(z.string().trim().min(1).max(80)).max(4).default([]),
});

export const CALL_PERSON_TOOL = {
  name: "office_call_person",
  description: [
    "Call one person who is in the office now: your robot raises a hand, walks over to them and shows your question, which only they see. It interrupts a person, so call only when you cannot go on without their decision; everything else belongs in your chat.",
    `Returns within ${QUICK_ANSWER_MS / 1_000} seconds. Status "answered" carries the answer. Status "waiting" means the person has not answered yet: do not poll or call again, end your turn or do other work, and the answer comes to your thread as a message. Any other status says why there is no answer.`,
  ].join("\n"),
  inputSchema: {
    type: "object",
    properties: {
      threadId: { type: "string", description: "Your own T3 thread id: the value of the T3CODE_THREAD_ID environment variable." },
      person: { type: "string", description: "Name of the person, as office_people shows it." },
      about: { type: "string", description: "The question in one sentence, up to 200 characters, clear without your chat." },
      context: { type: "string", description: "Optional: what the person must know to decide, up to 2000 characters." },
      choices: { type: "array", items: { type: "string" }, maxItems: 4, description: "Optional: up to 4 short answers to choose from. The person can always answer in their own words." },
    },
    required: ["threadId", "person", "about"],
    additionalProperties: false,
  },
};

const NOTES: Record<CallResult["status"], string> = {
  answered: "The person answered.",
  waiting: "Your robot is with the person or waits with a raised hand. The answer will come to your thread as a message. Do not poll.",
  later: "The person asks you to come back later. Do not call again for at least half an hour.",
  no_answer: "The person did not answer. Write the question in your chat.",
  not_here: "This person is not in the office. Write the question in your chat.",
  do_not_disturb: "This person does not want to be disturbed now. Write the question in your chat.",
  no_room: "Only agents with a room on the office map can call, and this thread has none.",
  busy: "Several agents already wait for this person. Write the question in your chat.",
  too_often: "You called somebody recently. Nobody was called.",
  interrupted: "T3 Office is restarting. Call again in a minute if you still need the answer.",
};

function findPeople(people: readonly Person[], name: string): readonly Person[] {
  const wanted = name.toLowerCase();
  const exact = people.filter((person) => person.name.trim().toLowerCase() === wanted);
  return exact.length > 0 ? exact : people.filter((person) => person.name.toLowerCase().includes(wanted));
}

export async function callPerson(robotCalls: RobotCalls, people: readonly Person[], hostId: string, args: unknown) {
  const request = RequestSchema.safeParse(args);
  if (!request.success) {
    return { ok: false, errorMessage: request.error.issues.map(({ path, message }) => `${path.join(".")}: ${message}`).join("; ") };
  }
  const found = findPeople(people, request.data.person);
  if (found.length > 1) {
    return { ok: false, errorMessage: `Several people match "${request.data.person}": ${found.map(({ name }) => name).join(", ")}.` };
  }
  const [person] = found;
  const result: CallResult = person ? await robotCalls.callPerson({ ...request.data, hostId, person }) : { status: "not_here" };
  return { ok: true, data: { ...result, note: NOTES[result.status], ...(result.status === "not_here" && { peopleHere: people.map(({ name }) => name) }) } };
}
