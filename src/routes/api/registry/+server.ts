import type { RequestHandler } from './$types';
import { getRegistry } from '$lib/server/registry';
import { listInstalledPacks } from '$lib/server/packs';
import { ok, fail } from '$lib/server/http';

export const GET: RequestHandler = async ({ url }) => {
	try {
		const force = url.searchParams.get('refresh') === '1';
		const [packs, installed] = await Promise.all([getRegistry(force), listInstalledPacks()]);
		const installedNames = new Set(installed.map((p) => p.name));
		return ok({ packs: packs.map((p) => ({ ...p, installed: installedNames.has(p.name) })) });
	} catch (e) {
		return fail(e);
	}
};
