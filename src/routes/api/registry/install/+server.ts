import type { RequestHandler } from './$types';
import { peon } from '$lib/server/peon';
import { ok, fail } from '$lib/server/http';

// Download + install a registry pack (does NOT activate it).
export const POST: RequestHandler = async ({ request }) => {
	try {
		const { name } = (await request.json()) as { name: string };
		if (!name) return fail(Object.assign(new Error('name required'), { status: 400 }));
		await peon.install([name]);
		return ok();
	} catch (e) {
		return fail(e);
	}
};
