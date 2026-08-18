<script lang="ts">
	import type { Category, DraftSound, FineCategory } from '$lib/types';
	import {
		CATEGORY_META,
		FINE_CATEGORY_CONFLICT,
		FINE_CATEGORY_HOOK,
		isFineCategory
	} from '$lib/types';
	import { editor } from '$lib/stores/editor.svelte';
	import { dnd } from '$lib/stores/dnd.svelte';
	import { fineHooks } from '$lib/stores/finehooks.svelte';
	import PlayButton from './PlayButton.svelte';

	let { cat }: { cat: Category } = $props();

	let over = $state(false);
	let sounds = $derived(editor.draft.categories[cat]);

	// Fine categories are routed by this app, so each carries its own on/off and
	// throttle. Core categories are peon-ping's and are configured in peon.
	let fine = $derived(isFineCategory(cat) ? (cat as FineCategory) : null);
	let fineOn = $derived(fine ? fineHooks.enabled(fine) : false);
	let conflict = $derived(fine ? FINE_CATEGORY_CONFLICT[fine] : undefined);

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

	{#if fine}
		<div class="finebar">
			<label class="sw" title={fineHooks.active ? '' : 'Enable the fine-hook router first'}>
				<input
					type="checkbox"
					checked={fineOn}
					disabled={fineHooks.busy}
					onchange={(e) => fineHooks.toggleCategory(fine, e.currentTarget.checked)}
				/>
				<span>{fineOn ? 'Routed' : 'Off'}</span>
			</label>
			<code class="muted ev">{FINE_CATEGORY_HOOK[fine]}</code>
			<label class="gap muted" title="Minimum seconds between two plays of this sound">
				≥
				<input
					type="number"
					min="0"
					step="1"
					value={fineHooks.minGap(fine)}
					disabled={fineHooks.busy}
					onchange={(e) => fineHooks.setMinGap(fine, Number(e.currentTarget.value))}
				/>s
			</label>
		</div>
		{#if fineOn && conflict}
			<div class="conflict muted">{conflict}</div>
		{/if}
	{/if}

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
	.finebar {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
		font-size: 11px;
		padding: 4px 0 2px;
		border-top: 1px dashed var(--border);
	}
	.finebar .sw {
		display: flex;
		align-items: center;
		gap: 4px;
		cursor: pointer;
	}
	.finebar .ev {
		flex: 1;
		text-align: right;
		font-size: 10px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.finebar .gap {
		display: flex;
		align-items: center;
		gap: 2px;
	}
	.finebar .gap input {
		width: 46px;
		padding: 2px 4px;
		font-size: 11px;
	}
	.conflict {
		font-size: 10px;
		line-height: 1.35;
		color: var(--accent);
		opacity: 0.85;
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
