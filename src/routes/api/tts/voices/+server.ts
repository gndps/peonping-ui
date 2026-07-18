import type { RequestHandler } from './$types';
import { listVoices } from '$lib/server/elevenlabs';
import { ok, fail } from '$lib/server/http';

export const GET: RequestHandler = async ({ request }) => {
	try {
		const key = request.headers.get('x-elevenlabs-key');
		if (!key) return fail(Object.assign(new Error('ElevenLabs API key required.'), { status: 401 }));
		return ok({ voices: await listVoices(key) });
	} catch (e) {
		return fail(e);
	}
};
