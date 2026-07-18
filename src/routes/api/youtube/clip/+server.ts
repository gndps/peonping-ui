import type { RequestHandler } from './$types';
import { resolveLibDir } from '$lib/server/paths';
import { clipYouTube } from '$lib/server/youtube';
import { saveSnippet } from '$lib/server/library';
import { ok, fail } from '$lib/server/http';

interface Body {
	url: string;
	start: number;
	end: number;
	folder?: string;
	name?: string;
}

export const POST: RequestHandler = async ({ request }) => {
	try {
		const libDir = resolveLibDir(request.headers.get('x-lib-dir'));
		const body = (await request.json()) as Body;
		if (!body.url) return fail(Object.assign(new Error('url required'), { status: 400 }));
		const bytes = await clipYouTube(body.url, Number(body.start), Number(body.end));
		const name = (body.name || 'clip') + '.wav';
		const relPath = await saveSnippet(libDir, body.folder ?? 'youtube', name, bytes, false);
		return ok({ relPath, sizeBytes: bytes.length });
	} catch (e) {
		return fail(e);
	}
};
