---
title: "Frame 71: how a bug on my AMD card became my first open source PR"
description: "PS5 Remote Play in Veyra always died at frame 71 on my RX 9070 XT. The hunt went through FFmpeg and a test that did not count, and ended in my first merged PR."
pubDate: 2026-12-05
order: 2
tags: ["veyra-nrvideo", "open-source", "ffmpeg", "d3d12va", "amd", "ps5"]
draft: false
---

Fifteen years of programming and not a single open source pull request. Not for lack of interest: I was always missing the right problem, the kind that bugs you enough to open someone else's code and see it through.

In November 2026 that problem showed up, and it had a number: **71**.

## How I got to Veyra

The plan from the [first post](/en/posts/why-low-latency-garage/) was to play GTA VI without settling for 30 fps: pull the picture out of the PS5, let the PC do the heavy lifting and play wherever I wanted. That is when I watched Rodrigo Baltar's video [COMO JOGAR GTA 6 em 60 FPS INSANOS!!!](https://www.youtube.com/watch?v=SrA9XdAZhlY) (Portuguese for "how to play GTA 6 at an insane 60 FPS"), featuring **Veyra NR** ([Veyra-NRVideo](https://github.com/Likely7/Veyra-NRVideo)). It is a Windows player that applies super resolution, image enhancement and frame generation to videos, images and capture cards, and it also does PS5 Remote Play.

Exactly what I wanted. I installed it, started Remote Play with hardware decoding on my RX 9070 XT and... it dropped.

## The symptom

It always dropped at the same spot. The log said:

```text
videoCallbacks=71
avcodec_send_packet failed code=-22
...
quitReason=4 error=2004
recovery stopped attempts=3
```

Seventy-one video frames, then nothing. The app tried to reconnect three times, every attempt failed with error 2004, and it gave up.

When you are debugging, "always at the same spot" is the best possible news. A deterministic bug is a bug you can catch.

## Following the trail

That `-22` is FFmpeg's `EINVAL`, and FFmpeg is the library Veyra uses to decode video. So the decoder was rejecting packets. The next clue was in what the GPU reported when the D3D12 decoder (D3D12VA) opened: `configFlags=0x4`, for both H.264 and HEVC.

That `0x4` is the `REFERENCE_ONLY_ALLOCATIONS_REQUIRED` flag. Some GPUs, mine included, require the decoder's reference frames (the earlier frames the codec uses to build the next ones) to live in separate, reference-only allocations. FFmpeg keeps a pool of those allocations.

And the pool leaked. In FFmpeg 9.0.1, in `libavcodec/d3d12va_decode.c`, there were two problems:

- when a recycled output surface was still in the reference list (`ref_resources[]`), it got a new slot instead of reusing its own;
- the search for a free slot skipped the extra slot the code allocates (there are `max_num_ref + 1` slots, and only `max_num_ref` were checked).

Every frame left one more slot stuck, until the message `No space for new Reference frame!` showed up. From then on, every packet returned `EINVAL`.

Why did not everyone hit it? Two reasons. GPUs that do not require this mode never allocate that pool. And Veyra decodes with a single thread and a small queue, holding few frames, which is exactly the condition that exposes the leak.

## Reproduce before you fix

Before touching anything, I wanted to reproduce the bug outside Veyra, without a PS5, in a way anyone could repeat. I generated a 1080p60 H.264 clip and ran:

```text
ffmpeg -threads 1 -hwaccel d3d12va -i clip.mp4 -frames:v 600 -f null -
```

The detail that cost me time was `-threads 1`. With FFmpeg's default (automatic threads), the bug does **not** show up, because frame threading holds enough frames to hide the leak. It only appeared once I mimicked how Veyra decodes:

| Build | Frames decoded | `No space` / `EINVAL` errors |
|---|---|---|
| Stock FFmpeg 9.0.1 | 17 of 600 | 3583 |
| With the fix | 600 of 600 | 0 |

## The fix already existed

With the cause in hand, I checked upstream FFmpeg, and someone had already fixed it. In June 2026, Kacper Michajłow landed commit [`bcd2c69e087a`](https://github.com/FFmpeg/FFmpeg/commit/bcd2c69e087a09b07cf45c6bd2428ee1ccb2925c), "fix reference-only resource pool exhaustion", in FFmpeg. Veyra was simply on an older version without it.

So the job changed from "write the fix" to "bring in the right fix, prove it works and make it easy to maintain":

- **a backport without changing a line:** the file in 9.0.1 was identical to upstream's file right before the fix, so the patch went in verbatim, documented next to the project's other FFmpeg patches;
- **building FFmpeg from scratch on Windows**, with MSVC, MSYS2, nasm and the vcpkg patches, to get DLLs with and without the fix and compare them.

Open source garage lesson number one: **before you write a fix, look upstream.** Sometimes the missing work is not the code, it is the bridge.

## The test that did not count

With the fixed DLLs in a separate copy of Veyra, I went to test on the PS5. And... it failed the same way.

It was not the fix. The Start menu shortcut launched the **installed** Veyra, not my test copy. I was measuring the wrong program. Ever since, I check the process's module list for where `avcodec-63.dll` is loaded from before I believe any number.

With the right executable, this was the result:

- **1080p60 HEVC:** 5555 frames decoded in hardware (D3D12VA, no software fallback);
- **1080p30 HEVC:** 19261 frames;
- **zero** `-22` and **zero** `2004`. The stock build failed at frame 71 every single time.

## What else went into the PR

Three commits, one concern each:

1. **The FFmpeg fix backport**, as described above.
2. **FFmpeg warnings in the app log** during Remote Play, as `[ffmpeg]` lines, capped at 1 KiB per line and 20 lines per second, with repeats collapsed. The next bug like this one will show up in the log with a first and last name instead of a silent `-22`.
3. **More patient reconnects.** The generic 1, 2 and 4 second backoff retried while the PS5 was still releasing the previous session. After a live session drops, the app now waits 20 seconds. Other cases keep the old behavior, and the wait can still be cancelled.

The PR also spells out what was **not** verified: commits 2 and 3 only got an MSVC syntax check, and the test DLLs were built without dav1d and zlib, so they are not release builds. Saying what you did not test is part of testing.

## And the AI in all this

I used AI, Claude Code, the whole way: reading logs, navigating the Veyra and FFmpeg code, setting up the Windows build toolchain, writing the repro and drafting the PR. An independent review by another agent looked for out-of-bounds access, slot leaks and double releases in the fix, and found none. The agents and skills I used for local builds and for this fix are in [my fork](https://github.com/eumarcodev/Veyra-NRVideo).

AI cut the grunt work a lot. But measuring is what found `-threads 1`, and being suspicious is what found the wrong Start menu shortcut.

## The merge

I opened [PR #254](https://github.com/Likely7/Veyra-NRVideo/pull/254) at 2 a.m. on November 22, true garage style. It was merged on November 24.

It was the first open source PR of my life, 15 years into my career. That is where I really started contributing to open source. What came after, lowlat-capture and PushFPS, grew out of the same urge to see things through. Helios and Selene, my streaming projects, already existed since November 15; that story is [in this post](/en/posts/helios-selene/).

## If you run AMD

If you use Veyra with hardware decoding on an AMD GPU and PS5 Remote Play drops right at the start, check whether your version already includes PR #254. And if you find a bug like this in any project: reproduce it, measure it, look upstream and send the PR. The worst that can happen is that you learn something.
