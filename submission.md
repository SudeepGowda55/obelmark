---
title: "14-day money-back guarantee, unless you pay in crypto: an OpenClaw agent that reads both pages first"
published: false
tags: devchallenge, openclawchallenge, ai, opensource
---

*This is a submission for the [OpenClaw Challenge: Round 2](https://dev.to/challenges/openclaw-2026-12-16).*

## What it does

Mullvad's pricing page offers a 14-day money-back guarantee, "except for cash payments". The same page gives 10% off if you pay in cryptocurrency. The refund page it links to says: "We don't issue refunds for cryptocurrency payments."

Somebody who pays in Bitcoin on the strength of the first page finds the second one when they ask for their money.

**Obelmark** is an OpenClaw plugin for that moment before you commit: a subscription, a plan, a contest, a grant. You send your agent the address and one sentence about yourself. It finds the terms, reads both sides, and marks the lines that disagree with a †, the mark editors once put beside a doubtful line. It tells you whether the gap touches you and what to ask first.

The idea came from hackathons whose public page welcomes developers while the entry form asks you to confirm "Students only".

## How it works

OpenClaw does the reading and the judging. Plain code does the checking.

1. **OpenClaw finds the binding text.** You give it one address. The agent looks at the links on that page and picks the terms, refund policy or contest rules that apply.
2. **OpenClaw compares.** It searches the public page for promises, then the terms for the lines that limit them, using what you said about yourself.
3. **Code checks every quote.** To mark a gap, the agent must submit both lines. If either is not on its page word for word, the mark is refused.
4. **Code checks the omission.** The agent names the limit the public page leaves out, and code looks for that word on the public page. If it is there, the agent is shown the passage and has to look again.
5. **OpenClaw reviews its own marks,** drops the weak ones, and code writes the report.

The plugin gives the agent five tools: start, open, search, mark and finish. My config allows those and nothing else, which I confirmed by reading the tool list in the request OpenClaw sends to the model. There is no shell, browser, mailbox or chat account behind it. It can only open addresses I gave it or links on pages it has already opened, so a hostile page cannot get it to send my words anywhere.

### What happened on real pages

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
<!-- /results -->

Two things I got wrong first:

- My first version reported "0 mentions of cryptocurrency" on Mullvad's pricing page. That was false. The page says "Our accepted cryptocurrencies are discounted at 10%". The count now uses the word's stem, and a hit sends the agent back to look.
- On this contest's own page, which I used as a control, the first version told me to worry about prize taxes and publicity rights. Those are rules, not broken promises. When one mark was held, the agent changed a single word to get past the check. I added a review step and closed that loophole, then ran everything again. With the same model, both runs of that control now come back quiet. The other control, a grant page, is still a weak spot. On each model one of its two runs ended "not checked", and the other raised a false alarm: on Kimi K3.1 the agent marked a rule about using AI that the page already states, for a person who never mentioned AI.

The first round's recordings are in the repo beside the second.

## Demo

<!-- VIDEO: embed the 90-second demo here -->

The [static page](SITE_URL) shows the recorded runs step by step, including the refusals. Nothing on it is live, and nothing needs installing.

## Track

**All I Want for Clawmas.** Checking the small print before you pay is a chore everybody skips. This turns it into one message, and it runs with one command.

## Setup

Repository: REPO_URL

You need Node 24.16+ or 26.1+ and a model key.

```shell
./setup.sh
echo 'AWS_BEARER_TOKEN_BEDROCK=your-key' > .env
./obelmark "https://mullvad.net/en/pricing I want to pay with Bitcoin, and I want my money back if it does not suit me."
```

Already running OpenClaw? `openclaw plugins install ./plugin`, allow the `obelmark_*` tools for your agent, and send it the same sentence in chat. OpenClaw warns about plugins from a local folder and asks you to accept its tools; `--force --accept-capabilities` answers both.

**What it cannot do.** Code proves the quotes are real, not that two lines conflict. That is the model's reading, so look at the pair. It can miss gaps. Pages behind a login or a bot check have to be pasted in; it does not try to get around them. It is not legal advice.

**Disclosures.** OpenClaw 2026.12.17 from npm (MIT). The recorded runs use Kimi models on Amazon Bedrock, a paid service. I tried Groq's free tier first, but its limit of 8,000 tokens a minute stalled the check and it did not finish. No other third-party code; the static page uses the fonts Piazzolla and Asap (OFL). Everything was built during the contest. Claude Code helped write the code and this post. The people in the test requests are made up; the pages are real and public, quoted briefly with links and dates. I have no connection with the companies named, and they may have changed their pages since.
