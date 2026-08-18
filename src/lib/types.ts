// Shared CESP v1.0 + app types (used by both server and client).

/**
 * The seven *core* peon-ping event categories, in canonical display order.
 *
 * These are the only categories peon.sh knows about — its router collapses every
 * incoming agent hook into one of them, which is why e.g. `Stop` (main agent done),
 * `SubagentStop` (a Task subagent done) and an idle-prompt Notification all land on
 * `task.complete`. See FINE_CATEGORIES for the finer split this app adds on top.
 */
export const CORE_CATEGORIES = [
	'session.start',
	'task.acknowledge',
	'task.complete',
	'task.error',
	'input.required',
	'resource.limit',
	'user.spam'
] as const;

/** Back-compat alias — `CATEGORIES` has always meant "the peon-ping seven". */
export const CATEGORIES = CORE_CATEGORIES;

export type CoreCategory = (typeof CORE_CATEGORIES)[number];

/**
 * Fine-grained categories routed by *this app's* hook router, not by peon.sh.
 *
 * peon.sh ignores manifest categories it does not recognise, so these live in the
 * same `openpeon.json` alongside the core seven and packs stay CESP-loadable. The
 * router (`hooks/peonping-router.sh`, installed into ~/.peonping/hooks) registers
 * itself on the specific Claude Code hooks below and plays through peon's own
 * player, honouring peon's volume / enabled / pause state.
 */
export const FINE_CATEGORIES = [
	'prompt.submit',
	'subagent.start',
	'subagent.complete',
	'tool.bash',
	'tool.edit',
	'tool.web',
	'tool.plan',
	'todo.complete',
	'context.compacted',
	'session.end'
] as const;

export type FineCategory = (typeof FINE_CATEGORIES)[number];

/** Every category the editor can hold sounds for. */
export const ALL_CATEGORIES = [...CORE_CATEGORIES, ...FINE_CATEGORIES] as const;

export type Category = CoreCategory | FineCategory;

export function isFineCategory(c: string): c is FineCategory {
	return (FINE_CATEGORIES as readonly string[]).includes(c);
}

/** Human-friendly labels + descriptions for each hook. */
export const CATEGORY_META: Record<Category, { label: string; hint: string }> = {
	'session.start': { label: 'Session start', hint: 'Greeting when a session begins' },
	'task.acknowledge': { label: 'Task acknowledge', hint: 'Short "on it" before work starts' },
	'task.complete': { label: 'Task complete', hint: 'Success / done' },
	'task.error': { label: 'Task error', hint: 'Failure / error' },
	'input.required': { label: 'Input required', hint: 'Needs your input / a question' },
	'resource.limit': { label: 'Resource limit', hint: 'Rate / token / quota limit' },
	'user.spam': { label: 'User spam', hint: 'You are pinging too fast (annoyed lines)' },

	'prompt.submit': { label: 'Prompt sent', hint: 'You submitted a prompt' },
	'subagent.start': { label: 'Subagent started', hint: 'A Task subagent was spawned' },
	'subagent.complete': { label: 'Subagent finished', hint: 'One subagent done — not the whole turn' },
	'tool.bash': { label: 'Shell command done', hint: 'A Bash tool call finished' },
	'tool.edit': { label: 'File edited', hint: 'Edit / Write / NotebookEdit finished' },
	'tool.web': { label: 'Web lookup done', hint: 'WebFetch / WebSearch finished' },
	'tool.plan': { label: 'Plan ready', hint: 'Agent exited plan mode with a plan' },
	'todo.complete': { label: 'Todo completed', hint: 'A checklist item was marked done' },
	'context.compacted': { label: 'Context compacted', hint: 'Compaction finished, session resumed' },
	'session.end': { label: 'Session ended', hint: 'The session closed' }
};

/** Which Claude Code hook each fine category is driven by (shown in the UI). */
export const FINE_CATEGORY_HOOK: Record<FineCategory, string> = {
	'prompt.submit': 'UserPromptSubmit',
	'subagent.start': 'SubagentStart',
	'subagent.complete': 'SubagentStop',
	'tool.bash': 'PostToolUse · Bash',
	'tool.edit': 'PostToolUse · Edit|Write|NotebookEdit',
	'tool.web': 'PostToolUse · WebFetch|WebSearch',
	'tool.plan': 'PostToolUse · ExitPlanMode',
	'todo.complete': 'TaskCompleted',
	'context.compacted': 'SessionStart · source=compact',
	'session.end': 'SessionEnd'
};

/**
 * Fine categories that peon-ping would otherwise also sound, and the peon-side
 * change the installer makes to hand the event over cleanly (no double-fire).
 */
export const FINE_CATEGORY_CONFLICT: Partial<Record<FineCategory, string>> = {
	'subagent.complete':
		'peon-ping also fires task.complete on SubagentStop. Installing sets peon’s suppress_subagent_complete so only this hook sounds.',
	'prompt.submit':
		'Overlaps peon-ping’s task.acknowledge category. Turn that one off in peon if you map a sound here.'
};

