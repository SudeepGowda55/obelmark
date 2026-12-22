// Turns the recorded runs into one static page. Run from the project folder: node site/build.js
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";

const json = (f) => JSON.parse(readFileSync(f, "utf8"));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const cases = json("cases/cases.json");
const review = json("cases/review.json");
const load = (dir) => readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => json(`${dir}/${f}`));
const expectedMark = (r, c) => (r.report?.marks ?? []).filter((m) => c.expected_any.some((w) => m.bindingPassage.toLowerCase().includes(w)));
function outcome(r, c) {
  if (!r.ok) return "failed";
  if (!c.expect_affects) return r.report.marks.some((m) => m.affects === "yes") ? "false alarm" : "quiet";
  const hit = expectedMark(r, c);
  return hit.some((m) => m.affects === "yes") ? "found" : hit.length ? "found, effect unclear" : "missed";
}
const host = (u) => new URL(u).host.replace(/^www\./, "");
const local = (iso) => iso.slice(0, 16).replace("T", " ") + " UTC";

const toRows = (runs) => cases.flatMap((c) => runs.filter((r) => r.case === c.id).map((r) => {
  const marks = r.report?.marks ?? [];
  return { c, r, marks, right: outcome(r, c), verdicts: marks.map((_, i) => review[`${r.case}-${r.run}`]?.[i]?.verdict ?? "unreviewed") };
}));
const rows = toRows(load("runs")), first = toRows(load("runs/first-version"));
const sum = (f) => rows.reduce((n, x) => n + f(x), 0);
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const gapRows = rows.filter((x) => x.c.expect_affects), controlRows = rows.filter((x) => !x.c.expect_affects);
const all = rows.flatMap((x) => x.verdicts);
const totals = {
  runs: rows.length, found: gapRows.filter((x) => x.right === "found").length, unclear: gapRows.filter((x) => x.right === "found, effect unclear").length, gapRuns: gapRows.length,
  quiet: controlRows.filter((x) => x.right === "quiet").length, controlRuns: controlRows.length,
  marks: all.length, fair: all.filter((v) => v === "fair").length, weak: all.filter((v) => v === "weak").length, wrong: all.filter((v) => v === "wrong").length,
  rejected: sum((x) => x.r.report?.rejectedByCode ?? 0), held: sum((x) => x.r.report?.heldByCode ?? 0),
  medianSeconds: median(rows.map((x) => x.r.seconds)), slowest: Math.max(...rows.map((x) => x.r.seconds)),
  verbatim: rows.filter((x) => x.r.replyMatchesReport).length, documents: sum((x) => x.r.report?.documents.length ?? 0),
  dropped: sum((x) => x.r.report?.dropped?.length ?? 0),
  medianWords: median(rows.map((x) => (x.r.report?.documents ?? []).reduce((n, d) => n + d.words, 0))).toLocaleString("en"),
  firstRuns: first.length, firstFound: first.filter((x) => x.right.startsWith("found")).length, firstGapRuns: first.filter((x) => x.c.expect_affects).length,
  firstAlarms: first.filter((x) => x.right === "false alarm").length, firstControlRuns: first.filter((x) => !x.c.expect_affects).length,
};
if (all.includes("unreviewed")) console.warn("Some marks have no entry in cases/review.json");
writeFileSync("runs/totals.txt", Object.entries(totals).map(([k, v]) => `${k}: ${v}`).join("\n") + "\n");
const table = ["| Case | Run | Expected gap | Marks (fair / weak / wrong) | Rejected | Held | Dropped on review | Seconds |", "|---|---|---|---|---|---|---|---|",
  ...rows.map((x) => `| ${x.c.id} | ${x.r.run} | ${x.right} | ${["fair", "weak", "wrong"].map((v) => x.verdicts.filter((y) => y === v).length).join(" / ")} | ${x.r.report?.rejectedByCode ?? "-"} | ${x.r.report?.heldByCode ?? "-"} | ${x.r.report?.dropped?.length ?? "-"} | ${x.r.seconds} |`)].join("\n");
