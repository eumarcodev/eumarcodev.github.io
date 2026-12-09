---
title: "A written rule isn't enough: my AI workflow got gates"
description: "An independent review by Fable pointed out 15 issues in my AI agent workflow. What became an automatic gate, the hole that only showed up in testing (in auto mode, a hook's \"ask first\" never reaches me), and what a subagent on the wrong model really costs."
pubDate: 2026-12-09
order: 14
tags: ["ai", "workflow", "claude-code", "hooks", "ai-memory", "tokens", "code-review", "ai-agents"]
draft: false
---

In the [v1 post](/en/posts/ai-workflow-v1/), the first item on the list of what was missing was a sentence from the teammate itself: **a rule that depends on the agent remembering isn't a rule, it's hope.** In [v2](/en/posts/ai-workflow-v2/), that item was still marked "Open". This post is about closing it, or at least a good part of it.

What set it off was the session in the [previous post](/en/posts/dev-machine-layout/). In that session, the agent broke several rules I had already written. The rules were there, in text. The agent read a summary, not the rule, and moved on.

Two things came out of it on the same day: new, clearer rules, and a request from me for an **independent review of the whole workflow**.

## The review: another model, without the orchestrator's conclusions

The orchestrator (Opus) wrote a description of the workflow as it stood: the pieces, the cycle of a task, the machine layout, the measurements and the points it knew were still open. That description went to **Fable**, read-only, without the orchestrator's opinions or conclusions. It's the same principle as the blind review in the [agent benchmark](/en/posts/agent-benchmark/): the reviewer can't start from the answer of whoever did the work.

Fable came back with **15 points.** The orchestrator checked the main ones by sampling, directly in the files, and brought me the decisions as questions. I approved almost all of them.

A sentence from the workflow summary itself already gave away the problem: *many rules live in text; few automatic gates.* Up to then, there were few real gates, such as the secrets scan before each commit.

## What became a gate

A gate, here, is anything that **blocks the action right then**, without depending on the agent remembering a rule: a git hook, a Claude Code hook, a script that refuses to continue.

### A hook before every tool

Claude Code lets you run a script before each tool call (the `PreToolUse` hook). The script sees what the agent is about to do and answers **allow**, **ask** or **deny**. I added one that covers the rules that were broken most often:

| The agent tries to | The hook |
|---|---|
| Open a subagent without saying the model | Denies |
| Open a subagent on Opus or Fable | Asks |
| Get around git hooks (`--no-verify`, `commit -n`, changing the hooks folder) | Denies |
| Write a rule (`_rules/`) into long-term memory | Denies |

Why these four:

- **A subagent with no model inherits the parent's model.** If the parent is Opus, the subagent is too, even for a mechanical task. That was the leak I described in v2, and this post's numbers show it was still happening.
- **Getting around a hook is the easiest way to break any gate.** A gate the agent can turn off with a flag isn't a gate.
- **A rule only changes with my explicit approval.** "ok, later..." isn't approval, and an agent can't rewrite the rule it has to follow itself.

The code for this hook touches permissions, so, by the [routing table](/en/posts/ai-workflow-v2/), it went to **Sonnet**, with 47 tests.

### The secrets scan got stronger

The scan before the commit now checks the content that actually goes into the commit (what is staged in the git index), and it got new rules: Azure DevOps access token, AWS keys, JWT and password assignment in code. 33 tests.

### Rules that work even with the memory down

The global rules live in the [ai-memory on the VPS](/en/posts/shared-memory-vps/). If the VPS goes down, the agent is left without them. Now there is a **mirror of the rules** in the workflow repository, synced in one direction only (from the server to the repository), with a check that warns when it gets stale. At the start of each session a line shows up saying where the mirror is and when it was last synced. This session, the one that wrote this post, started with it.

### The end of an issue, with the cost

Item 6 in v1 was "closing an issue depends on memory". Now there is a command to mark the start and the end of an issue. Closing prints the **cost table** for that window of work and saves a copy: tokens per model, main session versus subagents, the API equivalent and how much the cache saved. Without the table on the issue page, the issue doesn't count as recorded.

It's halfway there. The command exists, but using it is still a rule in text. The real gate, one that would refuse to close without the table, doesn't exist yet.

### And the rest of the list

- **Verifiable install.** The workflow installer got a verification mode: it checks the memory hooks, the new hook, the routes, the local model server, the timers, the VPS health and the freshness of the mirror, and shows what differs from what's expected.
- **Temp files with a trash bin.** Task folders in `~/scratch` that have sat untouched for 14 days now go to a trash folder and are only deleted 7 days later. A marker protects the folder of a long task.
- **A backup that alerts and is tested.** If the memory backup fails on the VPS, an alert is written. And every month a test really restores the backup: it checks the structure, the database integrity and whether the hash matches the encrypted copy in the cloud. The first run was on the real backup, and it passed.
- **Client data out of the global rules.** A client's name had stayed on a global page. It became `<company>`, as in the previous post. In the dotfiles, sensitive values became questions asked at install time, instead of text in the file.
- **The handoff and resume skills** now read the rules and build the plan with the model for each step before acting, and the handoff one doesn't write rules.

## The hole that only showed up in testing

