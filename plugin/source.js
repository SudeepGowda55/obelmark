// Fetching, text extraction and quote checking. No model output is trusted in this file.
import { createHash } from "node:crypto";
import { lookup } from "node:dns/promises";
import { readFile } from "node:fs/promises";
import { isIP } from "node:net";
import path from "node:path";

const AGENT = "obelmark";
const UA = `${AGENT}/0.1 (reads single pages on request of one person)`;
const MAX_BYTES = 5_000_000;

const ENTITIES = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“",
  ndash: "–", mdash: "—", hellip: "…", euro: "€", pound: "£", copy: "©", reg: "®", trade: "™", bull: "•", middot: "·", times: "×",
  shy: "", zwnj: "", sect: "§", eacute: "é", uuml: "ü", ouml: "ö", auml: "ä", szlig: "ß",
};
const decode = (s) =>
  s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));/gi, (all, hex, dec, name) => {
    if (name) return ENTITIES[name] ?? ENTITIES[name.toLowerCase()] ?? all;
    const code = parseInt(hex ?? dec, hex ? 16 : 10);
    return code <= 0x10ffff ? String.fromCodePoint(code) : all;
  });

const INLINE = "a|abbr|b|bdi|cite|code|em|font|i|mark|s|small|span|strong|sub|sup|time|u|wbr";

/** One passage per block of visible text, plus the page's links. */
export function extract(html, base) {
  const title = decode(/<title[^>]*>([^<]*)/i.exec(html)?.[1] ?? "").trim();
  // shortcut: regex extraction cannot see CSS, so text hidden by a stylesheet is read as if visible; use a real DOM if that bites
  const body = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|svg|noscript|template|head|iframe)\b[\s\S]*?<\/\1\s*>/gi, "\n");
  const links = [];
  for (const [, attrs, inner] of body.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const href = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
    if (!href) continue;
    try {
      const url = new URL(decode(href[1] ?? href[2] ?? href[3]), base);
      url.hash = "";
      const text = decode(inner.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
      if (url.protocol === "https:" && !links.some((l) => l.url === url.href)) links.push({ url: url.href, text: text.slice(0, 80) });
    } catch {}
  }
  const text = decode(
    body.replace(/\s+/g, " ").replace(new RegExp(`</?(?:${INLINE})(?:\\s[^>]*)?>`, "gi"), "").replace(/<[^>]*>/g, "\n"),
  );
  return { title, links, passages: toPassages(text) };
}

export const toPassages = (text) => text.split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);

/** Folds only typography: case, spacing, quote marks and dashes. Words, digits and punctuation must match. */
export const fold = (s) =>
  s.normalize("NFKC").replace(/[\u200b-\u200d\u00ad\ufeff]/g, "").replace(/[‘’‛′]/g, "'").replace(/[“”„″]/g, '"')
    .replace(/[‐‑‒–—―−]/g, "-").replace(/\s+/g, " ").trim().toLowerCase();

const isWord = (c) => c !== undefined && /[\p{L}\p{N}]/u.test(c);

