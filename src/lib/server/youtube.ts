// YouTube search + audio clipping via yt-dlp.
import { mkdtemp, mkdir, readdir, readFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { run } from './exec';
import { probeDuration, editAudio } from './media';

/** Temp dir holding prepared (fully-downloaded) audio for interactive clipping. */
const PREP_DIR = join(tmpdir(), 'peonping-yt-prep');

const ID_RE = /(?:v=|\/embed\/|youtu\.be\/|\/shorts\/|\/v\/)([A-Za-z0-9_-]{11})/;
export function videoIdFromUrl(url: string): string | null {
	const m = url.match(ID_RE);
	if (m) return m[1];
	// bare id
	if (/^[A-Za-z0-9_-]{11}$/.test(url.trim())) return url.trim();
	return null;
}

export interface YtResult {
	id: string;
	title: string;
	url: string;
	channel?: string;
	durationSeconds?: number;
	thumbnail?: string;
}

export async function searchYouTube(query: string, limit = 12): Promise<YtResult[]> {
	const n = Math.max(1, Math.min(25, limit));
	const r = await run(
		'yt-dlp',
		[`ytsearch${n}:${query}`, '--dump-json', '--flat-playlist', '--no-warnings', '--ignore-errors'],
		{ timeoutMs: 60_000 }
	);
	const out: YtResult[] = [];
	for (const line of r.stdout.split('\n')) {
		const t = line.trim();
		if (!t.startsWith('{')) continue;
		try {
			const j = JSON.parse(t);
			out.push({
				id: j.id,
				title: j.title ?? j.id,
				url: j.url || j.webpage_url || `https://www.youtube.com/watch?v=${j.id}`,
				channel: j.channel || j.uploader,
				durationSeconds: typeof j.duration === 'number' ? j.duration : undefined,
				thumbnail: Array.isArray(j.thumbnails) && j.thumbnails.length ? j.thumbnails.at(-1)?.url : j.thumbnail
			});
		} catch {
			/* skip */
		}
	}
	if (!out.length && !r.ok) {
		throw Object.assign(new Error(`yt-dlp search failed: ${r.stderr.slice(0, 500)}`), { status: 502 });
	}
	return out;
}

/**
 * Download [start,end] seconds of a video's audio as a wav and return its bytes.
 * end must be > start.
 */
export async function clipYouTube(url: string, start: number, end: number): Promise<Buffer> {
	if (!(end > start)) throw Object.assign(new Error('End must be after start.'), { status: 400 });
	const work = await mkdtemp(join(tmpdir(), 'peonping-yt-'));
	try {
		const r = await run(
			'yt-dlp',
			[
				url,
				'--no-playlist',
				'-x',
				'--audio-format',
				'wav',
				'--download-sections',
				`*${start}-${end}`,
				'--force-keyframes-at-cuts',
				'--no-warnings',
				'-o',
				join(work, 'clip.%(ext)s')
			],
			{ timeoutMs: 180_000 }
		);
		const files = (await readdir(work)).filter((f) => f.endsWith('.wav'));
		if (!files.length) {
			throw Object.assign(new Error(`Clip failed: ${r.stderr.slice(0, 600) || 'no output produced'}`), {
				status: 502
			});
		}
		return await readFile(join(work, files[0]));
	} finally {
		await rm(work, { recursive: true, force: true });
	}
}

function prepPath(prepId: string): string {
	// prepId is a random uuid; keep it filesystem-safe
	const safe = prepId.replace(/[^a-zA-Z0-9-]/g, '');
	return join(PREP_DIR, `${safe}.mp3`);
}

/**
 * Download a video's full audio to a temp mp3 (for interactive waveform + preview).
 * Returns duration. The audio is served via /api/youtube/temp?id=<prepId>.
 */
export async function prepareAudio(url: string, prepId: string): Promise<{ durationSeconds?: number }> {
	await mkdir(PREP_DIR, { recursive: true });
	const out = prepPath(prepId);
	const r = await run(
		'yt-dlp',
		[url, '--no-playlist', '-x', '--audio-format', 'mp3', '--audio-quality', '5', '--no-warnings', '-o', out.replace(/\.mp3$/, '.%(ext)s')],
		{ timeoutMs: 300_000 }
	);
	if (!existsSync(out)) {
		throw Object.assign(new Error(`Download failed: ${r.stderr.slice(0, 600) || 'no audio produced'}`), {
			status: 502
		});
	}
	return { durationSeconds: await probeDuration(out) };
}

export function preparedPath(prepId: string): string | null {
	const p = prepPath(prepId);
	return existsSync(p) ? p : null;
}

/** Trim [start,end] from a prepared temp audio into a wav Buffer. */
export async function clipPrepared(prepId: string, start: number, end: number): Promise<Buffer> {
	if (!(end > start)) throw Object.assign(new Error('End must be after start.'), { status: 400 });
	const src = preparedPath(prepId);
	if (!src) throw Object.assign(new Error('Prepared audio expired — reload the clip.'), { status: 410 });
	const work = await mkdtemp(join(tmpdir(), 'peonping-ytclip-'));
	try {
		const out = join(work, 'clip.wav');
		await editAudio(src, out, { start, end });
		return await readFile(out);
	} finally {
		await rm(work, { recursive: true, force: true });
	}
}
