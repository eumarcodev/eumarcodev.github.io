---
title: "Local LLM on Linux, end to end: kernel, Mesa, disk and the clock the AI said didn't matter"
description: "A 35B model on an RX 9070 XT with 32 GB of DDR4: Windows vs Linux, new Mesa, a signed mainline kernel, FUSE, the GPU clock I insisted on measuring, an A/B/B/A and the desktop crashing with the GPU at full load."
pubDate: 2026-12-08
order: 11
tags: ["local-ai", "llama-cpp", "linux", "zorin", "amd", "mesa", "kernel", "benchmark"]
draft: false
---

In the [previous post](/en/posts/ai-workflow-v2/) I covered what a local model changes in my workflow and where it doesn't fit. This is the other side of the same weekend: the machine. Kernel, Mesa, the disk the model lives on, the GPU clock and the desktop crashing when the card runs at its limit.

The scope is deliberate: **mid-range hardware**. An RX 9070 XT with 16 GB of VRAM, a Ryzen 7 5700X and 32 GB of DDR4-3600. No 32 GB card, no server. The question is what you can get out of a machine many people have at home.

## The model, and why uncensored

The model is Qwen4 35B-A3B, in an **uncensored** version (abliterated: the process removes the refusals; by the publisher's numbers, it refuses 2 out of 100 requests, against 97 out of 100 for the original). It's not out of curiosity. It will be the attacker in the security experiment I mentioned in the [workflow repository post](/en/posts/ai-workflow-repo/): a stack written by AI, as securely as it can manage, against a local model with pentest tools and a loose leash. A model that refuses "break into this system" is no use for that.

Three details about it explain almost every number in this post:

- **It's a MoE:** 256 "experts", 8 active per token, ~3B parameters working at a time. The experts that don't fit in VRAM stay in RAM, and **every token reads ~1.4 GB from the DDR4**. For generation, the bottleneck is memory bandwidth, not the GPU.
- **The attention is cheap:** only 10 of the 40 layers have full attention. The KV cache (I'll explain what it is shortly) takes ~20 KB per token, and **400 thousand tokens of context fit in ~3.4 GB**.
- **The file has ~57B parameters, not 35B:** ~20B are an n-gram embedding table that llama.cpp reads **from the SSD, on demand**, 16 rows per token. Keep that in mind, because it will matter when we get to the disk.

### Q4 or Q5? KLD answers

The full model doesn't fit, so it runs quantized (compressed weights). To choose between Q4 and Q5, I didn't want to look at speed alone. The metric that compares "how differently the compressed model thinks" is **KLD** (Kullback-Leibler divergence).

At each step, the model doesn't pick a word: it gives a probability for every possible token ("Paris" 92%, "Lyon" 3%...). KLD measures how far those probabilities are from a reference model's, on the same text. Zero means identical. An analogy: two mechanics diagnosing the same engine. Perplexity tells you whether the mechanic is right on average; KLD tells you how much their weighted guess (70% spark plug, 20% coil, 10% injection) differs from the reference mechanic's, case by case.

| Against Q5 (4×1024 tokens) | KLD | Same top choice | Perplexity |
|---|---|---|---|
| Q4_K_M | 0.0193 | 95.45% | +0.9% |
| IQ4_XS | 0.0237 | 94.62% | +0.18% |

In ~1 out of every 20 tokens, Q4 would pick a different top choice than Q5, almost always a close alternative. And Q4 generated 37.9 tokens/s against Q5's 32.1, with the same flags. Q4 it is. The caveat: KLD measures fidelity to the reference model, not intelligence on the task. The test that counts is the task.

## Friday night: the starting point on Windows

First, Windows, with the latest AMD driver available at the time (Adrenalin 26.11.2) and llama.cpp built with both backend options:

- **Vulkan beat ROCm** on generation: 28.5 vs 23.2 tokens/s.
- **A batch size of 2048** tripled prefill (reading the prompt): from 321 to 819 tokens/s.
- **MTP** (the model predicts the next token along the way) pushed generation to ~35 to 38 tokens/s.
- **400 thousand tokens of context work:** with 394,049 tokens, the model found 3 out of 3 "needles" hidden in the text. Prefill took 33 minutes (197 tokens/s), and generation with all of that in context ran at 18.6 tokens/s.

On Saturday I repeated everything with the machine dedicated to the model, with nothing open beyond the essentials. This is the Windows scoreboard that counts for comparison:

| Q4_K_M on Windows | |
|---|---|
| Generation, short context | 36.6 tokens/s |
| 128k-token prefill | 580 tokens/s |
| Generation with 128k in context | 36.8 tokens/s |
| Available RAM with the model loaded | **0.3 GB** of 32 |

That 0.3 GB is the problem. The security experiment needs to run the stack in Docker on the same machine (~6 GB), and it didn't fit.

## Saturday: the same test on Linux

The Linux is Zorin OS 18 (Ubuntu 24.04 base) in a dual boot on the same PC. Same llama.cpp build, same flags, same model file, read straight from the Windows NTFS partition.

On the first run, still with the kernel and Mesa that came with the system (kernel 7.0 and Mesa 25.2.8), Linux already won on 128k prefill (637 vs 580) and lost on long-context generation (32.5 vs 36.8). And the available RAM was **~24 GB**, against 0.3 on Windows. I'll explain why shortly.

Then I asked for what I really cared about: **update the kernel and Mesa to the latest stable versions and measure again**. One thing at a time.

### Mesa 26.3.1: +11% to +16% across the board

Mesa is the user-space video driver (RADV is its Vulkan part). Swapping 25.2.8 for 26.3.1, without touching anything else, gave **+11% to +16% on every metric**. Q4 short generation went from 35.3 to 40.9 tokens/s, and 128k prefill from 637 to 709. With that, Linux passed Windows on almost everything.

But before the number, there were two traps.

**Trap 1: the "kept back" packages.** After adding the new Mesa repository, `apt upgrade` updated nothing: the 14 Mesa and libdrm packages were held back, because they pull in new dependencies. You have to install them explicitly with `apt install`.

**Trap 2: AMD's libdrm ahead of Mesa.** With the new Mesa installed, `vulkaninfo` showed only `llvmpipe` (software rendering). The GPU had vanished from Vulkan. `RADV_DEBUG=startup` pointed to the call that was failing:

```text
amdgpu: amdgpu_query_sw_info(amdgpu_sw_info_address_prt_wa_control_bit) failed.
```

The cause: AMD's ROCm install brings its own libdrm fork in `/opt/amdgpu/lib`, and the file `/etc/ld.so.conf.d/20-amdgpu.conf` puts that folder **ahead of** the system libraries. The new Mesa was loading AMD's old libdrm, which doesn't have the query it uses. Worst of all, OpenGL also broke for every new process. The already-open programs kept working normally, which hid the problem, but **on the next login the whole desktop would have fallen back to software rendering**.

<details>
<summary>Symptom, check and fix</summary>

```bash
# Symptom: only llvmpipe shows up
vulkaninfo --summary
# Which libdrm is RADV loading?
ldd /usr/lib/x86_64-linux-gnu/libvulkan_radeon.so | grep drm
# Test without touching the system
LD_LIBRARY_PATH=/lib/x86_64-linux-gnu vulkaninfo --summary
# Permanent fix
sudo mv /etc/ld.so.conf.d/20-amdgpu.conf{,.disabled} && sudo ldconfig
```

All the libdrm symbols the ROCm runtime needs exist in the system libdrm (checked with `nm -D`), but I did not test ROCm at runtime after the swap. An update of the AMD packages may recreate the file.

</details>

I applied the permanent fix myself, with my own sudo. The agent never had the password.

A memory came along with it: years ago, a laptop with an NVIDIA GPU and an Intel integrated GPU kept freezing because of the fight between the two. Hours compiling drivers, reading man pages and thousands of lines of logs, and it took a whole weekend to get it stable on the Debian of the time, ready to work on Monday. This time, the libdrm trap went from symptom to cause to fix in a few minutes.

### Kernel 7.3.8 mainline, signed, with Secure Boot on

The signed kernel that Ubuntu 24.04 offers stops at 7.0. 7.3.8 exists in the mainline repository, but **without a Secure Boot signature**. The agent gave me three paths: stay with just Mesa, turn off Secure Boot, or sign the kernel with a key of my own. I chose to sign. The boot chain of trust weighed more than convenience.

It had been years since I signed a kernel. What used to take hours came out in minutes this time, with the AI as a teammate. It downloaded 7.3.8, checked the SHA256 and the GPG signature, and sidestepped two traps:

- **`run-parts: missing operand`.** Today's mainline packages call `run-parts` with two folders, and Ubuntu 24.04's only accepts one. The image install failed halfway, with only the modules installed. Fix: repackage only the `.deb`'s control scripts, dropping the second folder, and verify with `cmp` that the kernel files stayed identical to the verified original.
- **The wrong key.** Ubuntu already has a MOK key for DKMS, but it is only valid for modules (its usage is marked that way in the certificate), and shim refuses that key for booting. I needed a new key, just for signing code: `sbsign` to sign, `sbverify` to check and `mokutil --import` to enroll.

What stayed with me: deciding to touch the boot chain of trust and confirming the key on the blue MokManager screen at reboot. Putting the sequence together and dodging the traps was the boring part, and that's the part the AI shortened.

7.3.8 booted signed, with Secure Boot on, and Vulkan and OpenGL working. And then came the number:

| Q4_K_M | Kernel 7.0 | Kernel 7.3.8 |
|---|---|---|
| Short generation | 40.9 | 42.0 |
| 128k prefill | 709 | **602 (−15%)** |

The newer kernel made prefill **worse**: −15% on Q4, −19% on Q5. I compared both kernels' configurations (timer frequency, preemption, huge pages, FUSE, IOMMU, mitigations), and they were the same. Time to hunt for the culprit.

## Hunting the culprit, mistakes included

### Suspect 1: the disk

The model was being read from the Windows NTFS partition. On Linux, NTFS runs over **FUSE**: a filesystem that is an ordinary program, outside the kernel. Every read leaves the kernel, goes through the program and comes back. For large sequential reads, it barely weighs (2.2 GB/s cold). For small random reads, it weighs a lot. And that n-gram table read from the SSD, 16 rows per token, is exactly small random reading.

The suspicion was mine, and it came from experience: I've had slowness problems caused by transfer protocol overhead before. I copied the model to ext4 (with the SHA256 checked) and measured with a microbenchmark:

| Kernel 7.3.8, same model and flags | NTFS (FUSE) | ext4 | Gain |
|---|---|---|---|
| Prefill with 64k of context | 392 to 400 | 613 to 661 | +55% to +65% |
| Prefill with the weights already in RAM | 604 | 1,633 | +170% |
| Generation | 30.0 | 35.4 | +18% |

It looked like the culprit. **It wasn't.** On real text, 128k prefill came out the same on both disks: 607 on ext4 vs 602 on NTFS. The microbenchmark uses random tokens, which always land on cold rows of the n-gram table. On real text, the rows in use warm up right at the start and start coming from RAM.

ext4 stayed, because it wins where FUSE hurts: on a cold start and when the system has to re-read weights from disk. But the 7.3.8 drop didn't come from there. Lesson: a microbenchmark is good for isolating a cause, and the number that decides is the one from the real workload.

### Suspect 2: the GPU power profile

Watching the GPU during prefill: **88% busy, but at ~1.5 GHz and ~97 W**, at 55 °C. This card (a Taichi, with a 340 W ceiling) can do 2.57 GHz. It wasn't temperature or the power limit: it was power management holding the clock down.

The amdgpu driver has power profiles (default, 3D, power saving, video, VR, COMPUTE). COMPUTE is not an overclock: it asks the firmware to sustain the clock under compute load. I turned it on and measured: the clock **didn't even move** (1552 vs 1574 MHz). 64k prefill came out the same (613 vs 613).

### The AI's mistake: "the clock doesn't matter"

With those two results, the agent concluded the GPU wasn't being held back by the profile, but was **waiting for data**: weights coming from the DDR4 over PCIe and CPU work. The "88% busy" would include that waiting, and the firmware would be right not to raise the clock. Its conclusion: the clock doesn't matter.

I didn't accept that. If I paid for the hardware, it's going to work at its maximum, and 1% better is better than nothing. I asked to lock the GPU at the factory maximum power level (`power_dpm_force_performance_level=high`: no overclock, no touching voltage or the 340 W ceiling) and measure.

| Q4 on ext4, kernel 7.3.8 | Clock `auto` | Clock `high` | Gain |
|---|---|---|---|
| Average clock under load | 1552 MHz, 95 W | 2485 MHz, 160 W | |
| Short generation | 43.0 | 47.3 | +10% |
| 4k prefill | 776 to 820 | 899 to 957 | +16% |
| 128k prefill | 607 | 696 | +15% |
| Generation with 128k in context | 38.0 | 40.6 | +7% |
| Prefill with 64k of context | 613 | 787 | **+28%** |

**From +7% to +28%.** A peak of 257 W and a maximum junction of 66 °C, far from the limit. Only the PCIe-bound tests didn't gain.

The agent's conclusion was wrong for the attention part. RDNA4's `auto` mode raises the clock based on average load, and LLM prefill comes in bursts: compute, wait for data, compute. The firmware doesn't raise the clock in time. The GPU did wait for data some of the time, yes, but the rest of the time it was working with the handbrake on.

This is the moment of the weekend I like best: the human doubted, measured, and the number beat the theory.

## A/B/B/A: the kernel was innocent (almost)

The original question was still unanswered: why did 7.3.8 drop? For that, I used a method I already use in performance analysis, the **A/B/B/A**.

A lot of things change on their own during a measurement: the disk cache warms up, the temperature rises, a background process wakes up. If you measure A and then B, any drift looks like an effect of B. Measuring A, B, B and A, the drift falls equally on both sides and cancels out in the average. And the middle B/B pair shows whether the test itself repeats.

The order: kernel 7.3.8 with clock `auto` (A), 7.3.8 with `high` (B), reboot, 7.0 with `high` (B), 7.0 with `auto` (A). The clock factor is in A/B/B/A, and the kernel factor is in blocks.

| Q4, ext4, Mesa 26.3.1 | 7.3.8 `auto` | 7.3.8 `high` | 7.0 `high` | 7.0 `auto` |
|---|---|---|---|---|
| Average clock under load | **1552 MHz, 95 W** | 2485 MHz, 160 W | 2411 MHz, 121 W | **2514 MHz, 186 W** |
| Prefill with 64k of context | **613** | 787 | 791 | **804** |
| 128k prefill | **607** | 696 | 703 | **707** |
| Short generation | 43.0 | 47.3 | 47.2 | 44.2 |
| Generation with 128k in context | 38.0 | 40.6 | 37.8 | 37.9 |

The middle pair answers it: **with the clock locked at `high`, the two kernels tie** (787 vs 791, 696 vs 703, 47.3 vs 47.2). The drop was a regression in 7.3.8's amdgpu power management for this GPU generation: on `auto`, it leaves the card at ~1.55 GHz during prefill bursts, and 7.0 raises it to ~2.5 GHz.

And `high` is worth it on 7.0 too: +7% on short generation (44.2 to 47.2), because generation bursts are too short for `auto` to keep up.

Other precautions that paid off here: the same binary, the same flags and the same prompts in every run; emptying the disk cache before each run or noting its state; using the last 4 of 8 calls, discarding the warm-up; and preferring a repeatable microbenchmark (variation of ±0.2 to ±4 tokens/s) over a single long measurement.

### The decision: back to kernel 7.0

With the tie, 7.3.8 brought no gain, and 7.0 has what it doesn't: Canonical's signature, security updates and kernel lockdown enabled with Secure Boot (mainline doesn't enable it). On Sunday, I decided: **7.0 as the default, clean up the rest**. The other kernels were removed, and the MOK key I had created was deleted (one more confirmation on the blue screen, at the next boot). Checked after the reboot: Secure Boot on, only Canonical's key enrolled.

Security and updates are worth more than a newer kernel with no gain.

The `high` clock and the COMPUTE profile were pinned by a udev rule, applied at every boot. One detail that cost an attempt: the level has to be written **before** the profile, because writing the level resets the profile. The cost is real: the card uses more power and runs hotter at idle, because the memory stays at its maximum clock. I accepted it. The card has three fans and was designed for this.

## Combustion engine: why "cold" hardware doesn't perform

There are two different "colds" in this story, and a combustion engine analogy helps tell them apart.

1. **Cold data = a cold engine in the morning.** Thick oil, the injection holds back the revs, and the car runs tied down until it warms up. Here: on the first response, the weights are still on the SSD and are read little by little. Q4's first generation came out at 16.8 tokens/s; once warm, ~41. A lap around the block (a warm-up prompt) and the engine delivers everything.
2. **Clock on `auto` = an automatic gearbox in eco mode.** It shifts up early and keeps the revs low. You press the pedal, it takes a while to downshift, and the turbo hasn't spooled up yet. Prefill is stop-and-go, like city traffic: eco mode never lets the revs rise.
   - **`high` = sport mode**, with the revs always up and the engine ready for the next burst. Gain of +7% to +28%. The cost is the same as the car's: it burns more when stopped.
   - **COMPUTE alone = changing the injection map and leaving the gearbox in eco.** Almost nothing changed.
   - **PCIe and DDR4 = a thin fuel hose.** There's no point accelerating if the fuel (the weights coming from RAM) doesn't arrive faster. That's why the PCIe-bound tests didn't gain from `high`.

A caveat so the analogy doesn't teach the wrong thing: in an engine, cold is bad because of temperature. In a chip, it's the opposite: colder silicon sustains a higher clock. The cold that hurts here is the cold of the data and of the idle clock, not temperature. The junction stayed between 55 and 66 °C.

## Three caches, and the RAM that "disappears" on Windows

"Cache" shows up three times in this post, with three meanings:

- **Page cache (disk to RAM).** This is the cold and warm of the analogy: on the first read, the model comes from the SSD; afterwards, it stays in RAM. The same prefill gave 463 tokens/s cold and 1,058 right after.
- **KV cache.** For each token read, the model stores attention keys and values, so it doesn't redo the computation on the next token. It grows with the context (the ~20 KB per token from the start). That's why reading the prompt (prefill) is the expensive part, and generation reuses what was already read.
- **Prefix reuse.** If the start of the prompt is the same as in the previous call, the server reuses the KV cache it already computed. Measured here: with 392 thousand tokens in the cache, the next response came out in **19 seconds**, against **33 minutes** to process everything from scratch. It's the same principle as the prompt cache of cloud models, which in the [previous post](/en/posts/ai-workflow-v2/) saved ~90% of the cost.

And the RAM. On Windows, with the model loaded, 0.3 GB was left, and the process had 19.8 GB of private memory. On Linux, ~24 to 26 GB was left. The reason: the experts that stay on the CPU are file pages of the model mapped into memory (mmap). Of the 16.1 GB the process occupied, **15.8 GB were file pages** and only 0.35 GB was its own memory. To the kernel, these are clean pages: it can drop them and re-read them from disk when it needs to, so they count as available.

On Windows, the same build, with the same flags and the same mmap warning on, had ~20 GB of really committed memory. The cause wasn't isolated. The strongest hypothesis is the Windows Vulkan driver keeping copies in system memory, or spilling the VRAM, which was at its limit, into the GPU's shared memory. That would also explain why IQ4_XS collapsed at 128k only on Windows (375 to 394 tokens/s of prefill, against 647 to 718 on Linux).

**The caveat that matters: available is not the same as free.** If Docker uses that RAM, the kernel drops weights, and every token goes back to reading them from disk. The degradation is gradual, rather than the system running out of memory, and that's where ext4 pays off: re-reading from a native disk is faster than through FUSE. To guarantee performance at any cost, there's `--mlock`, and then the pages stop being droppable.

## Sunday: the desktop crashed

With everything tuned, twice, with the model generating heavily, the Zorin session **crashed out of nowhere** and went back to the password screen. In the log, gnome-shell (the desktop) had received a SIGKILL with no sender:

```text
org.gnome.Shell@wayland.service: Main process exited, code=killed, status=9/KILL
```

No out-of-memory log, no GPU reset. The investigation ruled out one suspect at a time: memory, GPU, the harness itself that called the model, even a reused PID. Then we set up a signal tracer with bpftrace to catch who sent the kill. The detail that sealed the explanation: the model server's log had been last written **in the same second as the crash**.

The most likely explanation, for those who don't live in kernel land: the desktop has a top-priority "employee" that updates the screen (a real-time thread). So it can't freeze the computer, the kernel enforces a rule: **at most 200 ms working without a break**. With the GPU busy with the model, that employee ends up waiting on the GPU, blows the deadline, and the kernel fires it on the spot, taking the session with him. It's the injection's rev limiter: over the limit, cut, even if the engine was just trying to keep up.

The fix is one line, which takes that employee out of the real-time regime:

```ini
# ~/.config/environment.d/90-mutter-kms-thread.conf
MUTTER_DEBUG_KMS_THREAD_TYPE=user
```

And an honest stumble: **the first attempt didn't take.** That file is only read when the user's service manager (`systemd --user`) starts, and it doesn't restart on logout if any of the user's processes is still alive. Here, the harness service kept running. Solved with `systemctl --user set-environment` and one more logout. To check, it's worth looking at the process's environment and whether any gnome-shell thread is still real-time:

```bash
tr '\0' '\n' < /proc/$(pgrep -x gnome-shell)/environ | grep MUTTER
ps -L -o tid,cls,rtprio,comm -p $(pgrep -x gnome-shell)
```

After that, the session withstood **155 seconds of maximum load** (68,518-token prefill at 835 tokens/s plus another 3,000 tokens generated at 40.9 tokens/s), with no crash and the same desktop process from start to finish. To be transparent: the tracer never actually caught the kill coming from the kernel. The cause is the most likely explanation, not a proof. The fix worked in the test, and the tracer stayed on for next time.

The lesson is the one I take from the whole weekend: **the local model competes for the GPU with the screen itself.** On a machine just for AI, with no desktop or with the screen on another GPU, this doesn't even happen. On a desktop, you have to tune the whole system, not just the model.

## The harness is part of the machine too

One last piece, which ties this post to the previous one. With the server tuned, the harnesses (the programs that talk to the model and run the tools) ran the coding battery overnight. llama.cpp's speed stayed between ~33 and ~36 tokens/s the whole time, in all three. The server was not the bottleneck.

What changes is what each harness asks of the model. On a local model, **every prompt token is prefill paid for with GPU time**: a big harness's system prompt costs ~50 seconds before the first word, and a lean one's, 5 to 10 seconds. Multiply that by dozens of steps in a task. The scoreboards, and how much the same model changes just by swapping the harness, are in the [previous post](/en/posts/ai-workflow-v2/).

## The scoreboard: Windows vs Linux

The same PC, the same model (Q4_K_M), the same build and the same flags. Windows with Adrenalin 26.11.2, AMD's latest driver at the time; Linux with kernel 7.0, Mesa 26.3.1, the model on ext4 and the `high` clock.

| Q4_K_M | Windows | Linux | Difference |
|---|---|---|---|
| Generation, short context | 36.6 | **47.3** | +29% |
| 128k prefill | 580 | **~700** | +21% |
| Generation with 128k in context | 36.8 | 37.8 to 40.6 | +3% to +10% |
| Available RAM with the model loaded | 0.3 GB | **~24 GB** | |

The caveats: Windows was measured without the locked clock profile that Linux gained along the way, and the cause of the memory behavior on Windows wasn't isolated. Since the comparison is of what each system delivers tuned, I'll stand by it. But it doesn't say Windows can't get close.

What each step yielded, on Linux:

- **New Mesa:** +11% to +16% across the board. The biggest gain for the least effort.
- **`high` clock:** +7% to +28%. The gain the AI said didn't exist.
- **ext4 disk:** nothing on warmed-up text, a lot on a cold start. Worth it anyway.
- **Newer kernel:** nothing, after locking the clock. I went back to the Canonical-signed one.
- **Desktop fix:** the difference between the machine crashing and not crashing.

## What now?

The local model runs fast, fits alongside Docker in RAM and no longer takes down the desktop. The infrastructure for the security experiment is ready. The experiment is still missing.

The next post is about the other side of the weekend: how to build an agent benchmark you can trust, with all of the judge's stumbles.

What I take from this one: the theory, mine and the AI's, was wrong twice. FUSE looked like the culprit and wasn't; the clock looked useless and yielded 28%. Both times, the number decided.
