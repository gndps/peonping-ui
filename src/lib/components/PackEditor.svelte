<script lang="ts">
	import { CORE_CATEGORIES, FINE_CATEGORIES } from '$lib/types';
	import { editor } from '$lib/stores/editor.svelte';
	import { api } from '$lib/api';
	import { fineHooks } from '$lib/stores/finehooks.svelte';
	import HookZone from './HookZone.svelte';
	import FineHooksBar from './FineHooksBar.svelte';
	import SizeMeter from './SizeMeter.svelte';
	import UploadDialog from './UploadDialog.svelte';

	let { onsaved }: { onsaved: (name: string) => void } = $props();

	let valid = $state(false);
	let busy = $state('');
	let msg = $state<{ kind: 'ok' | 'err'; text: string } | null>(null);
	let showUpload = $state(false);

	function newPack() {
		if (
			editor.dirty &&
			!confirm('You have unsaved changes. Discard them and start a new pack?\n\n(Cancel to Save / Save As first.)')
		) {
			return;
		}
		editor.newFromScratch();
	}

	// Save-in-place is only for packs this UI authored, opened unchanged-name.
	let canSaveInPlace = $derived(
		!!editor.draft.loadedFrom &&
			editor.draft.loadedAuthored === true &&
			editor.draft.name === editor.draft.loadedFrom
	);

	let tagsText = $state('');
	$effect(() => {
		tagsText = editor.draft.tags.join(', ');
	});
	function commitTags() {
		editor.draft.tags = tagsText
			.split(',')
			.map((t) => t.trim())
			.filter(Boolean);
	}

	async function saveInPlace() {
		if (!canSaveInPlace) return;
		busy = 'save';
		msg = null;
		try {
			const r = await api.savePackInPlace(editor.draft.name, editor.toBuildInput());
			editor.dirty = false;
			msg = { kind: 'ok', text: `Saved "${r.name}".` };
			onsaved(r.name);
		} catch (e) {
			msg = { kind: 'err', text: e instanceof Error ? e.message : String(e) };
		} finally {
			busy = '';
		}
	}

	async function saveAs(allowOverwrite = false) {
		busy = 'saveas';
		msg = null;
		try {
			const r = await api.savePack({ ...editor.toBuildInput(), allowOverwrite });
			editor.draft.loadedFrom = r.name;
			editor.draft.loadedAuthored = true;
			editor.dirty = false;
			msg = { kind: 'ok', text: `Saved new pack "${r.name}".` };
			onsaved(r.name);
		} catch (e) {
			const err = e as { status?: number; message?: string };
			if (err.status === 409 && !allowOverwrite) {
				if (confirm(`${err.message}\n\nOverwrite it?`)) return saveAs(true);
				msg = null;
			} else {
				msg = { kind: 'err', text: err.message ?? String(e) };
			}
		} finally {
			busy = '';
		}
	}
</script>

