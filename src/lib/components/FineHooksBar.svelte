<script lang="ts">
	import { fineHooks } from '$lib/stores/finehooks.svelte';

	let st = $derived(fineHooks.status);
	let inheritVolume = $derived(st ? st.config.volume === null : true);
</script>

<div class="bar card" class:on={fineHooks.active}>
	<div class="row">
		<div class="lead">
			<strong>Fine-grained hooks</strong>
			{#if fineHooks.active}
				<span class="badge ok">router active</span>
			{:else}
				<span class="badge">not installed</span>
			{/if}
		</div>
		<div class="acts">
			{#if fineHooks.active}
				<button class="ghost danger" disabled={fineHooks.busy} onclick={() => fineHooks.disable()}>
					Disable
				</button>
			{:else}
				<button class="primary" disabled={fineHooks.busy} onclick={() => fineHooks.install()}>
					{fineHooks.busy ? 'Installing…' : 'Install router'}
				</button>
			{/if}
		</div>
	</div>

	<p class="muted why">
		peon-ping folds every agent event into its seven categories — <code>Stop</code>,
		<code>SubagentStop</code>
		and idle-prompt notifications all sound as <code>task.complete</code>. These hooks are routed by
		a small companion script this app installs at
		<code>~/.peonping/hooks/</code>, registered in <code>~/.claude/settings.json</code> alongside
		peon's own entries. Sounds come from the same pack; peon's volume, mute and
		<code>peon pause</code> still apply.
	</p>

	{#if fineHooks.error}
		<div class="err">{fineHooks.error}</div>
	{/if}

	{#if st && fineHooks.active}
		<div class="opts">
			<label class="opt">
				<input
					type="checkbox"
					checked={st.config.skipInsideSubagent}
					disabled={fineHooks.busy}
					onchange={(e) => fineHooks.setSkipInsideSubagent(e.currentTarget.checked)}
				/>
				<span>Ignore tool events fired inside a subagent</span>
			</label>
			<label class="opt">
				<input
					type="checkbox"
					checked={inheritVolume}
					disabled={fineHooks.busy}
					onchange={(e) => fineHooks.setVolume(e.currentTarget.checked ? null : 0.5)}
				/>
				<span>Use peon's volume</span>
			</label>
			{#if !inheritVolume}
				<label class="opt vol">
					<input
						type="range"
						min="0"
						max="1"
						step="0.05"
						value={st.config.volume ?? 0.5}
						disabled={fineHooks.busy}
						onchange={(e) => fineHooks.setVolume(Number(e.currentTarget.value))}
					/>
					<span class="muted">{Math.round((st.config.volume ?? 0.5) * 100)}%</span>
				</label>
			{/if}
		</div>

		{#if st.suppressSubagentComplete}
			<div class="note muted">
				peon's <code>suppress_subagent_complete</code> is on — <code>task.complete</code> now means
				<em>the main agent finished the whole turn</em>.
			</div>
		{/if}
	{/if}
</div>

<style>
	.bar {
		padding: 10px 12px;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.bar.on {
		border-color: var(--accent-2);
	}
	.row {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
	}
	.lead {
		display: flex;
		align-items: center;
		gap: 6px;
	}
	.badge.ok {
		color: var(--ok);
	}
	.why {
		font-size: 11px;
		line-height: 1.5;
		margin: 0;
	}
	.why code {
		font-size: 10px;
	}
	.opts {
		display: flex;
		gap: 14px;
		flex-wrap: wrap;
		font-size: 12px;
	}
	.opt {
		display: flex;
		align-items: center;
		gap: 5px;
		cursor: pointer;
	}
	.opt.vol {
		gap: 8px;
	}
	.opt.vol input {
		width: 120px;
	}
	.note {
		font-size: 11px;
		line-height: 1.4;
	}
	.err {
		font-size: 12px;
		color: var(--danger);
	}
</style>
