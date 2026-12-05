---
title: "Five PRs in PushFPS: from a late-night fork to v4.6.0"
description: "In the 62 → 46 → 25 ms post I promised PushFPS its own post. A fork, one long night, measurements with lowlat-capture and five PRs merged into the original project: my second open source contribution."
pubDate: 2026-12-05
order: 5
tags: ["pushfps", "lowlat-capture", "latency", "frame-generation", "fsr", "open-source", "amd", "ps5"]
draft: false
---

In the [62 → 46 → 25 ms post](/en/posts/latency-hunt-lowlat-capture/) I promised PushFPS would get a post of its own. Here it is.

## What PushFPS is

[PushFPS](https://github.com/DosukaSOL/PushFPS), by DosukaSOL, takes a 30 fps console game coming through a capture card and shows it at 60 or 120 fps on the PC, with AI frame generation. It runs on Windows, on NVIDIA and AMD cards, it is GPL-3.0 and it is built on [Veyra](https://github.com/Likely7/Veyra-NRVideo), the same project as [frame 71](/en/posts/veyra-frame-71/). It has its own frame generation (PushFlow) and AMD's (FSR).

I found it through the video [Grand Theft Auto 6 "60 FPS & Beyond" | Veyra / PushFPS In-Depth Guide](https://www.youtube.com/watch?v=cpDO5c8agp0), by the BenchmarKing channel. It is exactly my case: a PS5 running GTA VI at 30 fps and a PC with an RX 9070 XT to do the rest. The capture card, though, is a different story.

## His card and mine

According to the video description, BenchmarKing uses an **Elgato 4K60 Pro MK.2**, an internal PCIe card, with a PC dedicated to recording. I could not even find that card really for sale in Brazil. And Elgato's top cards are absurdly out of the question for someone who just wants to *play* on the PC. The prices I found today, December 5, 2026:

| Card | Type | Price in Brazil |
| --- | --- | --- |
| Elgato 4K60 Pro MK.2 (the one in the video) | internal, PCIe, 4K60 HDR | R$ 3,900 in a listing on Amazon Brazil (R$ 3,705 via Pix) |
| Elgato 4K X | external, USB, up to 4K144 | R$ 2,479.99 at KaBuM, sold out |
| Elgato 4K Pro | internal, PCIe, HDMI 2.1 | R$ 1,799.99 at KaBuM, sold out |
| 8x Tech MS2131 (mine) | external, USB 3.0 | **R$ 85.40**, via Pix |

In the US the 4K60 Pro MK.2 goes for about US$ 230 to 250 on Amazon. His card makes sense for recording videos for a channel; for playing, the R$ 85 card with the [patched firmware](/en/posts/latency-hunt-lowlat-capture/) does the job.

## The fork

The capture card arrived on November 27. On the 28th came the 46 ms and the 25 ms from the last post, and that same night I forked it: [eumarcodev/PushFPS](https://github.com/eumarcodev/PushFPS). With lowlat-capture already measuring the card, the next piece of the path to measure was PushFPS itself.

The rule I followed from the start: code stays in the fork, measurements go to [lowlat-capture](https://github.com/eumarcodev/lowlat-capture), under `docs/evidence/`. And every change is offered to the original project as a pull request, always with its numbers. Every PR links its evidence files.

The bench: RX 9070 XT, a Samsung QN90F 4K at 165 Hz (Game Mode, VRR on), the MS2131 card on the patched firmware, and PresentMon measuring from Present to screen.

## The night of the 28th

The first PR, [#41](https://github.com/DosukaSOL/PushFPS/pull/41), went out at 11 pm on the 28th and is not even about latency: building PushFPS without Remote Play failed with a C2039 error in `PushDiscord.cpp`. CI always builds with Remote Play on, so it never saw the failure. Twelve lines changed.

A little after 2 am the other three went out:

- **[#43](https://github.com/DosukaSOL/PushFPS/pull/43), Lowest latency with tearing.** With frame generation off, "Lowest latency" now shows each frame the moment it arrives, without waiting for the screen's next refresh. At a fixed 165 Hz, Present to screen went from **3.97/6.50 ms** (p50/p95) to **0.77/0.90 ms**. With VRR and Windows dynamic refresh rate on, the desktop sat at 60 Hz and the same stretch took **23.7 to 33 ms**; with the PR, under 1 ms. With frame generation on, nothing changes: it stays on vsync and VRR.
- **[#44](https://github.com/DosukaSOL/PushFPS/pull/44), a measurement clock.** A millisecond clock drawn into PushFPS's own frame, off by default. It is for anyone timing with a phone camera, as I did in the last post, without a second window on top of the picture.
- **[#45](https://github.com/DosukaSOL/PushFPS/pull/45), the window hint.** In a window, Windows always composes the picture: about **12 ms** from Present to screen, against **0.81 to 0.87 ms** in fullscreen. That is up to two refreshes at 165 Hz. The PR only changes the help text, so users know what they are paying. The 62 ms test from the last post ran PushFPS in a window, so part of that number was this composition.

At 4 am the fork's v4.5.9.1 went out with those three changes, so I could play with them.

## Sunday the 29th: target 60 and the hitch

The next day brought two more fork releases.

**v4.5.9.2** went after the 60 fps target, which looked slower than 120. There were two causes. The first was the measurement itself: the per-second p95 kept about 40 s of history, and the slow pairs from start-up stayed in it, showing 33.7 to 42.6 ms when the real figure was 25.3 to 31.1 ms. The second was real: a 60 cap equal to the 2X output held each frame up to 16.7 ms to line it up with a grid. On the test generator, target 60 p50 went from 24.9–30.6 ms to 24.4–24.6 ms. On the PS5 with GTA VI, target 60 and target 120 came out the same. The same release added a GTA VI preset that sets everything up in one click.

**v4.5.9.3** fixed the hitch. When the game holds one picture for three refreshes and then one, two real frames arrive 50 ms apart instead of 33. PushFPS learned the pair phase from that reading, it went up about 8.3 ms, and two of those in a second lifted the phase from 25.5 to about 34 ms for the whole second. With the fix, on the PS5, slow frames went from **217, 534 and 325** to **0, 1 and 0** across three runs. Then I played 45 minutes of GTA VI: the phase went above 30 ms in 3% of seconds (it was 9% on 4.5.9), with 1,098 game hitches along the way, and Present to screen stayed at 0.47/0.84 ms. That fix became [#46](https://github.com/DosukaSOL/PushFPS/pull/46), rebuilt from scratch on the original project's code, with nothing from the fork in between.

## December 5, 5:41 am

The five PRs sat open for a week. Today, December 5, at 5:41 am Brazil time, DosukaSOL merged all five at once, without a single comment. At 6:35 [v4.6.0](https://github.com/DosukaSOL/PushFPS/releases/tag/v4.6.0) came out, and its release notes explain the changes in user language and end with a thank-you: "Thanks to eumarcodev for the Lowest latency work, the measurement clock and the hitch fix".

I was really happy. What I fixed for myself will now reach more and more people using PushFPS. That is the spirit of open source. It is my second contribution, after [frame 71 in Veyra](/en/posts/veyra-frame-71/).

## What stays in the fork

Not everything went upstream. The GTA VI preset is, for now, a personal thing, so it stays in the fork. So does the fork's self-update, since it points at my own releases. The target 60 fix was not offered to the original project; there is no record of why.

The original project is already on 4.7.0, and my fork is 48 commits behind. The next step is to update the fork.

## And GTA VI?

Day to day I play with FSR and frame generation through PushFPS. With the PS5 running GTA VI (FSR 4 2X frame generation, FSR 4.1 upscaling to 4K), the log shows **25.7 ms** from capture to Present, with target 120 and "Lowest latency" on.

One thing is missing, and I want it clear: the end-to-end phone test, from HDMI in to the screen, **with frame generation**, has not been done yet. The last phone figure with PushFPS, the 46 ms, predates all these fixes. Adding the card (~21 ms) and the 25.7 ms gives about 47 ms, but that is arithmetic, not a measurement.

I have an idea for the next step: put lowlat-view, the viewer that measured 25 ms end to end, inside PushFPS, and see how it behaves with upscaling and frame generation. It is only an idea for now.

## Transparency: the AI

As with lowlat-capture, a good part of the code and the measurements was done with Claude Code, and every PR says so at the bottom ("Generated with Claude Code"). The decisions, what goes upstream and what stays in the fork, the PS5 tests and the 45 minutes of GTA VI were mine. The raw numbers, including what went wrong, are in [lowlat-capture](https://github.com/eumarcodev/lowlat-capture), under `docs/evidence/`. How that work with AI is run, with rules, subagents and memory, is in [my AI workflow, v1](/en/posts/ai-workflow-v1/).
