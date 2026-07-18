<script lang="ts">
	import type { LibrarySound } from '$lib/types';
	import { AUDIO_EXTS } from '$lib/types';
	import { fmtBytes } from '$lib/util';
	import { dnd } from '$lib/stores/dnd.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { api, type LibSnippet } from '$lib/api';
	import PlayButton from './PlayButton.svelte';
	import MultiSelect from './MultiSelect.svelte';
	import YouTubeDialog from './YouTubeDialog.svelte';
	import TtsDialog from './TtsDialog.svelte';
	import SnippetEditor from './SnippetEditor.svelte';

	let { packSounds }: { packSounds: LibrarySound[] } = $props();

	let source = $state<'packs' | 'lib'>('packs');
	let query = $state('');
	let selectedPacks = $state<string[]>([]);
	let selectedFolders = $state<string[]>([]);

	// library state
	let libSnippets = $state<LibSnippet[]>([]);
	let libFolders = $state<string[]>([]);
	let libLoading = $state(false);
	let libError = $state('');

	// dialogs
	let showYoutube = $state(false);
	let showTts = $state(false);
	let editing = $state<LibSnippet | null>(null);
	let copyMsg = $state('');
	let fileInput = $state<HTMLInputElement>();
	let importing = $state(false);
	let importMsg = $state('');

	async function refreshLib() {
		if (!settings.libDir) return;
		libLoading = true;
		libError = '';
		try {
			const r = await api.library(true);
			libSnippets = r.snippets;
			libFolders = r.folders;
		} catch (e) {
			libError = e instanceof Error ? e.message : String(e);
		} finally {
			libLoading = false;
		}
	}

	// load library whenever we switch to lib mode or the folder changes
	$effect(() => {
		if (source === 'lib' && settings.libDir) refreshLib();
	});

	async function chooseFolder() {
		try {
			const path = await api.chooseLibraryFolder();
			if (path) {
				settings.setLibDir(path);
				await refreshLib();
			}
		} catch (e) {
			libError = e instanceof Error ? e.message : String(e);
		}
	}

	async function copyPath() {
		try {
			await navigator.clipboard.writeText(settings.libDir);
			copyMsg = 'Copied!';
			setTimeout(() => (copyMsg = ''), 1500);
		} catch {
			copyMsg = settings.libDir;
		}
	}

	async function newFolder() {
		const name = prompt('New folder name (can be nested a/b):');
		if (!name?.trim()) return;
		try {
			await api.newFolder(name.trim());
			await refreshLib();
		} catch (e) {
			libError = e instanceof Error ? e.message : String(e);
		}
	}

	async function importFiles(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const files = [...(input.files ?? [])];
		input.value = '';
		if (!files.length) return;
		const ok = files.filter((f) => AUDIO_EXTS.includes(('.' + f.name.split('.').pop()!.toLowerCase()) as (typeof AUDIO_EXTS)[number]));
		const skipped = files.length - ok.length;
		importing = true;
		importMsg = '';
		libError = '';
		try {
			for (const f of ok) await api.saveToLibrary(f, f.name, 'imported');
			await refreshLib();
			importMsg = `Imported ${ok.length} file${ok.length === 1 ? '' : 's'}${skipped ? ` (skipped ${skipped} unsupported)` : ''}.`;
			setTimeout(() => (importMsg = ''), 3000);
		} catch (err) {
			libError = err instanceof Error ? err.message : String(err);
		} finally {
			importing = false;
		}
	}

	async function deleteSnippet(s: LibSnippet) {
		if (!confirm(`Delete "${s.relPath}"?`)) return;
		try {
			await api.deleteSnippet(s.relPath);
			await refreshLib();
		} catch (e) {
			libError = e instanceof Error ? e.message : String(e);
		}
	}

	function snippetToSound(s: LibSnippet): LibrarySound {
		return {
			id: `lib:${s.relPath}`,
			origin: 'lib',
			relPath: s.relPath,
			folder: s.folder,
			basename: s.name,
			label: s.name.replace(/\.[^.]+$/, ''),
			sha256: s.sha256,
			sizeBytes: s.sizeBytes,
			url: s.url
		};
	}

	// ---- packs view ----
	let packOptions = $derived(
		[...new Map(packSounds.map((s) => [s.pack!, s.packDisplayName!])).entries()]
			.sort((a, b) => a[1].localeCompare(b[1]))
			.map(([value, label]) => ({ value, label }))
	);
	let filteredPacks = $derived(
		packSounds.filter((s) => {
			if (selectedPacks.length && !selectedPacks.includes(s.pack!)) return false;
			if (query.trim()) {
				const q = query.toLowerCase();
				if (!s.label.toLowerCase().includes(q) && !s.basename.toLowerCase().includes(q)) return false;
			}
			return true;
		})
	);
	let groupedPacks = $derived.by(() => {
		const m = new Map<string, { display: string; items: LibrarySound[] }>();
		for (const s of filteredPacks) {
			if (!m.has(s.pack!)) m.set(s.pack!, { display: s.packDisplayName!, items: [] });
			m.get(s.pack!)!.items.push(s);
		}
		return [...m.entries()].sort((a, b) => a[1].display.localeCompare(b[1].display));
	});

	// ---- lib view ----
	let folderOptions = $derived(libFolders.map((f) => ({ value: f, label: f })));
	let filteredLib = $derived(
		libSnippets
			.map(snippetToSound)
			.filter((s) => {
				if (selectedFolders.length && !selectedFolders.includes(s.folder || '')) return false;
				if (query.trim()) {
					const q = query.toLowerCase();
					if (!s.label.toLowerCase().includes(q) && !s.basename.toLowerCase().includes(q)) return false;
				}
				return true;
			})
	);
	let groupedLib = $derived.by(() => {
		const m = new Map<string, LibrarySound[]>();
		for (const s of filteredLib) {
			const k = s.folder || '(root)';
			if (!m.has(k)) m.set(k, []);
			m.get(k)!.push(s);
		}
		return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
	});

	let count = $derived(source === 'packs' ? filteredPacks.length : filteredLib.length);
