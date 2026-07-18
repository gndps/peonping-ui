import type { RequestHandler } from './$types';
import { buildLibrary } from '$lib/server/packs';
import { ok, fail } from '$lib/server/http';

export const GET: RequestHandler = async () => {
	try {
		return ok({ sounds: await buildLibrary() });
	} catch (e) {
		return fail(e);
	}
};