<div class="editor col">
	<div class="ehead card">
		<div class="titlebar">
			<div class="ttl">
				<strong>Pack editor</strong>
				{#if editor.draft.loadedFrom}
					<span class="badge">editing: {editor.draft.loadedFrom}</span>
					{#if editor.draft.loadedAuthored}<span class="badge gold">local</span>{/if}
				{:else}
					<span class="badge">new pack</span>
				{/if}
				{#if editor.dirty}<span class="badge" style="color:var(--accent)">● unsaved</span>{/if}
			</div>
			<div class="actions">
				<button class="ghost" onclick={newPack}>＋ New</button>
				<button class="ghost" onclick={() => (showUpload = true)}>⇧ Upload sound</button>
				<button
					class="primary"
					disabled={!valid || !canSaveInPlace || busy === 'save'}
					title={canSaveInPlace ? 'Overwrite this local pack' : 'Only local packs can be saved in place'}
					onclick={saveInPlace}>{busy === 'save' ? 'Saving…' : 'Save'}</button
				>
				<button class="primary" disabled={!valid || busy === 'saveas'} onclick={() => saveAs()}>
					{busy === 'saveas' ? 'Saving…' : 'Save as new pack'}
				</button>
			</div>
		</div>

		<div class="meta-grid">
			<label
				>Pack name (id)
				<input
					bind:value={editor.draft.name}
					oninput={() => (editor.dirty = true)}
					placeholder="my-mix"
				/></label
			>
			<label
				>Display name
				<input
					bind:value={editor.draft.display_name}
					oninput={() => (editor.dirty = true)}
					placeholder="My Mix"
				/></label
			>
			<label
				>Version <input bind:value={editor.draft.version} oninput={() => (editor.dirty = true)} /></label
			>
			<label
				>Language <input bind:value={editor.draft.language} oninput={() => (editor.dirty = true)} /></label
			>
			<label
				>Author <input
					bind:value={editor.draft.authorName}
					oninput={() => (editor.dirty = true)}
					placeholder="you"
				/></label
			>
			<label
				>License <input bind:value={editor.draft.license} oninput={() => (editor.dirty = true)} /></label
			>
			<label class="wide"
				>Description <input
					bind:value={editor.draft.description}
					oninput={() => (editor.dirty = true)}
				/></label
			>
			<label class="wide"
				>Tags (comma-sep) <input bind:value={tagsText} onblur={commitTags} /></label
			>
		</div>

		<SizeMeter onvalidity={(v) => (valid = v)} />

		{#if msg}
			<div class="msg" class:err={msg.kind === 'err'} class:ok={msg.kind === 'ok'}>{msg.text}</div>
		{/if}
	</div>

	<div class="scroll">
		<div class="secthead">
			<span>peon-ping hooks</span>
			<span class="muted">the seven CESP categories peon routes itself</span>
		</div>
		<div class="zones">
			{#each CORE_CATEGORIES as cat (cat)}
				<HookZone {cat} />
			{/each}
		</div>

		<div class="secthead">
			<span>Fine-grained hooks</span>
			<span class="muted">one Claude Code event each — routed by PeonPing UI</span>
		</div>
		<FineHooksBar />
		<div class="zones" class:dim={!fineHooks.active}>
			{#each FINE_CATEGORIES as cat (cat)}
				<HookZone {cat} />
			{/each}
		</div>
	</div>
</div>

{#if showUpload}
	<UploadDialog onclose={() => (showUpload = false)} />
{/if}

<style>
	.editor {
		height: 100%;
		min-height: 0;
		gap: 10px;
	}
	.ehead {
		padding: 12px;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.titlebar {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
	}
	.ttl {
		display: flex;
		align-items: center;
		gap: 6px;
		flex-wrap: wrap;
	}
	.actions {
		display: flex;
		gap: 6px;
		flex-wrap: wrap;
	}
	.meta-grid {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 8px;
	}
	.meta-grid label {
		font-size: 12px;
		color: var(--muted);
		display: flex;
		flex-direction: column;
		gap: 3px;
	}
	.meta-grid .wide {
		grid-column: span 3;
	}
	.scroll {
		overflow-y: auto;
		flex: 1;
		min-height: 0;
		padding-right: 2px;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.zones {
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		gap: 10px;
		align-content: start;
	}
	.zones.dim {
		opacity: 0.55;
	}
	.secthead {
		display: flex;
		align-items: baseline;
		gap: 8px;
		font-size: 12px;
		font-weight: 600;
		letter-spacing: 0.02em;
		text-transform: uppercase;
		padding-top: 4px;
		border-bottom: 1px solid var(--border);
		padding-bottom: 5px;
	}
	.secthead .muted {
		font-weight: 400;
		text-transform: none;
		letter-spacing: 0;
		font-size: 11px;
	}
	.msg.err {
		color: var(--danger);
	}
	.msg.ok {
		color: var(--ok);
	}
	.msg {
		font-size: 13px;
	}
</style>
