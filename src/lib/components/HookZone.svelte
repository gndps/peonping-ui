<script lang="ts">
	import type { Category, DraftSound } from '$lib/types';
	import { CATEGORY_META } from '$lib/types';
	import { editor } from '$lib/stores/editor.svelte';
	import { dnd } from '$lib/stores/dnd.svelte';
	import PlayButton from './PlayButton.svelte';

	let { cat }: { cat: Category } = $props();

	let over = $state(false);
	let sounds = $derived(editor.draft.categories[cat]);

	function onDrop() {
		over = false;
		const p = dnd.payload;
		if (!p) return;
		if (p.kind === 'library') {
			editor.addLibrarySound(cat, p.sound);
		} else if (p.kind === 'draft' && p.cat !== cat) {
			// move between hooks
			editor.removeFromCategory(p.cat, p.item.uid);
			editor.addToCategory(cat, { ...p.item });
		}
		dnd.end();
	}

	function move(i: number, dir: -1 | 1) {
		const arr = [...sounds];
		const j = i + dir;
		if (j < 0 || j >= arr.length) return;
		[arr[i], arr[j]] = [arr[j], arr[i]];
		editor.setCategory(cat, arr);
	}
</script>

<div
	class="zone card"
	class:over
	role="list"
	ondragover={(e) => {
		e.preventDefault();
		over = true;
	}}
	ondragleave={() => (over = false)}
	ondrop={onDrop}
>
	<div class="zhead">
		<div>
			<strong>{CATEGORY_META[cat].label}</strong>
			<span class="badge">{sounds.length}</span>
		</div>
		<code class="muted">{cat}</code>
	</div>
	<div class="hint muted">{CATEGORY_META[cat].hint}</div>

	{#if sounds.length === 0}
		<div class="drop muted">Drag sounds here</div>
	{:else}
		<div class="list">
			{#each sounds as s, i (s.uid)}
				<div
					class="item"
					role="listitem"
					draggable="true"
					ondragstart={() => dnd.start({ kind: 'draft', cat, item: s })}
					ondragend={() => dnd.end()}
				>
					<PlayButton url={s.url} title={`Play ${s.label}`} />
					<input
						class="label"
						bind:value={s.label}
						oninput={() => (editor.dirty = true)}
						placeholder="Spoken label…"
					/>
					<div class="ctrl">
						<button class="sm ghost" title="Move up" disabled={i === 0} onclick={() => move(i, -1)}
							>▲</button
						>
						<button
							class="sm ghost"
							title="Move down"
							disabled={i === sounds.length - 1}
							onclick={() => move(i, 1)}>▼</button
						>
						<button
							class="sm ghost danger"
							title="Remove"
							onclick={() => editor.removeFromCategory(cat, s.uid)}>✕</button
						>
					</div>
				</div>
			{/each}
		</div>
	{/if}
</div>

<style>
	.zone {
		padding: 10px 12px;
		display: flex;
		flex-direction: column;
		gap: 6px;
		transition: border-color 0.1s;
	}
	.zone.over {
		border-color: var(--accent);
		background: rgba(244, 185, 66, 0.06);
	}
	.zhead {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 8px;
	}
	.zhead code {
		font-size: 11px;
	}
	.hint {
		font-size: 11px;
		margin-top: -2px;
	}
	.drop {
		border: 1px dashed var(--border);
		border-radius: 8px;
		text-align: center;
		padding: 14px;
		font-size: 12px;
	}
	.list {
		display: flex;
		flex-direction: column;
		gap: 5px;
		margin-top: 2px;
	}
	.item {
		display: flex;
		align-items: center;
		gap: 6px;
		background: var(--bg);
		border: 1px solid var(--border);
		border-radius: 8px;
		padding: 4px 6px;
		cursor: grab;
	}
	.item .label {
		flex: 1;
		border-color: transparent;
		background: transparent;
	}
	.item .label:focus {
		border-color: var(--accent-2);
		background: var(--bg);
	}
	.ctrl {
		display: flex;
		gap: 2px;
		flex: 0 0 auto;
	}
</style>
