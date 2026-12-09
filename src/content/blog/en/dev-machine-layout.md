---
title: "A place for everything: reorganizing my machine to work with AI agents"
description: "224 repositories scattered across four disks, 62 commits with no remote, temp files everywhere and worktrees Linux couldn't read. How the machine became a layout with rules that people and agents follow, the reason behind each choice and where each folder fits in the AI workflow."
pubDate: 2026-12-09
order: 13
tags: ["linux", "zorin", "workflow", "dev-environment", "git", "worktrees", "ai-agents", "claude-code"]
draft: false
---

In the last posts I covered the [AI workflow v2](/en/posts/ai-workflow-v2/), the [local model on Linux](/en/posts/local-llm-linux/) and the [agent benchmark](/en/posts/agent-benchmark/). The least glamorous part was missing, and it holds all the others up: where things live on the machine.

The sentence that started this work was mine, and it's not pretty: Windows had turned into a mess. Dependencies in several places, no rule for where to create worktrees, copies of the same repository on different disks, and I couldn't find my own things anymore. **That's the bad side of using AI agents without an organized workflow: the mess they can make.** One agent creates a folder to test something, another creates a worktree to work in parallel, a third writes a subagent's output wherever it likes. Each one makes sense alone. Added up, they become a disk nobody understands.

The decision was to make Linux (Zorin) my main development environment, and to do it with rules written before moving a single file. Windows stays on the dual boot, for games only. What ended was the data sharing between the two.

## The starting point, in numbers

Before proposing anything, a read-only inventory of both systems, with a bash script on the Linux side and a PowerShell one on the Windows side:

- **224 git repositories** spread across Linux's `/home`, a 1.4 TB NTFS partition shared with Windows and two more disks.
- **Linux's `/home` at 77% usage**, only 35 GB free. That's why a good part of the code lived on the NTFS, which Linux reads through FUSE, slow for builds and tests (in the [local model post](/en/posts/local-llm-linux/), swapping NTFS over FUSE for ext4 gave up to 170% more prefill).
- **~41.5 GB of regenerable junk inside the repositories:** `node_modules`, `bin/obj`, `target`, `build`, `.venv`. Outside the repositories, 13 GB of pip cache and 16 GB of uv cache.
- **Duplicates:** the same 37 GB model on two disks, the workflow repository and this blog's repository existing in two places with different HEADs, and 50 groups of third-party repositories with the same remote, 18 of them at different versions.
- **132 GB of models** in LM Studio, almost all unused.
- **Loose worktrees** inside `tmp/` and `build/` folders, created on Windows, with a `gitdir: E:/...` that Linux can't resolve.
- **Scattered temp files:** `TMPDIR` was set only in `.zshrc`, so the terminal used the NTFS and apps launched from the menu used `/tmp`. An agent scratchpad vanished on a reboot because of this.

And the item that scared me most: **work that existed only on my machine.** One personal project had 62 commits with no remote, the only copy. The benchmark from the previous post had no commits at all. Another project had 19 commits not on the remote, and Hookshot had 3, plus 8 worktrees Linux couldn't read. A dying disk takes all of that with it.

## The principles, before the tree

The layout proposal started with five principles, because they decide the cases the tree doesn't cover:

1. **One place for each thing,** and each place has an owner, a way to clean it and a deadline.
2. **Code comes from the remote.** A code folder can only be deleted with a clean `git status`, no commits missing from the remote and no stash.
3. **What's regenerable doesn't go into backup and isn't copied.** `node_modules` gets reinstalled; you don't carry it from one disk to another.
4. **Environment configuration in one place.** `TMPDIR` in `.zshrc` was the proof of what happens when it's scattered.
5. **Lowercase folders, with hyphens.** The local folder can have a different name from the remote repository.

## The tree

```text
~/projects/
  personal/<repo>                 my projects
  oss/<org>/<repo>                forks: origin = my fork, upstream = the original
  clients/<company>/<repo>        client company repositories
  clients/<company>/_docs/        client documents, no git
  sandbox/<yyyy-mm>-<name>        experiments, 30-day expiry
<repo>.wt/<branch>/               worktrees, next to the repository
~/ai/                             models, llama.cpp builds, bench, logs, tools
~/scratch/tmp                     TMPDIR for everything, cleaned after 3 days
~/scratch/<task>/                 one task's temp files, deleted when it closes
~/.cache/                         all caches, outside the backup
~/.local/bin                      my commands (qwen4, claude-local)
```

Every line has a reason, and some had a discarded alternative.

