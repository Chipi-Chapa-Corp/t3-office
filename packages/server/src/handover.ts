export type SupervisorMessage = "start" | "release";
export type WorkerMessage = "ready" | "started" | "released";

export const STANDBY_ENV = "T3_OFFICE_STANDBY";
export const isStandby = process.env[STANDBY_ENV] === "1";

function send(message: WorkerMessage): void {
  process.send!(message);
}

function onSupervisorMessage(expected: SupervisorMessage, run: () => void): void {
  process.on("message", (message: SupervisorMessage) => {
    if (message === expected) run();
  });
}

export function waitForPreviousVersion(): Promise<void> {
  return new Promise((resolve) => {
    onSupervisorMessage("start", resolve);
    send("ready");
  });
}

export function announceStarted(release: () => void): void {
  onSupervisorMessage("release", () => {
    release();
    send("released");
  });
  send("started");
}
