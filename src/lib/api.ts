// Thin client-side fetch helpers.
import type { FineHooksStatus, InstalledPack, LibrarySound, RegistryPack } from './types';
import { settings } from './stores/settings.svelte';

export interface LibSnippet {
	relPath: string;
	name: string;
	folder: string;
	ext: string;
	sizeBytes: number;
	sha256: string;
	durationSeconds?: number;
	url: string;
}

export interface YtResult {
	id: string;
	title: string;
	url: string;
	channel?: string;
	durationSeconds?: number;
	thumbnail?: string;
}

export interface Voice {
	voice_id: string;
	name: string;
	category?: string;
	description?: string;
	labels?: Record<string, string>;
	language?: string;
	preview_url?: string;
	owned: boolean;
	public_owner_id?: string;
}

async function jsonOrThrow(res: Response) {
	const data = await res.json().catch(() => ({}));
	if (!res.ok || data?.ok === false) {
		const msg = data?.error || `${res.status} ${res.statusText}`;
		throw Object.assign(new Error(msg), { issues: data?.issues, status: res.status });
	}
	return data;
}

export const api = {
	async packs(): Promise<InstalledPack[]> {
		return (await jsonOrThrow(await fetch('/api/packs'))).packs;
	},
	async sounds(): Promise<LibrarySound[]> {
		return (await jsonOrThrow(await fetch('/api/sounds'))).sounds;
	},
	async fineHooks(): Promise<FineHooksStatus> {
		return (await jsonOrThrow(await fetch('/api/fine-hooks'))).status;
	},
	async setFineHooks(body: unknown): Promise<FineHooksStatus> {
		return (
			await jsonOrThrow(
				await fetch('/api/fine-hooks', {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify(body)
				})
			)
		).status;
	},
	async savePack(body: unknown): Promise<{ name: string; warnings?: unknown[] }> {
		return jsonOrThrow(
			await fetch('/api/packs', {
				method: 'POST',
				headers: { 'content-type': 'application/json', ...settings.libHeaders() },
				body: JSON.stringify(body)
			})
		);
	},
	async savePackInPlace(name: string, body: unknown): Promise<{ name: string }> {
		return jsonOrThrow(
			await fetch(`/api/packs/${encodeURIComponent(name)}`, {
				method: 'PUT',
				headers: { 'content-type': 'application/json', ...settings.libHeaders() },
				body: JSON.stringify(body)
			})
		);
	},
	async deletePack(name: string): Promise<void> {
		await jsonOrThrow(await fetch(`/api/packs/${encodeURIComponent(name)}`, { method: 'DELETE' }));
	},
	async activatePack(name: string): Promise<void> {
		await jsonOrThrow(
			await fetch(`/api/packs/${encodeURIComponent(name)}/activate`, { method: 'POST' })
		);
	},
	async registry(refresh = false): Promise<RegistryPack[]> {
		return (await jsonOrThrow(await fetch(`/api/registry${refresh ? '?refresh=1' : ''}`))).packs;
	},
	async installRegistry(name: string): Promise<void> {
		await jsonOrThrow(
			await fetch('/api/registry/install', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ name })
			})
		);
	},
	async upload(file: File | Blob, filename: string) {
		const fd = new FormData();
		fd.append('file', file, filename);
		return jsonOrThrow(await fetch('/api/uploads', { method: 'POST', body: fd })) as Promise<{
			uploadId: string;
			basename: string;
			sha256: string;
			sizeBytes: number;
		}>;
	},
	async config() {
		return jsonOrThrow(await fetch('/api/config')) as Promise<{
			default_pack: string | null;
			volume: number;
			enabled: boolean;
		}>;
	},
	async setVolume(volume: number): Promise<void> {
		await jsonOrThrow(
			await fetch('/api/config/volume', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ volume })
			})
		);
	},

	// ---- local library ----
	async library(withDuration = false): Promise<{ snippets: LibSnippet[]; folders: string[] }> {
		return jsonOrThrow(
			await fetch(`/api/library${withDuration ? '?duration=1' : ''}`, { headers: settings.libHeaders() })
		);
	},
	async defaultLibraryFolder(): Promise<string | null> {
		const r = await jsonOrThrow(await fetch('/api/library/default'));
		return r.path ?? null;
	},
	async chooseLibraryFolder(): Promise<string | null> {
		const r = await jsonOrThrow(await fetch('/api/library/choose', { method: 'POST' }));
		return r.path ?? null;
	},
	async revealLibrary(path?: string): Promise<void> {
		await jsonOrThrow(
			await fetch('/api/library/reveal', {
				method: 'POST',
				headers: { 'content-type': 'application/json', ...settings.libHeaders() },
				body: JSON.stringify({ path })
			})
		);
	},
	async newFolder(path: string): Promise<void> {
		await jsonOrThrow(
			await fetch('/api/library/folder', {
				method: 'POST',
				headers: { 'content-type': 'application/json', ...settings.libHeaders() },
				body: JSON.stringify({ path })
			})
		);
	},
	async deleteSnippet(relPath: string): Promise<void> {
		await jsonOrThrow(
			await fetch(`/api/library?path=${encodeURIComponent(relPath)}`, {
				method: 'DELETE',
				headers: settings.libHeaders()
			})
		);
	},
	async saveToLibrary(blob: Blob, name: string, folder = '', overwrite = false): Promise<{ relPath: string }> {
		const fd = new FormData();
		fd.append('file', blob, name);
		fd.append('name', name);
		fd.append('folder', folder);
		fd.append('overwrite', String(overwrite));
		return jsonOrThrow(await fetch('/api/library/save', { method: 'POST', headers: settings.libHeaders(), body: fd }));
	},
	async editSnippet(body: unknown): Promise<{ relPath: string }> {
		return jsonOrThrow(
			await fetch('/api/library/edit', {
				method: 'POST',
				headers: { 'content-type': 'application/json', ...settings.libHeaders() },
				body: JSON.stringify(body)
			})
		);
	},
	async compressSnippet(body: unknown): Promise<{ relPath: string; sizeBytes: number }> {
		return jsonOrThrow(
			await fetch('/api/library/compress', {
				method: 'POST',
				headers: { 'content-type': 'application/json', ...settings.libHeaders() },
				body: JSON.stringify(body)
			})
		);
	},

	// ---- youtube ----
	async ytSearch(query: string, limit = 12): Promise<YtResult[]> {
		return (
			await jsonOrThrow(
				await fetch('/api/youtube/search', {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({ query, limit })
				})
			)
		).results;
	},
	async ytClip(body: {
		url: string;
		start: number;
		end: number;
		folder?: string;
		name?: string;
	}): Promise<{ relPath: string; sizeBytes: number }> {
		return jsonOrThrow(
			await fetch('/api/youtube/clip', {
				method: 'POST',
				headers: { 'content-type': 'application/json', ...settings.libHeaders() },
				body: JSON.stringify(body)
			})
		);
	},
	async ytPrepare(url: string): Promise<{ prepId: string; videoId: string; durationSeconds?: number; url: string }> {
		return jsonOrThrow(
			await fetch('/api/youtube/prepare', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ url })
			})
		);
	},
	async ytClipPrepared(body: {
		prepId: string;
		start: number;
		end: number;
		folder?: string;
		name?: string;
	}): Promise<{ relPath: string; sizeBytes: number }> {
		return jsonOrThrow(
			await fetch('/api/youtube/clip-prepared', {
				method: 'POST',
				headers: { 'content-type': 'application/json', ...settings.libHeaders() },
				body: JSON.stringify(body)
			})
		);
	},

	// ---- elevenlabs tts ----
	async ttsVoices(): Promise<Voice[]> {
		return (await jsonOrThrow(await fetch('/api/tts/voices', { headers: settings.ttsHeaders() }))).voices;
	},
	async ttsShared(params: Record<string, string>): Promise<{ voices: Voice[]; has_more: boolean }> {
		const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v));
		return jsonOrThrow(await fetch(`/api/tts/shared?${qs}`, { headers: settings.ttsHeaders() }));
	},
	async ttsAdd(publicOwnerId: string, voiceId: string, name: string): Promise<string> {
		return (
			await jsonOrThrow(
				await fetch('/api/tts/add', {
					method: 'POST',
					headers: { 'content-type': 'application/json', ...settings.ttsHeaders() },
					body: JSON.stringify({ publicOwnerId, voiceId, name })
				})
			)
		).voice_id;
	},
	async ttsGenerate(voiceId: string, text: string, modelId: string): Promise<Blob> {
		const res = await fetch('/api/tts/generate', {
			method: 'POST',
			headers: { 'content-type': 'application/json', ...settings.ttsHeaders() },
			body: JSON.stringify({ voiceId, text, modelId })
		});
		if (!res.ok) {
			const data = await res.json().catch(() => ({}));
			throw Object.assign(new Error(data?.error || `${res.status}`), { status: res.status });
		}
		return res.blob();
	}
};
