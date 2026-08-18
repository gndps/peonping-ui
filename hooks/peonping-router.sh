#!/usr/bin/env bash
# peonping-router — fine-grained sound router for PeonPing UI.
#
# peon-ping collapses every agent hook into seven CESP categories, so `Stop`
# (whole turn finished), `SubagentStop` (one Task subagent finished) and an
# idle-prompt notification all sound identical. This router runs *alongside*
# peon-ping on the hooks peon either ignores or hands over, and plays sounds
# from extra categories stored in the same openpeon.json manifest.
#
# It deliberately reuses peon-ping's state: same packs, same player, same
# volume, and it stays silent whenever peon is disabled or paused.
#
# Installed and managed by PeonPing UI — see src/lib/server/finehooks.ts.
# Reads a Claude Code hook payload on stdin. Always exits 0.

set -u

PEONPING_HOME="${PEONPING_HOME:-$HOME/.peonping}"

# --- Resolve the peon-ping install dir (mirrors src/lib/server/paths.ts) ---
resolve_peon_dir() {
  if [ -n "${CLAUDE_PEON_DIR:-}" ] && [ -d "$CLAUDE_PEON_DIR" ]; then
    printf '%s' "$CLAUDE_PEON_DIR"; return
  fi
  local cc="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"
  if [ -d "$cc/hooks/peon-ping" ]; then
    printf '%s' "$cc/hooks/peon-ping"; return
  fi
  printf '%s' "$HOME/.openpeon"
}
PEON_DIR="$(resolve_peon_dir)"

command -v python3 >/dev/null 2>&1 || exit 0

# Spool the hook payload to a file first: the python program below arrives on
# stdin as a heredoc, so it would otherwise consume the payload itself. A file
# (rather than an env var) keeps large PostToolUse tool_response bodies safe.
PAYLOAD_FILE="$(mktemp "${TMPDIR:-/tmp}/peonping-hook.XXXXXX" 2>/dev/null)" || exit 0
trap 'rm -f "$PAYLOAD_FILE"' EXIT
cat > "$PAYLOAD_FILE"

# --- Route + pick, in one python pass. Prints shell-safe KEY='value' lines. ---
ROUTE_OUT="$(
  PEON_DIR="$PEON_DIR" PEONPING_HOME="$PEONPING_HOME" \
  PEONPING_PAYLOAD_FILE="$PAYLOAD_FILE" python3 - <<'PY' 2>/dev/null
import json, os, random, sys, time

peon_dir = os.environ['PEON_DIR']
home = os.environ['PEONPING_HOME']

def emit(**kw):
    for k, v in kw.items():
        print("%s='%s'" % (k, str(v).replace("'", "'\\''")))
    sys.exit(0)

def load(path, default):
    try:
        with open(path) as fh:
            v = json.load(fh)
        return v if isinstance(v, type(default)) else default
    except Exception:
        return default

try:
    with open(os.environ['PEONPING_PAYLOAD_FILE']) as fh:
        event_data = json.load(fh)
    if not isinstance(event_data, dict):
        emit(PLAY='')
except Exception:
    emit(PLAY='')

# peon-ping's own kill switches win: never make noise it wouldn't make.
if os.path.exists(os.path.join(peon_dir, '.paused')):
    emit(PLAY='')
peon_cfg = load(os.path.join(peon_dir, 'config.json'), {})
if peon_cfg.get('enabled', True) is False:
    emit(PLAY='')

cfg = load(os.path.join(home, 'fine-hooks.json'), {})
if not cfg.get('enabled', True):
    emit(PLAY='')
cat_enabled = cfg.get('categories', {}) or {}
min_gaps = cfg.get('minGapSeconds', {}) or {}

# Copilot/Cursor style camelCase payloads (peon.sh normalises the same way).
for camel, snake in (
    ('hookName', 'hook_event_name'), ('sessionId', 'session_id'),
    ('toolName', 'tool_name'), ('agentId', 'agent_id'),
):
    if camel in event_data and not event_data.get(snake):
        event_data[snake] = event_data[camel]

