export const STANDBY_ENV = "T3_OFFICE_STANDBY";
export const isStandby = process.env[STANDBY_ENV] === "1";
function send(message) {
    process.send(message);
}
function onSupervisorMessage(expected, run) {
    process.on("message", (message) => {
        if (message === expected)
            run();
    });
}
export function waitForPreviousVersion() {
    return new Promise((resolve) => {
        onSupervisorMessage("start", resolve);
        send("ready");
    });
}
export function announceStarted(release) {
    onSupervisorMessage("release", () => {
        release();
        send("released");
    });
    send("started");
}
