// ElevenLabs API proxy. The key is supplied by the client (from localStorage) per request;
// this server never persists or reads it from disk.
const BASE = 'https://api.elevenlabs.io/v1';

function headers(key: string, json = false): Record<string, string> {
	const h: Record<string, string> = { 'xi-api-key': key };
	if (json) h['content-type'] = 'application/json';
	return h;
}

async function elevenError(res: Response): Promise<never> {
	let msg = `ElevenLabs ${res.status}`;
	try {
		const j = await res.json();
		const d = j?.detail;
		msg = (typeof d === 'string' ? d : d?.message) || j?.message || msg;
	} catch {
		/* ignore */
	}
	throw Object.assign(new Error(msg), { status: res.status });
}

export interface SimpleVoice {
	voice_id: string;
	name: string;
	category?: string;
	description?: string;
	labels?: Record<string, string>;
	language?: string;
	preview_url?: string;
	owned: boolean;
	public_owner_id?: string;
}

export async function listVoices(key: string): Promise<SimpleVoice[]> {
	const res = await fetch(`${BASE}/voices?show_legacy=true`, { headers: headers(key) });
	if (!res.ok) await elevenError(res);
	const j = await res.json();
	return (j.voices ?? []).map(
		(v: Record<string, unknown>): SimpleVoice => ({
			voice_id: v.voice_id as string,
			name: v.name as string,
			category: v.category as string,
			description: (v.description as string) ?? undefined,
			labels: (v.labels as Record<string, string>) ?? undefined,
			language: ((v.labels as Record<string, string>)?.language ??
				(v.fine_tuning as { language?: string })?.language) as string | undefined,
			preview_url: v.preview_url as string,
			owned: true
		})
	);
}

export interface SharedQuery {
	search?: string;
	language?: string;
	gender?: string;
	category?: string;
	use_cases?: string;
	page?: number;
	page_size?: number;
}

export async function sharedVoices(
	key: string,
	q: SharedQuery
): Promise<{ voices: SimpleVoice[]; has_more: boolean }> {
	const params = new URLSearchParams();
	params.set('page_size', String(q.page_size ?? 30));
	if (q.page) params.set('page', String(q.page));
	if (q.search) params.set('search', q.search);
	if (q.language) params.set('language', q.language);
	if (q.gender) params.set('gender', q.gender);
	if (q.category) params.set('category', q.category);
	if (q.use_cases) params.set('use_cases', q.use_cases);
	const res = await fetch(`${BASE}/shared-voices?${params}`, { headers: headers(key) });
	if (!res.ok) await elevenError(res);
	const j = await res.json();
	const voices: SimpleVoice[] = (j.voices ?? []).map(
		(v: Record<string, unknown>): SimpleVoice => ({
			voice_id: v.voice_id as string,
			name: v.name as string,
			category: v.category as string,
			description: (v.description as string) ?? undefined,
			labels: {
				...(v.gender ? { gender: v.gender as string } : {}),
				...(v.accent ? { accent: v.accent as string } : {}),
				...(v.age ? { age: v.age as string } : {}),
				...(v.use_case ? { use_case: v.use_case as string } : {})
			},
			language: v.language as string,
			preview_url: v.preview_url as string,
			owned: false,
			public_owner_id: v.public_owner_id as string
		})
	);
	return { voices, has_more: Boolean(j.has_more) };
}

/** Add a shared voice to the account; returns the new usable voice_id. */
export async function addSharedVoice(
	key: string,
	publicOwnerId: string,
	voiceId: string,
	name: string
): Promise<string> {
	const res = await fetch(`${BASE}/voices/add/${publicOwnerId}/${voiceId}`, {
		method: 'POST',
		headers: headers(key, true),
		body: JSON.stringify({ new_name: name })
	});
	if (!res.ok) await elevenError(res);
	const j = await res.json();
	return j.voice_id as string;
}

export async function generateTts(
	key: string,
	voiceId: string,
	text: string,
	modelId: string
): Promise<Buffer> {
	const res = await fetch(`${BASE}/text-to-speech/${voiceId}?output_format=mp3_44100_128`, {
		method: 'POST',
		headers: headers(key, true),
		body: JSON.stringify({ text, model_id: modelId })
	});
	if (!res.ok) await elevenError(res);
	return Buffer.from(await res.arrayBuffer());
}

export async function proxyPreview(url: string): Promise<{ bytes: Buffer; contentType: string }> {
	const res = await fetch(url);
	if (!res.ok) throw Object.assign(new Error(`preview ${res.status}`), { status: 502 });
	return {
		bytes: Buffer.from(await res.arrayBuffer()),
		contentType: res.headers.get('content-type') ?? 'audio/mpeg'
	};
}
