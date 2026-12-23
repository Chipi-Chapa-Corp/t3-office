# T3 Office

Multiplayer 2D virtual office for [T3 Code](https://github.com/pingdotgg/t3code) agents and subagents with spatial cubicle routing and native T3 voice reuse.

## Core ideas

- **Spatial routing instead of tab switching:** Each T3 thread is a room with a **Main Agent Desk** and individual **Subagent Cubicles** around it. Walk into a desk or cubicle (WASD / Arrow keys / click-to-walk) to open its live chat, inline images, and route Push-to-Talk straight into that agent's composer. Step into the **Hallway** for a neutral zone where no agent listens.
- **Zero duplicated AI/STT/TTS stack:** Reuses T3 Code's own `/mcp` (projects, threads, subagents, `steer`/`queue`, image uploads), `/ws/voice` (live streaming 16 kHz PCM16 transcription straight into the editable composer), and `/api/voice/synthesis` (Read Aloud).
- **BYO-T3 hosts:** Anyone in the room can connect their own T3 Code instance — either directly over Tailscale (`*.ts.net`) / LAN or behind NAT via the built-in 1-command connector CLI (`packages/connector`) — and optionally route their own voice through **their own local T3 STT**.
- **Discord-ready architecture:** `VoiceAudioIngress` (`speakerId`, `pcm16`), `IdentityProvider`, and `DiscordVoiceBridge` seams are decoupled from browser transport so Discord Voice Bot + Discord Activity plug in without rewriting office, layout, or T3 bridge logic.

## Quick start

```bash
pnpm install
```

### 1. Run with your real T3 Code server

Generate a bearer token on your T3 Code machine (`t3 auth session issue`), then run:

```bash
T3_URL="http://127.0.0.1:3773" T3_TOKEN="<token>" pnpm dev
```

Or start without env vars and connect any number of T3 hosts live from the UI (**Connect T3** button):

```bash
pnpm dev
```

Open `http://localhost:5173`.

### 2. Try immediately in Demo Sandbox mode (no T3 server required)

```bash
pnpm dev:demo
```

### 3. Link a teammate's local T3 behind NAT (including their local STT)

On the teammate's machine:

```bash
pnpm connector -- \
  --server="wss://<your-server>.ts.net" \
  --t3="http://127.0.0.1:3773" \
  --token="<their-t3-token>" \
  --name="Vasya Laptop T3" \
  --owner="Vasya"
```

### 4. Production single-port deploy (e.g. behind Tailscale Serve / Funnel)

```bash
pnpm build
PORT=4100 pnpm --filter @t3-office/server start
```

The server serves the built frontend, `/ws/room`, `/ws/tunnel`, `/api/hosts/:hostId/asset`, and `/api/tts/:clipId` on one port.

### 5. Automatic deploys

CI verifies the exact content that `main` will have and publishes its build as the git ref `refs/builds/<tree hash>`. It does so for every pull request, again for every open pull request after each push to `main`, and for direct pushes. The server watches `main`, downloads builds in advance, and switches as soon as `main` has content with a published build. Content without a build never goes live.

Merging a pull request whose checks ran on the current `main` is live in seconds. Everything else is live as soon as its own checks pass.

Set it up once, on the server, in the deployed checkout and as the user that runs the office:

```bash
git pull --ff-only && ./scripts/install-auto-deploy.sh
```

- Result of the last deploy: `https://<your-server>/deploy.json` (`commit`, and `failedCommit` if the newest commit was rejected)
- Log: `journalctl --user -u t3-office-deploy`
- Pause: `systemctl --user stop t3-office-deploy`, resume with `start`
- Remove: `./scripts/install-auto-deploy.sh --uninstall`

What changed decides how the switch happens:

- Web client: changed files are swapped, the server keeps running.
- Server: a new process boots next to the old one and takes over the port, once Vakhter is not listening, thinking or speaking (it waits up to 10 minutes). The voice call is held by a separate process, the voice line, so the bot never leaves the channel. If the code of the voice line changed, it is replaced after the call.
- `Containerfile`, `compose.yml` or the supervisor: the container is replaced, which drops the voice call, so the deploy waits until the bot is out of the call. Meanwhile `deploy.json` shows the commit in `waitingForCallEnd`.

If the new version does not start or dies within 5 seconds, the previous one comes back. A rejected commit is not retried: merge a fix or a revert. Reverts reuse the old build and are live in seconds.

## Agent voices (experimental)

Agents can say short phrases in the call with the `office_speak` MCP tool. It is off until a T3 host owner turns it on for their own agents: **Sound mixer → Let my agents speak in the call**. Only agents with a room on the map can speak; a locked room does not stop them.

- One shared queue: agents speak one at a time, in quiet moments, and stop when a person or Vakhter speaks.
- **Pause** in the top bar, or asking Vakhter, silences all agents at once. A phrase cut off by the pause continues after it; phrases older than 30 seconds are dropped then.
- Limits per phrase: 200 characters, one per agent per minute, at most 6 waiting, dropped after 2 minutes.
- Agent sessions started before the switch was turned on may not see the tool until they restart.

## Discord Activity Setup

1. Enable Activities for your app in the [Discord Developer Portal](https://discord.com/developers/applications) and set the office server's `DISCORD_CLIENT_ID` to its application ID.
2. Set `DISCORD_CLIENT_SECRET` on the server only, then build and start the single-port deployment above. Use an isolated demo office for public tests. Discord sign-in supplies an avatar identity and does not restrict access to the room or connected T3 hosts.
3. Under **Activities → URL Mappings**, map `/` to your public HTTPS host or tunnel with WebSocket support. Launch the Activity in a voice channel. Speaking indicators require [`rpc.voice.read`](https://docs.discord.com/developers/developer-tools/embedded-app-sdk#speaking_start).

## Вахтёр call recordings

Вахтёр can keep every phrase he heard in the call together with what he decided and how long each stage took, so that missed calls can be found and turned into tests.

- `VAKHTER_RECORDING=1` turns it on (`compose.yml` does), `VAKHTER_RECORDING_DAYS` (30) and `VAKHTER_RECORDING_MAX_GB` (5) limit what is kept. Files stay in `vakhter-recordings` next to `T3_OFFICE_STATE_FILE`.
- While it is on, every call is recorded. The bot keeps its usual name and posts nothing about it: `/vakhter status` shows whether a recording is running.
- `/vakhter record` switches recording on and off for the call, or stops recording you and deletes what was stored.

```bash
podman exec t3-office-app node packages/server/dist/discord/recordingReport.js --days 1
podman exec t3-office-app node packages/server/dist/discord/recordingReport.js --export <phrase id>
```

The first command lists outcomes, latency per stage and suspected misses. The second prints a phrase with its surroundings as a test case without names or conversation content: set the outcomes that should have happened and save it to `packages/server/src/discord/replayCases`.

## Packages

- `packages/protocol` — Zod-validated schemas for office state, T3 entities, tunnel frames, and transport-agnostic voice/identity interfaces
- `packages/t3-bridge` — Typed T3 Code MCP client (`/mcp`), live streaming voice client (`/ws/voice`), Read Aloud TTS client, and Direct/Tunnel transports
- `packages/connector` — Outbound WebSocket tunnel CLI linking any local T3 Code server behind NAT
- `packages/server` — Multiplayer 2D office server, layout generator, BYO-T3 host registry, voice router, and Discord bridge seam
- `packages/web` — React + HTML5 Canvas 2D virtual office, live chat & inline image viewer, Hold-to-Talk composer

## License

GPL-3.0-only — see [LICENSE](./LICENSE).
