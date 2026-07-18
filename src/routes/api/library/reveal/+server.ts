import type { RequestHandler } from './$types';
import { resolveLibDir, safeJoin } from '$lib/server/paths';
import { run } from '$lib/server/exec';
import { ok, fail } from '$lib/server/http';

// Reveal the library (or a specific file) in the macOS Finder.
export const POST: RequestHandler = async ({ request }) => {
	try {
		const libDir = resolveLibDir(request.headers.get('x-lib-dir'));
		const { path } = (await request.json().catch(() => ({}))) as { path?: string };
		if (path) {
			const abs = safeJoin(libDir, path);
			await run('open', ['-R', abs], { timeoutMs: 10_000 });
		} else {
			await run('open', [libDir], { timeoutMs: 10_000 });
		}
		return ok();
	} catch (e) {
		return fail(e);
	}
};
