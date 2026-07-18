import type { RequestHandler } from './$types';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { resolveLibDir } from '$lib/server/paths';
import { resolveSnippet } from '$lib/server/library';
import { audioMime, fail } from '$lib/server/http';

export const GET: RequestHandler = async ({ request, url }) => {
	try {
		const libDir = resolveLibDir(request.headers.get('x-lib-dir') ?? url.searchParams.get('dir'));
		const path = url.searchParams.get('path');
		if (!path) return fail(Object.assign(new Error('path required'), { status: 400 }));
		const abs = resolveSnippet(libDir, path);
		const bytes = await readFile(abs);
		return new Response(new Uint8Array(bytes), {
			headers: { 'content-type': audioMime(extname(abs)), 'cache-control': 'no-cache' }
		});
	} catch (e) {
		return fail(e, 404);
	}
};
