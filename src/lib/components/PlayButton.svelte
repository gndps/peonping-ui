<script lang="ts">
	import { player } from '$lib/stores/player.svelte';

	let { url, title = 'Play' }: { url: string; title?: string } = $props();
	let playing = $derived(player.current === url);
</script>

<button
	class="sm ghost play"
	class:playing
	title={title}
	aria-label={title}
	onclick={(e) => {
		e.stopPropagation();
		player.toggle(url);
	}}
>
	{playing ? '❚❚' : '▶'}
</button>

<style>
	.play {
		width: 28px;
		text-align: center;
		flex: 0 0 auto;
	}
	.play.playing {
		color: var(--accent);
		border-color: var(--accent);
	}
</style>
