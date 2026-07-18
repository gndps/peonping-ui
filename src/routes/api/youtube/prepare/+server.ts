import type { RequestHandler } from './$types';
import { randomUUID } from 'node:crypto';
import { prepareAudio, videoIdFromUrl } from '$lib/server/youtube';
import { ok, fail } from '$lib/server/http';

// Download a video's audio to a temp file so the client can render a waveform and
// clip precisely. Returns a prepId + a URL that serves the temp audio.
export const POST: RequestHandler = async ({ request }) => {
	try {
		const { url } = (await request.json()) as { url: string };
		if (!url?.trim()) return fail(Object.assign(new Error('url required'), { status: 400 }));
		const id = videoIdFromUrl(url);
		if (!id) return fail(Object.assign(new Error('Could not parse a YouTube video ID from that URL.'), { status: 400 }));
		const prepId = randomUUID();
		const { durationSeconds } = await prepareAudio(url, prepId);
		return ok({ prepId, videoId: id, durationSeconds, url: `/api/youtube/temp?id=${prepId}` });
	} catch (e) {
		return fail(e);
	}
};
