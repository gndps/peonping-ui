<script lang="ts">
	import { api, type Voice } from '$lib/api';
	import { settings } from '$lib/stores/settings.svelte';
	import { player } from '$lib/stores/player.svelte';
	import PlayButton from './PlayButton.svelte';

	let { folders, onclose, onsaved }: { folders: string[]; onclose: () => void; onsaved: () => void } =
		$props();

	let keyInput = $state(settings.elevenLabsKey);
	let hasKey = $derived(!!settings.elevenLabsKey);

	let mode = $state<'mine' | 'explore'>('mine');
	let voices = $state<Voice[]>([]);
	let loading = $state(false);
	let error = $state('');

	// explore filters
	let search = $state('');
	let language = $state('');
	let gender = $state('');
	let category = $state('');

	let selected = $state<Voice | null>(null);
	let text = $state('Work complete.');
	let model = $state('eleven_multilingual_v2');
	let generating = $state(false);
	let genUrl = $state<string | null>(null);
	let genBlob: Blob | null = null;
	let saveName = $state('tts');
	let saveFolder = $state('tts');
	let saving = $state(false);
	let saved = $state('');
	let adding = $state(false);

	function saveKey() {
		settings.setKey(keyInput);
		if (settings.elevenLabsKey) load();
	}

	async function load() {
		if (!settings.elevenLabsKey) return;
		loading = true;
		error = '';
		try {
			if (mode === 'mine') {
				voices = await api.ttsVoices();
			} else {
				const r = await api.ttsShared({ search, language, gender, category, page_size: '30' });
				voices = r.voices;
			}
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
			voices = [];
		} finally {
			loading = false;
		}
	}

	// initial + on mode change
	let firstLoad = $state(true);
	$effect(() => {
		mode;
		if (hasKey && firstLoad) {
			firstLoad = false;
			load();
		}
	});

	function switchMode(m: 'mine' | 'explore') {
		mode = m;
		selected = null;
		load();
	}

	function previewUrl(v: Voice): string | null {
		return v.preview_url ? `/api/tts/preview?url=${encodeURIComponent(v.preview_url)}` : null;
	}

	async function addVoice(v: Voice) {
		if (!v.public_owner_id) return;
		adding = true;
		error = '';
		try {
			const newId = await api.ttsAdd(v.public_owner_id, v.voice_id, v.name);
			selected = { ...v, voice_id: newId, owned: true };
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		} finally {
			adding = false;
		}
	}

	async function generate() {
		if (!selected) return;
		generating = true;
		error = '';
		saved = '';
		try {
			genBlob = await api.ttsGenerate(selected.voice_id, text, model);
			if (genUrl) URL.revokeObjectURL(genUrl);
			genUrl = URL.createObjectURL(genBlob);
			player.toggle(genUrl);
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		} finally {
			generating = false;
		}
	}

	async function saveToLib() {
		if (!genBlob) return;
		saving = true;
		error = '';
		try {
			const name = (saveName || 'tts').replace(/[^a-zA-Z0-9._-]+/g, '-') + '.mp3';
			const r = await api.saveToLibrary(genBlob, name, saveFolder);
			saved = `Saved ${r.relPath}`;
			onsaved();
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		} finally {
			saving = false;
		}
	}

	let filteredMine = $derived(
		mode === 'mine' && search.trim()
			? voices.filter((v) =>
					`${v.name} ${v.description ?? ''} ${Object.values(v.labels ?? {}).join(' ')}`
						.toLowerCase()
						.includes(search.toLowerCase())
				)
			: voices
	);
</script>

