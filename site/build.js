// Turns the recorded runs into one static page. Run from the project folder: node site/build.js
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const json = (f) => JSON.parse(readFileSync(f, "utf8"));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const cases = json("cases/cases.json");
const review = json("cases/review.json");
const load = (dir) => readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => json(`${dir}/${f}`));
const expectedMark = (r, c) => (r.report?.marks ?? []).filter((m) => c.expected_any.some((w) => m.bindingPassage.toLowerCase().includes(w)));
function outcome(r, c) {
  if (!r.ok) return "failed";
  if (r.report.verdict.startsWith("NOT CHECKED")) return "not checked";
  if (!c.expect_affects) return r.report.marks.some((m) => m.affects === "yes") ? "false alarm" : "quiet";
  const hit = expectedMark(r, c);
  return hit.some((m) => m.affects === "yes") ? "found" : hit.length ? "found, effect unclear" : "missed";
}
const host = (u) => new URL(u).host.replace(/^www\./, "");
const local = (iso) => iso.slice(0, 16).replace("T", " ") + " UTC";

const ROUNDS = [
  { dir: "runs/first-version", name: "First version, Kimi K3.1", reviewed: false },
  { dir: "runs/kimi-k2.5", name: "Final version, Kimi K2.5", reviewed: true },
  { dir: "runs/kimi-k3.1", name: "Final version, Kimi K3.1", reviewed: true },
];
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const count = (list, f) => list.filter(f).length;
for (const round of ROUNDS) {
  const runs = load(round.dir);
  round.rows = cases.flatMap((c) => runs.filter((r) => r.case === c.id).map((r) => {
    const marks = r.report?.marks ?? [];
    const key = `${round.dir.slice(5)}/${r.case}-${r.run}`;
    const notes = marks.map((_, i) => review[key]?.[i]);
    if (round.reviewed && notes.some((n) => !n)) console.warn("No review for", key);
    return { c, r, marks, notes, right: outcome(r, c) };
  }));
  const gap = round.rows.filter((x) => x.c.expect_affects), control = round.rows.filter((x) => !x.c.expect_affects);
  const verdicts = round.rows.flatMap((x) => x.notes.map((n) => n?.verdict));
  const reports = round.rows.filter((x) => x.r.report);
  round.t = {
    runs: round.rows.length, finished: count(round.rows, (x) => x.r.ok), found: count(gap, (x) => x.right.startsWith("found")), gapRuns: gap.length,
    alarms: count(control, (x) => x.right === "false alarm"), controlRuns: control.length,
    marks: verdicts.length, fair: count(verdicts, (v) => v === "fair"), weak: count(verdicts, (v) => v === "weak"), wrong: count(verdicts, (v) => v === "wrong"),
    rejected: reports.reduce((n, x) => n + x.r.report.rejectedByCode, 0), held: reports.reduce((n, x) => n + x.r.report.heldByCode, 0),
    dropped: reports.reduce((n, x) => n + (x.r.report.dropped?.length ?? 0), 0),
    reworded: count(reports, (x) => !x.r.replyMatchesReport), seconds: median(round.rows.map((x) => x.r.seconds)),
    words: median(reports.map((x) => x.r.report.documents.reduce((n, d) => n + d.words, 0))),
  };
}
const final = ROUNDS.at(-1), rows = final.rows;
const COLUMNS = [
  ["Runs that finished", (t) => `${t.finished} of ${t.runs}`], ["Expected gap found", (t) => `${t.found} of ${t.gapRuns}`], ["False alarms on the two controls", (t) => `${t.alarms} of ${t.controlRuns}`],
  ["Marks judged fair, weak, wrong", (t, r) => (r.reviewed ? `${t.fair}, ${t.weak}, ${t.wrong}` : `${t.marks} marks, not judged`)],
  ["Marks refused by code", (t) => t.rejected], ["Marks held for a second look", (t) => t.held], ["Marks the agent dropped on review", (t, r) => (r.reviewed ? t.dropped : "no review step yet")],
  ["Replies that reworded the report", (t) => t.reworded], ["Median seconds", (t) => t.seconds], ["Median words read", (t) => t.words.toLocaleString("en")],
];
const summary = [`| | ${ROUNDS.map((r) => r.name).join(" | ")} |`, `|---|${ROUNDS.map(() => "---").join("|")}|`, ...COLUMNS.map(([h, f]) => `| ${h} | ${ROUNDS.map((r) => f(r.t, r)).join(" | ")} |`)].join("\n");
const byCase = [`| Case | ${ROUNDS.map((r) => r.name).join(" | ")} |`, `|---|${ROUNDS.map(() => "---").join("|")}|`,
  ...cases.map((c) => `| ${c.title} | ${ROUNDS.map((r) => r.rows.filter((x) => x.c === c).map((x) => x.right).join("; ") || "not run").join(" | ")} |`)].join("\n");