</script>

<div class="lib col">
	<div class="head">
		<strong>Sound library</strong>
		<span class="muted">{count} sounds</span>
	</div>

	<div class="srctoggle">
		<button class:sel={source === 'packs'} onclick={() => (source = 'packs')}>Packs</button>
		<button class:sel={source === 'lib'} onclick={() => (source = 'lib')}>Local library</button>
	</div>

	{#if source === 'packs'}
		<input placeholder="Search label or filename…" bind:value={query} />
		<MultiSelect label="Packs" options={packOptions} bind:selected={selectedPacks} allLabel="All packs" />

		<div class="scroll">
			{#each groupedPacks as [pack, group] (pack)}
				<div class="group">
					<div class="group-head muted">{group.display}</div>
					{#each group.items as s (s.id)}
						<div class="snd" role="button" tabindex="0" draggable="true"
							ondragstart={() => dnd.start({ kind: 'library', sound: s })}
							ondragend={() => dnd.end()} title="Drag onto a hook">
							<PlayButton url={s.url} title={`Play ${s.label}`} />
							<div class="meta">
								<div class="label">{s.label}</div>
								<div class="sub muted">{s.basename} · {fmtBytes(s.sizeBytes)}</div>
							</div>
							<span class="cat muted">{s.category?.split('.')[0]}</span>
						</div>
					{/each}
				</div>
			{/each}
			{#if filteredPacks.length === 0}<div class="muted empty">No sounds match.</div>{/if}
		</div>
	{:else if !settings.libDir}
		<div class="setup card">
			<p>Pick a folder on your machine to hold your audio snippets. It's a plain folder you can manage with git — YouTube clips and TTS output are saved here.</p>
			<button class="primary" onclick={chooseFolder}>Choose library folder…</button>
			{#if libError}<div class="err">{libError}</div>{/if}
		</div>
	{:else}
		<div class="libtools">
			<button class="sm ghost" onclick={newFolder} title="New folder"><i class="fa-solid fa-folder-plus"></i> Folder</button>
			<button class="sm ghost" onclick={() => api.revealLibrary().catch(() => {})} title="Reveal in Finder"><i class="fa-solid fa-folder-open"></i> Finder</button>
			<button class="sm ghost" onclick={copyPath} title="Copy library path"><i class="fa-solid fa-link"></i> {copyMsg || 'Path'}</button>
			<button class="sm ghost" onclick={chooseFolder} title="Change library folder"><i class="fa-solid fa-gear"></i></button>
		</div>

		<div class="sources">
			<button class="source yt" onclick={() => (showYoutube = true)} title="Clip audio from YouTube">
				<i class="fa-brands fa-youtube"></i>
				<span class="s-title">YouTube</span>
				<span class="s-sub">clip audio</span>
			</button>
			<button class="source tts" onclick={() => (showTts = true)} title="Generate speech with ElevenLabs">
				<i class="fa-solid fa-wand-magic-sparkles"></i>
				<span class="s-title">TTS</span>
				<span class="s-sub">ElevenLabs</span>
			</button>
			<button class="source imp" disabled={importing} onclick={() => fileInput?.click()} title="Import audio files (wav / mp3 / ogg)">
				<i class="fa-solid fa-file-arrow-up"></i>
				<span class="s-title">{importing ? 'Importing…' : 'Import'}</span>
				<span class="s-sub">audio files</span>
			</button>
		</div>
		<input
			type="file"
			bind:this={fileInput}
			multiple
			accept=".wav,.mp3,.ogg,audio/*"
			style="display:none"
			onchange={importFiles}
		/>
		{#if importMsg}<div class="ok-msg">{importMsg}</div>{/if}
		<input placeholder="Search snippets…" bind:value={query} />
		<MultiSelect label="Folders" options={folderOptions} bind:selected={selectedFolders} allLabel="All folders" />

		<div class="scroll">
			{#if libLoading}
				<div class="muted empty">Loading…</div>
			{:else}
				{#if libError}<div class="err">{libError}</div>{/if}
				{#each groupedLib as [folder, items] (folder)}
					<div class="group">
						<div class="group-head muted">📁 {folder}</div>
						{#each items as s (s.id)}
							<div class="snd" role="button" tabindex="0" draggable="true"
								ondragstart={() => dnd.start({ kind: 'library', sound: s })}
								ondragend={() => dnd.end()} title="Drag onto a hook">
								<PlayButton url={s.url} title={`Play ${s.label}`} />
								<div class="meta">
									<div class="label">{s.label}</div>
									<div class="sub muted">{s.basename} · {fmtBytes(s.sizeBytes)}</div>
								</div>
								<div class="acts">
									<button class="sm ghost" title="Edit / trim / compress" onclick={() => (editing = libSnippets.find((x) => x.relPath === s.relPath) ?? null)}>✎</button>
									<button class="sm ghost danger" title="Delete" onclick={() => deleteSnippet(libSnippets.find((x) => x.relPath === s.relPath)!)}>✕</button>
								</div>
							</div>
						{/each}
					</div>
				{/each}
				{#if filteredLib.length === 0}<div class="muted empty">No snippets. Add some via YouTube or TTS.</div>{/if}
			{/if}
		</div>
	{/if}
</div>

{#if showYoutube}
	<YouTubeDialog folders={libFolders} onclose={() => (showYoutube = false)} onsaved={refreshLib} />
{/if}
{#if showTts}
	<TtsDialog folders={libFolders} onclose={() => (showTts = false)} onsaved={refreshLib} />
{/if}
{#if editing}
	<SnippetEditor snippet={editing} onclose={() => (editing = null)} onsaved={refreshLib} />
{/if}

<style>
	.lib {
		height: 100%;
		padding: 12px;
		gap: 8px;
		min-height: 0;
	}
	.head {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
	}
	.srctoggle {
		display: flex;
		gap: 4px;
	}
	.srctoggle button {
		flex: 1;
	}
	.srctoggle button.sel {
		background: var(--accent);
		color: #1a1300;
		border-color: var(--accent);
		font-weight: 600;
	}
	.libtools {
		display: flex;
		gap: 4px;
		flex-wrap: wrap;
	}
	.libtools button {
		flex: 1;
		min-width: 0;
	}
	.sources {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 8px;
	}
	.source {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 4px;
		padding: 14px 6px;
		border: 1px solid var(--border);
		border-radius: 10px;
		background: var(--bg-3);
		transition:
			transform 0.1s ease,
			border-color 0.1s ease,
			background 0.1s ease;
	}
	.source:hover:not(:disabled) {
		transform: translateY(-2px);
		border-color: var(--accent);
		background: var(--bg-2);
	}
	.source i {
		font-size: 26px;
		line-height: 1;
	}
	.source.yt i {
		color: #ff0033;
	}
	.source.tts i {
		color: var(--accent-2);
	}
	.source.imp i {
		color: var(--ok);
	}
	.s-title {
		font-weight: 600;
		font-size: 13px;
	}
	.s-sub {
		font-size: 10px;
		color: var(--muted);
	}
	.ok-msg {
		color: var(--ok);
		font-size: 12px;
	}
	.scroll {
		overflow-y: auto;
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
		gap: 10px;
		padding-right: 2px;
	}
	.group-head {
		font-size: 11px;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		margin: 4px 0;
		position: sticky;
		top: 0;
		background: var(--bg-2);
		padding: 2px 0;
	}
	.snd {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 5px 6px;
		border: 1px solid transparent;
		border-radius: 8px;
		cursor: grab;
	}
	.snd:hover {
		background: var(--bg-3);
		border-color: var(--border);
	}
	.meta {
		min-width: 0;
		flex: 1;
	}
	.label {
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.sub {
		font-size: 11px;
	}
	.cat {
		font-size: 10px;
		flex: 0 0 auto;
	}
	.acts {
		display: flex;
		gap: 2px;
		flex: 0 0 auto;
	}
	.setup {
		padding: 16px;
		display: flex;
		flex-direction: column;
		gap: 10px;
		font-size: 13px;
	}
	.empty {
		text-align: center;
		padding: 24px;
	}
	.err {
		color: var(--danger);
		font-size: 12px;
	}
</style>
