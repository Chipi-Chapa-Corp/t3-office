import os from "node:os";
import path from "node:path";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import {
  CALL_RECORDINGS_DIRECTORY,
  TURNS_FILE,
  UTTERANCES_FILE,
  listRecordedDays,
  readRecords,
  type TurnRecord,
  type UtteranceOutcome,
  type UtteranceRecord,
} from "./callRecorder.ts";
import { hideOrdinaryWords, mentionsWakeLikeWord } from "./hotwords.ts";

const MIN_WORD_MS = 400;
const RETRY_WINDOW_MS = 10_000;
const SLOW_ANSWER_MS = 10_000;
const REPLAY_CONTEXT_MS = 30_000;

export interface SuspectedMiss {
  readonly utterance: UtteranceRecord;
  readonly reason: string;
}

export interface ReplayUtterance {
  readonly speaker: string;
  readonly startMs: number;
  readonly endMs: number;
  readonly endpointMs: number;
  readonly sttMs: number;
  readonly text: string | null;
  readonly outcome: UtteranceOutcome;
}

export interface ReplayCase {
  readonly name: string;
  readonly utterances: readonly ReplayUtterance[];
}

export interface Percentiles {
  readonly count: number;
  readonly p50: number;
  readonly p90: number;
  readonly max: number;
}

export interface CallReport {
  readonly outcomes: Readonly<Partial<Record<UtteranceOutcome, number>>>;
  readonly stages: Readonly<Record<string, Percentiles | null>>;
  readonly misses: readonly SuspectedMiss[];
  readonly slowTurns: readonly TurnRecord[];
}

function percentiles(values: readonly (number | null)[]): Percentiles | null {
  const sorted = values.filter((value) => value !== null).sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const at = (share: number) => sorted[Math.ceil(sorted.length * share) - 1]!;
  return { count: sorted.length, p50: at(0.5), p90: at(0.9), max: at(1) };
}

function missReason(utterance: UtteranceRecord, all: readonly UtteranceRecord[]): string | null {
  const { outcome, speakerId, startedAt, speechEndedAt } = utterance;
  if (outcome === "stt_failed") return "распознавание упало";
  if (outcome === "recall") return "позвал ещё раз, пока Вахтёр уже слушал: сигнал не заметили";
  const isUnheard =
    outcome === "ignore" ||
    outcome === "echo" ||
    outcome === "stt_empty" ||
    outcome === "stt_noise" ||
    outcome === "too_quiet" ||
    outcome === "too_short";
  if (!isUnheard) return null;
  if (utterance.text !== null && mentionsWakeLikeWord(utterance.text)) {
    return "в тексте есть слово, похожее на обращение";
  }
  const isRetried = all.some(
    (next) =>
      next.speakerId === speakerId &&
      next.outcome === "wake" &&
      next.startedAt > startedAt &&
      next.startedAt - speechEndedAt < RETRY_WINDOW_MS,
  );
  if (isRetried) return "тот же человек сразу позвал снова, и сработало";
  if (outcome === "stt_empty" && speechEndedAt - startedAt >= MIN_WORD_MS) {
    return "громкая речь без распознанного текста";
  }
  return null;
}

export function analyzeCall(
  utterances: readonly UtteranceRecord[],
  turns: readonly TurnRecord[],
): CallReport {
  const outcomes: Partial<Record<UtteranceOutcome, number>> = {};
  const misses: SuspectedMiss[] = [];
  for (const utterance of utterances) {
    outcomes[utterance.outcome] = (outcomes[utterance.outcome] ?? 0) + 1;
    const reason = missReason(utterance, utterances);
    if (reason) misses.push({ utterance, reason });
  }
  const answered = turns.filter((turn) => turn.outcome === "answered");
  return {
    outcomes,
    stages: {
      "конец речи → конец фразы": percentiles(utterances.map((u) => u.endpointMs)),
      "распознавание": percentiles(utterances.map((u) => u.sttMs)),
      "конец речи → команда принята": percentiles(turns.map((t) => t.speechToSubmitMs)),
      "принята → ушла в тред": percentiles(turns.map((t) => t.submitToSentMs)),
      "тред → первый текст": percentiles(answered.map((t) => t.sentToFirstTextMs)),
      "первый текст → звук": percentiles(answered.map((t) => t.firstTextToAudioMs)),
      "конец речи → начало ответа": percentiles(answered.map((t) => t.totalMs)),
    },
    misses,
    slowTurns: turns.filter(
      (turn) => turn.outcome === "failed" || (turn.totalMs !== null && turn.totalMs > SLOW_ANSWER_MS),
    ),
  };
}

