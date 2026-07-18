// Browser-only audio processing: slice a region, optional normalize + mono downmix,
// resample down until the encoded WAV fits under the CESP 1 MB limit.
import { MAX_FILE_BYTES } from './types';

/** Render [start,end) of an AudioBuffer to a mono AudioBuffer at the given sample rate. */
async function renderRegion(
	buffer: AudioBuffer,
	start: number,
	end: number,
	sampleRate: number,
	normalize: boolean
): Promise<AudioBuffer> {
	const dur = Math.max(0.05, end - start);
	const frames = Math.ceil(dur * sampleRate);
	const ctx = new OfflineAudioContext(1, frames, sampleRate);
	const src = ctx.createBufferSource();
	src.buffer = buffer;

	let node: AudioNode = src;
	if (normalize) {
		// peak over the region across all channels
		let peak = 0;
		const s0 = Math.floor(start * buffer.sampleRate);
		const s1 = Math.min(buffer.length, Math.ceil(end * buffer.sampleRate));
		for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
			const data = buffer.getChannelData(ch);
			for (let i = s0; i < s1; i++) {
				const a = Math.abs(data[i]);
				if (a > peak) peak = a;
			}
		}
		const gain = ctx.createGain();
		gain.gain.value = peak > 0 ? Math.min(8, 0.99 / peak) : 1;
		src.connect(gain);
		gain.connect(ctx.destination);
		node = gain;
	} else {
		src.connect(ctx.destination);
	}
	void node;
	src.start(0, start, dur);
	return ctx.startRendering();
}

/** Encode a mono/stereo AudioBuffer to a 16-bit PCM WAV Blob. */
export function encodeWav(buffer: AudioBuffer): Blob {
	const numCh = buffer.numberOfChannels;
	const len = buffer.length;
	const sampleRate = buffer.sampleRate;
	const bytesPerSample = 2;
	const blockAlign = numCh * bytesPerSample;
	const dataSize = len * blockAlign;
	const ab = new ArrayBuffer(44 + dataSize);
	const view = new DataView(ab);

	const writeStr = (off: number, s: string) => {
		for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
	};
	writeStr(0, 'RIFF');
	view.setUint32(4, 36 + dataSize, true);
	writeStr(8, 'WAVE');
	writeStr(12, 'fmt ');
	view.setUint32(16, 16, true);
	view.setUint16(20, 1, true); // PCM
	view.setUint16(22, numCh, true);
	view.setUint32(24, sampleRate, true);
	view.setUint32(28, sampleRate * blockAlign, true);
	view.setUint16(32, blockAlign, true);
	view.setUint16(34, 16, true);
	writeStr(36, 'data');
	view.setUint32(40, dataSize, true);

	const channels: Float32Array[] = [];
	for (let ch = 0; ch < numCh; ch++) channels.push(buffer.getChannelData(ch));
	let off = 44;
	for (let i = 0; i < len; i++) {
		for (let ch = 0; ch < numCh; ch++) {
			let s = Math.max(-1, Math.min(1, channels[ch][i]));
			s = s < 0 ? s * 0x8000 : s * 0x7fff;
			view.setInt16(off, s, true);
			off += 2;
		}
	}
	return new Blob([ab], { type: 'audio/wav' });
}

/** Decode an uploaded file into an AudioBuffer. */
export async function decodeFile(file: File): Promise<AudioBuffer> {
	const ctx = new AudioContext();
	try {
		return await ctx.decodeAudioData(await file.arrayBuffer());
	} finally {
		void ctx.close();
	}
}

/**
 * Produce a WAV Blob for the region, mono + optional normalize, stepping the sample rate
 * down (44.1k → 32k → 22.05k → 16k) until it fits under 1 MB. Returns the blob + final rate.
 */
export async function exportRegionWav(
	buffer: AudioBuffer,
	start: number,
	end: number,
	normalize: boolean
): Promise<{ blob: Blob; sampleRate: number }> {
	const rates = [44100, 32000, 22050, 16000];
	let last: Blob | null = null;
	let lastRate = rates[rates.length - 1];
	for (const rate of rates) {
		const rendered = await renderRegion(buffer, start, end, rate, normalize);
		const blob = encodeWav(rendered);
		last = blob;
		lastRate = rate;
		if (blob.size <= MAX_FILE_BYTES) return { blob, sampleRate: rate };
	}
	return { blob: last!, sampleRate: lastRate };
}
