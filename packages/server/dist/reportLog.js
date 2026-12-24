import fs from "node:fs";
import { readRequestBody } from "./requestBody.js";
const MAX_REPORT_BYTES = 16 * 1024;
export class ReportLog {
    #file;
    #keep;
    #reports = [];
    constructor(file, keep) {
        this.#file = file;
        this.#keep = keep;
        if (file && fs.existsSync(file))
            this.#reports = JSON.parse(fs.readFileSync(file, "utf8"));
    }
    record(report) {
        this.#reports = this.#keep([...this.#reports, { at: new Date().toISOString(), ...report }]);
        if (!this.#file)
            return;
        fs.writeFileSync(`${this.#file}.next`, JSON.stringify(this.#reports));
        fs.renameSync(`${this.#file}.next`, this.#file);
    }
    recent() {
        return this.#reports;
    }
}
export async function handleReport(req, res, schema, log) {
    const body = (await readRequestBody(req, MAX_REPORT_BYTES)) ?? "";
    const report = parseReport(body, schema);
    if (report !== null)
        log.record(report);
    res.writeHead(report === null ? 400 : 204);
    res.end();
}
function parseReport(body, schema) {
    try {
        return schema.parse(JSON.parse(body));
    }
    catch {
        return null;
    }
}
