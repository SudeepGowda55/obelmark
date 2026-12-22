// Runs every case in cases/cases.json through OpenClaw and records what happened, good or bad.
// Usage: node bench.js <folder for the recordings> <runs per case> [case id]. A recording that already exists is kept, so results cannot be picked by re-rolling.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";

const cases = JSON.parse(readFileSync("cases/cases.json", "utf8")).filter((c) => !process.argv[4] || c.id === process.argv[4]);
const folder = process.argv[2];
mkdirSync(folder, { recursive: true });
// Search answers hold long extracts of other people's pages, so the public transcript keeps only the start of each passage.
const trim = (e) => e.tool !== "obelmark_search" ? e : { ...e, answer: e.answer.split("\n").map((l) => (l.length > 110 ? l.slice(0, 110) + " [cut in this transcript]" : l)).join("\n") };

for (const c of cases)
  for (let n = 1; n <= Number(process.argv[3] ?? 1); n++) {
    if (existsSync(`${folder}/${c.id}-${n}.json`)) continue;
    const started = Date.now();
    const p = spawnSync("./obelmark", [c.message], { env: { ...process.env, OBELMARK_JSON: "1" }, encoding: "utf8", maxBuffer: 1e8 });
    const seconds = Math.round((Date.now() - started) / 1000);
    let claw = {};
    try { claw = JSON.parse(p.stdout); } catch { claw = { ok: false, error: { message: "no JSON from OpenClaw", exit: p.status } }; }
    const dir = claw.sessionId && readdirSync("workspace/reports").find((d) => d.endsWith(claw.sessionId.slice(0, 8)));
    const read = (f) => { try { return readFileSync(`workspace/reports/${dir}/${f}`, "utf8"); } catch { return ""; } };
    const report = JSON.parse(read("report.json") || "null");
    const events = read("events.jsonl").split("\n").filter(Boolean).map((l) => trim(JSON.parse(l)));
    const run = {
      case: c.id, run: n, message: c.message, at: new Date(started).toISOString(), seconds, ok: Boolean(claw.ok && report), error: claw.error,
      model: claw.model, usage: claw.usage, turns: claw.assistantTurns, tools: claw.toolSummary,
      replyMatchesReport: Boolean(report) && claw.final?.trim() === read("report.md").trim(),
      reply: claw.final,
      report, events,
    };
    writeFileSync(`${folder}/${c.id}-${n}.json`, JSON.stringify(run, null, 1).replaceAll(process.cwd(), ".") + "\n");
    console.log(c.id, n, run.ok ? report.verdict : `FAILED ${claw.error?.message?.slice(0, 160)}`, `${seconds}s`, `marks ${report?.marks.length ?? 0}`, `rejected ${report?.rejectedByCode ?? "-"}`, `held ${report?.heldByCode ?? "-"}`, `verbatim ${run.replyMatchesReport}`);
  }
