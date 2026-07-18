// Read-only access to peon-ping config.json (for display). Writes go through the CLI.
import { readFile } from 'node:fs/promises';
import { configPath } from './paths';

export interface PeonConfig {
	default_pack?: string;
	active_pack?: string; // legacy alias
	volume?: number;
	enabled?: boolean;
	categories?: Record<string, boolean>;
	pack_rotation?: string[];
	pack_rotation_mode?: string;
	[key: string]: unknown;
}

export async function readConfig(): Promise<PeonConfig> {
	try {
		const raw = await readFile(configPath(), 'utf8');
		return JSON.parse(raw) as PeonConfig;
	} catch {
		return {};
	}
}

export async function activePackName(): Promise<string | undefined> {
	const cfg = await readConfig();
	return cfg.default_pack ?? cfg.active_pack;
}