### `~/projects`, split by relationship, not by language

The split is by **who owns the code**, because that's what changes the rules: git identity, SSH key, secrets, what can show up in a post and which agent-memory workspace the context ends up in. A C++ project and a .NET project from the same client follow the same rules; a project of mine and one from a client in the same language don't.

I had suggested `~/code`. The agent's proposal criticized the suggestion, and rightly so: it would be just a rename, and the rename would be expensive, because the shared memory routes (the [VPS ai-memory](/en/posts/shared-memory-vps/)), the global `CLAUDE.md` link, the memory pages and the environment saved in the Claude app already depended on `~/projects`. It stayed `~/projects`, with English names (`pessoal` became `personal`).

`sandbox/` exists so that experiments have a deadline. Each folder carries the year and month in its name and is valid for 30 days. A weekly report lists what expired, and nothing is deleted without my OK. What works out gets a remote and moves to `personal/`.

### Worktrees next to the repository

A worktree is what lets several agents work on the same repository at the same time, each on its own branch and in its own folder, without stepping on each other. It's a central piece of the workflow, which is why it made the biggest mess.

The rule: `<repo>.wt/<branch>`, with the branch's `/` replaced by a hyphen. So `feature/x-y` of the `api` repository lives in `api.wt/feature-x-y`, next to `api`.

- **Why next to it, and not in a central `~/worktrees` folder:** the worktree inherits the repository's position in the tree. A worktree of a client repository sits inside `clients/<company>/`, and that client's git identity and secrets keep applying to it. In a central folder, a client commit would go out with my personal email.
- **Why not inside `tmp/` or `build/`:** because that's exactly what I found in the inventory, and nobody remembered whose they were.
- **Create and remove only through git:** `git worktree add` and `git worktree remove`, and remove only with a clean `git status` and no commits missing from the remote. Never move or delete the folder by hand, because the main repository stores the path and ends up pointing at nothing.
- **The exception:** the Claude app and Claude Code create worktrees in `<repo>/.claude/worktrees/`. That's allowed (the folder is in the global `.gitignore`) and the app cleans it up.
- **A trap the rule covers:** the `isolation: "worktree"` option for Claude Code subagents creates the worktree from `main`, not from the branch you're on. Anyone who needs a different base creates the worktree by hand and checks it.

### `~/ai`, separate from code

GGUF models, llama.cpp builds, GPU benchmarks, server logs and study data. Separate because size and lifecycle are different: a 37 GB model isn't code, has no remote and doesn't go into the same backup.

There was a discarded alternative here too: I wanted `~/ai/harness` and `~/ai/mcp` holding each harness's configuration. But each harness reads its configuration from a fixed path (`~/.pi/agent`, `~/.config/opencode`, `~/.claude`). Moving everything to `~/ai` would leave only symlinks, one more place to break. The configuration stays where the tool expects it, and the `local-llm` MCP code went into the workflow repository.

And the model cleanup was straightforward: **keep only the model I use.** The 132 GB in LM Studio and the other quantizations are gone.

### `~/scratch`: temp files have an owner and a deadline

This was the most explicit request: **one folder for everything temporary**, on ext4 (not FUSE), with a rule for who cleans it and when.

- **`~/scratch/tmp`** is the `TMPDIR` for everything, including Claude Code, which now writes its scratchpad and subagent transcripts there. Files older than **3 days** are deleted.
- **`~/scratch/<task>/`** is where an agent writes subagent output, round logs and validation copies. **The agent deletes it when it closes the task.** If it forgets, folders untouched for **14 days** are deleted.
- The cleanup belongs to the system itself: user `systemd-tmpfiles`, with a timer. Three lines of configuration, plus an `x` line for what can't disappear (this migration's folder, until it's done).

**A trap here almost cost data:** in the systemd version that ships with Zorin, `tmpfiles` has no `--dry-run`, and enabling the timer **runs the cleanup immediately**. Files copied from a tar keep their old date and can be deleted in the first second. The exclusion has to be written before enabling it.

### `~/.cache` and the toolchains

All caches (npm, NuGet, Gradle, Maven, Cargo, uv, ccache, vcpkg, Hugging Face) in `~/.cache`. The reason is backup: one directory to exclude, instead of a list that always forgets one.

The toolchains follow a simple rule: **each repository pins its own versions**, and there's one manager per language.

