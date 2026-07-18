<script lang="ts">
	import type { RegistryPack } from '$lib/types';
	import { api } from '$lib/api';
	import { fmtBytes } from '$lib/util';
	import PlayButton from './PlayButton.svelte';

	let { oninstalled }: { oninstalled: () => void } = $props();

	let packs = $state<RegistryPack[]>([]);
	let loading = $state(true);
	let error = $state('');
	let installing = $state<string | null>(null);

	let query = $state('');
	let lang = $state('__all__');
	let tier = $state('__all__');

	async function load(refresh = false) {
		loading = true;
		error = '';
		try {
			packs = await api.registry(refresh);
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		} finally {
			loading = false;
		}
	}
	$effect(() => {
		load();
	});

	let langs = $derived([...new Set(packs.map((p) => p.language).filter(Boolean))].sort());
	let tiers = $derived([...new Set(packs.map((p) => p.trust_tier).filter(Boolean))].sort());

	let filtered = $derived(
		packs.filter((p) => {
			if (lang !== '__all__' && p.language !== lang) return false;
			if (tier !== '__all__' && p.trust_tier !== tier) return false;
			if (query.trim()) {
				const q = query.toLowerCase();
				const hay = `${p.name} ${p.display_name} ${p.description ?? ''} ${(p.tags ?? []).join(' ')}`.toLowerCase();
				if (!hay.includes(q)) return false;
			}
			return true;
		})
	);

	async function install(p: RegistryPack) {
		installing = p.name;
		error = '';
		try {
			await api.installRegistry(p.name);
			await load();
			oninstalled();
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		} finally {
			installing = null;
		}
	}

	function previewUrl(p: RegistryPack): string | null {
		const f = p.preview_sounds?.[0];
		return f ? `/api/registry/${encodeURIComponent(p.name)}/sounds/${encodeURIComponent(f)}` : null;
	}
</script>

<div class="reg">
	<div class="filters">
		<input placeholder="Search packs…" bind:value={query} />
		<select bind:value={lang}>
			<option value="__all__">All languages</option>
			{#each langs as l (l)}<option value={l}>{l}</option>{/each}
		</select>
		<select bind:value={tier}>
			<option value="__all__">All tiers</option>
			{#each tiers as t (t)}<option value={t}>{t}</option>{/each}
		</select>
		<button class="ghost" onclick={() => load(true)}>↻ Refresh</button>
		<span class="muted count">{filtered.length} / {packs.length}</span>
	</div>

	{#if error}<div class="err">{error}</div>{/if}
	{#if loading}
		<div class="muted pad">Loading registry…</div>
	{:else}
		<div class="grid">
			{#each filtered as p (p.name)}
				<div class="rp card">
					<div class="rp-top">
						<strong class="rp-name">{p.display_name || p.name}</strong>
						{#if p.trust_tier}<span class="badge">{p.trust_tier}</span>{/if}
						{#if p.quality === 'gold'}<span class="badge gold">gold</span>{/if}
					</div>
					{#if p.description}<div class="rp-desc muted">{p.description}</div>{/if}
					<div class="rp-meta muted">
						{p.language ?? '—'} · {p.sound_count ?? '?'} sounds · {fmtBytes(p.total_size_bytes)}
					</div>
					{#if p.tags?.length}
						<div class="tags">
							{#each p.tags.slice(0, 5) as t (t)}<span class="tag">{t}</span>{/each}
						</div>
					{/if}
					<div class="rp-act">
						{#if previewUrl(p)}
							<PlayButton url={previewUrl(p)!} title="Preview" />
						{/if}
						<div class="spacer"></div>
						{#if p.installed}
							<span class="badge active">installed</span>
						{:else}
							<button
								class="sm primary"
								disabled={installing === p.name}
								onclick={() => install(p)}>{installing === p.name ? 'Installing…' : 'Install'}</button
							>
						{/if}
					</div>
				</div>
			{/each}
		</div>
	{/if}
</div>

<style>
	.reg {
		display: flex;
		flex-direction: column;
		gap: 12px;
		height: 100%;
		min-height: 0;
	}
	.filters {
		display: flex;
		gap: 8px;
		align-items: center;
	}
	.filters input {
		max-width: 320px;
	}
	.filters select {
		width: auto;
	}
	.count {
		margin-left: auto;
		font-size: 12px;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
		gap: 10px;
		overflow-y: auto;
		min-height: 0;
		padding-right: 2px;
		align-content: start;
	}
	.rp {
		padding: 10px 12px;
		display: flex;
		flex-direction: column;
		gap: 5px;
	}
	.rp-top {
		display: flex;
		gap: 6px;
		align-items: center;
		flex-wrap: wrap;
	}
	.rp-name {
		flex: 1;
		min-width: 0;
	}
	.rp-desc {
		font-size: 12px;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.rp-meta {
		font-size: 11px;
	}
	.tags {
		display: flex;
		gap: 4px;
		flex-wrap: wrap;
	}
	.tag {
		font-size: 10px;
		background: var(--bg-3);
		border-radius: 6px;
		padding: 1px 6px;
		color: var(--muted);
	}
	.rp-act {
		display: flex;
		align-items: center;
		gap: 6px;
		margin-top: 4px;
	}
	.spacer {
		flex: 1;
	}
	.err {
		color: var(--danger);
	}
	.pad {
		padding: 24px;
		text-align: center;
	}
</style>
