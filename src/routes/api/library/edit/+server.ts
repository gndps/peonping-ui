import type { RequestHandler } from './$types';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join, extname, basename } from 'node:path';
import { tmpdir } from 'node:os';
import { resolveLibDir } from '$lib/server/paths';
import { resolveSnippet, saveSnippet } from '$lib/server/library';
import { editAudio } from '$lib/server/media';
import { ok, fail } from '$lib/server/http';

interface Body {
	path: string;
	start?: number;
	end?: number;
	gainDb?: number;
	normalize?: boolean;
	format?: 'keep' | 'mp3' | 'ogg' | 'wav';
	bitrateKbps?: number;
	mono?: boolean;
	saveAs?: boolean; // true → new file (name/folder), false → overwrite source
	name?: string;
	folder?: string;
}

// Trim + volume/normalize (+ optional compress/format change) an existing snippet.
export const POST: RequestHandler = async ({ request }) => {
	try {
		const libDir = resolveLibDir(request.headers.get('x-lib-dir'));
		const body = (await request.json()) as Body;
		const src = resolveSnippet(libDir, body.path);
		const srcExt = extname(src).toLowerCase() || '.wav';
		const outExt = !body.format || body.format === 'keep' ? srcExt : `.${body.format}`;
		const work = await mkdtemp(join(tmpdir(), 'peonping-edit-'));
		try {
			const outFile = join(work, `out${outExt}`);
			await editAudio(src, outFile, {
				start: body.start,
				end: body.end,
				gainDb: body.gainDb,
				normalize: body.normalize,
				bitrateKbps: body.bitrateKbps,
				mono: body.mono
			});
			const bytes = await readFile(outFile);
			const stem = basename(body.path, extname(body.path));
			// ensure the saved name carries the correct output extension
			const withExt = (n: string) => (extname(n).toLowerCase() === outExt ? n : n.replace(/\.[^.]+$/, '') + outExt);
			if (body.saveAs) {
				const name = withExt(body.name || stem);
				const relPath = await saveSnippet(libDir, body.folder ?? '', name, bytes, false);
				return ok({ relPath, sizeBytes: bytes.length });
			}
			// overwrite in place (respect new extension if format changed)
			const folder = body.path.includes('/') ? body.path.slice(0, body.path.lastIndexOf('/')) : '';
			const name = `${stem}${outExt}`;
			const relPath = await saveSnippet(libDir, folder, name, bytes, true);
			// if the extension changed, remove the old file
			if (outExt !== srcExt) {
				const { deletePath } = await import('$lib/server/library');
				await deletePath(libDir, body.path).catch(() => {});
			}
			return ok({ relPath, sizeBytes: bytes.length });
		} finally {
			await rm(work, { recursive: true, force: true });
		}
	} catch (e) {
		return fail(e);
	}
};
