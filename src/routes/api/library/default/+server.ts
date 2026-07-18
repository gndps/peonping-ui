import type { RequestHandler } from './$types';
import { resolveLibDir } from '$lib/server/paths';
import { ok, fail } from '$lib/server/http';

// Return (and create) the default library folder. Used on first run so the app works
// without asking the user to pick a folder.
export const GET: RequestHandler = async () => {
	try {
		return ok({ path: resolveLibDir(null) });
	} catch (e) {
		return fail(e);
	}
};
