import type { RequestHandler } from './$types';
import { resolveLibDir } from '$lib/server/paths';
import { saveSnippet } from '$lib/server/library';
import { ok, fail } from '$lib/server/http';

// Save an uploaded audio blob into the library (used by TTS "save to library",
// generic uploads, and clip results assembled client-side).
export const POST: RequestHandler = async ({ request }) => {
	try {
		const libDir = resolveLibDir(request.headers.get('x-lib-dir'));
		const form = await request.formData();
		const file = form.get('file');
		if (!(file instanceof File)) return fail(Object.assign(new Error('No file.'), { status: 400 }));
		const folder = String(form.get('folder') ?? '');
		const name = String(form.get('name') ?? file.name ?? 'clip.wav');
		const overwrite = form.get('overwrite') === 'true';
		const bytes = Buffer.from(await file.arrayBuffer());
		const relPath = await saveSnippet(libDir, folder, name, bytes, overwrite);
		return ok({ relPath });
	} catch (e) {
		return fail(e);
	}
};
