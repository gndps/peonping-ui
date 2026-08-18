// Shared editor state (Svelte 5 runes). Holds the working draft pack.
import {
	ALL_CATEGORIES,
	emptyCategories,
	type Category,
	type DraftPack,
	type DraftSound,
	type InstalledPack,
	type LibrarySound
} from '$lib/types';

function uid(): string {
	return typeof crypto !== 'undefined' && crypto.randomUUID
		? crypto.randomUUID()
		: Math.random().toString(36).slice(2);
}

function blankDraft(): DraftPack {
	return {
		name: '',
		display_name: '',
		version: '1.0.0',
		description: '',
		authorName: '',
		authorGithub: '',
		license: 'CC-BY-NC-4.0',
		language: 'en',
		tags: [],
		categories: emptyCategories()
	};
}

class Editor {
	draft = $state<DraftPack>(blankDraft());
	dirty = $state(false);

	newFromScratch() {
		this.draft = blankDraft();
		this.dirty = false;
	}

	/** Load an installed pack into the editor as a draft (sounds become references). */
	loadPack(p: InstalledPack) {
		const categories = emptyCategories();
		for (const cat of ALL_CATEGORIES) {
			const sounds = p.manifest.categories?.[cat]?.sounds ?? [];
			categories[cat] = sounds.map((s) => {
				const base = s.file.split('/').pop() ?? s.file;
				return {
					uid: uid(),
					label: s.label,
					source: { pack: p.name, file: s.file, sha256: s.sha256 },
					url: `/api/packs/${encodeURIComponent(p.name)}/sounds/${encodeURIComponent(base)}`
				} satisfies DraftSound;
			});
		}
		this.draft = {
			name: p.name,
			display_name: p.manifest.display_name || p.name,
			version: p.manifest.version || '1.0.0',
			description: p.manifest.description ?? '',
			authorName: p.manifest.author?.name ?? '',
			authorGithub: p.manifest.author?.github ?? '',
			license: p.manifest.license ?? 'CC-BY-NC-4.0',
			language: p.manifest.language ?? 'en',
			tags: p.manifest.tags ?? [],
			categories,
			loadedFrom: p.name,
			loadedAuthored: p.authored
		};
		this.dirty = false;
	}

	/** Convert a library sound (pack or lib origin) into a fresh draft entry (reference). */
	static fromLibrary(s: LibrarySound): DraftSound {
		const base: DraftSound = { uid: uid(), label: s.label, url: s.url, sizeBytes: s.sizeBytes };
		if (s.origin === 'lib' && s.relPath) {
			base.libRef = { relPath: s.relPath, sha256: s.sha256 };
		} else if (s.pack && s.file) {
			base.source = { pack: s.pack, file: s.file, sha256: s.sha256 };
		}
		return base;
	}

	addToCategory(cat: Category, sound: DraftSound) {
		this.draft.categories[cat] = [...this.draft.categories[cat], { ...sound, uid: uid() }];
		this.dirty = true;
	}

	/** Add a library sound (pack- or lib-origin) to a category. */
	addLibrarySound(cat: Category, s: LibrarySound) {
		this.addToCategory(cat, Editor.fromLibrary(s));
	}

	removeFromCategory(cat: Category, uidToRemove: string) {
		this.draft.categories[cat] = this.draft.categories[cat].filter((s) => s.uid !== uidToRemove);
		this.dirty = true;
	}

	setCategory(cat: Category, sounds: DraftSound[]) {
		this.draft.categories[cat] = sounds;
		this.dirty = true;
	}

	totalBytes(): number {
		// dedupe by sha256/url so shared sounds count once
		const seen = new Set<string>();
		let total = 0;
		for (const cat of ALL_CATEGORIES) {
			for (const s of this.draft.categories[cat]) {
				const key = s.source?.sha256 || s.libRef?.sha256 || s.upload?.sha256 || s.url;
				if (seen.has(key)) continue;
				seen.add(key);
				total += s.sizeBytes ?? s.upload?.sizeBytes ?? 0;
			}
		}
		return total;
	}

	soundCount(): number {
		return ALL_CATEGORIES.reduce((n, c) => n + this.draft.categories[c].length, 0);
	}

	/** Serialize to the API BuildInput shape. */
	toBuildInput() {
		const categories: Record<string, { label: string; source?: unknown; upload?: unknown }[]> = {};
		for (const cat of ALL_CATEGORIES) {
			const list = this.draft.categories[cat];
			if (!list.length) continue;
			categories[cat] = list.map((s) => ({
				label: s.label,
				...(s.source ? { source: { pack: s.source.pack, file: s.source.file } } : {}),
				...(s.libRef ? { lib: { relPath: s.libRef.relPath } } : {}),
				...(s.upload ? { upload: { uploadId: s.upload.uploadId, basename: s.upload.basename } } : {})
			}));
		}
		return {
			name: this.draft.name.trim(),
			display_name: this.draft.display_name.trim(),
			version: this.draft.version.trim(),
			description: this.draft.description.trim() || undefined,
			authorName: this.draft.authorName.trim() || undefined,
			authorGithub: this.draft.authorGithub.trim() || undefined,
			license: this.draft.license.trim() || undefined,
			language: this.draft.language.trim() || undefined,
			tags: this.draft.tags,
			categories
		};
	}
}

export const editor = new Editor();
export { uid };
