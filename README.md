# PeonPing UI

A local web frontend for browsing, mixing, editing, auditioning and installing
[OpenPeon](https://openpeon.com) / [peon-ping](https://github.com/PeonPing/peon-ping)
sound packs (CESP v1.0).

Everything flows through the existing `peon` CLI and the CESP file format, so packs you
build here are 100% compatible with peon-ping.

## What it does

- **Browse** all installed packs and every sound in them (grouped, filterable, searchable).
- **Audition** any sound in the browser before using it.
- **Mix & match** — drag sounds from the library sidebar onto any hook; multiple
  sounds per hook are supported (one is picked at random per event).
- **Fine-grained hooks** — 10 extra events beyond peon's 7, so "a subagent finished" and
  "the whole turn finished" can sound different. See below.
- **Upload & trim** your own clips (waveform view, trim region, normalize, auto-resample to
  stay under the 1 MB/file CESP limit).
- **Save / Save As / New** — Save overwrites a pack this UI created; Save As always creates a
  new pack; New starts from scratch. Packs not created here are copy-on-edit (Save As only),
  so peon's registry refreshes never clobber your work.
- **Install ≠ Activate** — building/installing a pack makes it available; *applying* it (setting
  it active) is a separate explicit button.
- **Manage** local packs — set active, edit, delete, adjust global volume, and start a fresh
  pack with **＋ New pack** (prompts to save first if the editor has unsaved changes).
- **Registry** — browse the 100+ online packs (filter by language/tier, preview, install).

### Fine-grained hooks

peon-ping routes **every** agent hook into its seven CESP categories, so `Stop` (the whole
turn finished), `SubagentStop` (one `Task` subagent finished) and idle-prompt notifications
all come out as `task.complete`. With a few parallel subagents that one sound fires
constantly and stops meaning "your turn is done".

The **Fine-grained hooks** section of the editor adds ten more categories, each driven by a
single Claude Code hook:

| Category | Claude Code hook |
| --- | --- |
| `prompt.submit` | `UserPromptSubmit` |
| `subagent.start` | `SubagentStart` |
| `subagent.complete` | `SubagentStop` |
| `tool.bash` | `PostToolUse` · Bash |
| `tool.edit` | `PostToolUse` · Edit/Write/MultiEdit/NotebookEdit |
| `tool.web` | `PostToolUse` · WebFetch/WebSearch |
| `tool.plan` | `PostToolUse` · ExitPlanMode |
| `todo.complete` | `TaskCompleted` |
| `context.compacted` | `SessionStart` · `source=compact` |
| `session.end` | `SessionEnd` |

**How it works.** peon.sh's category list is hard-coded, so these can't be added to peon
itself from here. Instead, **Install router** writes a small companion script to
`~/.peonping/hooks/peonping-router.sh` and registers it in `~/.claude/settings.json`
alongside peon's own entries (backing the file up to `settings.json.peonping-ui.bak` the
first time). The router:

- plays from the **same pack** — the extra categories live in the same `openpeon.json`, and
  peon ignores manifest categories it doesn't recognise, so packs stay CESP-valid;
- reuses peon's player, volume and per-sound disables, and stays silent whenever peon is
  disabled or `peon pause`d;
- registers only for the events you actually mapped, with the tool matcher narrowed to the
  enabled families;
- throttles per category (`≥ N s`), so a busy `tool.bash` mapping can't machine-gun;
- ignores tool events fired *inside* a subagent by default.

`subagent.complete` is the one event peon also claims. Enabling it sets peon's
`suppress_subagent_complete`, so peon stops sounding `SubagentStop` — after which
**`task.complete` means the main agent finished the whole turn**. Turning the category off
again, or **Disable**, hands it straight back and removes every hook entry.

Debug a hook that seems not to fire:

```bash
echo '{"hook_event_name":"SubagentStop"}' \
  | PEONPING_ROUTER_DRYRUN=1 ~/.peonping/hooks/peonping-router.sh
```

### Local snippet library
- A **plain folder** on your machine. Defaults to `~/.peonping/local_lib` (created
  automatically — no prompt); change it anytime with the ⚙ button (native folder picker).
  The default is overridable with the `PEONPING_LIB_DIR` env var. You can `git init` it and
  manage it yourself.
- **Reveal in Finder** and **Copy path** buttons.
- **Organize** snippets in subfolders; filter the sidebar by folder (multi-select).
- **YouTube**: paste a URL/video ID **or** search. Clipping is interactive — an embedded
  player for reference playback plus a waveform (from a temporary audio download) where you
  drag a region, then save just that section into the library as audio (yt-dlp + ffmpeg).
- **Edit**: minimal trim + volume/normalize, optionally re-encode/compress to mp3/ogg;
  **Save** (overwrite) or **Save as** (copy).
- Drag any library snippet onto a pack hook — it's copied into the pack on save.

### ElevenLabs Text-to-Speech
- Enter your API key once (stored only in this browser's localStorage; never read from disk).
- Browse **your account voices** and the **public shared library**, filter by
  language/gender/accent/use-case, and **preview** any voice.
- Generate speech from text, audition it, then **save to your library** to use in packs.
- Add a shared/library voice to your account when a plan requires it.

## Requirements

- Node 18+ and a working `peon-ping` install at `~/.claude/hooks/peon-ping/`
  (override with `CLAUDE_CONFIG_DIR` or `CLAUDE_PEON_DIR`).
- `python3` and `bash` on PATH (used by the `peon` CLI and the fine-hook router).
- `yt-dlp` and `ffmpeg`/`ffprobe` on PATH (YouTube clipping, trim, compress).
- macOS for the native folder picker and "Reveal in Finder" (`osascript`/`open`).
- An ElevenLabs API key (entered in the app) for the TTS features.

## Install (Homebrew)

```bash
brew install gndps/tap/peonping-ui
peonping-ui         # starts the server + opens http://localhost:47653
```

Optional tools for the extra features:

```bash
brew install yt-dlp ffmpeg   # YouTube clipping, compression, trimming
```

## Run from source

```bash
npm install
npm run dev      # always http://localhost:47653 (fixed port)
```

Production build:

```bash
npm run build
npm start
```

## Releasing (maintainer)

Requires SSH write access to `gndps/homebrew-tap` (no CI secret needed):

```bash
just bump          # patch: bumps package.json, tags vX.Y.Z, pushes, updates the tap
just bump-minor    # minor bump
just release       # re-publish the current version's formula only
```

`just bump` runs `packaging/release.sh`, which hashes the GitHub source tarball and
pushes a rendered `Formula/peonping-ui.rb` to the tap.

## How it works

- **Runtime state** (active pack, volume, install/remove from registry) goes through the
  `peon` CLI (`bash ~/.claude/hooks/peon-ping/peon.sh …`) so peon can sync its per-IDE adapters.
- **Pack authoring** writes a spec-valid pack dir (`openpeon.json` + `.checksums` + `sounds/` +
  a `.peonping-ui.json` provenance marker) to a temp dir, then registers it with
  `peon packs install-local <dir> --force`.
- Sha256 hashes are computed with Node's `crypto`; identical sounds are deduped in `sounds/`.
