import type { RequestHandler } from './$types';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join, basename, extname } from 'node:path';
import { tmpdir } from 'node:os';
import { resolveLibDir } from '$lib/server/paths';
import { resolveSnippet, saveSnippet } from '$lib/server/library';
import { compressAudio, type CompressFormat } from '$lib/server/media';
import { ok, fail } from '$lib/server/http';

interface Body {
	path: string;
	format?: CompressFormat; // mp3 | ogg
	bitrateKbps?: number;
	mono?: boolean;
	saveAs?: boolean;
	folder?: string;
	name?: string;
}

// Compress a snippet to mp3/ogg at a target bitrate. Replaces source (removing the
// original ext) or saves as a new file when saveAs.
export const POST: RequestHandler = async ({ request }) => {
	try {
		const libDir = resolveLibDir(request.headers.get('x-lib-dir'));
		const body = (await request.json()) as Body;
		const format: CompressFormat = body.format ?? 'mp3';
		const bitrate = body.bitrateKbps ?? 96;
		const src = resolveSnippet(libDir, body.path);
		const work = await mkdtemp(join(tmpdir(), 'peonping-cmp-'));
		try {
			const outFile = join(work, `out.${format}`);
			await compressAudio(src, outFile, format, bitrate, body.mono ?? false);
			const bytes = await readFile(outFile);
			const stem = basename(body.path, extname(body.path));
			const folder = body.folder ?? (body.path.includes('/') ? body.path.slice(0, body.path.lastIndexOf('/')) : '');
			const rawName = body.name || `${stem}.${format}`;
			const name = extname(rawName).toLowerCase() === `.${format}` ? rawName : rawName.replace(/\.[^.]+$/, '') + `.${format}`;
			// saveAs=false still writes a new-extension file; that's expected for compression
			const relPath = await saveSnippet(libDir, folder, name, bytes, !body.saveAs);
			return ok({ relPath, sizeBytes: bytes.length });
		} finally {
			await rm(work, { recursive: true, force: true });
		}
	} catch (e) {
		return fail(e);
	}
};