/** Returns the passage that contains the quote as whole words, or null. A quote may not span two blocks of the page. */
export function findQuote(quote, passages) {
  const q = fold(quote).replace(/^["']+|["'.]+$/g, "");
  if (q.split(" ").length < 3) return null;
  for (let i = 0; i < passages.length; i++) {
    const p = fold(passages[i]);
    for (let at = p.indexOf(q); at !== -1; at = p.indexOf(q, at + 1)) {
      const cutsWord = (isWord(p[at - 1]) && isWord(q[0])) || (isWord(p[at + q.length]) && isWord(q.at(-1)));
      // "5" is not a quote of "5.99", nor "1,000" of "11,000"
      const cutsNumber = /\d$/.test(q) && /^[.,]\d/.test(p.slice(at + q.length)) || /^\d/.test(q) && /\d[.,]$/.test(p.slice(0, at));
      if (!cutsWord && !cutsNumber) return { index: i, passage: passages[i] };
    }
  }
  return null;
}

/** Passages that contain any of the words (each word also matches its longer forms), best match first. */
export function search(words, passages, limit = 10) {
  const res = words.map((w) => fold(w)).filter((w) => w.length > 1)
    .map((w) => new RegExp(`(?<![\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "u"));
  const seen = new Set();
  return passages
    .map((passage, index) => {
      const p = fold(passage);
      const hits = res.map((r) => r.exec(p)?.index).filter((x) => x !== undefined);
      return { index, passage, score: hits.length, first: Math.min(...hits), key: p };
    })
    .filter((h) => h.score && !seen.has(h.key) && seen.add(h.key))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, limit)
    .map(({ index, passage, first }) => {
      const from = Math.max(0, first - 200);
      return { index, text: passage.length <= 700 ? passage : passage.slice(from, from + 700), cut: passage.length > 700 };
    });
}

function privateAddress(ip) {
  const v4 = ip.replace(/^::ffff:/i, "");
  if (isIP(v4) === 4) {
    const [a, b] = v4.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19));
  }
  return !/^[23]/.test(ip); // only global unicast IPv6 (2000::/3)
}

async function assertPublic(url) {
  if (url.protocol !== "https:" || url.port || url.username) throw new Error("Only plain https:// addresses are opened.");
  if (isIP(url.hostname.replace(/[[\]]/g, ""))) throw new Error("Addresses given as raw IPs are not opened.");
  // shortcut: checked before connecting, so DNS rebinding is not covered; pin the resolved address if this runs on a shared server
  const addresses = await lookup(url.hostname, { all: true });
  if (addresses.some((a) => privateAddress(a.address))) throw new Error("That host is on a private network.");
}

async function get(address) {
  let url = new URL(address);
  for (let hop = 0; hop < 6; hop++) {
    await assertPublic(url);
    const res = await fetch(url, { redirect: "manual", headers: { "user-agent": UA, accept: "text/html,text/plain" }, signal: AbortSignal.timeout(25_000) });
    const next = res.headers.get("location");
    if (res.status < 300 || res.status >= 400 || !next) return { res, url };
    await res.body?.cancel();
    url = new URL(next, url);
  }
  throw new Error("Too many redirects.");
}

/** robots.txt, longest matching rule wins (RFC 9309). */
export function robotsAllows(txt, pathname) {
  const groups = [];
  let agents = [], rules = null;
  for (const raw of txt.split(/\r?\n/)) {
    const m = /^\s*(user-agent|allow|disallow)\s*:\s*(.*?)\s*$/i.exec(raw.replace(/#.*/, ""));
    if (!m) continue;
    const key = m[1].toLowerCase();
    if (key === "user-agent") {
      if (rules) (agents = []), (rules = null);
      agents.push(m[2].toLowerCase());
    } else {
      if (!rules) groups.push({ agents, rules: (rules = []) });
      if (m[2]) rules.push({ allow: key === "allow", path: m[2] });
    }
  }
  const own = groups.filter((g) => g.agents.includes(AGENT));
  let best = { allow: true, length: -1 };
  for (const { allow, path: rule } of (own.length ? own : groups.filter((g) => g.agents.includes("*"))).flatMap((g) => g.rules)) {
    const re = new RegExp("^" + rule.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\$(?!$)/g, "\\$"));
    if (re.test(pathname) && (rule.length > best.length || (rule.length === best.length && allow))) best = { allow, length: rule.length };
  }
  return best.allow;
}

async function assertRobots(url) {
  const { res } = await get(new URL("/robots.txt", url).href);
  if (res.status >= 500) throw new Error("robots.txt could not be read, so the page was left alone.");
  if (res.ok && !robotsAllows(await res.text(), url.pathname + url.search)) throw new Error("The site's robots.txt asks tools not to read this page.");
}

const PASTE = "Ask the person to save the page's text in the inputs folder and pass it as file:<name>.txt.";

/** Opens an https page or a text file the person saved in <workspace>/inputs. */
export async function openSource(source, workspaceDir) {
  const fetchedAt = new Date().toISOString();
  let raw, page, url = source;
  if (source.startsWith("file:")) {
    const name = path.basename(source.slice(5));
    raw = await readFile(path.join(workspaceDir, "inputs", name), "utf8");
    page = { title: name, links: [], passages: toPassages(raw) };
  } else {
    const wanted = new URL(source);
    await assertRobots(wanted);
    const { res, url: final } = await get(source);
    if (!res.ok) throw new Error(`The site answered ${res.status}. It was not retried another way. ${PASTE}`);
    if (!/text\/(html|plain)/.test(res.headers.get("content-type") ?? "")) throw new Error(`Not a web page or text (${res.headers.get("content-type")}). ${PASTE}`);
    if (final.href !== wanted.href) await assertRobots(final);
    raw = await res.text();
    if (raw.length > MAX_BYTES) throw new Error("The page is larger than 5 MB.");
    url = final.href;
    page = /text\/plain/.test(res.headers.get("content-type")) ? { title: url, links: [], passages: toPassages(raw) } : extract(raw, url);
  }
  const words = page.passages.join(" ").split(/\s+/).length;
  if (words < 40) throw new Error(`Only ${words} words of text came back, so the page probably needs a browser or a login. ${PASTE}`);
  return { ...page, url, words, fetchedAt, sha256: createHash("sha256").update(page.passages.join("\n")).digest("hex") };
}
