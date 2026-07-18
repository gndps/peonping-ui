<script lang="ts">
	import { api, type YtResult } from '$lib/api';
	import { youtubeId } from '$lib/util';
	import YouTubeClipDialog from './YouTubeClipDialog.svelte';

	let { folders, onclose, onsaved }: { folders: string[]; onclose: () => void; onsaved: () => void } =
		$props();

	let query = $state('');
	let pasteUrl = $state('');
	let results = $state<YtResult[]>([]);
	let searching = $state(false);
	let error = $state('');

	// the video currently open in the interactive clip dialog
	let clipTarget = $state<{ url: string; id: string; title: string } | null>(null);

	async function search() {
		if (!query.trim()) return;
		searching = true;
		error = '';
		try {
			results = await api.ytSearch(query.trim(), 12);
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		} finally {
			searching = false;
		}
	}

	function openClip(url: string, id: string, title: string) {
		error = '';
		clipTarget = { url, id, title };
	}

	function clipPasted() {
		const id = youtubeId(pasteUrl.trim());
		if (!id) {
			error = "That doesn't look like a YouTube URL or video ID.";
			return;
		}
		openClip(pasteUrl.trim(), id, 'Pasted video');
	}

	function fmtDur(s?: number): string {
		if (!s) return '';
		const m = Math.floor(s / 60);
		const sec = Math.floor(s % 60);
		return `${m}:${sec.toString().padStart(2, '0')}`;
	}
</script>

<div class="backdrop" role="button" tabindex="0" onclick={onclose} onkeydown={(e) => e.key === 'Escape' && onclose()}>
	<div class="modal card" role="dialog" aria-modal="true" tabindex="-1" onclick={(e) => e.stopPropagation()} onkeydown={(e) => e.stopPropagation()}>
		<div class="mhead">
			<strong>Clip audio from YouTube</strong>
			<button class="sm ghost" onclick={onclose}>✕</button>
		</div>

		<form class="paste" onsubmit={(e) => { e.preventDefault(); clipPasted(); }}>
			<input placeholder="Paste a YouTube URL or video ID…" bind:value={pasteUrl} />
			<button class="primary" type="submit" disabled={!pasteUrl.trim()}>Clip URL</button>
		</form>

		<div class="or muted"><span>or search</span></div>

		<form class="searchbar" onsubmit={(e) => { e.preventDefault(); search(); }}>
			<input placeholder="Search YouTube…" bind:value={query} />
			<button class="ghost" type="submit" disabled={searching}>{searching ? 'Searching…' : 'Search'}</button>
		</form>

		{#if error}<div class="err">{error}</div>{/if}

		<div class="results">
			{#each results as r (r.id)}
				<div class="res">
					{#if r.thumbnail}<img src={r.thumbnail} alt="" />{/if}
					<div class="rinfo">
						<div class="rt">{r.title}</div>
						<div class="rc muted">{r.channel ?? ''} {r.durationSeconds ? '· ' + fmtDur(r.durationSeconds) : ''}</div>
					</div>
					<button class="sm primary" onclick={() => openClip(r.url, r.id, r.title)}>Clip</button>
				</div>
			{/each}
			{#if !results.length && !searching}<div class="muted pad">Paste a URL above, or search to find videos.</div>{/if}
		</div>
	</div>
</div>

{#if clipTarget}
	<YouTubeClipDialog
		videoUrl={clipTarget.url}
		videoId={clipTarget.id}
		title={clipTarget.title}
		{folders}
		onclose={() => (clipTarget = null)}
		onsaved={onsaved}
	/>
{/if}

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
		width: min(720px, 94vw);
		max-height: 90vh;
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
	.paste,
	.searchbar {
		display: flex;
		gap: 8px;
	}
	.or {
		display: flex;
		align-items: center;
		text-align: center;
		font-size: 11px;
		text-transform: uppercase;
		letter-spacing: 0.08em;
	}
	.or::before,
	.or::after {
		content: '';
		flex: 1;
		border-top: 1px solid var(--border);
		margin: 0 8px;
	}
	.results {
		overflow-y: auto;
		max-height: 52vh;
		display: flex;
		flex-direction: column;
		gap: 6px;
		padding-right: 4px;
	}
	.res {
		display: flex;
		gap: 8px;
		align-items: center;
		padding: 6px;
		border: 1px solid var(--border);
		border-radius: 8px;
	}
	.res img {
		width: 96px;
		height: 54px;
		object-fit: cover;
		border-radius: 6px;
		flex: 0 0 auto;
	}
	.rinfo {
		min-width: 0;
		flex: 1;
	}
	.rt {
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
		font-size: 13px;
	}
	.rc {
		font-size: 11px;
	}
	.pad {
		padding: 24px;
		text-align: center;
	}
	.err {
		color: var(--danger);
		font-size: 13px;
	}
</style>
