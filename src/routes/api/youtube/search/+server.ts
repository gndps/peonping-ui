import type { RequestHandler } from './$types';
import { searchYouTube } from '$lib/server/youtube';
import { ok, fail } from '$lib/server/http';

export const POST: RequestHandler = async ({ request }) => {
	try {
		const { query, limit } = (await request.json()) as { query: string; limit?: number };
		if (!query?.trim()) return fail(Object.assign(new Error('query required'), { status: 400 }));
		return ok({ results: await searchYouTube(query.trim(), limit ?? 12) });
	} catch (e) {
		return fail(e);
	}
};
