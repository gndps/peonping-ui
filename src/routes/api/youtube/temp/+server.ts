import type { RequestHandler } from './$types';
import { readFile } from 'node:fs/promises';
import { preparedPath } from '$lib/server/youtube';
import { audioMime, fail } from '$lib/server/http';

// Serve prepared temp audio for waveform rendering + playback fallback.
export const GET: RequestHandler = async ({ url }) => {
	try {
		const id = url.searchParams.get('id');
		if (!id) return fail(Object.assign(new Error('id required'), { status: 400 }));
		const p = preparedPath(id);
		if (!p) return fail(Object.assign(new Error('expired'), { status: 410 }));
		const bytes = await readFile(p);
		return new Response(new Uint8Array(bytes), {
			headers: { 'content-type': audioMime('.mp3'), 'cache-control': 'no-cache' }
		});
	} catch (e) {
		return fail(e, 404);
	}
};
