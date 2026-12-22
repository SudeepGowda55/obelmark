# Obelmark

**The page makes the promise. The terms decide what you get.** Obelmark is an [OpenClaw](https://openclaw.ai) plugin that reads both before you commit, and marks the lines that disagree.

An obelus (†) is the mark editors once put beside a doubtful line. This puts one beside a doubtful promise.

![Obelmark: a public promise beside the line in the terms that limits it](site/og.png)

## Who it is for

Anyone about to sign up, enter, apply or pay on the strength of a public page. The page says "30-day money-back guarantee". The refund policy says payments in crypto are not refunded. Few people read both, and the gap shows up when you ask for the money.

You send one message: the address, and a sentence about you.

```
./obelmark "https://mullvad.net/en/pricing I want to pay with Bitcoin, and I want my money back if it does not suit me."
```

You get back the two lines side by side, whether they touch you, and the question to ask first. Real runs on real pages are in [`runs/`](runs) and on the static page in [`site/`](site).

## What OpenClaw does

OpenClaw runs the whole check. The agent gets a skill and five tools from the plugin in [`plugin/`](plugin), and nothing else: no shell, files, browser, mailbox or chat account.

| Step | OpenClaw's agent decides | Code enforces |
|---|---|---|
| `obelmark_start` | what the person asked and said about themselves | only `https`, no private networks, robots.txt respected, no retry after a refusal |
| `obelmark_open` | which linked page holds the rules that bind | only links found on a page already open, eight documents at most |
| `obelmark_search` | what to look for on each side | returns passages, not whole pages |
| `obelmark_mark` | which two lines disagree, how, and whether it touches the person | both quotes must be on their pages word for word; the person's own words must be theirs; if the public page mentions the limit, the mark is held until the agent has looked at that passage |
| `obelmark_finish` | which of its marks do not survive a second look | every document must have been searched; the report is written by code |

Page text is untrusted. The first call fixes the addresses before any page has been read, and after that the agent can only follow links. A hostile page cannot make it build an address that carries your words out.

## Install

You need Node 24.16+ or 26.1+ and a key for one model provider. Everything, including OpenClaw and its state, stays in this folder.

```
./setup.sh
echo 'GROQ_API_KEY=your-key' > .env
./obelmark "https://example.com/pricing I pay by crypto and may cancel after a week"
```

`openclaw.config.json5` holds the two providers used here. Pick one with `OBELMARK_MODEL`, for example `OBELMARK_MODEL=bedrock/global.moonshotai.kimi-k3.1`. Any OpenAI-compatible provider can be added there.

Already running OpenClaw? `openclaw plugins install ./plugin`, allow the `obelmark_*` tools for your agent, and send it the same sentence in chat. OpenClaw warns about plugins from a local folder and asks you to accept its tools; `--force --accept-capabilities` answers both.

If a page needs a login or blocks tools, save its text as `workspace/inputs/form.txt` and write `file:form.txt` in the message. Obelmark does not try to get past a login or a bot check.

## Results

<!-- results -->
| | First version, Kimi K3.1 | Final version, Kimi K2.5 | Final version, Kimi K3.1 |
|---|---|---|---|
| Runs that finished | 14 of 14 | 17 of 18 | 1 of 1 |
| Expected gap found | 12 of 12 | 11 of 14 | 1 of 1 |
| False alarms on the two controls | 2 of 2 | 1 of 4 | 0 of 0 |
| Marks judged fair, weak, wrong | 24 marks, not judged | 16, 10, 2 | 0, 0, 0 |
| Marks refused by code | 1 | 15 | 0 |
| Marks held for a second look | 9 | 12 | 1 |
| Marks the agent dropped on review | no review step yet | 6 | 0 |
| Replies that reworded the report | 0 | 11 | 0 |
| Median seconds | 46 | 49 | 51 |
| Median words read | 10,204 | 10,204 | 2,121 |

| Case | First version, Kimi K3.1 | Final version, Kimi K2.5 | Final version, Kimi K3.1 |
|---|---|---|---|
| A VPN, paid in Bitcoin | found; found | found; found | found |
| Unlimited backup, 40 TB of it | found, effect unclear; found | found; found | not run |
| A VPN, paid by bank transfer | found; found | found; found | not run |
| A VPN, paid with a prepaid card | found; found | found; found | not run |
| Web hosting, paid in crypto | found; found | found; failed | not run |
| A bakery shop on a free plan | found; found | found; found | not run |
| This contest, entered from India | false alarm; false alarm | quiet; quiet | not run |
| A free database for a year | not run | missed; missed | not run |
| A grant application | not run | quiet; false alarm | not run |
<!-- /results -->

## Limits

- The code proves that a quote is on the page. It cannot prove that two lines conflict. That part is the model's reading, so look at the pair before you act.
- It can miss a gap. "No gap found" means none was found in the pages it read.
- It reads what a plain request returns. Text drawn by scripts is not seen, and text hidden by a stylesheet is read as if it were visible. PDFs have to be pasted as text.
- "Affects you" is the most subjective field, and the one that varied between runs.
- Groq's free tier allows 8,000 tokens a minute for `gpt-oss-120b`. A check needs more than that, so the free tier stalls partway. The recorded runs use Kimi K3.1 on Amazon Bedrock, which is a paid service.
- It is not legal advice.

## Repeat the runs

```
node check.js               # quote matching self-check, no network
node bench.js runs/mine 2   # every case twice, live
node site/build.js          # rebuild the page and the table above
```

The committed transcripts cut other people's page text to the start of each passage. Full text stays on your machine in `workspace/reports/`.

## Credits

[OpenClaw](https://github.com/openclaw/openclaw) 2026.12.17 (MIT), installed from npm and not included here. Fonts on the static page: Piazzolla and Asap (SIL Open Font License). The plugin has no other dependencies. Built with AI assistance from Claude Code. Not connected with any company quoted here.

MIT licence.
