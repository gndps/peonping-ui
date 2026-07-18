import type { RequestHandler } from './$types';
import { peon } from '$lib/server/peon';
import { ok, fail } from '$lib/server/http';

export const POST: RequestHandler = async ({ request }) => {
	try {
		const { volume } = (await request.json()) as { volume: number };
		const v = Math.max(0, Math.min(1, Number(volume)));
		if (Number.isNaN(v)) return fail(Object.assign(new Error('invalid volume'), { status: 400 }));
		await peon.setVolume(v);
		return ok({ volume: v });
	} catch (e) {
		return fail(e);
	}
};
