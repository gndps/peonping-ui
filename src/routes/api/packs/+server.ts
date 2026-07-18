import type { RequestHandler } from './$types';
import { listInstalledPacks } from '$lib/server/packs';
import { buildAndInstall, type BuildInput } from '$lib/server/manifest';
import { ok, fail } from '$lib/server/http';
import { packDir } from '$lib/server/paths';
import { existsSync } from 'node:fs';

export const GET: RequestHandler = async () => {
	try {
		return ok({ packs: await listInstalledPacks() });
	} catch (e) {
		return fail(e);
	}
};

// Save As / New: always creates (or overwrites, with allowOverwrite) a pack by manifest.name.
export const POST: RequestHandler = async ({ request }) => {
	try {
		const body = (await request.json()) as BuildInput & { allowOverwrite?: boolean };
		const libDir = request.headers.get('x-lib-dir');
		if (libDir) body.libDir = libDir;
		if (!body.allowOverwrite && existsSync(packDir(body.name))) {
			return fail(
				Object.assign(new Error(`A pack named "${body.name}" already exists. Choose a different name.`), {
					status: 409
				})
			);
		}
		const result = await buildAndInstall(body);
		return ok({ ok: true, name: result.name, warnings: result.issues });
	} catch (e) {
		return fail(e);
	}
};
