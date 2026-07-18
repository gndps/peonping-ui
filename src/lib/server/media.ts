// ffmpeg / ffprobe helpers for probing, trimming, volume, and compression.
import { run, runOrThrow } from './exec';

/** Duration in seconds (or undefined if unknown). */
export async function probeDuration(file: string): Promise<number | undefined> {
	const r = await run('ffprobe', [
		'-v',
		'error',
		'-show_entries',
		'format=duration',
		'-of',
		'default=noprint_wrappers=1:nokey=1',
		file
	]);
	const n = parseFloat(r.stdout.trim());
	return Number.isFinite(n) ? n : undefined;
}

export interface EditOpts {
	/** trim start in seconds */
	start?: number;
	/** trim end in seconds */
	end?: number;
	/** volume gain in dB (e.g. +3, -6); 0 = unchanged */
	gainDb?: number;
	/** true → normalize loudness */
	normalize?: boolean;
	/** target bitrate (kbps) when encoding to mp3/ogg */
	bitrateKbps?: number;
	/** downmix to mono */
	mono?: boolean;
}

/** Build the ffmpeg filter chain for an edit. */
function editFilters(opts: EditOpts): string[] {
	const filters: string[] = [];
	if (opts.normalize) filters.push('dynaudnorm=f=150:g=15');
	else if (opts.gainDb && opts.gainDb !== 0) filters.push(`volume=${opts.gainDb}dB`);
	return filters;
}

/** Trim + volume/normalize (+ optional re-encode) an input into output. Format from output ext. */
export async function editAudio(input: string, output: string, opts: EditOpts): Promise<void> {
	const args: string[] = ['-y'];
	if (opts.start != null) args.push('-ss', String(opts.start));
	if (opts.end != null) args.push('-to', String(opts.end));
	args.push('-i', input);
	const filters = editFilters(opts);
	if (filters.length) args.push('-af', filters.join(','));
	if (opts.mono) args.push('-ac', '1');
	if (output.endsWith('.mp3')) args.push('-codec:a', 'libmp3lame', '-b:a', `${opts.bitrateKbps ?? 128}k`);
	else if (output.endsWith('.ogg')) args.push('-codec:a', 'libvorbis', '-b:a', `${opts.bitrateKbps ?? 128}k`);
	args.push(output);
	await runOrThrow('ffmpeg', args);
}

export type CompressFormat = 'mp3' | 'ogg';

/** Compress to mp3/ogg at a target bitrate (kbps). */
export async function compressAudio(
	input: string,
	output: string,
	format: CompressFormat,
	bitrateKbps: number,
	mono = false
): Promise<void> {
	const args = ['-y', '-i', input];
	if (mono) args.push('-ac', '1');
	if (format === 'mp3') args.push('-codec:a', 'libmp3lame', '-b:a', `${bitrateKbps}k`);
	else args.push('-codec:a', 'libvorbis', '-b:a', `${bitrateKbps}k`);
	args.push(output);
	await runOrThrow('ffmpeg', args);
}
