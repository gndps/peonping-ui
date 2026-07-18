import type { RequestHandler } from './$types';
import { readFile } from 'node:fs/promises';
import { join, extname, basename } from 'node:path';
import { packDir } from '$lib/server/paths';
import { audioMime, fail } from '$lib/server/http';

// Stream a local pack sound for browser playback. File is looked up under sounds/.
export const GET: RequestHandler = async ({ params }) => {
	try {
		const name = params.name!;
		const file = basename(params.file!); // prevent path traversal
		const p = join(packDir(name), 'sounds', file);
		const bytes = await readFile(p);
		return new Response(new Uint8Array(bytes), {
			headers: {
				'content-type': audioMime(extname(file)),
				'cache-control': 'no-cache'
			}
		});
	} catch (e) {
		return fail(e, 404);
	}
};
