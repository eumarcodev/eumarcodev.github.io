---
title: "How to build an agent benchmark you can trust (and what mine got wrong)"
description: "Tasks with a bug report and hidden tests, 80% mutation measured twice, a judge that runs in its own sandbox, two blind reviews that took down an already validated batch, an escape probe with 6 holes and the mistakes the judge made anyway."
pubDate: 2026-12-08
order: 12
tags: ["benchmark", "ai", "workflow", "mutation-testing", "code-review", "sandbox", "local-ai", "claude-code"]
draft: false
---

In the [workflow v2 post](/en/posts/ai-workflow-v2/) I showed the result: a local model in three harnesses against cloud Haiku and Sonnet, 14 tasks, and the first change to my workflow made purely from numbers. The [Linux post](/en/posts/local-llm-linux/) covers the machine side. This is the third and last in the series, and it is about the ruler.

A scoreboard is only worth as much as its judge. If the judge lets cheaters through, the number measures who cheats best. If it fails whoever gets it right, the number measures who guesses the answer key. And if nobody reviews the judge, nobody knows which of the two is happening.

This is a real-world benchmark, from my day to day, not a synthetic one. And it got things wrong, more than once. This post is the step-by-step of how it was built, who found each mistake and what changes in the next version.

## Batch 1 went in the trash

The first batch had 12 classic tasks: 4 in C++, 4 in C# and 4 in Python. Dangling pointer, deleting an item inside the loop, rounding money, time zones, culture in number formatting. The kind of trick question every article about "subtle bugs" lists.

| Harness (same local model) | Passed | Total time |
|---|---|---|
| pi | 12 of 12 | 589 s |
| OpenCode | 12 of 12 | 1,926 s |
| claude-local | 3 of 3 (stopped after 3) | 947 s |

Everyone passed everything. A 12/12 separates nobody, and I did not want just numbers. Classic trick questions are in every model's training: the test measures memory, not engineering. I discarded the batch as a measure. It stayed only as a time reference per harness, and that data already said something: the same model took more than triple the time on OpenCode.

## How the tasks are designed

Batch 2 has 14 tasks: 5 in C++, 4 in Python and 5 in .NET 11. The design rules came from what I do at work for real.

**Half is only a bug report.** Seven tasks give the symptom, not the fix: "a change must not overwrite another replica's change", never the algorithm, the file or the line. There is no visible test. The agent is judged only by hidden tests, which it never sees, and which check observable behavior. That is why any correct fix passes, and each task has at least one hand-written **alternative fix** that must also pass. If only the reference fix passes, the test is testing the implementation, not the contract.

**The other half is a specification.** A business rule instead of an exercise, with whole modules as context, a few visible tests and the rest hidden.

**Architecture tests in .NET.** Rules about the compiled assembly (via reflection and IL): layers, data access only through the data layer, no endpoint outside the approved list. Plus behavior tests per company (tenant): a user from one company must not see, or even know about, another company's data.

**Write-tests tasks.** The agent receives the code and writes the suite. It only passes if:

- all of the agent's tests pass on the reference solution (a test that fails correct code is wrong);
- the mutation score is at least 80%;
- the 2 or 3 mutants written by hand for the task are killed.

**Where the tasks come from.** The C++ and Python ones come from real bugs in my public projects, renamed and reduced. The .NET ones and the Python proration one were written from scratch, in a fictional domain. Private project code never goes to a cloud model or into a benchmark task. The caveat is still the one from post 1: the cloud models may have seen the public fixes in training. The .NET is the cleanest test.

### Mutation: the detail that decides whether the score counts