With everything ready and tested (all tests passing), the test that matters was still missing: **a fresh session, the way I use it day to day.** The orchestrator opened a new session in the app, with Haiku and in auto permission mode, the mode where the agent works without asking me to confirm every step.

The mirror line showed up. The `commit --no-verify` was blocked. And the subagent with no model **ran straight away.**

In that first version, the hook answered "ask" for a subagent with no model and for writing a rule. But **in auto mode, a hook's question doesn't reach me.** The hook did its part, the question just doesn't appear, and the action goes ahead. All the tests passed, because they tested the script, and the script was right.

The fix was to change "ask" to "deny" in those two cases, and retest in the same session: both were blocked. A subagent on Opus or Fable is still "ask", and that **only works outside auto mode**; in auto mode, that row of the table is still just text. And the consequence I accepted: **no agent writes rules to memory.** The agent shows me the text of the change and I apply it.

**A unit test proves the gate works. Only an end-to-end test proves it's in the path.**

## What a subagent on the wrong model costs

In v1, nobody was measuring tokens. In v2, I measured by hand and said the next step would be a monitor. It exists now: a command that adds up the cost by time window, by project or by session, from the Claude Code transcripts, using the official API prices.

Before building it, I compared it with [ccusage](https://github.com/ryoppippi/ccusage), an open source tool that reads the same transcripts. The total matched ($271.42 against $271.43 at the time of measurement), but it doesn't separate the main session from the subagents, or the 5-minute cache from the 1-hour one, which is exactly what I needed. And it ships with telemetry on by default; I turned it off. My script reproduced, to the cent, the survey done by hand for v2.

And it got a mode that looks for **leaks**. Since December 4:

| Leak | Occurrences | Cost |
|---|---|---|
| Subagents on Opus or Fable costing more than $1 | 13 | **$103.43 more** than on Haiku |
| Cache rewritten after it expired | 24 | $26.58 |
| Context compactions | 3 | $1.15 |
| Large tool outputs in the main session | 6 | ~$1.03 (estimate) |
| Model switch in the middle of a session | 0 | — |

Two readings:

- **The biggest leak was the subagent's model.** Not the system prompt, not the loaded MCPs, not the large outputs. A subagent starts with a ~38.5k-token baseline (measured on 10 subagents, from 38,402 to 39,196). That costs less than $0.01 on Haiku and ~$0.19 on Opus, just to start. Cutting MCPs and plugins would yield little; using the right model yields a lot. That's exactly what the new hook enforces.
- **The expired cache came from subagents waiting.** Almost all of the 24 rewrites were from subagents in the agent benchmark waiting on long validations (10 to 113 minutes), with a cache that lasts 5 minutes. They didn't come from waiting for my approval. The rule is now: **a long wait stays with the main agent**, whose cache lasts 1 hour, **or ends with a fresh agent**.

### What this round cost

The whole session of the review and the fixes, measured by the command itself:

| Model | Where | Cost | Without cache |
|---|---|---|---|
| Opus 5.5 | Main | $20.31 | $252.54 |
| Sonnet 5.5 | Subagents | $0.55 | $2.71 |
| Haiku 5.5 | Subagents | $0.40 | $1.41 |
| Fable 5.2 | Subagent (the review) | ~$2.02 | — |
| **Total** | | **$23.27** | **$263.05** |

**The cache saved 91.2%.** And 87% of the cost stayed in the orchestrator, which is where the decisions happen and where I want the best model. The subagents, together, cost less than $3.

## The diff from v2 to now

| Item from v1 | In v2 | Now |
|---|---|---|
| 1. A rule that depends on memory becomes a gate | Open | **Largely:** hook before every tool and a stronger secrets scan. A plan with the model for each step is still text: there's no reliable way to check the content of a plan |
| 4. Nobody measures tokens | Measured by hand | **Measured by a command**, with a leak detector |
| 6. Closing an issue depends on memory | Open | **Halfway:** the command exists and saves the cost table, but using it is still a rule in text |

And two pending items from the previous post moved: the worktree script exists and the dotfiles are versioned.

## What's still missing

- **The hook can't stop a determined agent.** It doesn't follow command aliases, or `$(...)`, or abbreviated long options. It blocks the common mistake, not an agent trying to get around it.
- **An investigation benchmark.** The model table has no row for reading CI logs or searching across several repositories. The idea is to measure Haiku, Sonnet and the local model on that, as in the code benchmark. It stays for later: it takes 5 to 8 hours.
- **Translation and extracting material are still "unmeasured".** This post, for example: I chose the model for the English version myself, because the table says to ask.
- **The Linux backup** still has no destination. The most important part is already in git.
- **A token still goes through the command line** when installing the memory, because the tool only accepts it that way.

## So what now?

The four points that stuck with me most fit in one sentence each:

- **A written rule is the minimum, not the guarantee.** The rules that were broken were written down. What changes the outcome is what blocks the action.
- **Test the gate on the real path.** An "ask" that nobody sees is an "allow" with more steps.
- **Measure where the spending is before optimizing.** I would have cut MCPs and shortened prompts; the money was in the subagent's model.
- **Independent review, again.** It worked in the benchmark, and it worked on the workflow itself: another model, without my conclusions, found what the orchestrator and I could no longer see.

If you use agents day to day, take the rule they break most and ask: can this be blocked right then, instead of remembered? And then test it with a fresh session, the way you really work.
