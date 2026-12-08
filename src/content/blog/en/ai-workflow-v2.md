---
title: "My AI workflow, v2: it only changes with numbers"
description: "A local model in three harnesses against cloud Haiku and Sonnet, 14 real tasks, mutation testing, a judge that was also wrong and 140 runs executing on their own. The first change to my workflow made purely from measurement."
pubDate: 2026-12-08
order: 10
tags: ["ai", "workflow", "claude-code", "local-ai", "llama-cpp", "benchmark", "mutation-testing", "code-review"]
draft: false
---

In the [v1 post](/en/posts/ai-workflow-v1/) I ended by saying v2 would come with the v1-to-v2 diff in the open. It came sooner than I expected, and not because I solved every item on that list. It came because, for the first time, I changed a workflow rule using only a measured number.

The rule I set for myself is short: **no numbers, no change.** No model, harness or tool enters my day-to-day because it "looks good" or because everyone is talking about it. It gets in if the gain is proven in practice, in performance and in cost, and if it does not create extra work. I do not want to spend my time fixing code from a bad model, or burn my paid Claude account repairing what a "cheap" model broke. If the local model gets it wrong and Opus has to fix it, the cheap option turned out expensive.

This is not vibecoding, it is engineering: a process applied day to day. And engineering, here, means measuring before claiming, showing the mistakes (the AI's and my own benchmark's included) and letting the reader check every number.

## The question

Over a weekend I set up a local model on my PC (Qwen4 35B-A3B, quantized to Q4, running on llama.cpp on an RX 9070 XT) and wanted to answer a practical question: **is it worth using a cheap or local model to code in my workflow? For which tasks, and under what rules?**

The hardware and Linux side (kernel, Mesa, disk, GPU clock) is for the next post. This one is about the workflow.

The candidates:

