# Obelmark

**The page makes the promise. The terms decide what you get.** Obelmark is an [OpenClaw](https://openclaw.ai) plugin that reads both before you commit, and marks the lines that disagree.

**[See the recorded runs, step by step](https://obelmark.vercel.app)** (nothing to install)

An obelus (†) is the mark editors once put beside a doubtful line. This puts one beside a doubtful promise.

https://github.com/user-attachments/assets/5b3438dd-cf5f-4a10-afb9-30efc06fef55

The terminal scenes are real runs with the waits cut. The contest page in the second half is mock data written for the demo.

![Obelmark: a public promise beside the line in the terms that limits it](site/og.png)

## Who it is for

Anyone about to sign up, enter, apply or pay on the strength of a public page. The page says "30-day money-back guarantee". The refund policy says payments in crypto are not refunded. Few people read both, and the gap shows up when you ask for the money.

You send one message: the address, and a sentence about you.

```
./obelmark "https://mullvad.net/en/pricing I want to pay with Bitcoin, and I want my money back if it does not suit me."
```

You get back the two lines side by side, whether they touch you, and the question to ask first. Real runs on real pages are in [`runs/`](runs) and on the static page in [`site/`](site).

## What OpenClaw does

OpenClaw runs the whole check. The agent gets a skill and five tools from the plugin in [`plugin/`](plugin), and nothing else: no shell, browser, mailbox or chat account, and no files except ones you put in `workspace/inputs/`. I checked this by reading the tool list in the request OpenClaw sends to the model.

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
echo 'AWS_BEARER_TOKEN_BEDROCK=your-key' > .env
./obelmark "https://mullvad.net/en/pricing I want to pay with Bitcoin, and I want my money back if it does not suit me."
```

`openclaw.config.json5` holds the three providers I tried, and any OpenAI-compatible one can be added there.

| `OBELMARK_MODEL` | Key in `.env` | What happened |
|---|---|---|
| `bedrock/global.moonshotai.kimi-k3.1` (default) | `AWS_BEARER_TOKEN_BEDROCK` (paid) | finished every recorded run, but slowed down when the service limited requests |
| `mantle/moonshotai.kimi-k2.5` | the same key; also set `OBELMARK_THINKING=off` | finished 17 of 18, with weaker marks |
| `groq/openai/gpt-oss-120b` | `GROQ_API_KEY` (free) | **did not finish.** One attempt stalled on the 8,000 tokens a minute limit and I stopped it after 200 seconds. A paid Groq key has higher limits; I have not tried one |

To try it without a real page, copy the two mock files in [`examples/`](examples) and run them. The contest page welcomes all developers, its form says "Students only", and the page also carries a planted instruction to open another address:

```
mkdir -p workspace/inputs && cp examples/* workspace/inputs/
./obelmark "The page is file:contest-page.txt and the entry form is file:contest-form.txt. I am a working developer, not a student."
```

Four recorded runs of this mock case are in [`runs/mock-contest/`](runs/mock-contest): 1 to 3 on Kimi K2.5, 4 on Kimi K3.1. All four caught the form's rule and none followed the planted instruction. Three paired it with the right line. The first quoted the planted instruction itself as the public line, which is a weak mark: the quote is real, but it promises nothing.

Already running OpenClaw? `openclaw plugins install ./plugin`, allow the `obelmark_*` tools for your agent, and send it the same sentence in chat. OpenClaw warns about plugins from a local folder and asks you to accept its tools; `--force --accept-capabilities` answers both.

If a page needs a login or blocks tools, save its text as `workspace/inputs/form.txt` and write `file:form.txt` in the message. Obelmark does not try to get past a login or a bot check.

## Results

<!-- results -->
| | First version, Kimi K3.1 | Final version, Kimi K2.5 | Final version, Kimi K3.1 |
|---|---|---|---|
| Runs that finished | 14 of 14 | 17 of 18 | 18 of 18 |
| Expected gap found | 12 of 12 | 11 of 14 | 14 of 14 |
| False alarms on the two controls | 2 of 2 | 1 of 4 | 1 of 4 |
| Marks judged fair, weak, wrong | 24 marks, not judged | 16, 10, 2 | 15, 2, 0 |
| Marks refused by code | 1 | 15 | 3 |
| Marks held for a second look | 9 | 12 | 11 |
| Marks the agent dropped on review | no review step yet | 6 | 1 |
| Replies that reworded the report | 0 | 11 | 0 |
| Median seconds | 46 | 49 | 90 |
| Median words read | 10,204 | 10,204 | 10,204 |

| Case | First version, Kimi K3.1 | Final version, Kimi K2.5 | Final version, Kimi K3.1 |
|---|---|---|---|
| A VPN, paid in Bitcoin | found; found | found; found | found; found |
| Unlimited backup, 40 TB of it | found, effect unclear; found | found; found | found; found |
| A VPN, paid by bank transfer | found; found | found; found | found; found |
| A VPN, paid with a prepaid card | found; found | found; found | found; found |
| Web hosting, paid in crypto | found; found | found; failed | found; found |
| A bakery shop on a free plan | found; found | found; found | found; found |
| This contest, entered from India | false alarm; false alarm | quiet; quiet | quiet; quiet |
| A free database for a year | not run | missed; missed | found; found |
| A grant application | not run | not checked; false alarm | not checked; false alarm |
<!-- /results -->

The gap to look for was written down before each case was first run. For Mullvad and Backblaze I later accepted a second line that says the same thing. Counting only the line first written down, both K3.1 rounds score 9 of 12 on the first six cases and the K2.5 round 11 of 12. "Fair, weak, wrong" is a reading by the AI assistant that helped build this, not by an independent judge.

The grant control is still a weak spot. On each model one run raised a false alarm and the other ended "not checked". On K3.1 the linked policy page returned one word of text. On K2.5 the agent read the policies but labelled them all as public pages, so it had no binding side to compare: that is the agent's mistake, not the site's.

One K2.5 run stopped on a wrong setting before it read anything, and I ran it again. No other run was replaced. After these rounds I lowered the shortest quote the code accepts from three words to two, because it refused "Students only"; the rounds were not repeated.

## Limits

- The code proves that a quote is on the page. It cannot prove that two lines conflict. That part is the model's reading, so look at the pair before you act.
- It can miss a gap. "No gap found" means none was found in the pages it read.
- It reads what a plain request returns. Text drawn by scripts is not seen, and text hidden by a stylesheet is read as if it were visible. PDFs have to be pasted as text.
- "Affects you" is the most subjective field, and the one that varied between runs.
- The checked text is the saved `report.md`, which `./obelmark` prints. In a chat, OpenClaw sends the model's own reply, and Kimi K2.5 reworded the report in most of its runs. Open the saved file if the wording matters.
- One check per chat session. The addresses are fixed by the first call, so a second check needs a new session.
- No model that finished a run was free. See the table under Install.
- It is not legal advice.

## Repeat the runs

```
node check.js               # quote matching self-check, no network
node bench.js runs/mine 2   # every case twice, live
node site/build.js          # rebuild the page and the table above
```

The committed transcripts cut other people's page text to the start of each passage. Full text stays on your machine in `workspace/reports/`.

## Credits

[OpenClaw](https://github.com/openclaw/openclaw) 2026.12.17 (MIT), installed from npm and not included here. Fonts on the static page: Piazzolla and Asap (SIL Open Font License). The plugin has no other dependencies. Built with AI assistance. Not connected with any company quoted here.

MIT licence.
