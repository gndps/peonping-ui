<script lang="ts">
	interface Opt {
		value: string;
		label: string;
	}
	let {
		label,
		options,
		selected = $bindable([]),
		allLabel = 'All'
	}: { label: string; options: Opt[]; selected: string[]; allLabel?: string } = $props();

	let open = $state(false);
	let root: HTMLDivElement;

	function toggle(v: string) {
		selected = selected.includes(v) ? selected.filter((x) => x !== v) : [...selected, v];
	}
	function clear() {
		selected = [];
	}

	let summary = $derived(
		selected.length === 0
			? allLabel
			: selected.length === 1
				? (options.find((o) => o.value === selected[0])?.label ?? selected[0])
				: `${selected.length} selected`
	);

	$effect(() => {
		function onDoc(e: MouseEvent) {
			if (open && root && !root.contains(e.target as Node)) open = false;
		}
		document.addEventListener('mousedown', onDoc);
		return () => document.removeEventListener('mousedown', onDoc);
	});
</script>

<div class="ms" bind:this={root}>
	<button class="trigger" onclick={() => (open = !open)} title={label}>
		<span class="lbl muted">{label}:</span>
		<span class="sum">{summary}</span>
		<span class="chev">▾</span>
	</button>
	{#if open}
		<div class="menu card">
			<button class="opt clear" onclick={clear}>{allLabel}</button>
			{#each options as o (o.value)}
				<button class="opt" onclick={() => toggle(o.value)}>
					<span class="box" class:on={selected.includes(o.value)}>{selected.includes(o.value) ? '✓' : ''}</span>
					<span class="otext">{o.label}</span>
				</button>
			{/each}
			{#if options.length === 0}
				<div class="muted none">No options</div>
			{/if}
		</div>
	{/if}
</div>

<style>
	.ms {
		position: relative;
	}
	.trigger {
		display: flex;
		align-items: center;
		gap: 6px;
		width: 100%;
		justify-content: flex-start;
	}
	.lbl {
		font-size: 12px;
	}
	.sum {
		flex: 1;
		text-align: left;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.chev {
		opacity: 0.6;
	}
	.menu {
		position: absolute;
		z-index: 20;
		top: calc(100% + 4px);
		left: 0;
		right: 0;
		max-height: 280px;
		overflow-y: auto;
		padding: 4px;
		box-shadow: var(--shadow);
	}
	.opt {
		display: flex;
		align-items: center;
		gap: 8px;
		width: 100%;
		border: none;
		background: transparent;
		text-align: left;
		padding: 6px 8px;
		border-radius: 6px;
	}
	.opt:hover {
		background: var(--bg-3);
	}
	.clear {
		border-bottom: 1px solid var(--border);
		border-radius: 0;
		color: var(--muted);
	}
	.box {
		width: 16px;
		height: 16px;
		border: 1px solid var(--border);
		border-radius: 4px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		font-size: 11px;
		flex: 0 0 auto;
	}
	.box.on {
		background: var(--accent);
		color: #1a1300;
		border-color: var(--accent);
	}
	.otext {
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.none {
		padding: 8px;
		font-size: 12px;
	}
</style>
