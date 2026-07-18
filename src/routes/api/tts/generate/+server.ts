import type { RequestHandler } from './$types';
import { generateTts } from '$lib/server/elevenlabs';
import { audioMime, fail } from '$lib/server/http';

// Generate TTS audio and return the mp3 bytes for in-browser preview. Saving to the
// library is a separate step via /api/library/save (keeps concerns clean).
export const POST: RequestHandler = async ({ request }) => {
	try {
		const key = request.headers.get('x-elevenlabs-key');
		if (!key) return fail(Object.assign(new Error('ElevenLabs API key required.'), { status: 401 }));
		const { voiceId, text, modelId } = (await request.json()) as {
			voiceId: string;
			text: string;
			modelId?: string;
		};
		if (!voiceId) return fail(Object.assign(new Error('voiceId required'), { status: 400 }));
		if (!text?.trim()) return fail(Object.assign(new Error('text required'), { status: 400 }));
		const bytes = await generateTts(key, voiceId, text.trim(), modelId || 'eleven_multilingual_v2');
		return new Response(new Uint8Array(bytes), {
			headers: { 'content-type': audioMime('.mp3'), 'cache-control': 'no-cache' }
		});
	} catch (e) {
		return fail(e);
	}
};