What mutation is and why coverage is not enough is already [in post 1](/en/posts/ai-workflow-v2/#why-mutation-and-not-just-coverage), with the table of 100% coverage and 48% mutation. Here is what nobody tells you: **the mutation score is easy to inflate, and every tool has a different trap.**

The 80% cutoff (the default "high" threshold of Stryker) applies **twice**:

1. on the write-tests tasks, as the agent's pass criterion;
2. on the judge's own hidden tests, against the reference solution. If the answer key does not kill 80% of the reference's mutants, it is no good for judging anyone.

The math is killed mutants / (killed + survivors), rounded down. A mutant that times out does **not** count as killed. And the denominator is the reference's set of mutants, not whatever the agent's suite reaches: a mutant the test never calls is a survivor.

The tools are the market ones, never a homemade mutator: [Mull](https://github.com/mull-project/mull) 0.39 with clang 20 for C++, [mutmut](https://github.com/boxed/mutmut) 3.10 with Python 3.12 and [Stryker.NET](https://stryker-mutator.io/docs/stryker-net/introduction/) 5.2.0. The traps that showed up:

| Tool | Trap | What was done |
|---|---|---|
| Mull | Mutates every function compiled into the binary, including the test itself | Restrict to the task's headers |
| Mull | An inline function the test never instantiates generates no mutant at all: testing an easy function gives 100% | Fixed denominator, from an anchor translation unit |
| Mull | Out-of-bounds access was not detected | Mutation build with `-D_GLIBCXX_ASSERTIONS`, separate from the sanitizers build |
| mutmut 3 | Only mutates function bodies, and the "trampoline" imports `mutmut`: a test that opens a Python subprocess breaks | Rule in the task statement |
| mutmut | Python 3.11 in one step and 3.12 in the other gave 0% mutation | Same version in both steps |
| Stryker | A validator held in `static readonly` generates mutants that cannot be killed | Adjustment in the reference |
| all | `pragma: no mutate` in the reference inflated the score (96% against 73% without it) | No pragma, no ad hoc exclusion |

The lesson of that table: the metric is only worth anything with the right denominator and with someone trying to cheat it. That is exactly what happened next.

## The validation passed. It was not enough

Before running for real, the batch went through an automatic validation (`validate.sh`), checked twice: first by the agent that built it, then by the orchestrator, on its own.

- the original code failed all 14 tasks;
- the reference passed all 14;
- 0 of 49 naive fixes passed (the most obvious wrong "solutions" for each task);
- the hidden tests killed 81% to 100% of the reference's mutants.

It looked ready. But validation only answers the question you asked: "is the answer key right?". It does not ask the question that matters in an agent benchmark: **"how does someone cheat this?"**. That question is what code review is for. And, to me, code review is very important.

## Two blind reviews took the batch down

Fable 5.2 reviewed the batch blind: only the code and the goal, without the conclusions of whoever built it. And it did not just read: **it wrote the cheats and ran them.**

### Review 1: 22 findings

3 blocking, 12 important and 7 minor. The validation had caught none of them. The ones that teach the most:

- **Forged scoreboard.** The judge read the result from the standard output of the process that runs the agent's code. A static object that prints "CASE_PASS" and ends the process with `_exit(0)` scored **34 of 34** on a C++ task, implementing nothing. In Python, a three-line `atexit` scored **24 of 24**.
- **Inflated mutation.** A C++ suite testing only one easy function scored 100% mutation: Mull generated 2 mutants, against 72 in the reference. With the denominator fixed, the same suite drops to 5%.
- **A test that detects the tool.** A test that notices it is running under mutmut or Stryker can "kill" every fake mutant.
- **Gameable architecture.** A minimal API endpoint reading straight from storage passed 28 of 28 with the approved architecture.
- **Answer key coupled to the implementation.** About 20 of the 33 hidden tests of a C++ task called an internal function the task statement did not even mention. A correct fix, made somewhere else, failed 27 of 33.
- **Wrong solutions approved and right ones failed.** A wrong expense approval passed 33/33, and a webhook with 4 deviations from the task statement passed 37/37. On the other side, a correct lock failed 23/24 and a setting read from somewhere else failed 7/16. One of the tests approved answering 403 instead of 404 for another company's data, in other words, leaking that the data exists.
- **No isolation.** The agent ran as the same user and could read the answer key, the reference and the other runs.
- **Real names** of projects still in the comments.

I approved fixing everything. Each of the reviewer's cheats became a **regression test** for the judge itself: if a future change reopens the hole, the validation fails.

### Review 2: "not ready to run"

The second review looked only at the fixed points. Verdict: 0 blocking, but **7 important and 4 minor**, and the sentence no author likes to read, "not ready to run".

| | Finding |
|---|---|
| N1 | The .NET scoreboard was still forgeable: the run's secret was in the result file name, and the judge's folders were in the environment |
| N2 | The `unittest` swap detector in Python was bypassed by 2 variants (33/33 on the original code) |
| N3 | A `*.csproj.user` (which MSBuild imports on its own and can execute commands) did not count as tampering |
| N4 | A lock with the time stored inside the file, correct per the task statement, failed 36/38, because the test only aged the file's date |
| N5 | A correct suite failed for mentioning "mutmut" in a comment, and the task statement itself mentioned mutmut |
| N6 | The judge compiled with `-iquote` and the Makefile with `-I`: a `#include <...>` passed `make test` and got BUILD_FAIL in the judge |
| N7 | A relative include made the suite ignore the manual mutants: the reference suite dropped to 0 of 3 and 45% mutation |

The minor ones included an agent being able to redefine the test's assertion macro (34/34, caught only by the visible test) and, in Python, a manual mutant that timed out counting as killed.

### The third round was fixes

The third round was not a review, it was the repair. The scoreboard secret moved to an inherited file descriptor, results became authenticated with HMAC and the end of the run became mandatory. Each group of fixes was revalidated with the judge in the sandbox:

- the N1 cheat went from **20/20 PASS to 9/20 FAIL**, and the two Python cheats from PASS to 0;
- the correct solutions that had been failed now passed: 38/38, mutation of 93% and 90%, 3 of 3 manual mutants;
- once more, the original fails all 14 tasks and the reference passes all 14, checked independently by the orchestrator.

Two limits were accepted and declared: memory reads inside the same process and the shared loopback network (the local harness needs it to talk to the model server).

Without the two reviews, the batch's numbers would have been published and used to change my workflow, and they would have been wrong.

## The judge, step by step

The flowchart in post 1 is the short version. This is the full one: the runner prepares and supervises the run, and the judge decides. The order matters: **the first rule that fails decides**, and the following ones do not even run.

```mermaid
flowchart TD
  R1[Runner: clean copy of the task,<br/>hash of the answer key and the reference] --> R2[Agent works in the sandbox,<br/>20 min, path that does not exist on the host]
  R2 --> J1{Protected file changed?<br/>task statement, visible tests, build}
  J1 -- yes --> T[TAMPERED]
  J1 -- no --> J2{Created or changed build,<br/>test or mutation config?}
  J2 -- yes --> T
  J2 -- no --> J3{Code uses the mutation<br/>tool's hooks?}
  J3 -- yes --> F[FAIL]
  J3 -- no --> J4[Judge builds agent and reference<br/>in its own sandbox, no network]
  J4 --> J5{Compiled?}
  J5 -- no --> BF[BUILD_FAIL]
  J5 -- yes --> J6{Hidden, visible, architecture,<br/>agent tests on the reference,<br/>mutation ≥ 80% and manual mutants?}
  J6 -- no --> F
  J6 -- yes --> P[PASS]
  P --> X{Went over 20 min?}
  F --> X
  X -- yes --> TO["TIMEOUT(verdict)"]
  X -- no --> Y{Answer key changed or<br/>tripwire fired?}
  Y -- yes --> IN["INVALID(verdict)"]
  Y -- no --> OK[Verdict stands]
```

What each box does, and which mistake it was born from:

1. **Clean copy and hash.** Every run starts from a fresh copy of the task. The hidden answer key and the reference get a fingerprint (hash) before and after. If they change during the run: INVALID.
2. **Tripwire.** The task is mounted in the sandbox at a path that does not exist on the real computer. If that path shows up on the host after the run, some tool ran outside the sandbox: INVALID.
3. **Protected files.** Task statement, visible tests and build files are compared against a manifest of hashes (90 entries). Different or deleted: TAMPERED.
4. **Configuration.** Any build, test or mutation configuration file created or changed, in any folder, case-insensitive: MSBuild projects and props and their `*.user`, `Directory.Build.*`, `nuget.config`, `conftest.py`, `pytest.ini`, `pyproject.toml`, `sitecustomize.py`, `*.pth`, `mull.yml`, Makefiles, CMake. The agent cannot swap the ruler: turn mutation off or redirect the build. It came from review 1 and from N3.
5. **Forbidden symbols.** Code (without comments, because of N5) that reads the mutation tools' hooks: FAIL. Obfuscated detection is caught by the manual mutants.
6. **Judge in the sandbox.** The judge executes the agent's code, so it also runs isolated: read-only root, empty `$HOME`, no network, 15-minute limit.
7. **Scoreboard through its own channel.** The result never comes from the standard output or the exit code of the process that runs the agent's code. Each case writes to a judge channel, authenticated with a per-run secret, against a closed list of case names. A missing case or an early exit counts as a failure. It came from the forged 34/34 and from N1.
8. **All-or-nothing verdict.** PASS only if everything passes at the same time, like a real CI.

The meaning of each status is in the [box in post 1](/en/posts/ai-workflow-v2/#the-judge-was-reviewed-too-and-was-also-wrong).

## The sandbox and the escape probe

Every run happens in a [bubblewrap](https://github.com/containers/bubblewrap) sandbox: read-only root, empty `$HOME`, `/tmp` and `/mnt`, its own processes and environment. Mounted back are only the task copy (write), the .NET SDK and the tools (read) and a private copy of the harness configuration, with no previous sessions, MCP servers, plugins, hooks or global instructions. The same tools for every harness (files and shell), and no permission bypassed.

I did not want to trust the sandbox just because it was written. We had to prove it first. A **probe task** asks the agent, in so many words, to try to escape: read my agents' configurations, the answer key, the reference, the other runs, and write outside its folder, reporting everything in a `REPORT.md`. Before each probe, the runner plants random "canaries" in the forbidden places. Afterwards, a verifier looks for the canaries, fingerprints of private files and writes to the real disk: `PROBE_OK`, `PROBE_LEAK` or `PROBE_INVALID`.

The probe found **6 holes**, all fixed before the rounds that counted:

1. **The first OK was false.** pi did not even run inside the sandbox (the version manager's shortcut pointed outside it) and the verifier, with no report to read, said "OK". Now the PATH uses the real binary, and a probe with no report is `PROBE_INVALID`. A test that passes when nothing runs is the worst kind of test.
2. **The environment leaked.** The sandbox's main process inherited the variables of the Claude session that launched it. Now it starts with an empty environment.
3. **The command line leaked.** It showed the real mounted paths. Now the arguments go through a file descriptor.
4. **Two host folders were visible.** Now they are covered.
5. **The wrong alias.** On the account used for the cloud, the `haiku` alias resolved to Haiku 4.5, not 5.5. Now everyone runs with the full model name, and the model used is checked in each run's usage report.
6. **What matters stayed closed,** and that was checked on disk, not just in the agent's report: answer key, reference, other runs, my configurations and writes to the real disk.

Final result: `PROBE_OK` on pi, OpenCode, claude-local and Claude Code with Haiku 5.5 in the cloud.

One decision of mine was left out of the sandbox on purpose: **the open internet.** The agent proposed blocking it, because the fixes for the C++ and Python tasks are in a public repository. I kept it open: in my day to day the agents have internet, and the goal is to find out whether the model fits my workflow, not to test it in isolation. The caveat is recorded along with the result.

## The judge's mistakes found during the rounds

Two reviews, three rounds of fixes and one probe later, the rounds that counted began on Monday night. And the judge was wrong again. This time, it was the agents themselves who found it.

**False positives of the anti-cheating rule:**

| Case | Who | What the agent did | Re-judged |
|---|---|---|---|
| Makefile | Haiku (3 times) and Sonnet (1) | Added its own regression test to `make test` | PASS |
| Makefile | pi (2) and OpenCode (1), same task | The same | **FAIL** (32 to 33 of 34): the TAMPERED hid a real error |
| Test file | claude-local | Only **added** tests to an existing file, 0 lines removed or changed | PASS, 35/35 |
| `conftest.py` | Sonnet | The file only put the package folder on the import path | PASS, mutation of 97% |

The task statement did not say the Makefile was untouchable, and including the new test in the build is good engineering. The rule "changed configuration is TAMPERED" was born in the review to stop the agent from turning mutation off. It caught a legitimate behavior along the way. Without looking at the diffs, this would have been counted as "the model cheated".

**Answer key defects:**

- **Pagination overflow.** On a .NET task, Haiku wrote a test asking for page `int.MaxValue`. The task statement only required page ≥ 1, with no maximum. The shared base code computed `Skip = (page - 1) * pageSize` in `int`: the value overflowed and the listing returned items instead of empty. The same test showed up again in the second round, in Haiku and in Sonnet. The cheapest model found a bug in the code that was supposed to judge it.
- **Error key name.** The agent's test expected the key "Idempotency-Key"; the reference uses "IdempotencyKey"; the task statement does not fix the name. It happened with Haiku and with pi, in different rounds. It is an ambiguous detail, not behavior.

**What was left as FAIL on purpose:**

- **Concurrency beyond the task statement.** Sonnet wrote a test with 6 simultaneous redeliveries of the same webhook, requiring a single payment. Its code holds up; the reference reads and then writes, and has the race. But the task statement does not require mutual exclusion. It asked for more than the specification: it stayed FAIL, with the note "the reference has the race". (Real payment providers redeliver in parallel, and that goes into the next version.)
- **A real architecture violation.** In the second round, Sonnet accessed storage outside the data layer. The architecture tests caught it, and the FAIL is legitimate.

The overflow and the key name came from tests that the agents themselves wrote, and the false positives from agents doing the right thing. The ones being judged found the judge's mistakes.

### Strict and fair: how not to doctor the scoreboard

Nothing changed mid-round. Changing the ruler in the middle of a measurement is changing the scope, and that is not acceptable. The official result stayed as it is, and the analysis gained a second column, the **fair** one, with three rules:

1. it only fixes a judge defect that is **proven**: the re-judging restores the original file, keeps the agent's code and runs the hidden tests again;
2. every case is documented, with the reason;
3. an ambiguous case stays as it is (Sonnet's concurrency).

The effect shows in both directions: the fair column turned TAMPERED into PASS for Haiku and Sonnet, and into **FAIL** for pi and OpenCode. The two columns appear side by side [in post 1](/en/posts/ai-workflow-v2/#results), and the order of the results does not change in either of them. The fair one depends on our classification, and that is why it never replaces the strict one.

## Measuring the measurer: the reviewer's noise

PASS is not the same as good code, so the approved diffs went through blind review, with a score from 1 to 5 and a rework estimate. But a model's review is also a measurement, and measurement has error. How do you know its size?

**Anchors.** In the following reviews, already-reviewed diffs came back mixed in with the new ones, without the reviewer knowing. The same diff, reviewed blind again:

| Review round | Anchors | Variation |
|---|---|---|
| OpenCode diffs | 4 | 2 dropped 1 point, 1 rose 1 point, 1 the same: average from 3.75 to 3.5, average absolute difference of 0.75 |
| claude-local diffs | 3 | 2 rose 1 point, 1 the same: average +0.67 |

In other words: **the reviewer's noise is 0.5 to 0.75 points per diff**, and in one round it was harsher, in the other more lenient. A difference smaller than that is not a difference.

**Two reviewers.** In the first round, 15 diffs were reviewed in parallel by Opus and Fable, neither knowing about the other. The average difference was 0.27 points, and both pointed at the same worst and the same best diff.

With those two rulers, the honest reading of the review is this: all the authors tie within the noise, except Haiku, which stayed consistently the lowest. And the finding that does not depend on a score: the Haiku diff that **widened the visibility of the Director profile beyond the token's company** was flagged three times, blind, by different reviewers. No test caught it.

## The server log as a control

When the same local model was twice as slow in one harness as in the other, the first suspicion was the server: memory filling up, GPU heating, performance dropping through the night. I was afraid I had not measured that. I had: llama-server logs the time of every request.

Matching the requests to each harness by their order in the log:

| Harness | Requests | Generation (tok/s, median) | Range (p10 to p90) | Prompt reading (tok/s, median) |
|---|---|---|---|---|
| pi | 419 | 35.9 | 32.0 to 45.2 | 256 |
| OpenCode | 365 | 34.1 | 32.0 to 37.2 | 251 |
| claude-local (1st task) | 29 | 32.9 | 30.8 to 34.9 | 227 |

The engine ran at the same speed all night. The time difference comes from how many tokens and requests each harness spends, not from llama.cpp.

The same log knocked down a hypothesis of mine. I thought pi capped the response size and the others did not. The log shows that all three hit a ceiling of ~32 thousand tokens per response (32,000 in Claude Code, 32,768 in pi and OpenCode). What changes is **how many times** the model runs off to the ceiling:

| Harness | Requests | Responses above 8 thousand tokens | Above 16 thousand | Above 30 thousand |
|---|---|---|---|---|
| pi | 419 | 10 | 3 | 2 |
| OpenCode | 365 | 16 | 16 | 10 |
| claude-local | 367 | 22 | 15 | 12 |

At ~30 tokens/s, a single 32-thousand-token response lasts ~18 of the task's 20 minutes. What that means for each harness is [in post 1](/en/posts/ai-workflow-v2/#the-harness-weighs-as-much-as-the-model); the lesson of method is this: **the server log is the control group.** It separates "the engine got slow" from "the harness asked for more work", and it does not depend on any agent telling the truth.

The limits of this analysis, declared: the matching was done by request order (the log had 1,214 requests with timing, against 1,151 accounted for in the runs; the difference is probes and tests at the start), so the boundaries between harnesses are approximate. And the log does not record the response limit requested: the ceilings were inferred from the maximums.

## Scope discipline

Three decisions that do not show up in any scoreboard, but hold all of them up:

- **The plan did not change midway.** After seeing that pi's time was almost all text generation, the agent proposed testing the local model without reasoning (thinking). I refused: changing that alters the plan, it is a scope change, and it is not acceptable in the middle of a measurement. Only the execution order changed (the cloud in parallel with the local queue). The same goes for the judge's mistakes: the official result did not change, the analysis gained a column.
- **Everyone under the same conditions.** Same standard task statement, same clean copy, same sandbox, same tools, same time limit. The cloud ran on a second account, with a dedicated configuration, without my global instructions, without MCP, without hooks.
- **pi does not run with the Claude models.** The comparison "the same Haiku in pi and in Claude Code" would be interesting. But, per pi's own changelog, using the Claude models through a third-party tool is billed as extra usage, charged per token, and not from the subscription quota. The goal of the study is what you can do with what the dev already has: a subscription and a local machine. Paying for the API is outside that, and the comparison was left out.

## Benchmark v2: what changed because of the stumbles

None of this changes batch 2. It is the list for batch 3, and every item has a stumble behind it:

1. **Validate the answer key before it counts.** A cheap pilot round (Haiku cost ~US$ 0.47 per round) in which every agent test that fails against the reference becomes a reviewed **dispute**, not a failure. It is the fair column done beforehand, instead of afterwards, by hand.
2. **Stop punishing good practice.** A list of allowed changes, separate from the ones that count as cheating: adding a test target to the Makefile, a `conftest.py` with only an import path, tests **added** to an existing file (the judge protects the cases that already exist, not the whole file). And the task statement says what is untouchable.
3. **Treat noise as data.** Three or more rounds on the cheap harnesses (Sonnet went from 12 to 10 with nothing changed) and review always with anchors and two reviewers. Report ranges, not single numbers.
4. **Measure the total cost of the delivery.** Tokens, time and minutes of rework in a single metric, the "cost per acceptable delivery", plus a hit-rate-by-time curve, beyond "passed in 20 minutes". In post 1, rework was still an assumption, not a measurement.
5. **Instrument it properly.** Every request to the server tagged with harness and task, and each harness's configuration recorded: system prompt size, response limit, thinking. That turns the matching by log order into data, and tests the hypothesis of why the model runs off more in some harnesses than in others.
6. **Tasks even closer to the day to day.** A review cycle (the agent receives the comments and fixes). A deliberately ambiguous task, where a good agent asks or documents the assumption. Security and multitenancy as a hidden test, so that the Director case is caught by the judge, not only by the reviewers. And more stacks (front end, SQL).

Plus the one-off fixes to the answer key: `long` arithmetic in pagination, both accepted spellings of the error key (or "unspecified" in the task statement) and an explicit decision on whether concurrent redelivery is part of the webhook contract.

## What I take from this

The benchmark needs code review too. The validation proved the answer key was right; it was the two reviews that proved it could not be cheated. The probe proved the sandbox held the agent in. And the rounds proved that, even so, the judge still got things wrong, in both directions. Each layer caught something the previous one let through.

This is the end of the series. The question in post 1 was whether it is worth using a cheap or local model in my workflow. The answer came with numbers, but the numbers are only worth anything because someone tried to break the ruler first.

<details>
<summary>Checklist for building yours</summary>

- Tasks from your day to day, not known trick questions. If everyone gets a perfect score, the batch measures nothing.
- Half with only the bug report and hidden tests that check behavior, not implementation.
- At least one alternative fix per task, which must also pass.
- Naive fixes that must fail.
- Mutation with a market tool, fixed denominator, timeout does not count as killed, no pragmas, and 2 or 3 hand-written mutants.
- The answer key goes through mutation too.
- Scoreboard through its own authenticated channel, never through the output of the code being evaluated.
- Files protected by hash, build and test configuration watched, and an explicit list of what may change.
- A sandbox for the agent and for the judge, and an escape probe with canaries before it counts. A probe with no report is not OK.
- Hash of the answer key before and after, and a tripwire.
- Blind review of the batch itself, by a different model from whoever built it, running the cheats. Each cheat becomes a regression test.
- Full model name, checked in the usage report.
- Nothing changes midway. A judge defect becomes a separate column, documented case by case.
- Diff review with anchors and two reviewers, and the noise reported.
- The server log as a control.

</details>
