// Enumerate installed packs from the filesystem and build the flattened sound library.
import { readdir, readFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { packsDir, packDir } from './paths';
import { activePackName } from './config';
import { isAuthored } from './manifest';
import type { CespManifest, InstalledPack, LibrarySound, Category } from '$lib/types';
import { ALL_CATEGORIES } from '$lib/types';

async function readManifest(name: string): Promise<CespManifest | null> {
	for (const fn of ['openpeon.json', 'manifest.json']) {
		const p = join(packDir(name), fn);
		if (existsSync(p)) {
			try {
				return JSON.parse(await readFile(p, 'utf8')) as CespManifest;
			} catch {
				return null;
			}
		}
	}
	return null;
}

async function dirSize(dir: string): Promise<number> {
	let total = 0;
	try {
		for (const f of await readdir(dir)) {
			try {
				const s = await stat(join(dir, f));
				if (s.isFile()) total += s.size;
			} catch {
				/* ignore */
			}
		}
	} catch {
		/* ignore */
	}
	return total;
}

async function listPackNames(): Promise<string[]> {
	try {
		const entries = await readdir(packsDir(), { withFileTypes: true });
		return entries
			.filter((e) => e.isDirectory())
			.map((e) => e.name)
			.filter(
				(n) =>
					existsSync(join(packDir(n), 'openpeon.json')) ||
					existsSync(join(packDir(n), 'manifest.json'))
			)
			.sort();
	} catch {
		return [];
	}
}

export async function listInstalledPacks(): Promise<InstalledPack[]> {
	const [names, active] = await Promise.all([listPackNames(), activePackName()]);
	const out: InstalledPack[] = [];
	for (const name of names) {
		const manifest = await readManifest(name);
		if (!manifest) continue;
		const soundCount = ALL_CATEGORIES.reduce(
			(n, c) => n + (manifest.categories?.[c]?.sounds?.length ?? 0),
			0
		);
		out.push({
			name,
			manifest,
			authored: isAuthored(name),
			active: name === active,
			sizeBytes: await dirSize(join(packDir(name), 'sounds')),
			soundCount
		});
	}
	return out;
}

export async function getPack(name: string): Promise<InstalledPack | null> {
	const packs = await listInstalledPacks();
	return packs.find((p) => p.name === name) ?? null;
}

/** Flatten every sound across every pack into a library list, deduped per (pack,file). */
export async function buildLibrary(): Promise<LibrarySound[]> {
	const packs = await listInstalledPacks();
	const seen = new Set<string>();
	const out: LibrarySound[] = [];
	for (const p of packs) {
		for (const cat of ALL_CATEGORIES) {
			const sounds = p.manifest.categories?.[cat as Category]?.sounds ?? [];
			for (const s of sounds) {
				const id = `${p.name}:${s.file}`;
				if (seen.has(id)) continue;
				seen.add(id);
				const base = s.file.split('/').pop() ?? s.file;
				let sizeBytes: number | undefined;
				try {
					sizeBytes = (await stat(join(packDir(p.name), s.file))).size;
				} catch {
					sizeBytes = undefined;
				}
				out.push({
					id: `pack:${id}`,
					origin: 'pack',
					pack: p.name,
					packDisplayName: p.manifest.display_name || p.name,
					category: cat,
					file: s.file,
					basename: base,
					label: s.label,
					sha256: s.sha256,
					sizeBytes,
					url: `/api/packs/${encodeURIComponent(p.name)}/sounds/${encodeURIComponent(base)}`
				});
			}
		}
	}
	return out;
}
