import type { RequestHandler } from './$types';
import { resolveLibDir } from '$lib/server/paths';
import { listSnippets, listFolders, deletePath } from '$lib/server/library';
import { ok, fail } from '$lib/server/http';

export const GET: RequestHandler = async ({ request, url }) => {
	try {
		const libDir = resolveLibDir(request.headers.get('x-lib-dir'));
		const withDuration = url.searchParams.get('duration') === '1';
		const [snippets, folders] = await Promise.all([listSnippets(libDir, withDuration), listFolders(libDir)]);
		return ok({ snippets, folders });
	} catch (e) {
		return fail(e);
	}
};

export const DELETE: RequestHandler = async ({ request, url }) => {
	try {
		const libDir = resolveLibDir(request.headers.get('x-lib-dir'));
		const path = url.searchParams.get('path');
		if (!path) return fail(Object.assign(new Error('path required'), { status: 400 }));
		await deletePath(libDir, path);
		return ok();
	} catch (e) {
		return fail(e);
	}
};
