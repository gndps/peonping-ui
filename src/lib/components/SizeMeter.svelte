<script lang="ts">
	import { MAX_PACK_BYTES, MAX_FILE_BYTES, ALL_CATEGORIES, CORE_CATEGORIES } from '$lib/types';
	import { editor } from '$lib/stores/editor.svelte';
	import { fmtBytes } from '$lib/util';

	// Exposed so the editor can gate Save buttons.
	let { onvalidity }: { onvalidity?: (valid: boolean) => void } = $props();

	const NAME_RE = /^[a-z0-9][a-z0-9_-]*$/;
	const SEMVER_RE = /^\d+\.\d+\.\d+([-+].+)?$/;

	let total = $derived(editor.totalBytes());
	let count = $derived(editor.soundCount());
	let pct = $derived(Math.min(100, (total / MAX_PACK_BYTES) * 100));

	let errors = $derived.by(() => {
		const e: string[] = [];
		const d = editor.draft;
		if (!NAME_RE.test(d.name))
			e.push('Pack name must be lowercase letters/digits/-/_ and start alphanumeric.');
		if (!d.display_name.trim()) e.push('Display name is required.');
		if (!SEMVER_RE.test(d.version)) e.push('Version must be semver (e.g. 1.0.0).');
		if (count === 0) e.push('Add at least one sound.');
		for (const c of ALL_CATEGORIES)
			for (const s of d.categories[c])
				if ((s.sizeBytes ?? s.upload?.sizeBytes ?? 0) > MAX_FILE_BYTES)
					e.push(`"${s.label}" exceeds 1 MB — trim it.`);
		if (total > MAX_PACK_BYTES) e.push('Pack exceeds 50 MB.');
		return e;
	});

	let warnings = $derived.by(() => {
		const w: string[] = [];
		const empty = CORE_CATEGORIES.filter((c) => editor.draft.categories[c].length === 0);
		if (empty.length) w.push(`${empty.length} hook(s) have no sound (they'll be silent).`);
		return w;
	});

	$effect(() => onvalidity?.(errors.length === 0));
</script>

<div class="meter card">
	<div class="bar-row">
		<div class="bar">
			<div class="fill" class:warn={pct > 85} style="width:{pct}%"></div>
		</div>
		<span class="muted num">{fmtBytes(total)} / 50 MB · {count} sounds</span>
	</div>

	{#if errors.length}
		<ul class="issues err">
			{#each errors as e (e)}<li>⛔ {e}</li>{/each}
		</ul>
	{/if}
	{#if warnings.length}
		<ul class="issues warn-list">
			{#each warnings as w (w)}<li>⚠ {w}</li>{/each}
		</ul>
	{/if}
	{#if errors.length === 0 && warnings.length === 0}
		<div class="ok">✓ Spec-valid</div>
	{/if}
</div>

<style>
	.meter {
		padding: 8px 12px;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.bar-row {
		display: flex;
		align-items: center;
		gap: 10px;
	}
	.bar {
		flex: 1;
		height: 8px;
		background: var(--bg);
		border-radius: 999px;
		overflow: hidden;
		border: 1px solid var(--border);
	}
	.fill {
		height: 100%;
		background: var(--ok);
		transition: width 0.2s;
	}
	.fill.warn {
		background: var(--danger);
	}
	.num {
		font-size: 12px;
		white-space: nowrap;
	}
	.issues {
		margin: 0;
		padding-left: 4px;
		list-style: none;
		font-size: 12px;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.err {
		color: var(--danger);
	}
	.warn-list {
		color: var(--accent);
	}
	.ok {
		color: var(--ok);
		font-size: 12px;
	}
</style>
