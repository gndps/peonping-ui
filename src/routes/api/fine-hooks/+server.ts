import type { RequestHandler } from './$types';
import { apply, status, uninstall } from '$lib/server/finehooks';
import { ok, fail } from '$lib/server/http';
import type { FineHooksConfig } from '$lib/types';

export const GET: RequestHandler = async () => {
	try {
		return ok({ status: await status() });
	} catch (e) {
		return fail(e);
	}
};

export const POST: RequestHandler = async ({ request }) => {
	try {
		const body = (await request.json()) as
			| { action: 'uninstall' }
			| ({ action?: 'apply' } & Partial<FineHooksConfig>);
		if (body.action === 'uninstall') return ok({ status: await uninstall() });
		const { action: _action, ...cfg } = body as { action?: string } & Partial<FineHooksConfig>;
		return ok({ status: await apply(cfg) });
	} catch (e) {
		return fail(e);
	}
};
