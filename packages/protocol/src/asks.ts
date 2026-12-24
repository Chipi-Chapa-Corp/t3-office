import { z } from "zod";

export const AskQuestionSchema = z.object({
  id: z.string(),
  header: z.string(),
  question: z.string(),
  options: z.array(z.object({ label: z.string(), description: z.string(), value: z.string().optional() })),
  multiSelect: z.boolean().default(false),
  allowCustomAnswer: z.boolean().default(true),
});
export type AskQuestion = z.infer<typeof AskQuestionSchema>;

export const QuestionAskSchema = z.object({
  kind: z.literal("question"),
  id: z.string(),
  questions: z.array(AskQuestionSchema).min(1),
});

export const ApprovalAskSchema = z.object({
  kind: z.literal("approval"),
  id: z.string(),
  prompt: z.string(),
});

export const CallAskSchema = QuestionAskSchema.extend({ kind: z.literal("call"), context: z.string() });

export const AskSchema = z.discriminatedUnion("kind", [QuestionAskSchema, ApprovalAskSchema, CallAskSchema]);
export type Ask = z.infer<typeof AskSchema>;

export const AskAnswersSchema = z.record(z.string(), z.union([z.string(), z.array(z.string())]));
export type AskAnswers = z.infer<typeof AskAnswersSchema>;

export const RobotVisitSchema = z.object({ x: z.number(), y: z.number(), since: z.number() });
export type RobotVisit = z.infer<typeof RobotVisitSchema>;

export const RobotCallSchema = z.object({
  zoneId: z.string(),
  personId: z.string(),
  visit: RobotVisitSchema.nullable(),
});
export type RobotCall = z.infer<typeof RobotCallSchema>;

export const ZoneAskSchema = z.object({ zoneId: z.string(), ask: AskSchema });
export type ZoneAsk = z.infer<typeof ZoneAskSchema>;

export const AnswerAskSchema = z.object({
  type: z.literal("answer_ask"),
  askId: z.string(),
  answers: AskAnswersSchema,
});

export const SendRobotBackSchema = z.object({ type: z.literal("send_robot_back"), askId: z.string() });

export const SetDoNotDisturbSchema = z.object({ type: z.literal("set_do_not_disturb"), active: z.boolean() });

export const RobotCallsSchema = z.object({ type: z.literal("robot_calls"), calls: z.array(RobotCallSchema) });

export const AsksForYouSchema = z.object({ type: z.literal("asks_for_you"), asks: z.array(ZoneAskSchema) });
