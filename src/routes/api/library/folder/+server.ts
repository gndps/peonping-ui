import type { RequestHandler } from './$types';
import { resolveLibDir } from '$lib/server/paths';
import { createFolder } from '$lib/server/library';
import { ok, fail } from '$lib/server/http';

export const POST: RequestHandler = async ({ request }) => {
	try {
		const libDir = resolveLibDir(request.headers.get('x-lib-dir'));
		const { path } = (await request.json()) as { path: string };
		if (!path?.trim()) return fail(Object.assign(new Error('folder name required'), { status: 400 }));
		await createFolder(libDir, path);
		return ok();
	} catch (e) {
		return fail(e);
	}
};
