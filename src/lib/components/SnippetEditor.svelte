<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { api, type LibSnippet } from '$lib/api';
	import { fmtBytes } from '$lib/util';

	let { snippet, onclose, onsaved }: { snippet: LibSnippet; onclose: () => void; onsaved: () => void } =
		$props();

	let container: HTMLDivElement;
	let duration = $state(0);
	let region = $state<{ start: number; end: number } | null>(null);
	let gainDb = $state(0);
	let normalize = $state(false);
	let format = $state<'keep' | 'mp3' | 'ogg' | 'wav'>('keep');
	let bitrate = $state(96);
	let mono = $state(false);
	let busy = $state('');
	let error = $state('');

	let ws: { destroy: () => void } | null = null;

	onMount(async () => {
		const [{ default: WaveSurfer }, Regions] = await Promise.all([
			import('wavesurfer.js'),
			import('wavesurfer.js/dist/plugins/regions.esm.js')
		]);
		const regions = Regions.default.create();
		const inst = WaveSurfer.create({
			container,
			url: snippet.url,
			waveColor: '#4a9eff',
			progressColor: '#f4b942',
			cursorColor: '#e6e9ef',
			height: 96,
			plugins: [regions]
		});
		ws = inst as unknown as typeof ws;
		inst.on('decode', (d: number) => {
			duration = d;
			regions.clearRegions();
			const r = regions.addRegion({ start: 0, end: d, color: 'rgba(244,185,66,0.15)', drag: true, resize: true });
			region = { start: r.start, end: r.end };
			regions.on('region-updated', (rr: { start: number; end: number }) => (region = { start: rr.start, end: rr.end }));
		});
	});

	async function save(saveAs: boolean) {
		if (!region) return;
		busy = saveAs ? 'saveas' : 'save';
		error = '';
		try {
			const trimmed = region.start > 0.02 || region.end < duration - 0.02;
			const body: Record<string, unknown> = {
				path: snippet.relPath,
				gainDb,
				normalize,
				format,
				bitrateKbps: bitrate,
				mono,
				saveAs
			};
			if (trimmed) {
				body.start = region.start;
				body.end = region.end;
			}
			await api.editSnippet(body);
			onsaved();
			onclose();
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		} finally {
			busy = '';
		}
	}

	onDestroy(() => ws?.destroy());
</script>

<div class="backdrop" role="button" tabindex="0" onclick={onclose} onkeydown={(e) => e.key === 'Escape' && onclose()}>
	<div class="modal card" role="dialog" aria-modal="true" tabindex="-1" onclick={(e) => e.stopPropagation()} onkeydown={(e) => e.stopPropagation()}>
		<div class="mhead">
			<strong>Edit “{snippet.name}”</strong>
			<button class="sm ghost" onclick={onclose}>✕</button>
		</div>

		<div class="wave" bind:this={container}></div>
		<div class="muted region">
			{#if region}
				Trim: {region.start.toFixed(2)}s – {region.end.toFixed(2)}s of {duration.toFixed(2)}s · {fmtBytes(snippet.sizeBytes)}
			{:else}
				Loading…
			{/if}
		</div>

		<div class="controls">
			<label class="ctl">
				<span>Volume: {gainDb > 0 ? '+' : ''}{gainDb} dB</span>
				<input type="range" min="-24" max="24" step="1" bind:value={gainDb} disabled={normalize} />
			</label>
			<label class="ctl row">
				<input type="checkbox" bind:checked={normalize} style="width:auto" /> Normalize loudness
			</label>
			<div class="ctl row two">
				<label class="f">Output
					<select bind:value={format}>
						<option value="keep">Keep format</option>
						<option value="wav">WAV</option>
						<option value="mp3">MP3 (compress)</option>
						<option value="ogg">OGG (compress)</option>
					</select>
				</label>
				{#if format === 'mp3' || format === 'ogg'}
					<label class="f">Bitrate
						<select bind:value={bitrate}>
							<option value={64}>64 kbps</option>
							<option value={96}>96 kbps</option>
							<option value={128}>128 kbps</option>
							<option value={192}>192 kbps</option>
						</select>
					</label>
					<label class="f row"><input type="checkbox" bind:checked={mono} style="width:auto" /> Mono</label>
				{/if}
			</div>
		</div>

		{#if error}<div class="err">{error}</div>{/if}

		<div class="mfoot row">
			<span class="muted hint">Save overwrites the file; Save As keeps the original.</span>
			<div class="spacer"></div>
			<button class="ghost" onclick={onclose}>Cancel</button>
			<button class="ghost" disabled={!region || !!busy} onclick={() => save(true)}>{busy === 'saveas' ? 'Saving…' : 'Save as copy'}</button>
			<button class="primary" disabled={!region || !!busy} onclick={() => save(false)}>{busy === 'save' ? 'Saving…' : 'Save'}</button>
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
		z-index: 50;
	}
	.modal {
		width: min(640px, 92vw);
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
	}
	.wave {
		background: var(--bg);
		border: 1px solid var(--border);
		border-radius: 8px;
		min-height: 96px;
	}
	.region {
		font-size: 12px;
	}
	.controls {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.ctl {
		display: flex;
		flex-direction: column;
		gap: 4px;
		font-size: 13px;
	}
	.ctl.row {
		flex-direction: row;
		align-items: center;
		gap: 8px;
	}
	.two {
		gap: 16px;
	}
	.f {
		display: flex;
		flex-direction: column;
		gap: 4px;
		font-size: 12px;
		color: var(--muted);
	}
	.f.row {
		flex-direction: row;
		align-items: center;
		gap: 6px;
		align-self: flex-end;
	}
	.mfoot {
		gap: 8px;
	}
	.spacer {
		flex: 1;
	}
	.hint {
		font-size: 11px;
	}
	.err {
		color: var(--danger);
		font-size: 13px;
	}
</style>
