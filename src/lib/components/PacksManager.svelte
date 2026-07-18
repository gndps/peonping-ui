<script lang="ts">
	import type { InstalledPack } from '$lib/types';
	import { api } from '$lib/api';
	import { editor } from '$lib/stores/editor.svelte';
	import { fmtBytes } from '$lib/util';

	let {
		packs,
		volume,
		onchanged
	}: { packs: InstalledPack[]; volume: number; onchanged: () => void } = $props();

	let busy = $state('');
	let vol = $state(0.5);
	$effect(() => {
		vol = volume;
	});

	async function activate(p: InstalledPack) {
		busy = `act:${p.name}`;
		try {
			await api.activatePack(p.name);
			onchanged();
		} finally {
			busy = '';
		}
	}
	async function remove(p: InstalledPack) {
		if (!confirm(`Remove pack "${p.name}"? This deletes its files.`)) return;
		busy = `del:${p.name}`;
		try {
			await api.deletePack(p.name);
			onchanged();
		} finally {
			busy = '';
		}
	}
	let volTimer: ReturnType<typeof setTimeout>;
	function onVol() {
		clearTimeout(volTimer);
		volTimer = setTimeout(() => api.setVolume(vol).catch(() => {}), 250);
	}

	function newPack() {
		if (
			editor.dirty &&
			!confirm(
				'You have unsaved changes in the editor. Discard them and start a new pack?\n\n(Cancel to go back and Save / Save As first.)'
			)
		) {
			return;
		}
		editor.newFromScratch();
	}
</script>

<div class="mgr col">
	<div class="mhd">
		<div class="row">
			<strong>Installed packs</strong>
			<span class="muted">{packs.length}</span>
		</div>
		<button class="sm primary" title="Clear the editor and start a new pack" onclick={newPack}>＋ New pack</button>
	</div>

	<div class="volrow card">
		<span class="muted">🔊 Volume</span>
		<input type="range" min="0" max="1" step="0.05" bind:value={vol} oninput={onVol} />
		<span class="muted vnum">{Math.round(vol * 100)}%</span>
	</div>

	<div class="scroll">
		{#each packs as p (p.name)}
			<div class="pk card" class:active={p.active}>
				<div class="pk-top">
					<div class="pk-name">
						<strong>{p.manifest.display_name || p.name}</strong>
						{#if p.active}<span class="badge active">active</span>{/if}
						{#if p.authored}<span class="badge gold">local</span>{/if}
					</div>
				</div>
				<div class="pk-sub muted">
					{p.name} · {p.soundCount} sounds · {fmtBytes(p.sizeBytes)}
				</div>
				<div class="pk-act">
					<button
						class="sm primary"
						disabled={p.active || busy === `act:${p.name}`}
						onclick={() => activate(p)}>{p.active ? 'Active' : 'Set active'}</button
					>
					<button class="sm ghost" onclick={() => editor.loadPack(p)}>Edit</button>
					<button
						class="sm ghost danger"
						disabled={busy === `del:${p.name}`}
						onclick={() => remove(p)}>Delete</button
					>
				</div>
			</div>
		{/each}
		{#if packs.length === 0}
			<div class="muted empty">No packs installed.</div>
		{/if}
	</div>
</div>

<style>
	.mgr {
		height: 100%;
		min-height: 0;
		padding: 12px;
		gap: 8px;
	}
	.mhd {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}
	.volrow {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 6px 10px;
	}
	.vnum {
		width: 38px;
		text-align: right;
		font-size: 12px;
	}
	.scroll {
		overflow-y: auto;
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.pk {
		padding: 8px 10px;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.pk.active {
		border-color: rgba(76, 175, 130, 0.5);
	}
	.pk-name {
		display: flex;
		gap: 6px;
		align-items: center;
		flex-wrap: wrap;
	}
	.pk-sub {
		font-size: 11px;
	}
	.pk-act {
		display: flex;
		gap: 6px;
		margin-top: 2px;
	}
	.empty {
		text-align: center;
		padding: 24px;
	}
</style>
