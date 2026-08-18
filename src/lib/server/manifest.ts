// CESP manifest validation + pack assembly.
import { createHash } from 'node:crypto';
import { mkdir, writeFile, readFile, rm, mkdtemp } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, basename, extname } from 'node:path';
import { tmpdir } from 'node:os';
import {
	ALL_CATEGORIES,
	MAX_FILE_BYTES,
	MAX_PACK_BYTES,
	AUDIO_EXTS,
	type Category,
	type CespManifest,
	type CespSound
} from '$lib/types';
import { packDir, safeJoin } from './paths';
import { peon } from './peon';

export const SIDECAR = '.peonping-ui.json';
export const UPLOADS_DIR = join(tmpdir(), 'peonping-ui-uploads');

export function sha256(buf: Buffer): string {
	return createHash('sha256').update(buf).digest('hex');
}

const NAME_RE = /^[a-z0-9][a-z0-9_-]*$/;
const SEMVER_RE = /^\d+\.\d+\.\d+([-+].+)?$/;

function sanitizeBasename(name: string): string {
	const ext = extname(name).toLowerCase();
	const stem = basename(name, ext).replace(/[^a-zA-Z0-9._-]/g, '_');
	return `${stem || 'sound'}${ext}`;
}

/** A resolved source for one draft sound. */
export interface SoundInput {
	label: string;
	/** existing installed pack file */
	source?: { pack: string; file: string };
	/** local-library snippet (relative to libDir) */
	lib?: { relPath: string };
	/** uploaded temp file */
	upload?: { uploadId: string; basename: string };
}

export interface BuildInput {
	name: string;
	display_name: string;
	version: string;
	description?: string;
	authorName?: string;
	authorGithub?: string;
	license?: string;
	language?: string;
	tags?: string[];
	categories: Partial<Record<Category, SoundInput[]>>;
	/** absolute library dir, required if any sound uses a lib source */
	libDir?: string;
}

export interface ValidationIssue {
	level: 'error' | 'warning';
	message: string;
}

/** Read the raw bytes for a sound input from disk. */
async function readSoundBytes(input: SoundInput, libDir?: string): Promise<{ bytes: Buffer; origName: string }> {
	if (input.source) {
		const p = join(packDir(input.source.pack), input.source.file);
		return { bytes: await readFile(p), origName: basename(input.source.file) };
	}
	if (input.lib) {
		if (!libDir) throw Object.assign(new Error('No library folder selected for a library sound.'), { status: 400 });
		const p = safeJoin(libDir, input.lib.relPath);
		return { bytes: await readFile(p), origName: basename(input.lib.relPath) };
	}
	if (input.upload) {
		const p = join(UPLOADS_DIR, input.upload.uploadId);
		return { bytes: await readFile(p), origName: input.upload.basename };
	}
	throw new Error('sound input has no source, lib, or upload');
}

/** Validate metadata only (fast, no disk). Sound-size validation happens during build. */
export function validateMeta(input: BuildInput): ValidationIssue[] {
	const issues: ValidationIssue[] = [];
	if (!NAME_RE.test(input.name)) {
		issues.push({
			level: 'error',
			message: `Pack name "${input.name}" must match ^[a-z0-9][a-z0-9_-]*$ (lowercase letters, digits, - and _).`
		});
	}
	if (!input.display_name?.trim()) {
		issues.push({ level: 'error', message: 'Display name is required.' });
	}
	if (!SEMVER_RE.test(input.version)) {
		issues.push({ level: 'error', message: `Version "${input.version}" must be semver (e.g. 1.0.0).` });
	}
	const total = ALL_CATEGORIES.reduce((n, c) => n + (input.categories[c]?.length ?? 0), 0);
	if (total === 0) {
		issues.push({ level: 'error', message: 'Add at least one sound to at least one hook.' });
	}
	return issues;
}

/**
 * Assemble a spec-valid pack directory in a temp staging dir and register it via
 * `peon packs install-local --force`. Dedupes identical sounds by sha256.
 * Returns the installed pack name (= manifest.name).
 */
