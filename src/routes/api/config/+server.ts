import type { RequestHandler } from './$types';
import { readConfig } from '$lib/server/config';
import { ok, fail } from '$lib/server/http';

export const GET: RequestHandler = async () => {
	try {
		const cfg = await readConfig();
		return ok({
			default_pack: cfg.default_pack ?? cfg.active_pack ?? null,
			volume: typeof cfg.volume === 'number' ? cfg.volume : 0.5,
			enabled: cfg.enabled !== false,
			categories: cfg.categories ?? {},
			pack_rotation: cfg.pack_rotation ?? [],
			pack_rotation_mode: cfg.pack_rotation_mode ?? 'random'
		});
	} catch (e) {
		return fail(e);
	}
};
