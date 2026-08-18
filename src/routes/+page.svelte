<script lang="ts">
	import type { InstalledPack, LibrarySound } from '$lib/types';
	import { api } from '$lib/api';
	import { editor } from '$lib/stores/editor.svelte';
	import SoundLibrary from '$lib/components/SoundLibrary.svelte';
	import PackEditor from '$lib/components/PackEditor.svelte';
	import PacksManager from '$lib/components/PacksManager.svelte';
	import RegistryBrowser from '$lib/components/RegistryBrowser.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { fineHooks } from '$lib/stores/finehooks.svelte';

	let tab = $state<'builder' | 'registry'>('builder');
	let packs = $state<InstalledPack[]>([]);
	let sounds = $state<LibrarySound[]>([]);
	let volume = $state(0.5);
	let loadError = $state('');

	async function refresh() {
		try {
			const [p, s, c] = await Promise.all([api.packs(), api.sounds(), api.config()]);
			packs = p;
			sounds = s;
			volume = c.volume;
			loadError = '';
		} catch (e) {
			loadError = e instanceof Error ? e.message : String(e);
		}
	}

	async function initLibDir() {
		if (settings.libDir) return;
		try {
			const p = await api.defaultLibraryFolder();
			if (p) settings.setLibDir(p);
		} catch {
			/* library features will show their own errors */
		}
	}

	$effect(() => {
		settings.load();
		initLibDir();
		refresh();
		fineHooks.load();
	});
</script>

<div class="app">
	<header>
		<div class="brand">
			<span class="logo">🔨</span>
			<div>
				<div class="t">PeonPing UI</div>
				<div class="s muted">Browse, mix, edit &amp; install OpenPeon sound packs</div>
			</div>
		</div>
		<nav>
			<button class:sel={tab === 'builder'} onclick={() => (tab = 'builder')}>Builder</button>
			<button class:sel={tab === 'registry'} onclick={() => (tab = 'registry')}>Registry</button>
		</nav>
	</header>

	{#if loadError}
		<div class="banner err">
			{loadError} — is peon-ping installed at ~/.claude/hooks/peon-ping?
		</div>
	{/if}

	{#if tab === 'builder'}
		<div class="three">
			<aside class="pane left card"><SoundLibrary packSounds={sounds} /></aside>
			<section class="pane mid"><PackEditor onsaved={refresh} /></section>
			<aside class="pane right card">
				<PacksManager {packs} {volume} onchanged={refresh} />
			</aside>
		</div>
	{:else}
		<div class="regwrap">
			<RegistryBrowser oninstalled={refresh} />
		</div>
	{/if}
</div>

<style>
	.app {
		height: 100vh;
		display: flex;
		flex-direction: column;
		padding: 12px;
		gap: 12px;
	}
	header {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}
	.brand {
		display: flex;
		gap: 10px;
		align-items: center;
	}
	.logo {
		font-size: 26px;
	}
	.t {
		font-weight: 700;
		font-size: 16px;
	}
	.s {
		font-size: 12px;
	}
	nav {
		display: flex;
		gap: 6px;
	}
	nav button.sel {
		background: var(--accent);
		color: #1a1300;
		border-color: var(--accent);
		font-weight: 600;
	}
	.three {
		flex: 1;
		min-height: 0;
		display: grid;
		grid-template-columns: 300px 1fr 320px;
		gap: 12px;
	}
	.pane {
		min-height: 0;
		overflow: hidden;
	}
	.mid {
		min-width: 0;
	}
	.regwrap {
		flex: 1;
		min-height: 0;
		overflow: hidden;
	}
	.banner.err {
		background: rgba(239, 83, 80, 0.12);
		border: 1px solid rgba(239, 83, 80, 0.4);
		color: var(--danger);
		padding: 8px 12px;
		border-radius: 8px;
		font-size: 13px;
	}
</style>