export async function buildAndInstall(input: BuildInput): Promise<{ name: string; issues: ValidationIssue[] }> {
	const issues = validateMeta(input);
	if (issues.some((i) => i.level === 'error')) {
		throw Object.assign(new Error('Validation failed'), { issues, status: 400 });
	}

	const staging = await mkdtemp(join(tmpdir(), 'peonping-ui-build-'));
	try {
		const soundsDir = join(staging, 'sounds');
		await mkdir(soundsDir, { recursive: true });

		// dedupe: sha256 -> { relPath, sha }
		const byHash = new Map<string, { rel: string; sha: string }>();
		const usedNames = new Set<string>();
		const checksums: string[] = [];
		let totalBytes = 0;

		const categories: CespManifest['categories'] = {};

		for (const cat of ALL_CATEGORIES) {
			const list = input.categories[cat];
			if (!list || list.length === 0) continue;
			const sounds: CespSound[] = [];
			for (const s of list) {
				const { bytes, origName } = await readSoundBytes(s, input.libDir);
				const ext = extname(origName).toLowerCase();
				if (!AUDIO_EXTS.includes(ext as (typeof AUDIO_EXTS)[number])) {
					throw Object.assign(new Error(`Unsupported audio format "${ext}" in ${origName}.`), {
						status: 400
					});
				}
				if (bytes.length > MAX_FILE_BYTES) {
					throw Object.assign(
						new Error(
							`"${origName}" is ${(bytes.length / 1e6).toFixed(2)} MB — exceeds the 1 MB per-file limit. Trim it first.`
						),
						{ status: 400 }
					);
				}
				const sha = sha256(bytes);
				let entry = byHash.get(sha);
				if (!entry) {
					// pick a unique on-disk name
					let outName = sanitizeBasename(origName);
					while (usedNames.has(outName)) {
						const e = extname(outName);
						outName = `${basename(outName, e)}_${sha.slice(0, 6)}${e}`;
					}
					usedNames.add(outName);
					await writeFile(join(soundsDir, outName), bytes);
					checksums.push(`${outName} ${sha}`);
					totalBytes += bytes.length;
					entry = { rel: `sounds/${outName}`, sha };
					byHash.set(sha, entry);
				}
				sounds.push({ file: entry.rel, label: s.label || basename(entry.rel), sha256: entry.sha });
			}
			categories[cat] = { sounds };
		}

		if (totalBytes > MAX_PACK_BYTES) {
			throw Object.assign(
				new Error(`Pack is ${(totalBytes / 1e6).toFixed(1)} MB — exceeds the 50 MB pack limit.`),
				{ status: 400 }
			);
		}

		const manifest: CespManifest = {
			cesp_version: '1.0',
			name: input.name,
			display_name: input.display_name,
			version: input.version,
			...(input.description ? { description: input.description } : {}),
			author: { name: input.authorName?.trim() || 'local', github: input.authorGithub?.trim() || 'local' },
			...(input.license ? { license: input.license } : {}),
			...(input.language ? { language: input.language } : {}),
			...(input.tags && input.tags.length ? { tags: input.tags } : {}),
			categories
		};

		await writeFile(join(staging, 'openpeon.json'), JSON.stringify(manifest, null, 2) + '\n');
		await writeFile(join(staging, '.checksums'), checksums.join('\n') + '\n');
		await writeFile(
			join(staging, SIDECAR),
			JSON.stringify({ authoredBy: 'peonping-ui', schema: 1 }, null, 2) + '\n'
		);

		await peon.installLocal(staging);
		return { name: input.name, issues: issues.filter((i) => i.level === 'warning') };
	} finally {
		await rm(staging, { recursive: true, force: true });
	}
}

/** Is an installed pack app-authored (safe to overwrite in place)? */
export function isAuthored(name: string): boolean {
	return existsSync(join(packDir(name), SIDECAR));
}
