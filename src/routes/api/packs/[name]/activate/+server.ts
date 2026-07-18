import type { RequestHandler } from './$types';
import { peon } from '$lib/server/peon';
import { ok, fail } from '$lib/server/http';

// Apply / set active pack — a separate explicit action from install.
export const POST: RequestHandler = async ({ params }) => {
	try {
		await peon.use(params.name!);
		return ok();
	} catch (e) {
		return fail(e);
	}
};