event = str(event_data.get('hook_event_name', '') or '')
# Cursor sends lowercase camelCase names for the same events.
event = {
    'sessionStart': 'SessionStart', 'sessionEnd': 'SessionEnd',
    'beforeSubmitPrompt': 'UserPromptSubmit', 'postToolUse': 'PostToolUse',
    'subagentStart': 'SubagentStart', 'subagentStop': 'SubagentStop',
    'userPromptSubmitted': 'UserPromptSubmit',
}.get(event, event)

tool = str(event_data.get('tool_name', '') or '')
source = str(event_data.get('source', '') or '')
session_id = str(event_data.get('session_id', '') or '')
agent_id = str(event_data.get('agent_id', '') or '')

TOOL_MAP = {
    'Bash': 'tool.bash', 'BashOutput': 'tool.bash',
    'Edit': 'tool.edit', 'Write': 'tool.edit', 'MultiEdit': 'tool.edit',
    'NotebookEdit': 'tool.edit',
    'WebFetch': 'tool.web', 'WebSearch': 'tool.web',
    'ExitPlanMode': 'tool.plan',
}

if event == 'SubagentStart':
    category = 'subagent.start'
elif event == 'SubagentStop':
    category = 'subagent.complete'
elif event == 'SessionEnd':
    category = 'session.end'
elif event == 'SessionStart':
    category = 'context.compacted' if source == 'compact' else ''
elif event == 'UserPromptSubmit':
    category = 'prompt.submit'
elif event == 'TaskCompleted':
    category = 'todo.complete'
elif event == 'PostToolUse':
    category = TOOL_MAP.get(tool, '')
else:
    category = ''

if not category or not cat_enabled.get(category, False):
    emit(PLAY='')

# A subagent hammering Bash would machine-gun the speakers; the subagent's own
# lifecycle events are exempt because those are exactly what we want to hear.
if (cfg.get('skipInsideSubagent', True) and agent_id
        and category not in ('subagent.start', 'subagent.complete')):
    emit(PLAY='')

# --- Throttle ---
state_path = os.path.join(home, '.router-state.json')
state = load(state_path, {})
now = time.time()
gap = float(min_gaps.get(category, 0) or 0)
last_fired = (state.get('last_fired', {}) or {}).get(category, 0)
if gap > 0 and isinstance(last_fired, (int, float)) and now - last_fired < gap:
    emit(PLAY='')

# --- Which pack? Honour peon's per-session binding, else the default pack. ---
pack = ''
peon_state = load(os.path.join(peon_dir, '.state.json'), {})
sp = peon_state.get('session_packs', {}) or {}
if session_id and isinstance(sp.get(session_id), str):
    pack = sp[session_id]
if not pack:
    pack = str(peon_cfg.get('default_pack') or peon_cfg.get('active_pack') or 'peon')

pack_dir = os.path.join(peon_dir, 'packs', pack)
manifest = {}
for mname in ('openpeon.json', 'manifest.json'):
    mpath = os.path.join(pack_dir, mname)
    if os.path.exists(mpath):
        manifest = load(mpath, {})
        break

sounds = ((manifest.get('categories', {}) or {}).get(category, {}) or {}).get('sounds', []) or []
disabled = ((peon_cfg.get('disabled_sounds', {}) or {}).get(pack, {}) or {}).get(category, []) or []
if disabled:
    sounds = [s for s in sounds if os.path.basename(str(s.get('file', ''))) not in disabled]
if not sounds:
    emit(PLAY='')

last_played = state.get('last_played', {}) or {}
prev = last_played.get(category, '')
pool = sounds if len(sounds) <= 1 else [s for s in sounds if s.get('file') != prev] or sounds
pick = random.choice(pool)

