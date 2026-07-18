# PeonPing UI

A local web frontend for browsing, mixing, editing, auditioning and installing
[OpenPeon](https://openpeon.com) / [peon-ping](https://github.com/PeonPing/peon-ping)
sound packs (CESP v1.0).

Everything flows through the existing `peon` CLI and the CESP file format, so packs you
build here are 100% compatible with peon-ping.

## What it does

- **Browse** all installed packs and every sound in them (grouped, filterable, searchable).
- **Audition** any sound in the browser before using it.
- **Mix & match** — drag sounds from the library sidebar onto any of the 7 hooks; multiple
  sounds per hook are supported (peon picks one at random per event).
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
- `python3` and `bash` on PATH (used by the `peon` CLI).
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
