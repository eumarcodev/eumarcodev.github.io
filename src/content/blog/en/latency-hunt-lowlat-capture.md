---
title: "62 → 46 → 25 ms: hunting latency in a R$ 85 capture card"
description: "In the first post I promised to name the capture card and to tell how HDMI in to photons on screen went from 62 to 25 ms. Here it is: a phone as the stopwatch, a patched firmware and a viewer of my own, in two days."
pubDate: 2026-12-05
order: 4
tags: ["lowlat-capture", "latency", "capture-card", "firmware", "pushfps", "ps5", "amd"]
draft: false
---

The [first post](/en/posts/why-low-latency-garage/) made two promises: name the capture card, and tell how HDMI in to photons on screen went from 62 ms to 25 ms. This post keeps both.

## The card

This one: **"Placa de Captura 4K USB 3.0 HD 60 fps Full HD 1080p", by 8x Tech, black**, bought on Mercado Livre (Brazil's big marketplace) on November 24. List price R$ 199.90; after a discount and a coupon I paid **R$ 85.40 by Pix**. It arrived on November 27.

Inside sits a chip from the **MacroSilicon MS2131** family: Windows sees it as "USB3 Video" (`USB\VID_345F&PID_2131`) and drives it with the built-in video driver. The "4K" in the listing is about the input: it takes a 4K signal but hands over at most **1080p at 60 fps** (1440p only at 30). For what I want, 1080p60 is exactly what matters.

I have nothing to do with the seller and earn nothing from naming the card. I picked a cheap one on purpose: the whole point of this blog is a setup people in Brazil can actually buy.

## Feeling is not measuring

I felt the lag. The question was whether it was real or just my perception. The software engineer's distrust won: before touching anything, I needed a number.

That is how [lowlat-capture](https://github.com/eumarcodev/lowlat-capture) started, the same day the card arrived. Measuring has two parts:

- **The card alone (loopback):** the `lowlat-probe` tool draws a millisecond clock, sealed with a CRC-16, on one of the PC's video outputs. That output goes into the card, and the same program reads the clock back from the captured frames. The difference is the card, USB and driver delay. Every run lasts at least 3 minutes, because 30-second runs differed by up to 9 ms.
- **HDMI in to photons:** a native clock on the monitor and, next to it, the clock that went through the card. The phone (POCO X8 Pro Max) films both in 240 fps slow motion, and a script (`read_clocks.py`) reads the digits frame by frame, close to 15 thousand frames per test. Both clocks are on the same monitor, so the monitor's own delay cancels out.

No photodiode, no LED: a phone and a script. The phone's 960 fps mode was left out, because it is interpolated and smears the digits.

## 62 ms: the starting line

The first phone test, on November 27, gave a **62 ms** median (p5 49, p95 76), with the stock card and PushFPS 4.5.8 in a window. Split up: about **41 ms** were the card, USB and driver; about **21 ms** were the PC side (PushFPS, Windows composition and the wait for the 165 Hz monitor's next refresh). Fullscreen gave 66 ms; 2x frame generation, 72 ms.

Then came the frustrating part: **no software setting changed anything**. Media Foundation or DirectShow, YUY2 or MJPEG, 1080p or 4K input: everything sat between 40 and 42 ms, with about 2.6 ms of noise. The measurements showed why: the card's output clock is not locked to the incoming HDMI signal. Latency sits on a plateau and, every so often, the card slips a whole frame. No Windows setting could fix that. The problem lived inside the card.

## Opening the card: flipping bits

The MS2131 runs an 8051 microcontroller. Analysing its firmware in Ghidra (943 functions) showed there is no hardware genlock, only a coarse trim inside a timer interrupt.

The detail that stuck with me most: **my card's firmware was a different build** (April 9, 2025) from the one the public research on these chips used. The existing patches did not apply. I had to walk the path again, and it was a good reminder of how much fun it is to flip bits over a USB protocol.

Another surprise: querying the card over HID while it captures disturbs the capture itself. About 25 reads a second pushed the output to 63.4 fps with around 250 slips a minute; even 7 reads a second unlocked the genlock.

The first firmware write was scary. Then I understood there was a bigger purpose, and that the worst case was not that bad: if the card died, it was one Mercado Livre order, and a flash programmer would sort it out. It never came to that.

The steps, measured on the card alone (loopback):

| Firmware | What changes | Mean | p95 | Slips/min |
|---|---|---|---|---|
| Stock | — | 41.60 ms | 49.34 ms | 6.3 |
| FW4.3 | genlock tuned over HID | 35.98 ms | — | — |
| FW4.4 | genlock on by default (2 h soak) | 36.45 ms | 40.90 ms | — |
| **FW4.5c** | **genlock + single buffer** | **21.08 ms** | **22.20 ms** | **0.8** |

FW4.5c cuts the card's mean delay by **49%**, its p95 by **55%** and its slips by **87%**, over a 20-minute continuous run. Most of the gain came from the single buffer (36.45 down to 21.08 ms). As the name says, the card stops holding one extra frame before handing it to the PC.

It was not a straight line. The first single-buffer build passed 52 simulator tests and, on the real card, switched on and off every few seconds: the simulator did not model the late frame the card delivers now and then. FW4.5b still toggled about 1.7 times a minute. FW4.5c stopped letting phase readings end the single buffer, and it held. A green simulator is not green hardware.

## 46 ms: the firmware on the phone test

With FW4.5c flashed, the same phone test, on November 28, gave a **46 ms** median (p5 35, p95 57): 16 ms less (−26%). The card's share was now about 21 ms. The remaining ~25 ms were the PC side.

## 25 ms: a viewer of my own

With the card at its limit, the PC was what was left. I wrote a minimal viewer, **lowlat-view**: Media Foundation capture in YUY2 1080p60, converted in a D3D11 shader and presented on a flip-model swap chain with tearing allowed, right on the capture thread, with no queue. From frame arrival to Present takes 0.37 ms, and Windows hands it straight to the screen (independent flip, no composition).

The phone result, still on November 28: a **25 ms** median (p5 21, p95 35), over 14,775 frames read. The PC side went from about 25 ms to about 3 ms. The viewer's self-measurement landed half a millisecond from the phone. The 35 ms p95 comes from the moments when the card still slips a frame for 2 to 4 seconds.

The card arrived on November 27. The 46 ms and the 25 ms came the next day.

## What about GTA VI?

Those 25 ms belong to the bare viewer, **with no frame generation**. Day to day I play with FSR and frame generation, through PushFPS. With the PS5 running GTA VI (FSR 4 2X frame generation, FSR 4.1 upscaling to 4K), PushFPS's log shows **25.7 ms** from capture to Present, with a 120 target and "Lowest latency" on. That number leaves the card out; the end-to-end phone test with frame generation is still to be redone. Adding the card (~21 ms) to that stretch puts it somewhere around 47 ms from HDMI in to screen.

PushFPS got [a post of its own](/en/posts/pushfps-five-prs/). In short: I forked it, measured everything with lowlat-capture and sent five PRs to the original project. All five were merged today, December 5, and ship in version 4.6.0. It is my second open source contribution, after [frame 71 in Veyra](/en/posts/veyra-frame-71/), and I am really happy about it.

## Full transparency: the AI

Much of this project's code and analysis was written by AI, and the [README](https://github.com/eumarcodev/lowlat-capture#how-this-project-is-run-engineering-principles-and-ai) says so plainly. The main agent was Claude Opus 5.5, in Claude Code: research, firmware analysis, code, simulator tests, hardware runs and documentation. Claude Fable 5.2 did independent, read-only reviews of the firmware images before the flash writes. Every decision stayed with me, along with approving every flash write, plugging and re-plugging the card, checking the picture by eye, and the hardware itself.

The AI's mistakes are listed in the README, together with how each was caught. Three of them:

- The flash writer's test mock reset a page counter that the real firmware never resets. The mock hid a bug that would have shifted every later write. It was found while hardening the writer and fixed in PR #2.
- Unattended tests ran with the wrong settings, and the AI first blamed the screen lock. The real cause was Windows' foreground lock, which dropped every run after the first into a borderless window at 60 Hz.
- The first single-buffer build, green in the simulator and unstable on the card, told above.

That is where my way of working with AI started to take shape: measure before claiming, more than one instrument, gates before writing to flash, mistakes in the open. It became a post: [my AI workflow, v1](/en/posts/ai-workflow-v1/).

## What now?

I am still testing. For now I only play on my own PC, and I need to play more (yes, it is hard work) to be sure it is stable before promising anything beyond that.

A warning, if you have the same card: the patched firmware was tested on **one single** card, with that April 9, 2025 firmware. Flashing firmware can brick the card. Everything is in the [repository](https://github.com/eumarcodev/lowlat-capture), with the raw measurements in `docs/evidence/`, failed attempts included.
