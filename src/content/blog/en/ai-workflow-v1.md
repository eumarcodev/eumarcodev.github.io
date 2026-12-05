---
title: "My AI workflow, v1: a teammate, not vibecoding"
description: "From ChatGPT in 2023 to TurboQuant in llama.cpp, from Claude Pro to Max: how I work with AI as a teammate today, with rules, subagents, long-term memory and me deciding what gets in. Plus the critique the teammate itself wrote of the process."
pubDate: 2026-12-05
order: 6
tags: ["ai", "workflow", "claude-code", "ai-memory", "llama-cpp", "local-ai", "lowlat-capture", "pushfps"]
draft: false
---

In the [62 → 46 → 25 ms post](/en/posts/latency-hunt-lowlat-capture/) I said that was where my way of working with AI started to take shape, and that it might become a post. Here it is. This is version 1, written the way it is today, flaws included.

First, the main point: this is not vibecoding. Not even close. There is a process, there are strict rules, there is software engineering and architecture behind it. The AI comes in as a helper, but everything starts with me: the idea, the architecture decision, what goes in, how it goes in and what comes out, from a simple library to a whole feature. I do accept solutions from the agent, but only after I understand, validate and approve them. Every line of code goes through my review, and whatever is wrong I fix before it ships.

## How it started: a skeptic talking to ChatGPT

I started using ChatGPT right at the start of the boom, in early 2023. In January of that year Brazil was already the 5th country by visits to OpenAI's site, according to Semrush data [cited by Forbes Brasil](https://forbes.com.br/forbes-tech/2023/05/brasil-ja-e-o-5o-pais-que-mais-usa-chatgpt-homens-representam-89-de-acessos/) (Portuguese). I was one of those visits, trying to understand how it worked: asking a few things, asking for some code. And spending more time fixing the code it gave me than actually using it.

I was somewhat skeptical about AI for software development. For someone who has worked on low-latency and embedded systems for about 15 years, code that "looks right" is worth nothing.

