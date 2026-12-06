---
title: "Selene is going multiplatform, and I stopped before rushing ahead"
description: "A comment asking for Selene on the ROG Ally X became a spike that worked in one night, and then a decision to do it properly: a real multiplatform client, 14 ADRs, C++23, the Google C++ Style Guide, warnings as errors, coverage and mutation testing. The whole path, with the numbers and Fable's review."
pubDate: 2026-12-06
order: 9
tags: ["selene", "helios", "multiplatform", "adr", "cpp", "qt", "architecture", "open-source", "ai", "workflow"]
draft: false
---

One comment, one coffee, a few thousand tokens, and here we are: Helios and Selene again.

Someone commented on [Viktor's video](/en/posts/helios-selene/#the-video) asking when Selene would come out for Windows. They wanted to use it on a **ROG Ally X**, ASUS's handheld that runs Windows. I found that interesting: it's the kind of request that shows the project is taking shape outside my own house. Sleep went out the window, and my GTA VI got pushed back.

This post tells the whole path, from the first quick attempt to the decision to turn Selene into a real multiplatform client. It also explains a few things many people never needed to know: what an ADR is, what a code style guide is for, why you pick the stable version of a language (especially C++), and why an organized project is worth more than a fast one.

## The quick path worked

I started with the obvious route. I asked an Opus agent to scout the terrain: the Ally X, [moonlight-qt](https://github.com/moonlight-stream/moonlight-qt) (Moonlight's desktop client), Moonlight for the Switch, and what SDL and Vulkan offer on each platform. Then came a **spike**.

> **What is a spike?** A short experiment with a time box and a clear question, made to learn, not to ship. The term comes from XP (Extreme Programming), and the picture is a nail: a narrow, deep hole driven through the problem end to end to see what is on the other side. Spike code is **throwaway** by definition: it answers "is this possible?", "what does it cost?" or "where are the rocks?", and then it goes in the bin. What stays is the answer. The classic mistake is the opposite: the spike works and someone decides to ship it as is.

The question was: can we get Selene on Windows quickly? We could. A fork of moonlight-qt, built here, streaming from Helios running on the same machine:

| Item | Result |
|---|---|
| Session start | **2.6 s** |
| Decoding | HEVC through D3D11VA on the RX 9070 XT |
| Resolution | 1080p60 |

With the spike up, Opus wrote a porting plan and I sent it to **Fable** for evaluation. At first I went along with it: a new repository, `Selene-Game-Streaming-Desktop`, with the code copied over and the dependencies local.

## And I stopped

But as the plan moved along, more forks, more dependencies and one more repository to maintain kept creeping in. One repository per platform, each with its own copy of almost everything. It works on day one. By day one hundred, it's a patchwork quilt nobody wants to sew.

I stopped and said: let's review this. The question I asked in the session was:

> "I think we're pulling in a lot of repositories, from a lot of places. We already have these features in Selene Android today, so why don't we start a multiplatform project?"

And right after, the sentence that became the yardstick for everything that followed:

> "this isn't vibecoding, it's engineering. If the way forward is doing it in C/C++, we do it. If we need to build our own Moonlight lib, we do it. I don't want hacks or shortcuts."

**Being open source doesn't mean it has to be done in a rush.** I always care about quality, and if it takes longer, let it be so it's done right. Opus redid the proposal, I asked Fable to evaluate it and debate it with him, and it took two rounds, with rebuttal and counter-rebuttal, until the verdict "approve with changes".

The moonlight-qt fork was **deleted**: the repository, the clone, the build and even the registry key it left behind on Windows. Not out of disrespect for moonlight-qt, quite the opposite.

I'm very grateful to everyone working on these game streaming projects: Moonlight, Sunshine, Apollo, Artemis. Helios and Selene exist because of them. And that's exactly why I want to dedicate part of my time to studying more and supporting the open source community even further, instead of just stacking up one more fork.

## The decision: one client, every platform

What was decided:

- **A single repository for the clients**, which is Selene's own repository. Inside it, a C++ `core/`, a `platform/` layer for whatever is specific to each system, and the apps: `apps/android`, `apps/desktop` and, later, iOS and Switch.
- **The core knows nothing about Qt or Android.** It sits behind a C facade, which is the most stable way for a library to talk to any language: Java through JNI on Android, Swift on iOS, C++ on desktop.
- **The same core on every platform**, with no operating-system `#if` inside it. What changes between Windows, Linux and Android (video decoder, audio, controller, where to store the pairing key) lives in `platform/`.
- **Desktop with QML on Qt 6.12**, but the video surface sits outside the Qt scene: it draws straight to the GPU, with fewer copies, and the interface goes on top.
- **Android keeps its native interface.** The logic migrates to the core gradually, module by module, with A/B testing.

```mermaid
flowchart LR
  subgraph S["Selene (clients monorepo)"]
    C["core/ — C++23, no Qt, C facade"]
    P["platform/ — video, audio, input, key"]
    A["apps/android"]
    D["apps/desktop — QML, Qt 6.12"]
    C --> P
    P --> A
    P --> D
  end
  H["Helios (host)"]
  M["moonlight-common-c"]
  W["pyrowave"]
  M --> C
  W --> C
  H -. "streaming" .- S
```

The rule for keeping a repository separate was written down: **only when it tracks an active upstream or is used by both the host and the client.** That's why Helios (which merges Sunshine), moonlight-common-c and pyrowave stay where they are. And a new repository for Selene was ruled out over a very concrete detail: the app's version number on Android is computed from the number of commits, and a new repository would reset that number. The Play Store rejects a lower version.

## Tidying up before building

Before writing a single line of architecture, I tidied up:

- **ai-memory was reorganized.** The game streaming workspace ended up with 5 scopes, the pages in Portuguese, duplicates merged and routing fixed. That's where any agent gets its context from without me repeating it.
- **The `CLAUDE.md` files got lean.** They kept only the hard rules and the commands, and the details moved to ai-memory: 115 → 55, 77 → 57 and 66 → 55 lines.

It sounds like bureaucracy. It isn't. An agent reads the whole `CLAUDE.md` in every session. If it has 115 lines of detail, the important rule gets lost in the middle of the rest.

## What an ADR is

ADR stands for *Architecture Decision Record*. It's a short document, one per decision, that answers:

- **Context:** what problem exists and which forces are at play.
- **Decision:** what was decided, written as a rule.
- **Alternatives considered:** what was discarded, and why.
- **Consequences:** what gets better, what gets worse.
- **Verification:** how to tell the decision is being followed.

Each ADR has a status: *Proposed* (written, under review), *Accepted* (approved, counts as a rule) or *Superseded* (replaced by a newer one, which gets linked). An ADR is never deleted or silently rewritten: if the decision changes, a new ADR is born.

Why does this matter? Because six months from now someone will ask "why doesn't the core use Qt?" or "why only 64-bit on Android?". Without an ADR, the answer lives in someone's head, or in a lost conversation. With an ADR, it's in a file, along with the alternatives that were weighed. That holds for contributors, it holds for me a year from now, and it matters a lot for AI agents, which don't remember anything that isn't written down.

Selene's 14 ADRs, in `docs/adr/`:

| ADR | Decides |
|---|---|
| 0001 | The monorepo's scope and when a repository stays separate |
| 0002 | The release train: single version, RC and stable |
| 0003 | The core in C++ without Qt, the C facade, HTTP, TLS and crypto |
| 0004 | CMake everywhere, with presets |
| 0005 | The toolchains: Clang as the main compiler on every platform |
| 0006 | Dependencies through vcpkg, with pinned versions |
| 0007 | Language standard, style, static analysis and warnings |
| 0008 | The testing strategy |
| 0009 | The pull request CI and its time budget |
| 0010 | Signing, packaging and updating |
| 0011 | Key storage, configuration, languages and the core's API version |
| 0012 | The video window and the QML interface |
| 0013 | The acceptance hardware |
| 0014 | The desktop stack |

## Style guide: why anyone writes rules for commas

A code style guide is a set of rules about how code is written: names, formatting, which language features may be used and which may not. The idea isn't personal taste. It's that **all the code looks like it was written by the same person**, so the reader spends their attention on what the code does, not on decoding each author's habits.

Selene follows the [Google C++ Style Guide](https://google.github.io/styleguide/cppguide.html), with a single exception, which I approved and which is recorded in ADR 0007: the language standard is C++23, not the C++20 the guide asks for. Everything else applies. A few examples of what that means in practice:

- **No C++ exceptions.** Errors are return values, with `std::expected`. Whoever calls a function sees, in its signature, that it can fail.
- **No RTTI, no modules, no non-standard compiler extensions.**
- **Formatting and rules checked by tools** (`clang-format`, `cpplint`, `clang-tidy`) in CI, not in review.

## The stable language version, and why C++ is a special case

C++ gets a new version every three years: C++11, 14, 17, 20, 23. But "published" doesn't mean "ready to use". Each compiler (Clang, GCC, MSVC) implements the new features at its own pace, and a project that runs on Windows, Linux and Android depends on **three or more compilers** supporting the same thing in the same way.

So the rule is: **the latest stable standard**, today C++23. C++26 has its technical work finished, but the publication process isn't done yet; once it is and the toolchains on all three platforms support it, the migration becomes a new ADR. Using the cutting-edge standard before then means trading a new feature for compiler bugs.

The same reasoning applies to Qt: 6.12 is the most recent long-term support version, and the policy for when to upgrade is also in an ADR.

And then there's the choice of Clang as the main compiler on every platform. The reason is very practical: the mutation testing tool, Mull, requires Clang.

## Warnings are errors

A warning is the compiler saying "this compiles, but I find it odd". In most projects, they pile up until nobody reads them anymore. In Selene, **every warning breaks the build** (`-Werror` / `/WX`).

And there's a rule I made a point of writing down: **nobody looks for a way to turn the warning off.** No lowering the level, no `#pragma` to hide it, no sneaky flag in CMake. If a warning ever has to stay, it will need an excellent justification, written down and reviewed.

## Tests: coverage and mutation

Coverage measures how much of the code the tests execute. Selene requires **90% of lines and branches** on all new code. But high coverage doesn't prove the test is any good: you can execute a line without checking anything it did.

That's where **mutation testing** comes in. The tool makes small changes to the code (swaps a `<` for a `<=`, a `+` for a `-`, deletes a call) and runs the tests again. If the tests keep passing with the wrong code, that "mutant" survived, and the test wasn't protecting anything. The minimum score is **80% of mutants killed**, measured on each PR's diff.

Two details came out of this rule:

- Mull doesn't run on Windows. So mutation runs only on Linux, **and that is only honest if the core is identical on every platform.** Hence the rule of no operating-system `#if` inside `core/`.
- Android's legacy Java doesn't have to reach 90% all at once. New or changed code follows the rule, and total coverage works as a ratchet: it never goes down.

## How the 14 ADRs were written

This is where the workflow comes in. Writing 14 serious documents is the kind of task that shows whether it works or not.

1. **A shared brief**, with the final decisions, read by everyone.
2. **5 writers in parallel**: 2 Opus and 3 Sonnet, each taking 2 to 7 minutes.
3. **A consistency check** by an Opus, cross-referencing all 14.
4. **Independent review by Fable**, receiving the documents without the writers' conclusions. Two ADRs (0008 and 0012) came back as "rework", and he flagged **8 serious findings**.
5. **Second round**: 2 Opus fixed all of them.
6. **Triage of the open questions**: 4 blocking ones, answered by me; 10 that get resolved with a spike; 10 for future stages.

The serious findings, in plain English:

- A required check that **would have blocked the auto-update PR**, because that PR would be opened by a token that doesn't trigger workflows.
- A **TLS certificate pin that OpenSSL would have ignored** in the proposed configuration. In other words, the protection would be written down but wouldn't work.
- The **app identity encrypted by the Android Keystore, restored from a backup** onto a new device: impossible to decrypt. The fix was to take it out of the backup and offer "reset identity and pair again".
- A **Java coverage ratchet that would fail** precisely when tested classes migrated to the core.
- A **video window with an interface on top that doesn't work on Wayland**, the way it was described.
- Differences in the moonlight-common-c build, drift between Gradle and the CMake presets, and the right place for the fuzzing tests.

None of these is a typo. They're things that would only show up months later, in the middle of implementation, or worse, in production. That's why independent review exists.

The 4 blocking questions and what I answered:

- The stable build is compiled from the **same commit as the RC** that was tested.
- A CI failure on `develop` **blocks** promotion to stable.
- PR CI has a budget: **p90 of up to 8 minutes**.
- **minSdk 24** on Android, and 64-bit only.

On the same day, I reviewed the 14 ADRs, fixed them and **accepted** them: [PR #108](https://github.com/eumarcodev/Selene-Game-Streaming/pull/108), which brought in the ADRs, and [PR #110](https://github.com/eumarcodev/Selene-Game-Streaming/pull/110), which changed the status of all of them to *Accepted*. The epic issue is [Helios-Server #219](https://github.com/eumarcodev/Helios-Server/issues/219).

## The numbers

| Item | Value |
|---|---|
| Spike: session start on Windows | 2.6 s |
| Selene PR CI today (measured) | 3.0 to 4.1 min |
| Helios PR CI today (measured) | 7.5 to 11.7 min |
| Projected PR CI for the core, with cache | 3.5 to 6.5 min |
| Approved PR CI target | p90 ≤ 8 min |
| ADRs written, reviewed and accepted | 14, on the same day |
| Serious findings from Fable's review | 8, all fixed |
| Epic estimate | 7 to 11 months of focused work |

The CI time has a history: on Helios, the PR CI got to almost 12 minutes and ended up being turned off. That's why the budget is now in an ADR, with a number.

## Eleven months? I bet not

The agents' estimate was 7 to 11 months: the vertical slice on Windows (pair and open an HEVC session) at 8 to 12 weeks, migrating the Android logic at 8 to 12, a fake host for testing at 4 to 7.

I think it won't take nearly that long. Claude is going to deliver. And that's the point: this project is going to be a practical test of my workflow. With the rules written down, the ADRs accepted and automatic gates in CI, we'll see whether it's truly objective, or whether the estimate was right.

## And the Ally X?

I don't have a ROG Ally X. So the README will say so in plain words: the acceptance hardware is my PC (Ryzen 7 5700X, RX 9070 XT, Helios on the same machine) and, when it arrives, a Windows laptop. The Ally X will run the Windows build, but without me having tested it on one. Linux will ship too, with a warning that it wasn't tested on hardware, until the laptop becomes a dual boot. iOS comes later, because the app's license (GPL-3, inherited from Moonlight and Artemis) has to be sorted out first. The unlocked Switch, which some users have already asked for, also comes later.

And no telemetry until I've analyzed LGPD (Brazil's data protection law). If something goes wrong, the idea is a local report that the user attaches to an issue themselves.

## What comes now

In the end, the "Windows port" turned into a new architecture. Selene is going to become a multiplatform repository, thought through and structured, with clear goals and written development rules.

The order:

1. A PR that **only moves files** (Gradle goes to `apps/android`), without changing behavior, validated by installing the RC as an update.
2. The cut to 64-bit and minSdk 24.
3. The core: the vertical slice on desktop, pair and open an HEVC session.
4. PyroWave on desktop, the Helios features and, last, the migration of the Android logic.

The pentest experiment I promised in the [previous post](/en/posts/ai-workflow-repo/#the-next-experiment) will have to wait. So will GTA VI. Maybe I'll finish it someday, but this is more important.
