---
title: "Helios and Selene: the streaming project that left my garage (and ended up on Viktor's channel)"
description: "Apollo and Artemis stopped in 2025. I forked them, added PyroWave, measured everything on a budget tablet and emailed ViktorKav. This is the whole story, up to today."
pubDate: 2026-12-05
order: 3
tags: ["helios", "selene", "pyrowave", "moonlight-common-c", "streaming", "open-source"]
draft: false
---

If you play PC games on the bedroom TV, you have probably met **Sunshine** and **Moonlight**: Sunshine runs on the PC and sends the game, Moonlight receives it on a TV, phone or tablet. It works really well, as long as the PC is dedicated to it.

The trouble starts when someone wants to keep using the computer while someone else plays. For that there was a souped-up version of the pair, **Apollo** (server) and **Artemis** (Android client), by ClassicOldSong. They added a virtual display, per-client permissions and clipboard sync.

But Apollo stopped. The last stable release, v0.4.6, is from July 2025; the last alpha, from August 2025. Artemis also stopped in August 2025. In the community, the question became a Reddit thread: [Apollo or Sunshine in 2026?](https://www.reddit.com/r/MoonlightStreaming/comments/1rdldno/apollo_or_sunshine_in_2026/). I do not know whether the author will come back.

So I decided to pick it up where he left off.

## The spark: two videos by Viktor

I have followed **ViktorKav**'s channel for a while. Two of his videos about game streaming pushed me into this project: [A Forma PERFEITA de jogar seus jogos de PC na sua TV](https://www.youtube.com/watch?v=iTZa_gKAk9k) ("the PERFECT way to play your PC games on your TV") and [A Steam Ganhou uma Nova Chance Contra o Moonlight](https://www.youtube.com/watch?v=hQlrgKZQEaM) ("Steam got a new shot against Moonlight"). The second one shows **PyroWave**, a wavelet codec by Themaister that Steam started using: it needs much more bandwidth, but when the network drops a packet the picture does not freeze.

I put the two together: take the most advanced project, the one that had stopped, add PyroWave and get it moving again. Starting from Sunshine and Moonlight would mean starting behind.

## The names

I kept the lineage: Sunshine/Moonlight became Apollo/Artemis, which now become **Helios** (the Sun, the Windows server) and **Selene** (the Moon, the Android client). In Greek mythology they come one step before Apollo and Artemis.

- [Helios-Server](https://github.com/eumarcodev/Helios-Server)
- [Selene-Game-Streaming](https://github.com/eumarcodev/Selene-Game-Streaming)
- Support repos: [moonlight-common-c](https://github.com/eumarcodev/moonlight-common-c) (the protocol) and [pyrowave](https://github.com/eumarcodev/pyrowave) (the codec)

Credits to ClassicOldSong, LizardByte (Sunshine) and the Moonlight project are in the READMEs. Technically this is a fork, and I want that to be clear.

## The first two days

The repository was born on November 15, 2026. The first stable build, 1.2.0, came out the same day, still under the Apollo name. On November 17 I was at **Helios v1.7.0** and **Selene v1.4.0**. Every version went through a release candidate before becoming stable. That was only possible because I set up CI early with three update channels (nightly, RC and stable), and the server tells you when a new version is out.

In short, there were five steps.

**1. A healthy base.** I fixed the Windows build (MSYS2, Boost, OpenSSL 4) and a crash in AMD's AMF encoder at the end of a session. I renamed the product and made an installer that migrates an existing Apollo install, with its config, service, firewall rules and pairings. I tested it on a real upgrade.

**2. PyroWave end to end (Helios 1.4.0).** That meant negotiating the format in the protocol, encoding on the GPU from the D3D11 capture (through Vulkan interop) and sending it over RTP. On Android, I wrote a Vulkan decoder through the NDK that decodes frames even with lost packets. On the PC, with the RX 9070 XT, encoding and decoding take about 0.5 ms each at 1080p. With simulated loss, the picture stays clean at 5%; at 15% it gets soft and blocky, but it keeps moving and never freezes.

**3. What only real testing shows (Helios 1.5.0 and 1.6.0).**
- FEC bandwidth was being taken out of PyroWave's budget, though PyroWave does not even use FEC. At 60 Mbps, each frame got 95 KB when about 121 KB would fit.
- Static areas of the screen flickered. The encoder's rate control changed the quantization of blocks that had not changed; the fix went into the pyrowave fork.
- A supposed 45 fps cap was the test content: desktop capture only delivers a frame when the screen changes.

**4. Measure on the weakest device.** The bench was a **Redmi Pad 2** with 8 GB (Mali-G57 GPU) on 5 GHz Wi-Fi, with the PC wired. Timing each decode stage showed a fixed cost of about 9 ms per frame. In went frame pacing and recording the next frame while the previous one decodes. So did an overlay with real bandwidth, losses, audio and connection events. PyroWave became stable at 1080p on the tablet.

**5. The audio crackled (Helios 1.7.0, Selene 1.4.0).** It crackled with every codec. Captures on the server showed regular sending, at most 33 ms between packets, but the tablet got nothing for 150 to 210 ms and then everything at once.

The cause was DSCP 56, which puts audio in the Wi-Fi "Voice" queue. In a 40-second test, DSCP 56 had 3 to 8 stalls over 100 ms; DSCP 40, the same class as video, had none. The default became 40. Along the way I found a 100 ms wait in WASAPI capture that should have been 10 ms. On the client, a late burst no longer flushes the whole audio queue.

## The email

In the middle of all that, on the 17th, I wrote to Viktor. I told him what I had done, how, and under which rules. It opened like this (translated from Portuguese):

> Hi Viktor, how are you?
> My name is Marco Quadros. I have been a software engineer for over 15 years and I follow your channel. You are one of the few creators I follow who look critically at games and at the use of AI, and that is why I decided to write to you.
> Your two videos about game streaming motivated me to start a project.

Then came the five steps above, the recommended setup and the roadmap. It also had the part I consider the most important: how I used AI.

## AI and the bench rule

I built it with **Claude Code**. Most of the work was done with Sonnet; video optimization with Fable; audio with Opus. There was only one rule: **nothing goes in without a local build, a test and a measurement on the real device**. I tested the audio by ear, on the tablet. Every PR has a section saying what the AI did and what was not tested.

That rule killed an idea I liked. I tried FSR 1 on the client to improve the picture on the tablet. It cost 33 to 42 ms per frame, against a 16.6 ms budget. It went on record as a no-go.

## The video

On November 30, Viktor published [9 Projetos Caseiros que Viraram Apps](https://www.youtube.com/watch?v=pX-C0DzH2pE&t=620s) ("9 home projects that became apps"), with projects from his channel's members community. Helios and Selene open the video and close the list, from 10:20 to 12:54 (in Portuguese).

He says it was my email that made him decide to record that video. He also says I souped up Apollo and Artemis, that he loved that I kept the mythology in the names, and that starting from Sunshine would have meant starting behind. He covers PyroWave, the tablet, the measure-everything rule and the FSR I dropped. At the end, he says he considers the project today to be at the cutting edge of home game streaming, because of its latency and image quality numbers and because it uses PyroWave.

I was really happy. It is my first project that is leaving the garage, literally: real people are going to use it. And Viktor tested it.

## After the email: November 18 to 21

The email captured the project at one point on the road; the road kept going. In four days, eleven more stable Helios releases came out (up to **v1.18.0**) and fifteen of Selene (up to **v1.19.0**). Under the same rule, a gain only counted if it showed up in alternating sessions, old version and new version, measured with the same instrumentation. The main ones:

- **Less waiting to show a frame.** When a new frame arrives, the old one still waiting is dropped: queue wait went from 53 to 15 ms. Delivering the frame as soon as its last packet arrives cut assembly from 16.6 to 5.0 ms, at 10% loss and 20 Mbit/s.
- **Automatic bitrate.** Selene now caps the rate at the real capacity of the Wi-Fi link. On the tablet, the rate went from 145 to 52 Mbit/s and transit time from 15.8 to 7.3 ms.
- **Frame budget during the session (Helios 1.15.0, Selene 1.17.0).** The client tells the server, live, how much fits in a frame. On the tablet at 1080p and 60 fps, assembly dropped from about 15 ms to between 4.2 and 7.7 ms, and the budget converges in 6 to 8 s. In the same release, **PyroWave became the default**.
- **Automatic setup.** Selene tries up to three candidates and proposes the best one. The tablet gets to 1920×1080, 45 fps and about 40 Mbit/s on its own in 37 s. My phone, a POCO X8 Pro Max, gets to 2772×1280, 120 fps and 150 Mbit/s in 27 s, with 100% of frames on time.
- **One device at a time.** Whoever taps the host first gets it; the others see a "host busy" message, and the owner can resume the session.
- **New web UI.** The Helios web UI was rewritten in React, with 815 unit tests and end-to-end tests that run against the installed Helios.
- **Only Helios and Selene.** The Apollo, Artemis and Sunshine names left the executables, the variables and the code. An old `sunshine.conf` is migrated automatically.
- **Solo-maintainer CI.** Promoting a release to stable went from 11.3 minutes to about 40 seconds on Helios.

Not everything worked out. The Redmi Pad 2 speaker has no low-latency route in the vendor's audio policy: 97.5 ms on the output alone. With wired headphones, total latency drops to 65 ms. I could have built a shortcut just for that device, but the rule is to build nothing specific to one device, so I closed the issue without code.

## Today: what "much more stable" means

It means I played for several hours on the Redmi Pad 2 without a single stall. The network is the mesh here at home, with Huawei AX3 routers, the tablet on 5 GHz Wi-Fi and the PC wired. It is the same tablet that, in the beginning, crackled the audio and stalled the video.

No new version has come out since November 21. There is a reason for the pause: lowlat-capture, PushFPS and an honest urge to play some GTA VI. The project will be back soon.

Some things are still open, and I would rather list them:

- The roughly 140 ms HEVC stalls at low packet rates, which I attributed to the tablet's Wi-Fi driver, are still unreproduced, and I do not write a fix for what I cannot reproduce.
- Two audio issues, about the jitter queue and a preference passed the wrong way.
- Selene is not on the Play Store yet. The build exists, but I want a few improvements first.

And there is news I did not expect. Before the video, the repositories had no stars at all. Today they have stars, forks and people trying to bring Selene to webOS, the system on LG TVs. One of them came from the video and opened a PR with a native webOS client. I will review it calmly and run the same tests, metrics and quality bar that govern the rest of the project.

## What is next

Anything that improves streaming and quality and avoids fps drops. I also want to make Selene's interface more modern and easier to use.

The goal is to sit down, turn it on and play, no fuss. That is why there is a feature that analyzes the network and the device and proposes the best settings. It has to be simple, usable and durable.

If you are on Windows and want to play on Android, [grab Helios](https://github.com/eumarcodev/Helios-Server/releases) and [Selene](https://github.com/eumarcodev/Selene-Game-Streaming/releases), test them on your network and tell me what you measured. Contributions are welcome, under the same bench rule: if it was not measured, it does not go in.