About two years ago I found Anthropic, through [Cline](https://github.com/cline/cline) in VS Code, still without really understanding how it all worked underneath. Then the RAG wave came: I studied it, applied it, even built a vector database. But something was still missing: a workflow for people who actually do software engineering and want something professional, whether in my day job or in my garage projects.

## Understanding it from the inside: local AI on ZorinOS

What flipped the switch was understanding how it works inside, and for that I needed to run models on my own machine. My interest grew after I found the Brazilian channel [AI ProgBr](https://www.youtube.com/@AIProgBr), which covers local, offline and open source AI.

My Windows install is the more professional environment, so local-model experiments live on a ZorinOS dual boot. The trail, going by file dates:

- **Late August 2026:** Ollama, the first models running at home.
- **September 2026:** I cloned the [llama.cpp fork with TurboQuant](https://github.com/TheTom/llama-cpp-turboquant), built it with HIP for the RX 9070 XT and started measuring. [TurboQuant](https://arxiv.org/abs/2504.19874) is a Google Research method that quantizes the KV cache to about 3 bits with no training or calibration; in upstream llama.cpp it is still just a [feature request](https://github.com/ggml-org/llama.cpp/issues/20977). I tested several Qwen models; the script that survived runs `llama-bench` on Qwen3.6-35B-A3B (a MoE) with the value cache in `turbo3` and binary-searches how many expert layers must stay on the CPU: 10 does not fit, 20 runs.
- **November 2026:** a test of Claude Code pointed at a local Qwen3.8-27B: ~38-42 tokens/s with ROCm and MTP, ~14 tokens/s with Vulkan and no MTP. Workable, but not the main teammate yet.

Running local models, refining my prompts and building a workflow that made sense to me is what made me see the power this can bring to my projects. Knowing where a model fails (context that overflows, quantization that degrades, a vague prompt that turns into hallucination) is what lets you design rules that hold those failures back.

## Engineering principles

The code that comes out of here must be maintainable by an experienced programmer who never talked to the AI. That holds for the garage projects and for my day-to-day programming. The principles:

- **I decide.** The idea, the architecture, what goes in, how it goes in and what comes out. A solution from the agent only gets in after I understand, validate and approve it.
- **Every line goes through my review.** Whatever is wrong I fix before it ships.
- **Established patterns, nothing invented.** Clean Code, SOLID, Clean Architecture and Vertical Slice; DDD only when it is needed. The layers are the ones the application asks for, no more, no less. Nothing added because it looks pretty, nothing hallucinated by the agent.
- **Tests that guarantee business rules.** Minimum 90% coverage, with unit tests that reflect the business rules, and I review the tests too, so the agent does not write tests just to hit coverage. Code coverage does not guarantee quality; well-written tests do.
- **Measure before claiming, with more than one instrument.** When performance is the topic, measurements follow A/B/B/A order: run version A, then B, then B again and A again, so warm-up, temperature and background noise weigh the same on both sides.
- **Verification gates before any risky action.** In [lowlat-capture](https://github.com/eumarcodev/lowlat-capture#how-this-project-is-run-engineering-principles-and-ai), for example, nothing was written to the card's flash without passing them.
- **AI mistakes in the open,** with how they were caught.
- **When the AI struggles, I take the wheel.** If the agent is struggling hard with something, I do it myself, explain it, and what I learned goes into long-term memory so it does not happen again.

## The v1 workflow

### Global rules

A rules file that applies to every project (Claude Code's global `CLAUDE.md`) says three things:

1. **Talk to me in Portuguese; whatever goes into the repository (code, commits, PRs) in English.**
2. **At the end of each tested issue, write what was learned to memory:** measured numbers, how it was solved, new gotchas, procedures that changed and the final state. Updating existing pages, not duplicating them.
3. **Delegate execution to subagents, with the model picked by difficulty.**

### Session and token control: subagents

I have a strong bias toward session and token control. The main agent's context is expensive and finite, and what goes into it early gets in the way of reasoning later. So the rule is:

| Model | Role |
|---|---|
| Opus | Orchestrates: decides, splits, reviews. Does the subtle work, where a mistake falsifies the result |
| Sonnet | Code with a closed spec |
| Haiku | Mechanical tasks, no decisions |
| Fable | With caution: independent, read-only review at critical points, or when Opus fails twice |

Reads across three or more repositories, diffs, logs and CI investigations go to a subagent, which reports back in 25 lines at most. Before each command the question is: would the raw output land in my context? If so, delegate. Decisions, irreversible actions, credentials and the conversation with me stay in the main agent. And a subagent's report is not proof: the main agent checks before saying something is done.

That rule was born from a mistake. In late November, in two long sessions, surveys and diffs across several services stayed in the main agent and bloated its context. Each step looked like "just a few calls"; added up, they were most of the session.

### Long-term memory: ai-memory

I use [ai-memory](https://github.com/akitaonrails/ai-memory), by Akita, open source. It hooks into Claude Code (session start and end, every tool call, context compaction, subagents) and keeps a wiki per project: `decisions/`, `procedures/`, `gotchas/`, `_rules/`. For now I only use it; I have not found anything I could help improve yet.

In practice, it is what lets a new session pick up without me repeating the context. A long task ends with a brief page and a handoff, and the next session starts by reading those pages and the project's rules.

### Skills, prompt frameworks and MCPs

- **REA** (reverse-engineer-anything, from the `rea-agents` package): a skill for reverse engineering binaries, firmware and apps, from artifact evidence. That is the kind of work that showed up in the capture card's firmware.
- **Git skills** (the git-workflow plugin) for branches, conventional commits and PRs all the way to merge.
- **Per-project agents and skills:** in the Veyra-NRVideo fork, for example, there are separate agents for build, code, operations and review.
- **Prompt frameworks:** [RACE](https://www.acronymat.com/2024/12/22/race-prompt-framework/) (Role, Action, Context, Execute), [RTF](https://www.rtfprompt.com/framework.php) (Role, Task, Format), and also AUTOMAT and PACEF, covered in [this Na Prática summary](https://napratica.org.br/noticias/automat-pacef-race-as-principais-tecnicas-para-criar-bom-prompt-de-ia) (Portuguese). PACEF is RACE plus example and format: role, action, context, example, format. I use a skill that rewrites a prompt of mine in the RACE pattern before sending it to Sonnet.
- **MCPs:** ai-memory itself and context7, which fetches a library's current docs before any code that uses it. It is the antidote to an agent that "remembers" an API from two years ago.

## From Pro to Max, and the Ultra goal

This month I moved from Claude Pro to Claude Max, because now we are going to wind the cable with projects. Max no longer has 5x and 20x tiers: the old 20x became the Ultra plan. The goal is clear, half joke, half serious: reach the point where Max is not enough and I have to move up to Ultra. If that happens with the token control described above, it is because the real workload grew, not the waste.

## What the teammate thinks is missing

I asked the teammate itself to review the workflow the way it would review a PR: point out flaws and missing steps. It checked each item against my settings and the repositories. The ones that make it here:

1. **A rule that depends on the agent remembering is not a rule, it is hope.** Many of the rules (language, what may or may not appear in public, writing to memory at the end of an issue) are text the agent has to remember. The next step is turning whatever it can into an automatic gate in each project: a hook, pre-push or CI step that runs the tests, checks the 90% coverage, lint and privacy checks, and blocks whatever fails.
2. **The gate measures coverage, not whether a test catches bugs.** Today the only thing ensuring tests reflect business rules is my review. Mutation testing (changing the code on purpose and seeing whether any test fails) would put a number on it, and it fits the measure-before-claiming rule.
3. **There is no fixed rule for what to re-check in a subagent's report.** A subagent once mixed up the release dates of two projects. What is missing is an independent review that checks every number and claim against its source before the result becomes a decision.
4. **Nobody measures tokens.** I want token control and I want to know when Max stops being enough, but nothing records usage per session and per subagent. By my own rule, the instrument is missing.
5. **Local AI has no role in the workflow.** The local Qwen runs at ~40 tokens/s on ZorinOS, but no rule says when to use it: mechanical tasks, private data, offline work.
6. **The end of an issue depends on memory.** Writing down what was learned and leaving a handoff is a rule, but nothing checks it was done.
7. **The workflow is not versioned.** The rules, skills and settings are not in a repository, so v2 of this post would have no diff against v1.

## What now?

This workflow is not about one project: it is about my day-to-day programming with an AI teammate, and the idea is to evolve it so it works on any project where I use AI. I am thinking of creating a repository for it and, maybe, a plugin that can be used in Claude Code, Codex and other harnesses, so other people can use it too. Solving item 7 above is the first step toward that.

The v2 of this post should come once the items above are solved, with the v1-to-v2 diff in the open.

The projects where this workflow was tested in practice are in the earlier posts: the [latency hunt with lowlat-capture](/en/posts/latency-hunt-lowlat-capture/) and the [five PRs in PushFPS](/en/posts/pushfps-five-prs/).
