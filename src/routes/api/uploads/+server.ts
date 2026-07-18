import type { RequestHandler } from './$types';
import { mkdir, writeFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { UPLOADS_DIR, sha256 } from '$lib/server/manifest';
import { MAX_FILE_BYTES, AUDIO_EXTS } from '$lib/types';
import { ok, fail } from '$lib/server/http';

// Accept an uploaded (already-trimmed) audio clip into a temp draft store.
export const POST: RequestHandler = async ({ request }) => {
	try {
		const form = await request.formData();
		const file = form.get('file');
		if (!(file instanceof File)) {
			return fail(Object.assign(new Error('No file provided.'), { status: 400 }));
		}
		const ext = extname(file.name).toLowerCase();
		if (!AUDIO_EXTS.includes(ext as (typeof AUDIO_EXTS)[number])) {
			return fail(
				Object.assign(new Error(`Unsupported format "${ext}". Use .wav, .mp3, or .ogg.`), { status: 400 })
			);
		}
		const bytes = Buffer.from(await file.arrayBuffer());
		if (bytes.length > MAX_FILE_BYTES) {
			return fail(
				Object.assign(
					new Error(
						`File is ${(bytes.length / 1e6).toFixed(2)} MB — exceeds 1 MB. Trim/normalize it before uploading.`
					),
					{ status: 400 }
				)
			);
		}
		await mkdir(UPLOADS_DIR, { recursive: true });
		const uploadId = randomUUID();
		await writeFile(`${UPLOADS_DIR}/${uploadId}`, bytes);
		return ok({
			uploadId,
			basename: file.name,
			sha256: sha256(bytes),
			sizeBytes: bytes.length
		});
	} catch (e) {
		return fail(e);
	}
};