if (existsSync("README.md")) writeFileSync("README.md", readFileSync("README.md", "utf8").replace(/(<!-- results -->)[\s\S]*(<!-- \/results -->)/, `$1\n${table}\n$2`));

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
<p><b>Ask before paying:</b> ${esc(m.ask)}</p>${note && note.verdict !== "fair" ? `<p class="flag">${REVIEW[note.verdict]}${esc(note.note)}</p>` : ""}</div>`;
}

const step = (e) => {
  const a = e.args, bad = /^(REJECTED|HOLD|REFUSED|COULD NOT|REVIEW)/.test(e.answer);
  const what = { obelmark_start: () => `opens ${[...(a.public_pages ?? []), ...(a.binding_pages ?? [])].join(", ")}`, obelmark_open: () => `follows a link to ${a.url}`, obelmark_search: () => `searches ${a.doc} for ${(a.words ?? []).join(", ")}`, obelmark_mark: () => `marks “${a.binding_quote}”`, obelmark_finish: () => a.drop?.length ? `drops ${a.drop.length} of its own marks and closes the check` : "closes the check" }[e.tool]?.() ?? e.tool;
  const reply = e.tool === "obelmark_finish" && !bad ? "Report written by code from the accepted marks." : e.answer.split("\n").slice(0, bad ? 6 : e.tool === "obelmark_search" ? 3 : 1).join("\n");
  return `<li${bad ? ' class="bad"' : ""}><p>${esc(what)}</p><pre>${esc(reply.slice(0, 700))}</pre></li>`;
};

const section = (c) => {
  const x = rows.find((y) => y.c.id === c.id && y.r.run === 1);
  if (!x) return "";
  const notes = review[`${c.id}-1`] ?? [];
  const u = x.r.usage ?? {};
  const order = { yes: 0, unclear: 1, no: 2 };
  const marks = x.marks.map((m, i) => ({ m, n: notes[i] })).sort((p, q) => order[p.m.affects] - order[q.m.affects]);
  return `<section class="case" id="${c.id}"><h3>${esc(c.title)}</h3><p class="said">The request: “${esc(c.message.replace(/^\S+ /, ""))}”</p>
<p class="verdict">${esc(x.r.report?.verdict ?? "The run failed: " + (x.r.error?.message ?? ""))}</p>
${marks.map(({ m, n }) => mark(m, x.r, n)).join("\n") || `<p class="none">No mark. The agent read ${x.r.report?.documents.length ?? 0} documents and found nothing on them that takes back what the public page tells this person.</p>`}
<details><summary>Every step of this recorded run (${x.r.events.length} tool calls, ${x.r.seconds} seconds)</summary><p>Recorded ${local(x.r.at)}. Model ${esc(x.r.model)}, ${(u.total ?? 0).toLocaleString("en")} tokens, most of them cached. Passages are cut short here.</p><ol>${x.r.events.map(step).join("")}</ol></details></section>`;
};

const heroCase = rows.find((x) => x.c.id === "backblaze" && x.right === "found") ?? rows.find((x) => x.right === "found");
const hero = expectedMark(heroCase.r, heroCase.c).find((m) => m.affects === "yes");
const heroDoc = (id) => heroCase.r.report.documents.find((d) => d.id === id);

writeFileSync("site/index.html", readFileSync("site/template.html", "utf8")
  .replaceAll("{{heroPublic}}", () => esc(hero.publicQuote)).replaceAll("{{heroBinding}}", () => esc(hero.bindingQuote))
  .replaceAll("{{heroPublicUrl}}", esc(heroDoc(hero.publicDoc).url)).replaceAll("{{heroBindingUrl}}", esc(heroDoc(hero.bindingDoc).url))
  .replaceAll("{{heroDate}}", local(heroCase.r.at).slice(0, 10))
  .replace("{{caseLinks}}", () => cases.map((c) => `<li><a href="#${c.id}">${esc(c.title)}</a></li>`).join(""))
  .replace("{{cases}}", () => cases.map(section).join("\n"))
  .replace("{{rows}}", () => rows.map((x) => `<tr><th scope="row">${esc(x.c.title)}</th><td>${x.r.run}</td><td class="${x.right.replace(/\W+/g, "-")}">${x.right}</td><td>${x.marks.length}</td><td>${x.r.report?.rejectedByCode ?? "-"}</td><td>${x.r.report?.heldByCode ?? "-"}</td><td>${x.r.report?.dropped?.length ?? "-"}</td><td>${x.r.seconds}</td></tr>`).join(""))
  .replace(/\{\{t\.(\w+)\}\}/g, (_, k) => totals[k]));
console.log(totals);