- **Node and Java:** mise, instead of asdf, because it reads the same `.tool-versions` and is a single process.
- **Python:** uv only. Two Python managers is a recipe for a mess; cleaning the pip cache gave back 13 GB.
- **.NET:** the official installer in `~/.local/share/dotnet`, with the version in `global.json`, which is the path Microsoft documents. mise's .NET support is weaker.
- **Rust:** rustup.
- **C++:** system gcc and clang, CMake and Ninja through uv (apt's CMake is too old), ccache and vcpkg in manifest mode.
- **Containers:** Docker Engine, for databases, old JDKs and everything that shouldn't be installed on the system.

### One environment file, with the right name

All the variables (`TMPDIR`, cache paths, `DOTNET_ROOT`, `RUSTUP_HOME`, `PATH`) live in a single file in `~/.config/environment.d/`, which applies to the terminal and to apps launched from the menu. `.zshrc` loads the same file.

The detail that cost me time: **the file must be named `999-dev.conf`.** systemd processes these files in alphabetical order, and a system file called `99-environment.conf` reads `/etc/environment` and resets `PATH`. A file of mine called `20-dev.conf` would run before it and lose the `PATH` with no error.

### Truly isolated clients

- **Git identity per folder and per remote:** `includeIf` with two triggers, the `clients/<company>/` folder and the client's remote URL. A worktree, a clone in the wrong folder or a renamed repository keep the right identity.
- **`user.useConfigOnly = true`:** with no identity configured, git refuses the commit. No more commits with the wrong email.
- **Client SSH keys** kept separate per client, with permission 600 and `IdentitiesOnly`.
- **Secrets** in the system keyring, loaded by `direnv` from a globally ignored `.envrc`. Never in a `.env` with a real value inside the repository.
- **Separate agent memory:** each client has its own ai-memory workspace, and a client's name doesn't appear in any global page. It's the same reason this post says `<company>`.

### Scripts: the workflow repository is not a dumping ground

The rule came from me, with the reason attached: only what's **reusable** goes into the `ai-workflow` repository. "Otherwise, the mess ends up there." The local model's MCP, the memory routes and the global `CLAUDE.md` are there. A benchmark round's script stays in the benchmark repository. Everyday commands (`qwen4`, `claude-local`) live in `~/.local/bin`.

## Where this fits in the AI workflow

Folders sound like a sysadmin topic, but every part of the workflow I described in the previous posts depends on a folder in this tree:

```mermaid
flowchart TD
  M[Memory and rules · ai-memory + CLAUDE.md] --> P[Plan · Opus orchestrates]
  P --> W[Execution · subagents in worktrees]
  W --> S[Raw output · ~/scratch/task]
  W --> L[Local extraction · MCP local-llm + ~/ai]
  S --> R[Review · blind, another model]
  L --> R
  R --> C[Merge and cleanup · worktree remove, scratch deleted]
  C --> A[Learning · back into ai-memory]
  A --> M
```

- **Memory and rules.** The layout became a pinned global rule in ai-memory that every agent reads before creating a folder, worktree or temp file. The global `CLAUDE.md` got a short section pointing to it. It applies to every harness on the machine: Claude Code, pi, OpenCode and claude-local. **A rule that only lives in my head doesn't exist for the agent.**
- **Plan and orchestration.** The orchestrator splits the work and says who does each step. With the tree written down, each subagent's brief no longer has to say where to write: it points to the rule.
- **Parallel execution.** Every subagent that writes code gets a worktree in `<repo>.wt/<branch>`, and two agents never touch the same files. Next to the repository, it inherits the right identity and secrets.
- **Raw output outside the context.** Logs, diffs and transcripts go to `~/scratch/<task>/`, and the subagent returns only a short summary. That's what keeps the orchestrator's context small, which is where the cost lives (in one benchmark round, expensive agents rereading contexts of 300 to 450 thousand tokens were 80% of the spend). With a cleanup deadline, the folder doesn't become the next `E:/tmp` with 37 thousand files.
- **Local model.** The `local-llm` MCP summarizes large files without the content passing through Claude's context. It reads the model from `~/ai`, on ext4, and no longer from an NTFS over FUSE.
- **Review and benchmark.** The benchmark became a project in `personal/`, with a real repository, because it had no commits at all. What measures the workflow needs the same discipline as everything else.
- **Closing.** Closing an issue now includes removing the worktree, deleting the task's scratch folder and saving the learning in ai-memory. Before, the first two steps didn't exist.

## How it was done: five phases, each with approval

The whole migration was done by agents, and that's exactly why it was split into phases with a "stop and wait for the OK" between them. The orchestrator (Opus) proposed and executed; commands with `sudo` stayed with me; every configuration file edited got a backup first.

1. **Read-only inventory.** Nothing changed. The report was 111 lines long and had the numbers from the start of this post.
2. **Proposal.** 204 lines, with a section criticizing my own suggestions (the `~/code`, the harnesses in `~/ai`) and numbered decisions for me to answer one by one.
3. **Migration in four batches:** environment, AI, code and cleanup. Each batch tested before the next: `qwen4` coming up, `claude-local` answering, this blog's build after the folder rename.
4. **Rules written** into ai-memory, along with the traps.
5. **Partition.** The Windows partition was shrunk to 800 GB, for games only, and the freed space became LVM volumes for Linux: `/home`, Docker and virtual machines.

**Before deleting anything, an archive of what existed only locally:** 28 items on a separate HDD, each repository as a verified `git bundle --all`, plus patches of the uncommitted changes, a tar of the untracked files, a manifest and the SHA-256 checksums. The 62-commit project is there.

There were deviations from the plan, and all of them were announced beforehand, with the reason. The clearest example: the plan said "copy, verify, delete", but copying 37 GB of model didn't fit on the disk. The proposal was to move it (`mv` on the same ext4, which is just a rename) and I approved. It's a rule I take seriously: **what was tested and approved is reproduced exactly, and any deviation is announced beforehand.**

### What went wrong, or almost did

- **Disk names change between boots.** On one boot, the Windows disk was `nvme0n1`; on the next, `nvme1n1`. A partition command written with the previous boot's name wipes the wrong disk. Every disk command now uses model, serial or UUID, and GParted was checked by disk size, not by name.
- **Silent corruption in a backup.** While copying the virtual machine to the HDD, an `rsync -c` (which compares by content, not by date) found a block that differed, with the same size and the same date. Copied again, the SHA-256 matched. Without the checksum check, the backup would have been corrupted and nobody would have known.
- **`git bundle --all` doesn't carry the detached HEAD of other worktrees.** Two Hookshot commits were only reachable from unreadable worktrees. The fix was a temporary bare repository pointing at the original's objects, a ref created there and the bundle generated from it, without touching the source.
- **A PowerShell script found zero repositories.** A function with `return ,$array`, called inside `@()`, returns a single item: the whole array. Every root became an invalid path.
- **Repositories brought from Windows as just the `.git`.** For client repositories, with no server credentials on Linux, it was better to copy the `.git` and check HEAD, refs and `fsck` than to clone. Before that, I had to remove the Windows options (`ignorecase`, `filemode`, `autocrlf`) and clean the worktrees pointing at `E:\`.
- **A command that kills the wrong process.** `pkill -x uv` also took down the local model's MCP server, which runs through `uv run`. You kill a process by its PID.

## The result

| | Before | After |
|---|---|---|
| Free space in `/home` | 35 GB (77% used) | 301 GB on a 393 GB volume |
| Where the code is | ext4 + NTFS over FUSE + two more disks | ext4, in `~/projects` |
| Local-only work | 62 + 19 + 3 commits with no copy, one project with no commits | archived with checksums, and going to a remote |
| Temp files | `/tmp`, NTFS, inside repositories | `~/scratch`, cleaned at 3 and 14 days |
| Worktrees | loose in `tmp/` and `build/` | `<repo>.wt/<branch>`, created and removed by git |
| Models | 132 GB in LM Studio + the same model on two disks | one model, in `~/ai` |
| Rules | none | one pinned page in ai-memory, read by every agent |

## What's still missing

It would be dishonest to end with the table, because not everything is done:

- **The `wt` script** (`new`, `rm`, `ls`, `stale`), which would create the worktree in the right place from the right base and refuse to remove one with unpushed work. Until then, the git commands by hand.
- **Versioned dotfiles** with chezmoi: shell, environment, git, harness configs, all without secrets.
- **Automatic backup** with restic to the HDD, with a monthly restore test. The migration archive is a snapshot, not a backup.
- **The benchmark's remote** and the pending commits in the workflow repository.

## What now?

The lesson that stays isn't about folders. It's that **an agent follows the rule that's written down, and invents one when there isn't any.** Every loose folder I found in the inventory was a reasonable decision, made without a rule, by me or by an agent. With several agents working in parallel, that scales fast.

If you work with agents and your disk is already getting hard to understand, start with the read-only inventory. Then write down where each thing goes, who creates it, who cleans it and when, in a place your agents read. The organization comes after, and it lasts.