<div class="backdrop" role="button" tabindex="0" onclick={onclose} onkeydown={(e) => e.key === 'Escape' && onclose()}>
	<div class="modal card" role="dialog" aria-modal="true" tabindex="-1" onclick={(e) => e.stopPropagation()} onkeydown={(e) => e.stopPropagation()}>
		<div class="mhead">
			<strong>ElevenLabs Text-to-Speech</strong>
			<button class="sm ghost" onclick={onclose}>✕</button>
		</div>

		{#if !hasKey}
			<div class="keybox card">
				<p class="muted">Enter your ElevenLabs API key. It's stored only in this browser (localStorage) and sent per-request.</p>
				<div class="row">
					<input type="password" placeholder="sk-…" bind:value={keyInput} />
					<button class="primary" onclick={saveKey}>Save key</button>
				</div>
			</div>
		{:else}
			<div class="toolbar">
				<div class="tabs">
					<button class:sel={mode === 'mine'} onclick={() => switchMode('mine')}>My voices</button>
					<button class:sel={mode === 'explore'} onclick={() => switchMode('explore')}>Explore library</button>
				</div>
				<div class="spacer"></div>
				<button class="sm ghost" title="Change key" onclick={() => { settings.clearKey(); keyInput = ''; }}>Change key</button>
			</div>

			<div class="filters">
				<input placeholder="Search…" bind:value={search} onkeydown={(e) => e.key === 'Enter' && load()} />
				{#if mode === 'explore'}
					<input placeholder="Language (e.g. en)" bind:value={language} style="max-width:130px" />
					<select bind:value={gender}>
						<option value="">Any gender</option>
						<option value="male">Male</option>
						<option value="female">Female</option>
						<option value="neutral">Neutral</option>
					</select>
					<input placeholder="Use case / category" bind:value={category} style="max-width:170px" />
					<button class="ghost" onclick={load}>Apply</button>
				{/if}
			</div>

			{#if error}<div class="err">{error}</div>{/if}

			<div class="body">
				<div class="voices">
					{#if loading}
						<div class="muted pad">Loading voices…</div>
					{:else}
						{#each filteredMine as v (v.voice_id + (v.public_owner_id ?? ''))}
							<div class="voice" class:sel={selected?.voice_id === v.voice_id}>
								{#if previewUrl(v)}<PlayButton url={previewUrl(v)!} title="Preview" />{/if}
								<button class="vpick" onclick={() => (selected = v)}>
									<div class="vname">{v.name} {#if !v.owned}<span class="badge">library</span>{/if}</div>
									<div class="vmeta muted">
										{[v.language, v.labels?.gender, v.labels?.accent, v.labels?.use_case].filter(Boolean).join(' · ')}
									</div>
								</button>
							</div>
						{/each}
						{#if !filteredMine.length}<div class="muted pad">No voices.</div>{/if}
					{/if}
				</div>

				<div class="genarea">
					{#if selected}
						<div class="sel-title">{selected.name}</div>
						{#if !selected.owned}
							<div class="notice">This is a library voice. Free plans can't generate with it directly — add it to your account first.
								<button class="sm primary" disabled={adding} onclick={() => addVoice(selected!)}>{adding ? 'Adding…' : 'Add to my voices'}</button>
							</div>
						{/if}
						<label class="fld">Text
							<textarea rows="3" bind:value={text}></textarea>
						</label>
						<label class="fld">Model
							<select bind:value={model}>
								<option value="eleven_multilingual_v2">Multilingual v2</option>
								<option value="eleven_turbo_v2_5">Turbo v2.5</option>
								<option value="eleven_flash_v2_5">Flash v2.5</option>
							</select>
						</label>
						<button class="primary" disabled={generating || !text.trim()} onclick={generate}>{generating ? 'Generating…' : 'Generate'}</button>

						{#if genUrl}
							<div class="genresult card">
								<div class="row">
									<PlayButton url={genUrl} title="Play generated" />
									<span class="muted">Generated preview</span>
								</div>
								<div class="times">
									<label class="fld">Name <input bind:value={saveName} /></label>
									<label class="fld">Folder <input bind:value={saveFolder} list="tts-folders" /></label>
									<datalist id="tts-folders">{#each folders as f (f)}<option value={f}></option>{/each}</datalist>
								</div>
								<button class="primary" disabled={saving} onclick={saveToLib}>{saving ? 'Saving…' : 'Save to library'}</button>
								{#if saved}<div class="ok">{saved}</div>{/if}
							</div>
						{/if}
					{:else}
						<div class="muted pad">Select a voice to generate speech.</div>
					{/if}
				</div>
			</div>
		{/if}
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
		width: min(900px, 94vw);
		max-height: 92vh;
		padding: 16px;
		display: flex;
		flex-direction: column;
		gap: 10px;
		box-shadow: var(--shadow);
	}
	.mhead {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}
	.keybox {
		padding: 16px;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.toolbar {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.tabs {
		display: flex;
		gap: 6px;
	}
	.tabs button.sel {
		background: var(--accent);
		color: #1a1300;
		border-color: var(--accent);
		font-weight: 600;
	}
	.spacer {
		flex: 1;
	}
	.filters {
		display: flex;
		gap: 8px;
		flex-wrap: wrap;
	}
	.filters input {
		max-width: 240px;
	}
	.filters select {
		width: auto;
	}
	.body {
		display: grid;
		grid-template-columns: 1fr 300px;
		gap: 12px;
		min-height: 0;
		overflow: hidden;
	}
	.voices {
		overflow-y: auto;
		max-height: 56vh;
		display: flex;
		flex-direction: column;
		gap: 4px;
		padding-right: 4px;
	}
	.voice {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 4px 6px;
		border: 1px solid transparent;
		border-radius: 8px;
	}
	.voice.sel {
		border-color: var(--accent);
		background: rgba(244, 185, 66, 0.06);
	}
	.vpick {
		flex: 1;
		text-align: left;
		background: transparent;
		border: none;
		min-width: 0;
	}
	.vname {
		display: flex;
		gap: 6px;
		align-items: center;
	}
	.vmeta {
		font-size: 11px;
	}
	.genarea {
		border-left: 1px solid var(--border);
		padding-left: 12px;
		display: flex;
		flex-direction: column;
		gap: 8px;
		overflow-y: auto;
	}
	.sel-title {
		font-weight: 600;
	}
	.notice {
		font-size: 12px;
		color: var(--accent);
		background: rgba(244, 185, 66, 0.08);
		border: 1px solid rgba(244, 185, 66, 0.3);
		border-radius: 8px;
		padding: 8px;
		display: flex;
		flex-direction: column;
		gap: 6px;
		align-items: flex-start;
	}
	.fld {
		display: flex;
		flex-direction: column;
		gap: 3px;
		font-size: 12px;
		color: var(--muted);
	}
	.genresult {
		padding: 10px;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.times {
		display: flex;
		gap: 8px;
	}
	.pad {
		padding: 24px;
		text-align: center;
	}
	.err {
		color: var(--danger);
		font-size: 13px;
	}
	.ok {
		color: var(--ok);
		font-size: 12px;
	}
</style>