export function toReplayCase(id: string, utterances: readonly UtteranceRecord[]): ReplayCase {
  const target = utterances.find((utterance) => utterance.id === id);
  if (!target) throw new Error(`No recorded utterance ${id}`);
  const nearby = utterances
    .filter((utterance) => Math.abs(utterance.startedAt - target.startedAt) <= REPLAY_CONTEXT_MS)
    .sort((a, b) => a.startedAt - b.startedAt);
  const origin = nearby[0]!.startedAt;
  const speakers = [...new Set(nearby.map((utterance) => utterance.speakerId))];
  return {
    name: "",
    utterances: nearby.map((utterance) => ({
      speaker: String.fromCharCode(65 + speakers.indexOf(utterance.speakerId)),
      startMs: utterance.startedAt - origin,
      endMs: utterance.speechEndedAt - origin,
      endpointMs: utterance.endpointMs,
      sttMs: utterance.sttMs ?? 0,
      text: utterance.text === null ? null : hideOrdinaryWords(utterance.text),
      outcome: utterance.outcome,
    })),
  };
}

function formatReport(report: CallReport, directory: string): string {
  const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} с`;
  const audioPath = ({ id, startedAt }: UtteranceRecord) => {
    const file = path.join(directory, new Date(startedAt).toISOString().slice(0, 10), `${id}.wav`);
    return existsSync(file) ? file : "звук уже удалён";
  };
  return [
    "Исходы фраз:",
    ...Object.entries(report.outcomes).map(([outcome, count]) => `  ${outcome}: ${count}`),
    "",
    "Задержки (медиана / 90% / максимум):",
    ...Object.entries(report.stages).map(([stage, values]) =>
      values
        ? `  ${stage}: ${seconds(values.p50)} / ${seconds(values.p90)} / ${seconds(values.max)} (${values.count})`
        : `  ${stage}: нет данных`,
    ),
    "",
    `Возможные промахи: ${report.misses.length}`,
    ...report.misses.map(
      ({ utterance, reason }) =>
        `  ${new Date(utterance.startedAt).toLocaleString("ru-RU")} ${utterance.speakerName} [${utterance.outcome}, ${utterance.phase}] ${reason}\n    «${utterance.text ?? ""}»\n    ${utterance.id}  ${audioPath(utterance)}`,
    ),
    "",
    `Медленные и упавшие ответы: ${report.slowTurns.length}`,
    ...report.slowTurns.map((turn) => `  ${JSON.stringify(turn)}`),
  ].join("\n");
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      dir: { type: "string" },
      days: { type: "string" },
      json: { type: "boolean" },
      export: { type: "string" },
    },
  });
  const stateFile =
    process.env.T3_OFFICE_STATE_FILE ?? path.join(os.homedir(), ".config", "t3-office", "hosts.json");
  const directory = values.dir ?? path.join(path.dirname(stateFile), CALL_RECORDINGS_DIRECTORY);
  const allDays = await listRecordedDays(directory);
  const days = values.days ? allDays.slice(-Number(values.days)) : allDays;
  const read = async <T>(file: string) =>
    (await Promise.all(days.map((day) => readRecords<T>(path.join(directory, day, file))))).flat();
  const [utterances, turns] = await Promise.all([
    read<UtteranceRecord>(UTTERANCES_FILE),
    read<TurnRecord>(TURNS_FILE),
  ]);
  const output = values.export
    ? JSON.stringify(toReplayCase(values.export, utterances), null, 2)
    : values.json
      ? JSON.stringify(analyzeCall(utterances, turns), null, 2)
      : formatReport(analyzeCall(utterances, turns), directory);
  process.stdout.write(`${output}\n`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
