export function youtubeId(url: string): string | null {
	const m = url.match(/(?:v=|\/embed\/|youtu\.be\/|\/shorts\/|\/v\/)([A-Za-z0-9_-]{11})/);
	if (m) return m[1];
	if (/^[A-Za-z0-9_-]{11}$/.test(url.trim())) return url.trim();
	return null;
}

export function fmtBytes(n: number | undefined): string {
	if (n == null) return '—';
	if (n < 1024) return `${n} B`;
	if (n < 1_000_000) return `${(n / 1024).toFixed(1)} KB`;
	return `${(n / 1_000_000).toFixed(2)} MB`;
}
