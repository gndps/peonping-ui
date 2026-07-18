import type { RequestHandler } from './$types';
import { buildAndInstall, isAuthored, type BuildInput } from '$lib/server/manifest';
import { peon } from '$lib/server/peon';
import { ok, fail } from '$lib/server/http';

// Save in place: only allowed for app-authored packs, and name must match the target.
export const PUT: RequestHandler = async ({ params, request }) => {
	try {
		const name = params.name!;
		if (!isAuthored(name)) {
			return fail(
				Object.assign(
					new Error(
						`"${name}" was not created by PeonPing UI, so it can't be saved in place (it would be clobbered by peon updates). Use Save As instead.`
					),
					{ status: 409 }
				)
			);
		}
		const body = (await request.json()) as BuildInput;
		const libDir = request.headers.get('x-lib-dir');
		if (libDir) body.libDir = libDir;
		if (body.name !== name) {
			return fail(
				Object.assign(new Error('Renaming during Save is not allowed. Use Save As.'), { status: 400 })
			);
		}
		const result = await buildAndInstall(body); // install-local --force overwrites
		return ok({ ok: true, name: result.name, warnings: result.issues });
	} catch (e) {
		return fail(e);
	}
};

export const DELETE: RequestHandler = async ({ params }) => {
	try {
		await peon.remove(params.name!);
		return ok();
	} catch (e) {
		return fail(e);
	}
};
