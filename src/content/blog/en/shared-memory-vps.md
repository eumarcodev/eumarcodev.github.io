---
title: "One memory for all agents: ai-memory on a VPS with Tailscale"
description: "The first step of my AI agent workflow: moving long-term memory off my PC and onto an R$ 30/month VPS, reachable only through the tailnet, so any machine and any agent can read and write the same context. And the cleanup of the mess that showed up once I put everything in one place."
pubDate: 2026-12-05
order: 7
tags: ["ai", "workflow", "ai-memory", "claude-code", "copilot-cli", "tailscale", "vps", "self-hosting"]
draft: false
---

In the [workflow v1 post](/en/posts/ai-workflow-v1/) I said I use [ai-memory](https://github.com/akitaonrails/ai-memory) as the agents' long-term memory. What I didn't say is that this memory lived in one place only: the Windows install on my PC.

As long as I worked only there, it was fine. But I want to work in several environments and on several machines. The same PC has Zorin OS in a dual boot, and I'm about to start using my laptop too. Booting into Zorin already meant an agent that remembered nothing. With the laptop, it would be the same on one more machine.

So this is the first step toward an AI agent workflow that works on any machine: **one memory, always on, that I can reach from anywhere.**

## What the Claude account already carries (and what it doesn't)

Before setting up a server, I checked what the account itself already syncs. The claude.ai conversations, Projects, artifacts, Claude Code cloud sessions and the account's connectors all come along. The rest stays on disk: the whole `~/.claude` folder (the global `CLAUDE.md`, settings, hooks, skills, plugins), the configured MCP servers, the local session history and the ai-memory database.

That split the problem in two. The local configuration goes in a dotfiles repository, which is for another post. The memory needs a shared server, and that is what this post is about.

## The options

| Option | Cost | Availability | Why not / why yes |
|---|---|---|---|
| Server on my own PC + VPN | zero | only with that system on | a server on Windows doesn't exist when I boot into Zorin, and the laptop has no memory when the PC is off |
| Raspberry Pi 3 at home | zero | good | 1 GB of RAM, an SD card that is fragile for SQLite, depends on home power and internet |
| Sync the wiki folder with git | zero | local | carries only the pages, not the sessions; conflicts; needs reindexing |
| **Small VPS + Tailscale** | ~R$ 30/month | always on, from anywhere | data on a third-party server and one more server to look after |

I went with the last one. A KVM 1 VPS from [Hostinger](https://www.hostinger.com/): 1 vCPU, 4 GB of RAM, 50 GB of NVMe, R$ 29.99/month paid for 24 months (R$ 719.76 in total). Renewal is R$ 59.99/month, so I turned off auto-renewal: when it expires I'll reevaluate, and switching providers is one `backup` and one `restore`.

If you want to size your own: ai-memory alone asks for little. 1 vCPU is enough, 1 GB of RAM is tight (the server uses about 530 MB with the local embeddings model), 2 GB is comfortable, and 20 GB of disk is plenty.

## The architecture

```mermaid
flowchart TB
  subgraph PC["My PC, dual boot"]
    W["Windows 11<br/>Claude Code · Copilot CLI<br/>MCP bridge + hooks + routes"]
    Z["Zorin OS<br/>Claude Code<br/>MCP bridge + hooks + routes"]
  end
  N["Laptop<br/>coming soon"]
  TS(["Tailscale (WireGuard)"])
  subgraph VPS["Ubuntu VPS · firewall Tailscale-only · SSH key-only, no root"]
    SERVE["tailscale serve<br/>HTTPS with a valid certificate"]
    AIM["ai-memory serve<br/>127.0.0.1 only · user systemd"]
    DB[("SQLite + Markdown wiki<br/>+ local embeddings")]
    BK["daily backup<br/>14-day retention"]
  end
  NET["Internet"]
  W --> TS
  Z --> TS
  N -.-> TS
  TS -->|"https://#lt;host#gt;.#lt;tailnet#gt;.ts.net + token"| SERVE
  SERVE --> AIM --> DB
  DB -.-> BK
  NET -. "Public IP: no port answers" .-x VPS
  style N stroke-dasharray: 5 5
```

Two ideas hold the design together. **Nothing is exposed to the internet:** the VPS's public IP answers on no port, and the only way in is the tailnet, with HTTPS and a token. And **each system runs only the ai-memory binary** (the MCP bridge and the hooks), with no local server.

## How I built it

It wasn't all by hand, and it wasn't all by the agent. I did some parts myself, and Claude Code did others over SSH, with me reviewing every step. And some things only a human can do: buying the VPS, logging into Tailscale, approving a machine in the dashboard and touching passwords.

**The VPS and access.** I bought the VPS with plain Ubuntu LTS, no control panel, and with an SSH key instead of a password, one key per machine: if one leaks, I revoke only that one. Then came automatic security updates and a non-root user.

**The network.** Tailscale came in through the official signed apt repository. I logged in, approved the VPS and the PC, and `tailscale ping` gave 11–12 ms, with a direct connection. Only after testing SSH over the tailnet did I close the public port: a firewall denying everything except the Tailscale interface, SSH with no password and no root. The final test: through the tailnet it gets in, through the public IP it times out.

**The server.** ai-memory came from the release tarball, with the sha256 checked, and became a user systemd service that starts on boot. It listens only on `127.0.0.1`, and `tailscale serve` publishes it, with HTTPS and a valid certificate. From the PC, I checked the three responses that matter: `/healthz` gives 200, `/mcp` without a token gives 401, and the public IP answers nothing.

**The move.** I ran an `ai-memory backup` on Windows (61 MB compressed), copied it over the tailnet, checked the hash and restored it on the VPS. The restore migrated the database from the old version to the new one on its own. I repeated the backup and restore right before the switch, so I wouldn't lose the sessions from the minutes in between. Then I shut down the Windows server and pointed the MCP bridge and the hooks of Claude Code and Copilot CLI at the VPS. The token went from the server straight into the command and never passed through the chat with the agent.

<details>
<summary>The full step by step, for anyone who wants to replicate it</summary>

1. VPS with plain Ubuntu LTS and an `ed25519` SSH key registered at creation, one key per machine.
2. A shortcut in `~/.ssh/config` (`Host vps`, `IdentitiesOnly yes`).
3. On the VPS: `apt full-upgrade`, `unattended-upgrades`, time zone and a non-root user with sudo.
4. Tailscale from the official apt repository (not `curl | sh`), `tailscale up` and login through the link.
5. Tailscale on the PC with the same account; `tailscale ping` to check the direct connection.
6. Test SSH over the tailnet **before** closing the public port.
7. UFW: `default deny incoming`, allow only `tailscale0` and Tailscale's direct-connection UDP port.
8. SSH: `PasswordAuthentication no`, `KbdInteractiveAuthentication no`, `PermitRootLogin no`.
9. Download the ai-memory release tarball and check the sha256.
10. `ai-memory init` (generates the configuration, the data folder and the admin token).
11. User systemd service with `loginctl enable-linger`, without the sandbox directives meant for system services.
12. `serve --transport http --enable-web`, secure cookie on, `bind` on `127.0.0.1` and the machine's tailnet name in `allowed_hosts`.
13. MagicDNS and HTTPS certificates turned on in the Tailscale dashboard; `tailscale serve --bg --https=443` pointing at the local port.
14. Validate: `/healthz` → 200, `/mcp` without a token → 401, public IP → nothing.
15. `ai-memory backup` on the old machine, copy over the tailnet, check the hash, `ai-memory restore --force` on the VPS. Don't use `--with-config` between different systems.
16. Repeat backup and restore right before the switch.
17. Shut down the local server and run `ai-memory upgrade` (old hooks don't send the header the remote server requires).
18. `install-mcp` and `install-hooks` for each agent, with `--server-url` and `--auth-token`.
19. In the local configuration, the same address and a token file, so the CLI works.
20. Restart the open sessions. After every `ai-memory upgrade`, redo step 18: the upgrade points the hooks back at localhost.
21. Daily backup through a `systemd` timer, 14-day retention.

</details>

## The mess

What struck me most wasn't the network or the server. It was seeing everything together in one place. While the memory was scattered through my day to day, I couldn't see how big the mess was. When it showed up in full, it had:

- **64 projects, all in the `default` workspace**;
- about **20 empty ones**;
- **21 loose `scratch-…` sessions**, from when I opened the agent outside any repository;
- **one duplicated workspace**.

You can't work on several projects at once like that. The search and the session-start briefing mix everything up, and one project's agent gets another project's gotcha.

The cleanup turned into four workspaces by theme:

- `pessoal`: my repositories and studies;
- `game-streaming`: the low-latency game streaming repositories (the ones from [Helios and Selene](/en/posts/helios-selene/) and company);
- one for **private projects**, kept apart from the public ones;
- `default`: only the global preferences and the sessions outside repositories.

ai-memory has the commands for this: `move-project`, `merge-project`, `rename-project` and `purge-project`. They all work with the server running, but they are irreversible, so back up first.

The catch is that moving the data isn't enough. Capture picks the workspace from local configuration, and without it everything falls back into `default`. The way out was **routes** in the user's `~/.ai-memory.toml`, without touching any repository:

```toml
[routes.identity."github.com/<owner>/<repo>"]
route_workspace = "game-streaming"
route_project = "<repo>"

[routes.path."<private-projects-folder>"]
route_workspace = "<private>"
route_project = "<project>"
```

A route by repository identity beats a route by folder; among folders, the longest wins; and a `.ai-memory.toml` inside the repository beats both. In the end, I renamed every project to the repository's short name and fixed the links between pages that broke along the way.

Result: **from 64 projects in one workspace to 28 projects in 4 workspaces.**

## The numbers

| Item | Value |
|---|---|
| Data migrated | 486 pages (1,123 versions), 209 sessions, ~73k observations |
| Size on disk | 370 MB of data; compressed backup ~61 MB |
| Server RAM | ~530 MB with local embeddings; the whole VPS uses ~790 MB of 3.9 GB |
| Idle CPU | ~1–2% |
| PC → VPS latency | 11–12 ms ping (Tailscale direct connection) |
| Memory search over HTTPS | median of ~49 ms (5 measurements, 47 to 52 ms) |
| Organization | 64 projects in 1 workspace → 28 projects in 4 workspaces |
| Cost | R$ 29.99/month for 24 months; renewal at R$ 59.99/month |

## What went wrong

- **`curl | sh` blocked.** Claude Code's auto mode blocked Tailscale's script installer. I went with the signed apt repository.
- **The service wouldn't start (`218/CAPABILITIES`).** Sandbox directives like `ProtectSystem` and `PrivateTmp` only work for a system service; in a user service, they bring the unit down. I took them out.
- **The server refused to start after the restore.** The backup brought a web user with a password, and ai-memory doesn't accept passwords over HTTP outside localhost. Instead of allowing insecure HTTP, I added HTTPS through `tailscale serve`, with a secure cookie.
- **The security classifier blocked the agent** when it went to shut down the Windows server (editing the registry and killing the process). I ran it myself.
- **Routes take effect immediately.** A capture that arrives before `move-project` creates an empty project at the destination, and the move fails. Right order: move first, route after.
- **Forgotten `.ai-memory.toml` files inside repositories** pointed at the old names and would beat the new routes. After any reorganization, look for them and update them.
- **Editing a file outside a repository creates a ghost project,** because ai-memory assigns the event by the file's folder. I deleted the ghosts.
- **A syntax error in the routes file makes the hooks silently drop every capture.** Now I validate the TOML, and I check that a fresh capture landed in the right project.

## Was it worth it?

Yes, for two reasons that go together.

**It's cheap.** R$ 30 a month and a small VPS. A memory search takes about 49 ms, the server uses half a gig of RAM and the CPU sits idle at 1–2%.

**And agent memory is infrastructure.** It holds the rules, the gotchas and the decisions of all my projects. So it got the same care as any server: closed network, HTTPS, token, daily backup, the provider's weekly backup and a plan for moving to another host. With everything in one place, the mess became visible, and organizing by workspace is what makes search and briefing deliver the right context to each project.

What is still open:

- **Routes are per machine.** `~/.ai-memory.toml` has to exist on Zorin and on the laptop, with each one's paths. The right place for it is a dotfiles repository.
- **A new repository lands in `default`** until it gets a route. It becomes routine: clone, then route.
- **Sessions outside a repository** keep creating `scratch-…`, which need cleaning from time to time.
- **Single point of failure.** If the VPS goes down, the agents work, but without memory. And the backups still live on the VPS itself; there is no copy outside it yet.
- **No LLM on the server.** Automatic background consolidation is off; the agents themselves consolidate the memory, during sessions.
- **The tailnet is the boundary.** Any compromised device inside it can reach the server, so it only holds my own devices.

## Next steps

1. Set up Zorin and the laptop: Tailscale, their own SSH key, the binary and the routes with each one's paths.
2. A dotfiles repository for `~/.claude` (no secrets) and `~/.ai-memory.toml`. This also tackles item 7 of the [workflow v1 critique](/en/posts/ai-workflow-v1/#what-the-teammate-thinks-is-missing): the workflow becomes versioned.
3. A copy of the backup outside the VPS.
4. Test the same flow with Codex.

It's the first step. Once the laptop is set up, I'll tell you how the day to day turned out with the same memory in three environments.
