// Shared CESP v1.0 + app types (used by both server and client).

/** The seven peon-ping event categories, in canonical display order. */
export const CATEGORIES = [
	'session.start',
	'task.acknowledge',
	'task.complete',
	'task.error',
	'input.required',
	'resource.limit',
	'user.spam'
] as const;

export type Category = (typeof CATEGORIES)[number];

/** Human-friendly labels + descriptions for each hook. */
export const CATEGORY_META: Record<Category, { label: string; hint: string }> = {
	'session.start': { label: 'Session start', hint: 'Greeting when a session begins' },
	'task.acknowledge': { label: 'Task acknowledge', hint: 'Short "on it" before work starts' },
	'task.complete': { label: 'Task complete', hint: 'Success / done' },
	'task.error': { label: 'Task error', hint: 'Failure / error' },
	'input.required': { label: 'Input required', hint: 'Needs your input / a question' },
	'resource.limit': { label: 'Resource limit', hint: 'Rate / token / quota limit' },
	'user.spam': { label: 'User spam', hint: 'You are pinging too fast (annoyed lines)' }
};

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
	for (const c of CATEGORIES) o[c] = [];
	return o;
}