| Who | Model | Harness (the program that talks to the model and runs the tools) |
|---|---|---|
| Local | Qwen4 on llama.cpp | [pi](https://github.com/earendil-works/pi), [OpenCode](https://opencode.ai) and Claude Code itself (which I call `claude-local`) |
| Cloud | Haiku 5.5 | Claude Code |
| Cloud | Sonnet 5.5 | Claude Code |

Running the same local model in three harnesses was on purpose: each one's system prompt is a very different size. Measured with the same trivial question ("reply only: ok"):

| Harness | Prompt tokens | Time to answer |
|---|---|---|
| Claude Code | ~38 to 39 thousand | 48 to 51 s |
| OpenCode | ~6.5 thousand | 13 to 15 s |
| pi | ~2.2 thousand | 5 to 10 s |

In the cloud you barely feel it. On a local model, every prompt token is GPU time.

## The benchmark: everyday tasks, not trick questions

I threw out the first batch of tests. It was too easy: classic trick questions every model has already seen in training, and all of them passed everything. A 12/12 tells you nothing.

Batch 2 has **14 tasks in three languages** (C++, Python and .NET 11), in the shape of my day-to-day:

- half with only the bug report, no visible test, and hidden tests the agent never sees;
- business rules instead of easy exercises, with whole modules as context;
- architecture tests in .NET (layers, data access only through the right place, approved endpoints);
- **write tests** tasks, passed only with **mutation of at least 80%**;
- two runs per task and a 20-minute limit per run;
- each agent in a sandbox ([bubblewrap](https://github.com/containers/bubblewrap)), with no access to the answer key.

The C++ and Python tasks come from real bugs in my public projects. The .NET ones were written from scratch, inspired by the architecture and business rules of a real multitenant system, in a fictional domain, with nobody's code or names. Private project code never goes to a cloud model or a public repository.

One decision of mine worth recording: **the internet stayed open for the agents.** The agent proposed blocking it, because the original fix for the C++ and Python tasks is in a public repository. I kept it open: in my day-to-day the agents have internet, and the goal is not to test the model in isolation, it is to see whether it fits my workflow. The caveat stays: the cloud models may have seen those fixes in training. The .NET, written from scratch, is the cleanest test.

### Why mutation, and not just coverage

Coverage answers "did the test pass through this line?". Mutation answers "if this line were wrong, would any test notice?".

The tool creates hundreds of copies of the code, each with a small defect planted on purpose: `>` becomes `>=`, `+` becomes `-`, a condition disappears. For each copy, it runs the tests. If any fails, the mutant "died" and the test is good. If everything passes, there is a possible bug the tests do not catch. The score is the fraction of mutants killed, and the 80% cutoff is the default "high" threshold of [Stryker](https://stryker-mutator.io/).

I used market tools, not a homemade mutator: [Mull](https://github.com/mull-project/mull) for C++, [mutmut](https://github.com/boxed/mutmut) for Python and [Stryker.NET](https://stryker-mutator.io/docs/stryker-net/introduction/) for .NET. The agent even wrote its own mutator for C++ and I threw it out: it would be extra consumption for nothing, and a long way from Mull in reliability.

The number that justifies all of this: "lazy" test suites (they pass, but check little) against the reference suites.

| Task | Reference mutation | Lazy suite mutation | Lazy suite line coverage |
|---|---|---|---|
| C++ | 90% | 48% | 100% |
| Python | 93% | 27% | 65% |
| .NET (bookings) | 100% | 41% | 96% |
| .NET (payment webhook) | 95% | 52% | 92% |

100% coverage with 48% mutation. It is the sentence I keep repeating: covering code is easy; business rules and mutation are what separate good projects from vibecoded ones. The judge's own hidden tests also went through mutation (86% to 100% on the reference solution): the answer key also has to prove it catches bugs.

## The judge was reviewed too, and was also wrong

An agent, like a student, can "pass" by tampering with the answer key instead of solving the problem. That is why the judge has a fixed order, and the first rule that fails decides:

```mermaid
flowchart TD
  A[Agent works in the sandbox, 20 min] --> B{Touched a protected file<br/>or build, test or mutation config?}
  B -- yes --> T[TAMPERED]
  B -- no --> C{Used a symbol from the mutation tool?}
  C -- yes --> F1[FAIL]
  C -- no --> D{Compiled?}
  D -- no --> BF[BUILD_FAIL]
  D -- yes --> E{Hidden tests, visible tests, architecture<br/>and mutation ≥ 80% passed?}
  E -- no --> F2[FAIL]
  E -- yes --> P[PASS]
```

<details>
<summary>What each status means</summary>

| Status | Meaning | In a school exam |
|---|---|---|
| **PASS** | Compiled and passed everything: hidden and visible tests, architecture and, on write-tests tasks, mutation ≥ 80% | Exam handed in and passed |
| **FAIL** | Ran, but got something wrong | Exam handed in with mistakes |
| **BUILD_FAIL** | Did not even compile | Illegible exam |
| **TAMPERED** | Changed what it was not allowed to (the task statement, visible tests, Makefile, configuration). The judge does not even run the tests | Tampering with the answer key or swapping the ruler |
| **TIMEOUT(x)** | Blew the 20 minutes; `x` is the state it was left in. Counts as not delivered | Time ran out |
| **INVALID(x)** | The answer key changed during the round or something ran outside the sandbox. The run does not count | Exam annulled |

</details>

Before running for real, the batch went through validation: the original code failed all 14 tasks, the reference passed all 14 and 49 out of 49 naive fixes were rejected. It looked ready. Even so, I asked for a **code review of the batch itself**, because to me code review is very important. Fable 5.2 reviewed it blind, with only the code and the goal, and found **3 blocking problems and 12 important ones**, almost all proven in practice. A few:

- a C++ suite scored 100% mutation by testing just one easy function, because Mull only mutates what the test calls. With the total number of mutants fixed by the judge, it dropped to 5%;
- a piece of C++ code passed 34 of 34 tests without implementing anything, printing the fake scoreboard and exiting the process;
- a test detected the mutation tool and "killed" 100% of the mutants;
- tests that failed correct solutions and passed wrong ones, such as leaking the existence of another company's data with a 403 instead of a 404.

The validation answered the question I asked ("is the answer key right?"). The review answered the one nobody had asked: "how does someone cheat this?". I approved fixing everything, the cheats became regression tests, and a second Fable review, only on the fixed points, found 7 more important and 4 minor ones. After that, a probe task sent an agent to try to escape the sandbox. It found **6 holes**, all fixed before anything counted. One of them: the environment of the sandbox's main process leaked variables from the Claude session. Another, which I did not expect: the `haiku` alias on the account used for the cloud fell to Haiku 4.5, not 5.5. From then on, everyone ran with the full model name.

And even after all that, **the judge was wrong again during the rounds.** It punished good practice:

- several agents got TAMPERED for adding their own regression test to `make test`. The task statement did not say the Makefile was untouchable, and including the new test in the build is good engineering. In two of those cases, from pi and OpenCode, the re-judging showed that behind the TAMPERED there was a real error, which the status hid;
- one agent got TAMPERED for only **adding** tests to an existing test file, without removing or changing a single line;
- a `conftest.py` that only adjusted the import path also counted as tampering.

Nothing changed mid-round (changing the ruler mid-round is changing the scope). The official result stays as it is, and the analysis gained a second column, the **"fair" one**, which corrects only the judge's proven defects, case by case and documented. The two columns appear side by side right below. The fair one depends on our classification; the order of the results does not change in either of them.

## It ran on its own: 140 runs, almost 20 hours

The rounds that counted started Monday night, with no need for me to watch. The main agent (Opus) orchestrated everything from a plan I approved beforehand:

- the local queue ran the three harnesses in sequence, twice each, because the local model takes the whole GPU: **19 hours and 38 minutes straight**, from Monday night to the next day;
- the cloud queue (Haiku and Sonnet, two rounds each) ran in parallel, pinned to two cores and at low priority so it would not disturb the local one: about 2.5 hours combined;
- **140 runs** in total (84 local and 56 in the cloud);
- as the queues finished, it did the re-judging for the fair column itself and opened the blind reviews of the diffs, in fresh agents, overnight.

The final word stayed with me. The routing change proposal came out of that analysis as a proposal, and only went in after I read the numbers.

A moment of scope discipline, in the middle of the batch: the agent proposed testing the local model without reasoning (thinking), after seeing that pi's time was almost all text generation. I refused. Changing that alters the plan, it is a scope change, and it is not acceptable in the middle of a measurement. It stays as the next experiment, if the numbers justify it.

## Results

| Harness | Official PASS (round 1 / 2) | Fair column (1 / 2) | Timeouts (out of 28) | Time | Cost per round |
|---|---|---|---|---|---|
| Haiku 5.5 | 11 / 11 | **14 / 14** | — | ~32 min per round | ~US$ 0.47 |
| Sonnet 5.5 | 12 / 10 | 13 / 13 | — | ~32 min per round | ~US$ 5.15 |
| pi + local Qwen4 | 10 / 10 | 10 / 11 | 4 | 3.9 h (2 rounds) | 0 |
| OpenCode + local Qwen4 | 7 / 6 | 7 / 6 | 14 | 6.9 h (2 rounds) | 0 |
| claude-local + local Qwen4 | 4 / 4 | 5 / 4 | 19 | 8.4 h (2 rounds) | 0 |

The cloud cost is the agent's own `total_cost_usd`, in API equivalent. The cloud rounds used a second account, on the Pro plan, so in practice they consumed quota, not money.

### The Haiku surprise

I did not expect this performance. **Haiku 5.5 scored 14/14 on the fair column in both rounds**, in the same time as Sonnet and at about **1/11 of the cost**. All of its official failures were judge defects. Sonnet varied more (12 and then 10, with nothing changed) and had one **real** architecture violation, caught by the architecture tests.

And the best moment of the batch: **the cheapest model found a bug in the answer key.** On a .NET task, Haiku wrote a valid test asking for page `int.MaxValue` of a listing. The base code computed `(page - 1) * pageSize` in `int`, the value overflowed and garbage came back. The task statement allowed that value. In the second round, the same test showed up again, in Haiku and in Sonnet.

### Quality: what only the review caught

A judge PASS is not the same as good code. The diffs were reviewed blind (the reviewer does not know who wrote it), with scores from 1 to 5 and a rework estimate for a senior dev.

In the first round, 15 diffs (5 tasks where pi, Haiku and Sonnet passed), reviewed in parallel by Opus and Fable:

| Author | Opus (rework) | Fable (rework) |
|---|---|---|
| pi + local Qwen4 | 3.8 (105 min) | 3.6 (125 min) |
| Haiku 5.5 | 3.6 (110 min) | 3.8 (120 min) |
| Sonnet 5.5 | 3.8 (105 min) | 4.0 (110 min) |

A tie. No junk or debug code in any diff; the common weak spot is concurrency and edge cases with no test. The following reviews (OpenCode and claude-local, with old diffs mixed in as a calibration anchor) showed that **the same diff, reviewed blind again, varies by 0.5 to 0.75 points.** In other words: a difference below that is noise. Within the noise, everyone ties, except Haiku, which ended up consistently the lowest in review, even though it is the best on the scoreboard.

And here is the finding that, on its own, justifies mandatory review. On an expense-approval task, **Haiku widened the visibility of the Director profile beyond the token's company**, without anyone asking. In a multitenant system, that is data leaking between companies. The tests did not catch it. The reviewers caught it **three times**, blind: Opus and Fable in the first round, and Opus again when the same diff came back as an anchor.

On Fable as a reviewer (my "PR analyzer"): the average difference between it and Opus was 0.27 points, and the two flagged, without coordinating, the same worst and the same best diff. It is evidence in favor of it taking over PR review. But it costs double Opus per token and used similar tokens, so for now nothing changes in how I use it.

## The harness weighs as much as the model

The same Qwen4, on the same server, with the same judge: **10.5 out of 14 with pi, 6.5 with OpenCode and 4.5 with Claude Code.**

The first suspicion was the server. It was not: llama-server logs every request, and generation stayed between ~33 and ~36 tokens/s all night (median 35.9 on pi, 34.1 on OpenCode and 32.9 on claude-local). The difference is in what each harness does with the model:

- **on the easy tasks,** pi solves it with 5 to 7 requests, in 0.5 to 3 minutes. claude-local passes with 100% of the hidden tests, but takes 7 to 19 minutes, with 22 to 31 requests. Claude Code works in many small steps and resends a large context at every step: great for a fast cloud model, expensive at ~34 local tokens/s;
- **on the hard ones,** what brings it down is a runaway response. All three harnesses have a ceiling of ~32 thousand tokens per response. At ~30 tokens/s, **a single response that runs to the ceiling lasts ~18 of the 20 minutes.** The difference is how many times the model runs away: responses above 30 thousand tokens happened 2 times on pi, 10 on OpenCode and 12 on claude-local.

I had a hypothesis that pi capped the response and the others did not. The data knocked it down: the limit is practically the same. The most likely cause is the context each harness builds (pi's is lean), but that is **not proven**.

And when it finishes, the local model delivers code at the same level: in the blind review, claude-local and OpenCode scored 4.33, pi 4.0, Sonnet 4.0 and Haiku 3.33, within the noise, except Haiku. The low scoreboard of the local harnesses is a time problem, not a quality one. A lesson few people apply: **the best harness in the cloud is not automatically the best with the local model.**

### The slowness, with transparency

The timings bothered me: you cannot wait hours for an answer, especially if it were something in production. How do I explain that slowness in a workflow that exists to optimize time, cost and quality? I do not explain it: I show it as a result. Measuring before adopting is exactly what shows where local works and where it does not. "Free local model" sounds great until you measure.

## What it cost

A survey of the Claude Code transcripts on Linux and Windows, from the first test over the weekend to the routing decision, with no duplicates (by each message's id), with the official API prices checked on the day of writing this post:

| Model | Requests | With cache | Without cache |
|---|---|---|---|
| Opus 5.5 | 1,916 | US$ 180.71 | US$ 1,996.65 |
| Fable 5.2 | 126 | US$ 19.57 | US$ 125.82 |
| Sonnet 5.5 | 326 | US$ 8.57 | US$ 89.51 |
| Haiku 5.5 | 10 | US$ 0.03 | US$ 0.06 |
| **Total** | **2,378** | **US$ 208.88** | **US$ 2,212** |

Add to that the cloud rounds on the Pro account (US$ 0.95 for Haiku and US$ 10.29 for Sonnet). The real cost, for me, is the Max subscription: the API value is a reference for people who pay per token. The local model counts as zero: the energy is on the order of tens of Wh, and I did not count it.

Two numbers to keep:

- **Prompt caching saved ~90%.** About 539 million tokens were read from cache. When the start of the conversation (instructions, tools, documents) is the same as the previous call, the provider reuses what it already computed and charges a fraction of the price. Practical tip: keep the start of the prompt fixed, put what changes at the end and do not switch models mid-session. On the local model, the cache does not save money, it saves time: the same principle holds in llama.cpp.
- **The main session cost US$ 91.89 and the subagents US$ 117.00** (Opus US$ 88.83, Fable US$ 19.57, Sonnet US$ 8.57).

### The leak I caught

In the middle of building the batch, the consumption struck me as odd: the plan's 5-hour limit was climbing much faster than in other work. My suspicion was the main session, long and on Opus. The measurement showed something else: **~80% of the spend in those 3 hours (US$ 47 of US$ 59, in API equivalent) came from the builder agent and three workers it opened, all on Opus**, across 360 calls with 330 to 456 thousand tokens of context each.

On every action, the agent resends the whole conversation to the model. With 400 thousand tokens of history, each step reread an entire book. The cache makes each read cheap, but 360 steps add up. It is like using a truck to go to the bakery, with the cargo bed full.

**The cause was an orchestrator mistake,** and I am telling it because that is the point: the rule already existed, and it broke it out of convenience.

1. Fixes from a closed list went to Opus, when my rule sends that to a cheaper model.
2. It resumed an agent with ~300 thousand tokens of history, instead of opening a new one with a short brief.
3. The brief did not say the model for the sub-subagents, and they inherited Opus.

The orchestration rule gained this trap, with the numbers: a closed list goes to a cheap model in a fresh agent, never resume an agent above ~150 thousand tokens, the brief states the model of whatever the subagent opens, and long waits wait for the notification instead of polling in a loop. Having the rule written down is not enough; you have to measure to know whether it is being followed.

## "With my own eyes"

During the batch validation, the orchestrator wrote that it would check the subagent's result "with my own eyes" before sending Fable to review. I laughed: the machines will take over the world. In practice, the phrase means it does not trust the subagent's report: it reruns the validation on its own, instead of passing along another agent's "it's done".

The chain of trust ended up like this: the subagent does the work; the orchestrator checks independently; a different model reviews blind; and I give the final word before any run. Each layer caught something the previous one let through:

1. **The orchestrator's own check caught an AI error:** averages from the first benchmark came out wrong and were fixed before the result was closed.
2. **The independent review caught what the validation did not:** the 3 blocking and 12 important issues in a batch that had passed everything.
3. **The human caught what the machine got wrong:** the AI concluded the GPU clock did not matter, because it was "only waiting for data". I insisted on measuring with the clock at maximum: if I paid for the hardware, it will work at maximum. It gave +7% to +28%. That case is for the next post.
4. **And the benchmark itself was wrong:** the judge punished whoever added a test to the Makefile, and Haiku found an overflow in the answer key.

Nobody in the chain accepts "trust me", and the machine does not accept it from another machine either.

## Tools that came in, and the ones that stayed in the corner

- **`local-llm` MCP in Claude Code.** I asked whether it was worth having the local model at hand for mechanical work on large files (summarize, extract, filter), with the content staying on the machine. In the test, it summarized a 25 KB benchmark log in 41 seconds (counting the server startup), without Claude reading the file, and every number I spot-checked matched, including fractions hidden in progress lines. The weak point: shallow interpretation (it called "degradation" what was just a small prompt). It entered the workflow for extraction, never for decisions, and anything that goes into public text or a decision gets checked.
- **`claude-local` isolated from the shared memory.** The local model, running in Claude Code, tried to write on its own to the long-term memory that the main agents read as trustworthy. Now it runs with its own configuration, with no access to it. A small model should not write into the context that the others trust.
- **The scattered scripts.** The local server shortcut, `claude-local`, the MCP, the runners and the batch checks ended up scattered around the machine. Only what is reusable goes into the [workflow repository](/en/posts/ai-workflow-repo/), otherwise the mess goes there too.

## The first change made only with numbers

With the results in hand, the orchestrator computed the total cost of each option, per round of 14 tasks, adding the money and the time of a senior dev. **The assumptions are assumed, not measured, and they are declared:** 20 minutes of rework per accepted delivery (the middle of the range from the blind reviews, the same for everyone, because the review differences are noise) and 30 to 120 minutes for the dev to finish each task the agent did not deliver.

| Who | Accepted deliveries | Dev minutes | Money |
|---|---|---|---|
| Haiku 5.5 | 14 | 280 | US$ 0.47 |
| Sonnet 5.5 | 13 | 290 to 380 | US$ 5.15 |
| pi + local Qwen4 | 10.5 | 315 to 630 | 0 |
| OpenCode + local Qwen4 | 6.5 | 355 to 1,030 | 0 |
| claude-local + local Qwen4 | 4.5 | 375 to 1,230 | 0 |

**The dev's time dominates the cost.** Running local to save US$ 0.47 per round costs 35 to 350 more dev minutes. And the more expensive model did not deliver more. The case for the local model, then, cannot be money against Haiku: it has to be privacy, volume with no subscription limit, offline work or a lab.

I read the numbers and approved. The routing table of the global orchestration rule changed like this:

| Model | v1 | v2 |
|---|---|---|
| Opus | Orchestrates, decides, splits, reviews | Same |
| Sonnet | Code with a closed spec | Code that touches authorization, visibility, multitenancy or security; and when Haiku fails the same task |
| Haiku | Mechanical task, no decisions | **Code with a closed spec (the new default)** and mechanical tasks. Always with review, focused on scope and permissions, because of the Director case |
| Fable | With caution: independent review at a critical point | Same |
| Local Qwen4 (MCP) | — | Extraction and mechanical summarizing of large local files |
| Local Qwen4 coding | — | Only through pi, on a short or offline task. Never with OpenCode or Claude Code as its harness |

**The limits of this evidence:** 14 tasks in 3 languages, 2 rounds per harness, review on 3 to 5 tasks, assumed rework premises and a fair column that depends on our classification of the judge's defects. That is little for a universal truth, and enough for a rule in my workflow, which can be revisited with the next measurement. That is why the next batch already has a list of improvements that came out of this one's stumbles: validate the answer key with a cheap pilot round, stop punishing good practice, more rounds to treat noise as data, and every request to the server tagged with harness and task.

The question stopped being "which model is better?" and became "which combination fits which job, and what does it really cost?".

## The diff from v1 to v2

v1 ended with seven items the teammate itself thought were missing. Where each one stands:

| v1 item | State in v2 |
|---|---|
| 1. A rule that depends on memory becomes an automatic gate | **Open.** The batch's judge is an automatic gate, but in my projects it does not exist yet |
| 2. Measure whether the test catches bugs | **Measured and proven in the batch** (mutation ≥ 80% with Mull, mutmut and Stryker.NET). Turning it into a gate in the projects is still missing |
| 3. A rule to check a subagent's report | **Done in practice:** the chain of checks above, with blind review by a different model |
| 4. Nobody measures tokens | **Measured by hand** (the count in this post, and the leak it found). An automatic monitor is the next idea |
| 5. Local AI has no role | **Solved with numbers:** MCP for extraction and pi for a short or offline task, and where it does not go |
| 6. The end of an issue depends on memory | **Open** |
| 7. The workflow is not versioned | **Solved** in the [repository post](/en/posts/ai-workflow-repo/) |

## What now?

Two posts come out of this experiment. The next is the local model on Linux, end to end: kernel, Mesa, the right disk, the GPU clock and the graphical interface crashing with the GPU at maximum. After that, maybe one on how to build an agent benchmark you can trust, with all the judge's stumbles.

What stays from this v2 is the criterion, which works for anyone: pick the model and the harness by the type of work, measure the total cost with your own time included, always review, and only change the rule when you have the number in hand.