ref = str(pick.get('file', ''))
if not ref:
    emit(PLAY='')
base = os.path.join(pack_dir, ref) if '/' in ref else os.path.join(pack_dir, 'sounds', ref)
sound_file = os.path.realpath(base)
if not sound_file.startswith(os.path.realpath(pack_dir) + os.sep) or not os.path.isfile(sound_file):
    emit(PLAY='')

# --- Persist state (atomic-ish; a lost race only costs one repeat) ---
last_played[category] = pick.get('file')
state['last_played'] = last_played
fired = state.get('last_fired', {}) or {}
fired[category] = now
state['last_fired'] = fired
try:
    os.makedirs(home, exist_ok=True)
    tmp = state_path + '.tmp.%d' % os.getpid()
    with open(tmp, 'w') as fh:
        json.dump(state, fh)
    os.replace(tmp, state_path)
except Exception:
    pass

vol = cfg.get('volume')
if not isinstance(vol, (int, float)):
    vol = peon_cfg.get('volume', 0.5)
try:
    vol = max(0.0, min(1.0, float(vol)))
except Exception:
    vol = 0.5

emit(
    PLAY='1',
    SOUND_FILE=sound_file,
    VOLUME='%.3f' % vol,
    CATEGORY=category,
    USE_FX_DEVICE='false' if peon_cfg.get('use_sound_effects_device', True) is False else 'true',
    LINUX_PLAYER=str(peon_cfg.get('linux_audio_player', '') or ''),
)
PY
)"

PLAY=''
SOUND_FILE=''
VOLUME='0.5'
USE_FX_DEVICE='true'
LINUX_PLAYER=''
eval "$ROUTE_OUT" 2>/dev/null

# PEONPING_ROUTER_DRYRUN=1 prints the routing decision instead of playing —
# used by the app's self-test and handy when a hook seems not to fire.
if [ -n "${PEONPING_ROUTER_DRYRUN:-}" ]; then
  printf 'play=%s category=%s file=%s volume=%s\n' \
    "${PLAY:-0}" "${CATEGORY:-}" "${SOUND_FILE:-}" "${VOLUME:-}"
  exit 0
fi

[ "$PLAY" = "1" ] || exit 0
[ -f "$SOUND_FILE" ] || exit 0

# --- Play, detached, so the hook never delays the agent ---
case "$(uname -s 2>/dev/null)" in
  Darwin)
    player="afplay"
    if [ "$USE_FX_DEVICE" != "false" ] && [ -x "$PEON_DIR/scripts/peon-play" ]; then
      player="$PEON_DIR/scripts/peon-play"
    fi
    nohup "$player" -v "$VOLUME" "$SOUND_FILE" >/dev/null 2>&1 &
    ;;
  Linux)
    if [ -n "$LINUX_PLAYER" ] && command -v "$LINUX_PLAYER" >/dev/null 2>&1; then
      nohup "$LINUX_PLAYER" "$SOUND_FILE" >/dev/null 2>&1 &
    elif command -v paplay >/dev/null 2>&1; then
      pa_vol="$(PPV="$VOLUME" python3 -c 'import os;print(max(0,min(65536,int(float(os.environ["PPV"])*65536))))' 2>/dev/null || echo 32768)"
      nohup paplay --volume="$pa_vol" "$SOUND_FILE" >/dev/null 2>&1 &
    elif command -v ffplay >/dev/null 2>&1; then
      ff_vol="$(PPV="$VOLUME" python3 -c 'import os;print(max(0,min(100,int(float(os.environ["PPV"])*100))))' 2>/dev/null || echo 50)"
      nohup ffplay -nodisp -autoexit -loglevel quiet -volume "$ff_vol" "$SOUND_FILE" >/dev/null 2>&1 &
    elif command -v aplay >/dev/null 2>&1; then
      nohup aplay -q "$SOUND_FILE" >/dev/null 2>&1 &
    fi
    ;;
esac

exit 0
