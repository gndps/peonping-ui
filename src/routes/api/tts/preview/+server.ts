import type { RequestHandler } from './$types';
import { proxyPreview } from '$lib/server/elevenlabs';
import { fail } from '$lib/server/http';

// Proxy an ElevenLabs voice preview_url to avoid CORS.
export const GET: RequestHandler = async ({ url }) => {
	try {
		const target = url.searchParams.get('url');
		let host = '';
		try {
			host = target ? new URL(target).hostname : '';
		} catch {
			host = '';
		}
		const allowed = /(^|\.)elevenlabs\.io$/.test(host) || /(^|\.)googleapis\.com$/.test(host);
		if (!target || !target.startsWith('https://') || !allowed) {
			return fail(Object.assign(new Error('invalid preview url'), { status: 400 }));
		}
		const { bytes, contentType } = await proxyPreview(target);
		return new Response(new Uint8Array(bytes), {
			headers: { 'content-type': contentType, 'cache-control': 'no-cache' }
		});
	} catch (e) {
		return fail(e, 502);
	}
};
