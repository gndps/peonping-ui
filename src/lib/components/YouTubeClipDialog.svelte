<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { api } from '$lib/api';

	let {
		videoUrl,
		videoId,
		title,
		folders,
		onclose,
		onsaved
	}: {
		videoUrl: string;
		videoId: string;
		title: string;
		folders: string[];
		onclose: () => void;
		onsaved: () => void;
	} = $props();

	let container: HTMLDivElement;
	let playerEl: HTMLDivElement;
	let status = $state<'preparing' | 'ready' | 'error'>('preparing');
	let error = $state('');
	let duration = $state(0);
	let region = $state<{ start: number; end: number } | null>(null);
	let prepId = $state('');
	let name = $state('clip');
	let folder = $state('youtube');
	let clipping = $state(false);
	let done = $state('');
	let wsPlaying = $state(false);
	let ytReady = $state(false);

	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	let ws: any = null;
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	let regionObj: any = null;
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	let ytPlayer: any = null;
	let poll: ReturnType<typeof setInterval> | undefined;
	let guard = false; // prevents seek feedback loops between the two players

	const REGION_COLOR = 'rgba(244, 185, 66, 0.3)';

	// Load the YouTube IFrame Player API once.
	function loadYT(): Promise<any> {
		return new Promise((resolve) => {
			const w = window as any;
			if (w.YT && w.YT.Player) return resolve(w.YT);
			const prev = w.onYouTubeIframeAPIReady;
			w.onYouTubeIframeAPIReady = () => {
				prev?.();
				resolve(w.YT);
			};
			if (![...document.scripts].some((s) => s.src.includes('iframe_api'))) {
				const s = document.createElement('script');
				s.src = 'https://www.youtube.com/iframe_api';
				document.head.appendChild(s);
			}
		});
	}

	function ytSeek(t: number) {
		if (!ytReady || !ytPlayer?.seekTo) return;
		guard = true;
		ytPlayer.seekTo(t, true);
		setTimeout(() => (guard = false), 250);
	}

	onMount(async () => {
		name = (title || 'clip').slice(0, 40).replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'clip';
		try {
			const prep = await api.ytPrepare(videoUrl);
			prepId = prep.prepId;
			duration = prep.durationSeconds ?? 0;

			const [{ default: WaveSurfer }, Regions] = await Promise.all([
				import('wavesurfer.js'),
				import('wavesurfer.js/dist/plugins/regions.esm.js')
			]);
			const regions = Regions.default.create();
			const inst = WaveSurfer.create({
				container,
				url: prep.url,
				waveColor: '#3a5a80',
				progressColor: '#4a9eff',
				cursorColor: '#f4b942',
				cursorWidth: 2,
				height: 100,
				plugins: [regions]
			});
			ws = inst;

			inst.on('decode', (d: number) => {
				duration = d;
				status = 'ready';
				regions.clearRegions();
				const initEnd = Math.min(d, 3);
				regionObj = regions.addRegion({
					start: 0,
					end: initEnd,
					color: REGION_COLOR,
					drag: true,
					resize: true
				});
				region = { start: regionObj.start, end: regionObj.end };
				regions.on('region-updated', (rr: { start: number; end: number }) => (region = { start: rr.start, end: rr.end }));
			});
			inst.on('play', () => {
				wsPlaying = true;
				if (ytReady && ytPlayer?.pauseVideo) ytPlayer.pauseVideo(); // avoid double audio
			});
			inst.on('pause', () => (wsPlaying = false));
			inst.on('finish', () => (wsPlaying = false));
			// user clicked/dragged the waveform seekbar → move the YouTube player to match
			inst.on('interaction', () => ytSeek(inst.getCurrentTime()));
			inst.on('error', () => {
				status = 'error';
				error = 'Could not render waveform.';
			});

			// YouTube IFrame player (for reference playback + seekbar sync)
			const YT = await loadYT();
			ytPlayer = new YT.Player(playerEl, {
				videoId,
				playerVars: { enablejsapi: 1, playsinline: 1, rel: 0 },
				events: { onReady: () => (ytReady = true) }
			});

			// bare-minimum sync: when the waveform isn't playing, let the YouTube position drive
			// the waveform cursor. We never auto-pause the waveform (that caused it to stop).
			poll = setInterval(() => {
				if (!ytReady || !ytPlayer?.getCurrentTime || guard || wsPlaying) return;
				if (ytPlayer.getPlayerState?.() !== 1) return; // only while YouTube is playing
				const wsT = ws?.getCurrentTime?.() ?? 0;
				const ytT = ytPlayer.getCurrentTime();
				if (Math.abs(ytT - wsT) > 0.25) ws?.setTime?.(ytT);
			}, 300);
		} catch (e) {
			status = 'error';
			error = e instanceof Error ? e.message : String(e);
		}
	});

	let selTimer: ReturnType<typeof setTimeout> | undefined;

	function play() {
		if (!ws || ws.isPlaying()) return;
		if (selTimer) clearTimeout(selTimer);
		// if parked at (or near) the end, restart from the beginning
		if (duration && ws.getCurrentTime() >= duration - 0.05) ws.setTime(0);
		ws.play();
	}
	function pause() {
		if (selTimer) clearTimeout(selTimer);
		ws?.pause?.();
	}

	function playSelection() {
		if (!ws || !regionObj) return;
		if (ytReady && ytPlayer?.pauseVideo) ytPlayer.pauseVideo();
		if (selTimer) clearTimeout(selTimer);
		ws.setTime(regionObj.start);
		ws.play();
		const ms = Math.max(50, (regionObj.end - regionObj.start) * 1000);
		selTimer = setTimeout(() => {
			if (ws?.isPlaying?.()) ws.pause();
		}, ms);
	}

	async function clip() {
		if (!region || !prepId) return;
		clipping = true;
		error = '';
		done = '';
		try {
			const r = await api.ytClipPrepared({ prepId, start: region.start, end: region.end, folder, name });
			done = `Saved ${r.relPath} (${(r.sizeBytes / 1024).toFixed(0)} KB)`;
			onsaved();
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		} finally {
			clipping = false;
		}
	}

	onDestroy(() => {
		if (poll) clearInterval(poll);
		if (selTimer) clearTimeout(selTimer);
		try {
			ytPlayer?.destroy?.();
		} catch {
			/* ignore */
		}
		ws?.destroy?.();
	});
