---
title: "Why there is a low latency garage"
description: "Fifteen years of chasing milliseconds in serious systems, now pointed at a very homemade problem: gaming in the bedroom without settling for 30 fps."
pubDate: 2026-12-05
order: 1
tags: ["garage", "latency", "streaming", "amd"]
draft: false
---

Every garage has a workbench with a half-finished project on it, a toolbox that never quite closes and someone saying "just one more tweak" at 2 a.m. My garage is made of code, and the half-finished project is always about milliseconds.

This blog is where I open up that workbench.

## Where I come from

I have been programming for about 15 years, much of it on systems where latency is not a detail: high-performance code, high-volume, low-latency distributed systems. I also worked on safety-critical systems, building onboard computers for locomotives, where a delay is not an annoyance, it is a safety problem. And I spent time on computer vision projects for road engineering and traffic monitoring, where every video frame has to be processed on time.

These days my job is .NET, cloud (Azure), pipelines, Kubernetes and security. And, like everyone else, I am learning to use AI for real, at work and in side projects, not just to generate pretty text. That will show up here too.

## The homemade problem

My main machine lives in my work corner. I wanted to get out of there and play in the bedroom, next to my wife, on the TV, on my phone or on a budget tablet. At an acceptable quality and, above all, a **measurable** one. "Looks fine" does not count: if you cannot measure it, you cannot improve it.

Then GTA VI arrived. At 30 fps. And I refuse to play at 30 fps.

That is how the hunt started. The plan: pull the PS5's picture through a cheap capture card that people in Brazil can actually buy, let the PC do the heavy lifting (frame generation and upscaling), and stream the result to the TV, the phone or the tablet. The target: 4K60 or better. The enemy: every millisecond of input lag and latency that whole chain adds.

## Why "Low Latency Garage"

**Low latency** because the goal is always to squeeze the most out of the hardware already on the desk, instead of buying more.

**Garage** because it is homemade: weekends, sleepless nights, going line by line for a little more performance. I am like that away from the keyboard too. I work on my motorcycles and my car, I am renovating my house and I dabble in woodworking. I like building things with my own hands, and code is no different.

## Why AMD

Almost every guide about game streaming, capture and video encoding assumes you own an NVIDIA card. Fair enough, they lead the market. But plenty of people, especially in Brazil, run AMD, and so do I: a Radeon RX 9070 XT. I want to make this kind of content accessible to people on that side. One example: PS5 Remote Play kept crashing on my card, the culprit was a D3D12VA pool leak, and the fix made it upstream.

## The workbench

Everything you read here was tested on this gear:

- **PC:** Ryzen 7 5700X, Radeon RX 9070 XT, 32 GB of DDR4 at 3600 MT/s, B550M AORUS ELITE motherboard
- **Main phone:** Poco X8 Pro Max
- **Test tablet:** Redmi Pad 2, budget on purpose
- **Console:** launch-model PS5, the one with the disc drive
- **Capture:** a cheap USB HDMI capture card (its model and its numbers are in [this post](/en/posts/latency-hunt-lowlat-capture/))

## What is coming

The first technical story is my first open source PR, [frame 71 in Veyra](/en/posts/veyra-frame-71/). Then comes [the low-latency hunt](/en/posts/latency-hunt-lowlat-capture/): how it was built, how it was tested and how it was proven. Spoiler: HDMI in to photons on screen went from 62 ms down to 25 ms.

Along the way you will meet the projects that came out of that hunt:

- **lowlat-capture:** measure the capture card's lag, patch the firmware, write my own viewer
- **Helios:** a game streaming host for Windows, from the Sunshine and Apollo lineage
- **Selene:** an Android game streaming client, from the Moonlight and Artemis lineage, tested on real phones
- **pyrowave** and **moonlight-common-c:** what lives under the hood, the video codec and the protocol
- contributions to **PushFPS** and **Veyra-NRVideo**

## Garage rules

1. No number gets in without a measurement.
2. Technical first, jokes second (but the jokes get in).
3. Portuguese first, with an English version, because the internet is big.

Grab a coffee. The workbench is open.
