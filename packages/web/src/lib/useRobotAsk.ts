import type { AskAnswers, AskQuestion, ClientMessage, RobotCall, ZoneAsk } from "@t3-office/protocol";
import { useCallback, useEffect, useMemo, useState } from "react";

export type AskOption = AskQuestion["options"][number];

export interface RobotAsk extends ZoneAsk {
  readonly question: AskQuestion | null;
  readonly isVisiting: boolean;
  readonly picked: readonly string[];
  readonly isAnsweringInWords: boolean;
  pick(option: AskOption): void;
  confirm(): void;
  answerInWords(text: string): boolean;
  startWords(): void;
  stopWords(): void;
  sendBack(): void;
}

interface Progress {
  readonly askId: string;
  readonly answers: AskAnswers;
  readonly picked: readonly string[];
  readonly isAnsweringInWords: boolean;
}

function startOf(askId: string): Progress {
  return { askId, answers: {}, picked: [], isAnsweringInWords: false };
}

function isAnswered(shown: ZoneAsk | null, { answers }: Progress): boolean {
  return shown !== null && shown.ask.kind !== "approval" && shown.ask.questions.every(({ id }) => id in answers);
}

export function useRobotAsk(
  asks: readonly ZoneAsk[],
  calls: readonly RobotCall[],
  selfId: string | null,
  activeZoneId: string | null,
  send: (message: ClientMessage) => boolean,
): RobotAsk | null {
  const visitor = calls.find(({ personId, visit }) => personId === selfId && visit !== null);
  const shown = asks.find(({ zoneId }) => zoneId === activeZoneId) ?? asks.find(({ zoneId }) => zoneId === visitor?.zoneId) ?? null;
  const askId = shown?.ask.id ?? "";
  const [saved, setSaved] = useState<Progress>(() => startOf(askId));
  const progress = saved.askId === askId ? saved : startOf(askId);

  useEffect(() => {
    setSaved((current) => (current.askId !== askId || isAnswered(shown, current) ? startOf(askId) : current));
  }, [askId, shown]);

  const answer = useCallback(
    (question: AskQuestion, given: string | string[]): boolean => {
      if (!shown || shown.ask.kind === "approval") return false;
      const answers = { ...progress.answers, [question.id]: given };
      const isLast = shown.ask.questions.every(({ id }) => id in answers);
      if (isLast && !send({ type: "answer_ask", askId, answers })) return false;
      setSaved({ ...startOf(askId), answers });
      return true;
    },
    [askId, progress.answers, send, shown],
  );

  return useMemo(() => {
    if (!shown) return null;
    const { ask, zoneId } = shown;
    const question = ask.kind === "approval" ? null : (ask.questions.find(({ id }) => !(id in progress.answers)) ?? null);
    if (ask.kind !== "approval" && !question) return null;
    const { picked, isAnsweringInWords } = progress;
    const setWords = (isOn: boolean) => setSaved({ ...progress, isAnsweringInWords: isOn });
    return {
      zoneId,
      ask,
      question,
      picked,
      isAnsweringInWords,
      isVisiting: visitor?.zoneId === zoneId,
      pick: ({ label, value = label }) => {
        if (!question) return;
        if (!question.multiSelect) answer(question, value);
        else setSaved({ ...progress, picked: picked.includes(value) ? picked.filter((one) => one !== value) : [...picked, value] });
      },
      confirm: () => question && answer(question, [...picked]),
      answerInWords: (text) => question !== null && answer(question, text),
      startWords: () => setWords(true),
      stopWords: () => setWords(false),
      sendBack: () => send({ type: "send_robot_back", askId: ask.id }),
    };
  }, [answer, progress, send, shown, visitor?.zoneId]);
}
