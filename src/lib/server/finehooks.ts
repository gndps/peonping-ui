// Install / configure the fine-grained hook router.
//
// peon.sh routes every agent hook into seven fixed CESP categories, so distinct
// Claude Code events (Stop, SubagentStop, an idle-prompt Notification) all sound
// the same. Rather than fork peon, this module installs a small companion router
// (hooks/peonping-router.sh) and registers it in ~/.claude/settings.json on the
// hooks peon either ignores outright or can be told to hand over. The extra
// categories live in the same openpeon.json — peon skips manifest categories it
// doesn't recognise, so packs stay CESP-valid and installable either way.
import { chmod, copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname } from 'node:path';
import routerSource from '../../../hooks/peonping-router.sh?raw';
import {
	FINE_CATEGORIES,
	FINE_DEFAULT_MIN_GAP,
	type FineCategory,
	type FineHooksConfig,
	type FineHooksStatus
} from '$lib/types';
import {
	claudeSettingsPath,
	configPath,
	fineHooksConfigPath,
	peonpingHome,
	routerScriptPath
} from './paths';
import { readConfig } from './config';

/** Matched against a hook command string to find (and replace) our own entries. */
const ROUTER_MARKER = 'peonping-router.sh';

const TOOL_MATCHERS: Record<string, string[]> = {
	'tool.bash': ['Bash', 'BashOutput'],
	'tool.edit': ['Edit', 'Write', 'MultiEdit', 'NotebookEdit'],
	'tool.web': ['WebFetch', 'WebSearch'],
	'tool.plan': ['ExitPlanMode']
};

/** Fine category -> the Claude Code hook event it must be registered under. */
const EVENT_FOR: Record<FineCategory, string> = {
	'prompt.submit': 'UserPromptSubmit',
	'subagent.start': 'SubagentStart',
	'subagent.complete': 'SubagentStop',
	'tool.bash': 'PostToolUse',
	'tool.edit': 'PostToolUse',
	'tool.web': 'PostToolUse',
	'tool.plan': 'PostToolUse',
	'todo.complete': 'TaskCompleted',
	'context.compacted': 'SessionStart',
	'session.end': 'SessionEnd'
};

export function defaultFineConfig(): FineHooksConfig {
	const categories: Record<string, boolean> = {};
	const minGapSeconds: Record<string, number> = {};
	for (const c of FINE_CATEGORIES) {
		categories[c] = false;
		minGapSeconds[c] = FINE_DEFAULT_MIN_GAP[c];
	}
	return { version: 1, enabled: true, volume: null, skipInsideSubagent: true, categories, minGapSeconds };
}

export async function readFineConfig(): Promise<FineHooksConfig> {
	const base = defaultFineConfig();
	try {
		const raw = JSON.parse(await readFile(fineHooksConfigPath(), 'utf8')) as Partial<FineHooksConfig>;
		return {
			version: 1,
			enabled: raw.enabled !== false,
			volume: typeof raw.volume === 'number' ? raw.volume : null,
			skipInsideSubagent: raw.skipInsideSubagent !== false,
			categories: { ...base.categories, ...(raw.categories ?? {}) },
			minGapSeconds: { ...base.minGapSeconds, ...(raw.minGapSeconds ?? {}) }
		};
	} catch {
		return base;
	}
}

async function writeFineConfig(cfg: FineHooksConfig): Promise<void> {
	await mkdir(peonpingHome(), { recursive: true });
	await writeFile(fineHooksConfigPath(), JSON.stringify(cfg, null, 2) + '\n');
}

/* ------------------------------------------------------------------ router */

/** Write the router script to ~/.peonping/hooks and make it executable. */
async function installRouter(): Promise<void> {
	const dest = routerScriptPath();
	await mkdir(dirname(dest), { recursive: true });
	await writeFile(dest, routerSource);
	await chmod(dest, 0o755);
}

/* ---------------------------------------------------------- settings.json */

type HookCommand = { type: string; command: string; timeout?: number; async?: boolean };
type HookEntry = { matcher?: string; hooks: HookCommand[] };
type Settings = { hooks?: Record<string, HookEntry[]>; [k: string]: unknown };

async function readSettings(): Promise<Settings> {
	try {
		const raw = await readFile(claudeSettingsPath(), 'utf8');
		const parsed = JSON.parse(raw) as unknown;
		return parsed && typeof parsed === 'object' ? (parsed as Settings) : {};
	} catch {
		return {};
	}
}

function isOurs(entry: HookEntry): boolean {
	return (entry.hooks ?? []).some((h) => (h.command ?? '').includes(ROUTER_MARKER));
}