const fill = (file, tag, text) => writeFileSync(file, readFileSync(file, "utf8").replace(new RegExp(`(<!-- ${tag} -->)[\\s\\S]*(<!-- /${tag} -->)`), (_, a, b) => `${a}\n${text}\n${b}`));
fill("README.md", "results", `${summary}\n\n${byCase}`);
fill("submission.md", "results", summary);
const htmlTable = (md) => {
  const [head, , ...body] = md.split("\n").map((l) => l.slice(1, -1).split("|").map((x) => esc(x.trim())));
  return `<table><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${body.map(([h, ...cells]) => `<tr><th scope="row">${h}</th>${cells.map((x) => `<td>${x}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
};

const lit = (quote, passage) => {
  const at = passage.toLowerCase().indexOf(quote.toLowerCase().trim());
  const cut = (s, end) => (s.length > 220 ? (end ? "… " + s.slice(-220) : s.slice(0, 220) + " …") : s);
  return at < 0 ? `<mark>${esc(quote)}</mark>` : `${esc(cut(passage.slice(0, at), true))}<mark>${esc(passage.slice(at, at + quote.trim().length))}</mark>${esc(cut(passage.slice(at + quote.trim().length)))}`;
};
const REVIEW = { fair: "", weak: "On review this one is weak: ", wrong: "On review this one is wrong: " };

function mark(m, r, note) {
  const doc = (id) => r.report.documents.find((d) => d.id === id);
  const side = (cls, label, id, q, p) => `<div class="${cls}"><h4>${label}</h4><blockquote>${lit(q, p)}</blockquote><a href="${esc(doc(id).url)}">${esc(host(doc(id).url) + new URL(doc(id).url).pathname)}</a></div>`;
  return `<div class="pair">${side("pub", "The public page", m.publicDoc, m.publicQuote, m.publicPassage)}<span class="dagger" aria-hidden="true">†</span>${side("bind", m.kind === "contradicts" ? "The terms contradict it" : "The terms narrow it", m.bindingDoc, m.bindingQuote, m.bindingPassage)}</div>
<div class="note"><p>${esc(m.why)}</p><p><b>Touches this person:</b> ${m.affects}${m.myWords ? `, because they said “${esc(m.myWords)}”` : ""}</p>
<p>${m.publicMentions.length ? `<b>The public page does say:</b> “${esc(m.publicMentions[0].slice(0, 240))}” <b>The agent's reason to keep the mark:</b> ${esc(m.disclosedNote)}` : `<b>Counted by code:</b> no word on that public page starts with “${m.stems.map(esc).join("” or “")}”.`}</p>
<p><b>Ask first:</b> ${esc(m.ask)}</p>${note && note.verdict !== "fair" ? `<p class="flag">${REVIEW[note.verdict]}${esc(note.note)}</p>` : ""}</div>`;
}

const step = (e) => {
  const a = e.args, bad = /^(REJECTED|HOLD|REFUSED|COULD NOT|REVIEW)/.test(e.answer);
  const what = { obelmark_start: () => `opens ${[...(a.public_pages ?? []), ...(a.binding_pages ?? [])].join(", ")}`, obelmark_open: () => `follows a link to ${a.url}`, obelmark_search: () => `searches ${a.doc} for ${(a.words ?? []).join(", ")}`, obelmark_mark: () => `marks “${a.binding_quote}”`, obelmark_finish: () => a.drop?.length ? `drops ${a.drop.length} of its own marks and closes the check` : "closes the check" }[e.tool]?.() ?? e.tool;
  const reply = e.tool === "obelmark_finish" && !bad ? "Report written by code from the accepted marks." : e.answer.split("\n").slice(0, bad ? 6 : e.tool === "obelmark_search" ? 3 : 1).join("\n");
  return `<li${bad ? ' class="bad"' : ""}><p>${esc(what)}</p><pre>${esc(reply.slice(0, 700))}</pre></li>`;
};

// A case the last round did not reach shows the round before it; every section names its model.
const shown = (c) => [...ROUNDS].reverse().slice(0, 2).flatMap((r) => r.rows).find((y) => y.c.id === c.id && y.r.run === 1);
const modelName = (m) => m.replace(/^.*kimi-k/, "Kimi K");
const section = (c) => {
  const x = shown(c);
  const notes = x.notes;
  const u = x.r.usage ?? {};
  const order = { yes: 0, unclear: 1, no: 2 };
  const marks = x.marks.map((m, i) => ({ m, n: notes[i] })).sort((p, q) => order[p.m.affects] - order[q.m.affects]);
  return `<section class="case" id="${c.id}"><h3>${esc(c.title)}</h3><p class="said">The request: “${esc(c.message.replace(/^\S+ /, ""))}”</p>
<p class="with">Recorded ${local(x.r.at)} with ${modelName(x.r.model)}</p>
<p class="verdict">${esc(x.r.report?.verdict ?? "The run failed: " + (x.r.error?.message ?? ""))}</p>
${marks.map(({ m, n }) => mark(m, x.r, n)).join("\n") || (x.right === "not checked" ? `<p class="none">No mark. A plain request to the linked policy page returned one word of text, so the agent had nothing to compare and said so. The other run of this case did read a policy and raised a false alarm.</p>` : "") || `<p class="none">No mark. The agent read ${x.r.report?.documents.length ?? 0} documents and found nothing on them that takes back what the public page tells this person.</p>`}
<details><summary>Every step of this recorded run (${x.r.events.length} tool calls, ${x.r.seconds} seconds)</summary><p>Model ${esc(x.r.model)}, ${(u.total ?? 0).toLocaleString("en")} tokens, most of them cached. Passages are cut short here.</p><ol>${x.r.events.map(step).join("")}</ol></details></section>`;
};

const heroCase = rows.find((x) => x.c.id === "mullvad" && x.right === "found") ?? rows.find((x) => x.right === "found");
const hero = expectedMark(heroCase.r, heroCase.c).find((m) => m.affects === "yes");
const heroDoc = (id) => heroCase.r.report.documents.find((d) => d.id === id);

writeFileSync("site/index.html", readFileSync("site/template.html", "utf8")
  .replaceAll("{{heroPublic}}", () => esc(hero.publicQuote)).replaceAll("{{heroBinding}}", () => esc(hero.bindingQuote))
  .replaceAll("{{heroPublicUrl}}", esc(heroDoc(hero.publicDoc).url)).replaceAll("{{heroBindingUrl}}", esc(heroDoc(hero.bindingDoc).url))
  .replaceAll("{{heroDate}}", local(heroCase.r.at).slice(0, 10))
  .replace("{{caseLinks}}", () => cases.map((c) => `<li><a href="#${c.id}">${esc(c.title)}</a></li>`).join(""))
  .replace("{{cases}}", () => cases.map(section).join("\n"))
  .replace("{{summary}}", () => htmlTable(summary)).replace("{{byCase}}", () => htmlTable(byCase)));
console.log(summary);
