// Local snippet library: a plain user-chosen folder of audio files organized in subfolders.
import { readdir, readFile, writeFile, mkdir, rm, stat, rename } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, relative, dirname, extname, basename } from 'node:path';
import { createHash } from 'node:crypto';
import { safeJoin } from './paths';
import { probeDuration } from './media';
import { AUDIO_EXTS } from '$lib/types';

export interface LibSnippet {
	relPath: string; // relative to lib root, forward slashes
	name: string; // basename
	folder: string; // relative dir ('' = root)
	ext: string;
	sizeBytes: number;
	sha256: string;
	durationSeconds?: number;
	url: string; // app-served playback url
}

function toUrl(relPath: string, libDir: string): string {
	// dir is included so <audio>/wavesurfer (which can't send headers) can fetch directly.
	return `/api/library/file?path=${encodeURIComponent(relPath)}&dir=${encodeURIComponent(libDir)}`;
}

async function walk(root: string, dir: string, out: string[]): Promise<void> {
	let entries;
	try {
		entries = await readdir(dir, { withFileTypes: true });
	} catch {
		return;
	}
	for (const e of entries) {
		if (e.name.startsWith('.')) continue; // skip dotfiles/.git
		const abs = join(dir, e.name);
		if (e.isDirectory()) {
			if (e.name === 'node_modules') continue;
			await walk(root, abs, out);
		} else if (AUDIO_EXTS.includes(extname(e.name).toLowerCase() as (typeof AUDIO_EXTS)[number])) {
			out.push(abs);
		}
	}
}

export async function listSnippets(libDir: string, withDuration = false): Promise<LibSnippet[]> {
	const files: string[] = [];
	await walk(libDir, libDir, files);
	files.sort();
	const out: LibSnippet[] = [];
	for (const abs of files) {
		try {
			const buf = await readFile(abs);
			const rel = relative(libDir, abs).split(/[\\/]/).join('/');
			const folder = dirname(rel) === '.' ? '' : dirname(rel);
			out.push({
				relPath: rel,
				name: basename(rel),
				folder,
				ext: extname(rel).toLowerCase(),
				sizeBytes: buf.length,
				sha256: createHash('sha256').update(buf).digest('hex'),
				durationSeconds: withDuration ? await probeDuration(abs) : undefined,
				url: toUrl(rel, libDir)
			});
		} catch {
			/* skip unreadable */
		}
	}
	return out;
}

export async function listFolders(libDir: string): Promise<string[]> {
	const snippets = await listSnippets(libDir);
	const set = new Set<string>();
	for (const s of snippets) if (s.folder) set.add(s.folder);
	return [...set].sort();
}

export function resolveSnippet(libDir: string, relPath: string): string {
	return safeJoin(libDir, relPath);
}

/** Save bytes to a folder/name; returns the created relPath. Handles collisions when noOverwrite. */
export async function saveSnippet(
	libDir: string,
	folder: string,
	name: string,
	bytes: Buffer,
	overwrite = false
): Promise<string> {
	const cleanFolder = folder.replace(/^\/+|\/+$/g, '');
	const dir = cleanFolder ? safeJoin(libDir, cleanFolder) : libDir;
	await mkdir(dir, { recursive: true });
	let fileName = sanitize(name);
	if (!extname(fileName)) fileName += '.wav';
	let target = join(dir, fileName);
	if (!overwrite) {
		const stem = basename(fileName, extname(fileName));
		const ext = extname(fileName);
		let i = 1;
		while (existsSync(target)) {
			fileName = `${stem}-${i}${ext}`;
			target = join(dir, fileName);
			i++;
		}
	}
	await writeFile(target, bytes);
	return relative(libDir, target).split(/[\\/]/).join('/');
}

export async function deletePath(libDir: string, relPath: string): Promise<void> {
	const abs = safeJoin(libDir, relPath);
	await rm(abs, { recursive: true, force: true });
}

export async function createFolder(libDir: string, relPath: string): Promise<void> {
	const abs = safeJoin(libDir, relPath.replace(/^\/+|\/+$/g, ''));
	await mkdir(abs, { recursive: true });
}

export async function renameSnippet(libDir: string, from: string, to: string): Promise<string> {
	const src = safeJoin(libDir, from);
	const dst = safeJoin(libDir, to);
	await mkdir(dirname(dst), { recursive: true });
	await rename(src, dst);
	return relative(libDir, dst).split(/[\\/]/).join('/');
}

function sanitize(name: string): string {
	const ext = extname(name);
	const stem = basename(name, ext).replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
	return `${stem || 'clip'}${ext}`;
}

export { sanitize as sanitizeName };
