// Client-side state for the fine-grained hook router (see src/lib/server/finehooks.ts).
import { api } from '$lib/api';
import { FINE_DEFAULT_MIN_GAP, type FineCategory, type FineHooksStatus } from '$lib/types';

class FineHooks {
	status = $state<FineHooksStatus | null>(null);
	busy = $state(false);
	error = $state('');

	/** True once the router is registered in settings.json and not switched off. */
	get active(): boolean {
		return !!this.status?.registered && this.status.config.enabled;
	}

	enabled(cat: FineCategory): boolean {
		return this.status?.config.categories[cat] ?? false;
	}

	minGap(cat: FineCategory): number {
		return this.status?.config.minGapSeconds[cat] ?? FINE_DEFAULT_MIN_GAP[cat];
	}

	/** Any fine category the user has mapped a sound to but not switched on. */
	get anyEnabled(): boolean {
		const cats = this.status?.config.categories ?? {};
		return Object.values(cats).some(Boolean);
	}

	async load() {
		try {
			this.status = await api.fineHooks();
			this.error = '';
		} catch (e) {
			this.error = e instanceof Error ? e.message : String(e);
		}
	}

	private async send(body: Record<string, unknown>) {
		this.busy = true;
		try {
			this.status = await api.setFineHooks(body);
			this.error = '';
		} catch (e) {
			this.error = e instanceof Error ? e.message : String(e);
		} finally {
			this.busy = false;
		}
	}

	/** Installing writes the router, registers the hooks, and hands over SubagentStop. */
	install() {
		return this.send({ enabled: true });
	}

	disable() {
		return this.send({ action: 'uninstall' });
	}

	toggleCategory(cat: FineCategory, on: boolean) {
		return this.send({ enabled: true, categories: { [cat]: on } });
	}

	setMinGap(cat: FineCategory, seconds: number) {
		return this.send({ minGapSeconds: { [cat]: Math.max(0, seconds) } });
	}

	setSkipInsideSubagent(on: boolean) {
		return this.send({ skipInsideSubagent: on });
	}

	setVolume(v: number | null) {
		return this.send({ volume: v });
	}
}

export const fineHooks = new FineHooks();
