export type SupervisorMessage = "start" | "release";
export type WorkerMessage = "ready" | "started" | "released";
export declare const STANDBY_ENV = "T3_OFFICE_STANDBY";
export declare const isStandby: boolean;
export declare function waitForPreviousVersion(): Promise<void>;
export declare function announceStarted(release: () => void): void;