</script>

<div class="backdrop" role="button" tabindex="0" onclick={onclose} onkeydown={(e) => e.key === 'Escape' && onclose()}>
	<div class="modal card" role="dialog" aria-modal="true" tabindex="-1" onclick={(e) => e.stopPropagation()} onkeydown={(e) => e.stopPropagation()}>
		<div class="mhead">
			<strong class="ttl">Clip: {title}</strong>
			<button class="sm ghost" onclick={onclose}>✕</button>
		</div>

		<div class="player">
			<div bind:this={playerEl} class="ytplayer"></div>
		</div>

		<div class="wavewrap">
			{#if status === 'preparing'}
				<div class="muted center">Downloading audio to build the waveform…</div>
			{/if}
			<div class="wave" bind:this={container} class:hidden={status !== 'ready'}></div>
		</div>

		{#if status === 'ready'}
			<div class="transport">
				<button class="play" title="Play waveform" disabled={wsPlaying} onclick={play}>▶ Play</button>
				<button class="pause" title="Pause waveform" disabled={!wsPlaying} onclick={pause}>❚❚ Pause</button>
				<button class="ghost sm" title="Play only the selection" onclick={playSelection}>▶ Play selection</button>
				<span class="muted region">
					{#if region}
						Selection: <b>{region.start.toFixed(2)}s – {region.end.toFixed(2)}s</b> ({(region.end - region.start).toFixed(2)}s) of {duration.toFixed(1)}s
					{/if}
				</span>
				<span class="muted syncdot" class:on={ytReady}>{ytReady ? '⇄ synced' : 'sync…'}</span>
			</div>
			<div class="muted hint2">Drag the gold handles to set the clip. Seeking the waveform or the video keeps both roughly in sync.</div>
		{/if}

		{#if error}<div class="err">{error}</div>{/if}

		<div class="fields">
			<label>Name <input bind:value={name} /></label>
			<label>Folder
				<input bind:value={folder} list="ytc-folders" placeholder="youtube" />
				<datalist id="ytc-folders">{#each folders as f (f)}<option value={f}></option>{/each}</datalist>
			</label>
		</div>

		<div class="mfoot row">
			<div class="spacer"></div>
			{#if done}<span class="ok">{done}</span>{/if}
			<button class="ghost" onclick={onclose}>Close</button>
			<button class="primary" disabled={status !== 'ready' || !region || clipping} onclick={clip}>
				{clipping ? 'Clipping…' : 'Clip & save to library'}
			</button>
		</div>
	</div>
</div>

<style>
	.backdrop {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.6);
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 60;
	}
	.modal {
		width: min(760px, 94vw);
		max-height: 94vh;
		overflow-y: auto;
		padding: 16px;
		display: flex;
		flex-direction: column;
		gap: 12px;
		box-shadow: var(--shadow);
	}
	.mhead {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 8px;
	}
	.ttl {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.player {
		position: relative;
		width: 100%;
		aspect-ratio: 16 / 9;
		background: #000;
		border-radius: 8px;
		overflow: hidden;
	}
	.ytplayer {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.player :global(iframe) {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		border: 0;
	}
	.wavewrap {
		position: relative;
		min-height: 60px;
	}
	.wave {
		background: var(--bg);
		border: 1px solid var(--border);
		border-radius: 8px;
		min-height: 100px;
	}
	.wave.hidden {
		display: none;
	}
	/* make the selected region's drag handles clearly visible (region fill is set via color) */
	.wave :global(::part(region-handle)) {
		background: var(--accent);
		width: 4px;
	}
	.center {
		text-align: center;
		padding: 24px;
	}
	.transport {
		display: flex;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
	}
	.play {
		background: var(--accent);
		color: #1a1300;
		border-color: var(--accent);
		font-weight: 600;
		min-width: 88px;
	}
	.pause {
		min-width: 88px;
		font-weight: 600;
	}
	.region {
		font-size: 12px;
	}
	.region b {
		color: var(--accent);
	}
	.syncdot {
		margin-left: auto;
		font-size: 11px;
	}
	.syncdot.on {
		color: var(--ok);
	}
	.hint2 {
		font-size: 11px;
		margin-top: -4px;
	}
	.fields {
		display: flex;
		gap: 12px;
	}
	.fields label {
		flex: 1;
		font-size: 12px;
		color: var(--muted);
		display: flex;
		flex-direction: column;
		gap: 3px;
	}
	.mfoot {
		gap: 8px;
	}
	.spacer {
		flex: 1;
	}
	.err {
		color: var(--danger);
		font-size: 13px;
	}
	.ok {
		color: var(--ok);
		font-size: 12px;
	}
</style>
