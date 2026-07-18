// Small helpers for API route handlers.
import { json } from '@sveltejs/kit';

export function ok(data: unknown = { ok: true }) {
	return json(data);
}

export function fail(err: unknown, fallbackStatus = 500) {
	const status =
		typeof err === 'object' && err && 'status' in err && typeof err.status === 'number'
			? (err as { status: number }).status
			: fallbackStatus;
	const message = err instanceof Error ? err.message : String(err);
	const issues =
		typeof err === 'object' && err && 'issues' in err ? (err as { issues: unknown }).issues : undefined;
	return json({ ok: false, error: message, ...(issues ? { issues } : {}) }, { status });
}

const MIME: Record<string, string> = {
	'.wav': 'audio/wav',
	'.mp3': 'audio/mpeg',
	'.ogg': 'audio/ogg'
};

export function audioMime(ext: string): string {
	return MIME[ext.toLowerCase()] ?? 'application/octet-stream';
}