/** Default per-category minimum gap in seconds (throttle) for the router. */
export const FINE_DEFAULT_MIN_GAP: Record<FineCategory, number> = {
	'prompt.submit': 0,
	'subagent.start': 0,
	'subagent.complete': 0,
	'tool.bash': 5,
	'tool.edit': 5,
	'tool.web': 5,
	'tool.plan': 0,
	'todo.complete': 0,
	'context.compacted': 0,
	'session.end': 0
};

/** Router settings persisted at ~/.peonping/fine-hooks.json. */
export interface FineHooksConfig {
	version: 1;
	enabled: boolean;
	/** null = inherit peon-ping's volume. */
	volume: number | null;
	/** Drop tool.* events that fired inside a subagent (payload carries agent_id). */
	skipInsideSubagent: boolean;
	categories: Record<string, boolean>;
	minGapSeconds: Record<string, number>;
}

export interface FineHooksStatus {
	/** router script present on disk */
	installed: boolean;
	/** hook entries present in ~/.claude/settings.json */
	registered: boolean;
	routerPath: string;
	settingsPath: string;
	configPath: string;
	config: FineHooksConfig;
	/** peon's suppress_subagent_complete — true means peon stays silent on SubagentStop */
	suppressSubagentComplete: boolean;
	/** peon's own category toggles, for conflict display */
	peonCategories: Record<string, boolean>;
}

/** CESP limits. */
export const MAX_FILE_BYTES = 1_000_000; // 1 MB
export const MAX_PACK_BYTES = 50_000_000; // 50 MB
export const AUDIO_EXTS = ['.wav', '.mp3', '.ogg'] as const;

/** A single sound entry inside a manifest category. */
export interface CespSound {
	file: string; // relative path, e.g. "sounds/Hello.wav"
	label: string;
	sha256?: string;
	icon?: string;
}

/** The openpeon.json manifest (CESP v1.0). */
export interface CespManifest {
	cesp_version: '1.0';
	name: string;
	display_name: string;
	version: string;
	description?: string;
	author?: { name: string; github?: string };
	license?: string;
	language?: string;
	tags?: string[];
	homepage?: string;
	categories: Partial<Record<Category, { sounds: CespSound[]; icon?: string }>>;
}

/** An installed pack as surfaced to the client. */
export interface InstalledPack {
	name: string;
	manifest: CespManifest;
	/** true if this pack was authored by this UI (has the sidecar) → safe to Save in place. */
	authored: boolean;
	/** true if this is the currently active (default) pack. */
	active: boolean;
	/** total size of the sounds/ dir in bytes. */
	sizeBytes: number;
	soundCount: number;
}

/** One row in the flattened sound library (from an installed pack or the local snippet folder). */
export interface LibrarySound {
	id: string; // stable id: `pack:${pack}:${file}` or `lib:${relPath}`
	origin: 'pack' | 'lib';
	// pack-origin fields
	pack?: string;
	packDisplayName?: string;
	category?: Category;
	file?: string; // relative, e.g. "sounds/Hello.wav"
	// lib-origin fields
	relPath?: string;
	folder?: string;
	// common
	basename: string;
	label: string;
	sha256?: string;
	sizeBytes?: number;
	/** browser-playable URL served by the app. */
	url: string;
}

/** A sound placed into a draft hook — either a reference to an existing pack file, or an upload. */
export interface DraftSound {
	/** stable id for dnd + keys */
	uid: string;
	label: string;
	/** For an existing-pack reference. */
	source?: { pack: string; file: string; sha256?: string };
	/** For a local-library snippet reference. */
	libRef?: { relPath: string; sha256?: string };
	/** For a freshly uploaded (and possibly trimmed) clip. */
	upload?: { uploadId: string; basename: string; sha256: string; sizeBytes: number };
	/** playable URL for auditioning in the editor. */
	url: string;
	/** size in bytes, best-effort (for the size meter). */
	sizeBytes?: number;
}

/** The editor's working pack. */
export interface DraftPack {
	name: string;
	display_name: string;
	version: string;
	description: string;
	authorName: string;
	authorGithub: string;
	license: string;
	language: string;
	tags: string[];
	categories: Record<Category, DraftSound[]>;
	/** name of the pack this draft was loaded from (for Save-in-place eligibility). */
	loadedFrom?: string;
	/** whether loadedFrom was app-authored. */
	loadedAuthored?: boolean;
}

/** Registry index entry (subset we use). */
export interface RegistryPack {
	name: string;
	display_name: string;
	description?: string;
	author?: { name?: string; github?: string };
	trust_tier?: string;
	quality?: string;
	language?: string;
	tags?: string[];
	sound_count?: number;
	total_size_bytes?: number;
	source_repo?: string;
	source_ref?: string;
	source_path?: string;
	preview_sounds?: string[];
	installed?: boolean;
}

export function emptyCategories(): Record<Category, DraftSound[]> {
	const o = {} as Record<Category, DraftSound[]>;
	for (const c of ALL_CATEGORIES) o[c] = [];
	return o;
}
