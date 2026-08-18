<script lang="ts">
	import { onDestroy } from 'svelte';
	import { ALL_CATEGORIES, CATEGORY_META, type Category, MAX_FILE_BYTES } from '$lib/types';
	import { editor, uid } from '$lib/stores/editor.svelte';
	import { exportRegionWav } from '$lib/audio';
	import { api } from '$lib/api';
	import { fmtBytes } from '$lib/util';

	let { onclose }: { onclose: () => void } = $props();

	let container: HTMLDivElement;
	let file = $state<File | null>(null);
	let label = $state('');
	let category = $state<Category>('task.complete');
	let normalize = $state(true);
	let busy = $state(false);
	let error = $state('');
	let duration = $state(0);
	let region = $state<{ start: number; end: number } | null>(null);

	// wavesurfer instances (loaded dynamically, browser only)
	let ws: { destroy: () => void; getDecodedData: () => AudioBuffer | null } | null = null;
	let decoded = $state<AudioBuffer | null>(null);

	async function loadFile(f: File) {
		error = '';
		file = f;
		label = f.name.replace(/\.[^.]+$/, '');
		decoded = null;
		region = null;
		if (ws) {
			ws.destroy();
			ws = null;
		}
		const [{ default: WaveSurfer }, Regions] = await Promise.all([
			import('wavesurfer.js'),
			import('wavesurfer.js/dist/plugins/regions.esm.js')
		]);
		const RegionsPlugin = Regions.default;
		const regions = RegionsPlugin.create();
		const inst = WaveSurfer.create({
			container,
			url: URL.createObjectURL(f),
			waveColor: '#4a9eff',
			progressColor: '#f4b942',
			cursorColor: '#e6e9ef',
			height: 96,
			plugins: [regions]
		});
		ws = inst as unknown as typeof ws;
		inst.on('decode', (d: number) => {
			duration = d;
			decoded = inst.getDecodedData();
			regions.clearRegions();
			const r = regions.addRegion({
				start: 0,
				end: d,
				color: 'rgba(244,185,66,0.15)',
				drag: true,
				resize: true
			});
			region = { start: r.start, end: r.end };
			regions.on('region-updated', (rr: { start: number; end: number }) => {
				region = { start: rr.start, end: rr.end };
			});
		});
	}

	async function addToPack() {
		if (!decoded || !region) return;
		busy = true;
		error = '';
		try {
			const { blob, sampleRate } = await exportRegionWav(
				decoded,
				region.start,
				region.end,
				normalize
			);
			if (blob.size > MAX_FILE_BYTES) {
				throw new Error(
					`Still ${fmtBytes(blob.size)} after resampling to ${sampleRate} Hz — trim the region shorter.`
				);
			}
			const base = `${(label || 'clip').replace(/[^a-zA-Z0-9._-]/g, '_')}.wav`;
			const up = await api.upload(blob, base);
			editor.addToCategory(category, {
				uid: uid(),
				label: label || base,
				upload: {
					uploadId: up.uploadId,
					basename: up.basename,
					sha256: up.sha256,
					sizeBytes: up.sizeBytes
				},
				url: URL.createObjectURL(blob),
				sizeBytes: up.sizeBytes
			});
			onclose();
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		} finally {
			busy = false;
		}
	}

	onDestroy(() => ws?.destroy());
</script>

<div
	class="backdrop"
	role="button"
	tabindex="0"
	onclick={onclose}
	onkeydown={(e) => e.key === 'Escape' && onclose()}
>
	<div
		class="modal card"
		role="dialog"
		aria-modal="true"
		tabindex="-1"
		onclick={(e) => e.stopPropagation()}
		onkeydown={(e) => e.stopPropagation()}
	>
		<div class="mhead">
			<strong>Upload &amp; trim a sound</strong>
			<button class="sm ghost" onclick={onclose}>✕</button>
		</div>

		<label class="filepick">
			<input
				type="file"
				accept=".wav,.mp3,.ogg,audio/*"
				onchange={(e) => {
					const f = (e.currentTarget as HTMLInputElement).files?.[0];
					if (f) loadFile(f);
				}}
			/>
		</label>

		<div class="wave" bind:this={container}></div>

		{#if file}
			<div class="row region-info muted">
				{#if region}
					Region: {region.start.toFixed(2)}s – {region.end.toFixed(2)}s ({(
						region.end - region.start
					).toFixed(2)}s of {duration.toFixed(2)}s)
				{:else}
					Decoding…
				{/if}
			</div>
			<div class="fields col">
				<label
					>Label <input bind:value={label} placeholder="Spoken line / description" /></label
				>
				<div class="row two">
					<label
						>Hook
						<select bind:value={category}>
							{#each ALL_CATEGORIES as c (c)}
								<option value={c}>{CATEGORY_META[c].label}</option>
							{/each}
						</select>
					</label>
					<label class="norm row">
						<input type="checkbox" bind:checked={normalize} style="width:auto" /> Normalize volume
					</label>
				</div>
			</div>
		{/if}

		{#if error}<div class="err">{error}</div>{/if}

		<div class="mfoot row">
			<span class="muted hint">Exported as mono WAV, auto-resampled to fit under 1 MB.</span>
			<div class="spacer"></div>
			<button class="ghost" onclick={onclose}>Cancel</button>
			<button class="primary" disabled={!decoded || !region || busy} onclick={addToPack}>
				{busy ? 'Adding…' : 'Add to hook'}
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
		z-index: 50;
	}
	.modal {
		width: min(680px, 92vw);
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
	.fields label {
		display: block;
		font-size: 12px;
		color: var(--muted);
	}
	.two {
		gap: 16px;
		align-items: flex-end;
	}
	.two > label {
		flex: 1;
	}
	.norm {
		gap: 6px;
		white-space: nowrap;
	}
	.region-info {
		font-size: 12px;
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
