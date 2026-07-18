import type { RequestHandler } from './$types';
import { sharedVoices } from '$lib/server/elevenlabs';
import { ok, fail } from '$lib/server/http';

export const GET: RequestHandler = async ({ request, url }) => {
	try {
		const key = request.headers.get('x-elevenlabs-key');
		if (!key) return fail(Object.assign(new Error('ElevenLabs API key required.'), { status: 401 }));
		const p = url.searchParams;
		const res = await sharedVoices(key, {
			search: p.get('search') ?? undefined,
			language: p.get('language') ?? undefined,
			gender: p.get('gender') ?? undefined,
			category: p.get('category') ?? undefined,
			use_cases: p.get('use_cases') ?? undefined,
			page: p.get('page') ? Number(p.get('page')) : undefined,
			page_size: p.get('page_size') ? Number(p.get('page_size')) : undefined
		});
		return ok(res);
	} catch (e) {
		return fail(e);
	}
};
