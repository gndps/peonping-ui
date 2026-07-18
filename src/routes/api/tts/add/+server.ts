import type { RequestHandler } from './$types';
import { addSharedVoice } from '$lib/server/elevenlabs';
import { ok, fail } from '$lib/server/http';

export const POST: RequestHandler = async ({ request }) => {
	try {
		const key = request.headers.get('x-elevenlabs-key');
		if (!key) return fail(Object.assign(new Error('ElevenLabs API key required.'), { status: 401 }));
		const { publicOwnerId, voiceId, name } = (await request.json()) as {
			publicOwnerId: string;
			voiceId: string;
			name: string;
		};
		if (!publicOwnerId || !voiceId) return fail(Object.assign(new Error('voice info required'), { status: 400 }));
		const newId = await addSharedVoice(key, publicOwnerId, voiceId, name || 'Added voice');
		return ok({ voice_id: newId });
	} catch (e) {
		return fail(e);
	}
};