/** The minimal set of hook registrations the current config needs. */
function desiredEntries(cfg: FineHooksConfig): Record<string, HookEntry> {
	const cmd = routerScriptPath();
	const out: Record<string, HookEntry> = {};
	if (!cfg.enabled) return out;

	const enabled = FINE_CATEGORIES.filter((c) => cfg.categories[c]);
	const toolTools = enabled.flatMap((c) => TOOL_MATCHERS[c] ?? []);

	for (const cat of enabled) {
		const event = EVENT_FOR[cat];
		if (event === 'PostToolUse') continue; // handled once, below
		out[event] = {
			matcher: '',
			hooks: [{ type: 'command', command: cmd, timeout: 10, async: true }]
		};
	}
	if (toolTools.length) {
		out.PostToolUse = {
			// Narrow to the tools actually mapped, so unrelated tool calls never
			// pay for a router process.
			matcher: toolTools.join('|'),
			hooks: [{ type: 'command', command: cmd, timeout: 10, async: true }]
		};
	}
	return out;
}

/**
 * Rewrite our entries in ~/.claude/settings.json, leaving every other hook
 * (peon-ping's own, and anything else the user runs) untouched.
 */
async function syncSettings(cfg: FineHooksConfig): Promise<void> {
	const path = claudeSettingsPath();
	const settings = await readSettings();

	// One-time backup before we ever touch the user's settings.
	const backup = `${path}.peonping-ui.bak`;
	if (existsSync(path) && !existsSync(backup)) {
		await copyFile(path, backup);
	}

	const hooks: Record<string, HookEntry[]> = { ...(settings.hooks ?? {}) };
	// Drop every previous registration of ours, then re-add what's wanted now.
	for (const event of Object.keys(hooks)) {
		const kept = (hooks[event] ?? []).filter((e) => !isOurs(e));
		if (kept.length) hooks[event] = kept;
		else delete hooks[event];
	}
	for (const [event, entry] of Object.entries(desiredEntries(cfg))) {
		hooks[event] = [...(hooks[event] ?? []), entry];
	}

	settings.hooks = hooks;
	await mkdir(dirname(path), { recursive: true });
	await writeFile(path, JSON.stringify(settings, null, 2) + '\n');
}

async function isRegistered(): Promise<boolean> {
	const settings = await readSettings();
	return Object.values(settings.hooks ?? {}).some((entries) => entries.some(isOurs));
}

/* ------------------------------------------------------------ peon config */

/**
 * peon-ping also fires task.complete on SubagentStop. There is no `peon config
 * set` for this key (it is config.json-only; `peon status` merely reports it),
 * so it is written directly. It has no adapter-sync implications, unlike
 * default_pack / volume, which still go through the CLI.
 */
async function setSuppressSubagentComplete(value: boolean): Promise<void> {
	const path = configPath();
	if (!existsSync(path)) return;
	let cfg: Record<string, unknown>;
	try {
		cfg = JSON.parse(await readFile(path, 'utf8')) as Record<string, unknown>;
	} catch {
		return;
	}
	if (cfg.suppress_subagent_complete === value) return;
	cfg.suppress_subagent_complete = value;
	await writeFile(path, JSON.stringify(cfg, null, 2) + '\n');
}

/* ----------------------------------------------------------------- public */

export async function status(): Promise<FineHooksStatus> {
	const [cfg, registered, peon] = await Promise.all([
		readFineConfig(),
		isRegistered(),
		readConfig()
	]);
	return {
		installed: existsSync(routerScriptPath()),
		registered,
		routerPath: routerScriptPath(),
		settingsPath: claudeSettingsPath(),
		configPath: fineHooksConfigPath(),
		config: cfg,
		suppressSubagentComplete: peon.suppress_subagent_complete === true,
		peonCategories: (peon.categories ?? {}) as Record<string, boolean>
	};
}

/** Install (or re-sync) the router with the given config. Idempotent. */
export async function apply(next: Partial<FineHooksConfig>): Promise<FineHooksStatus> {
	const current = await readFineConfig();
	const cfg: FineHooksConfig = {
		version: 1,
		enabled: next.enabled ?? current.enabled,
		volume: next.volume === undefined ? current.volume : next.volume,
		skipInsideSubagent: next.skipInsideSubagent ?? current.skipInsideSubagent,
		categories: { ...current.categories, ...(next.categories ?? {}) },
		minGapSeconds: { ...current.minGapSeconds, ...(next.minGapSeconds ?? {}) }
	};

	await installRouter();
	await writeFineConfig(cfg);
	await syncSettings(cfg);
	// Hand SubagentStop over to the router only while we're actually voicing it.
	await setSuppressSubagentComplete(cfg.enabled && cfg.categories['subagent.complete'] === true);

	return status();
}

/**
 * Unregister the router and give SubagentStop back to peon-ping. The script and
 * the per-category mapping stay on disk so re-enabling restores the old setup.
 */
export async function uninstall(): Promise<FineHooksStatus> {
	const cfg: FineHooksConfig = { ...(await readFineConfig()), enabled: false };
	await writeFineConfig(cfg);
	await syncSettings(cfg);
	await setSuppressSubagentComplete(false);
	return status();
}
