import type { RequestHandler } from './$types';
import { basename, extname } from 'node:path';
import { findRegistryPack, registrySoundUrl } from '$lib/server/registry';
import { audioMime, fail } from '$lib/server/http';

// Proxy a registry pack's sound from raw GitHub (avoids browser CORS) for preview-before-install.
export const GET: RequestHandler = async ({ params }) => {
	try {
		const pack = await findRegistryPack(params.name!);
		if (!pack) return fail(Object.assign(new Error('pack not found'), { status: 404 }));
		const file = params.file!;
		const url = registrySoundUrl(pack, `sounds/${file}`);
		if (!url) return fail(Object.assign(new Error('no source for pack'), { status: 404 }));
		const res = await fetch(url);
		if (!res.ok) return fail(Object.assign(new Error(`upstream ${res.status}`), { status: 502 }));
		const buf = Buffer.from(await res.arrayBuffer());
		return new Response(new Uint8Array(buf), {
			headers: { 'content-type': audioMime(extname(basename(file))), 'cache-control': 'no-cache' }
		});
	} catch (e) {
		return fail(e, 502);
	}
};
