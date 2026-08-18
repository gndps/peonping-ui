// Resolve peon-ping locations and the peon CLI entrypoint.
import { homedir } from 'node:os';
import { join } from 'node:path';
import { existsSync, mkdirSync } from 'node:fs';

/** ~/.claude (or $CLAUDE_CONFIG_DIR) */
export function claudeConfigDir(): string {
	return process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude');
}

/** The user-scope Claude Code settings file the fine-hook router registers itself in. */
export function claudeSettingsPath(): string {
	return join(claudeConfigDir(), 'settings.json');
}

/** This app's own home dir (router script, fine-hook config, default snippet library). */
export function peonpingHome(): string {
	return process.env.PEONPING_HOME || join(homedir(), '.peonping');
}

export function routerScriptPath(): string {
	return join(peonpingHome(), 'hooks', 'peonping-router.sh');
}

export function fineHooksConfigPath(): string {
	return join(peonpingHome(), 'fine-hooks.json');
}

/** The peon-ping install/home directory. */
export function peonDir(): string {
	// Explicit override wins (mirrors peon.sh's CLAUDE_PEON_DIR).
	if (process.env.CLAUDE_PEON_DIR && existsSync(process.env.CLAUDE_PEON_DIR)) {
		return process.env.CLAUDE_PEON_DIR;
	}
	const hooksDir = join(claudeConfigDir(), 'hooks', 'peon-ping');
	if (existsSync(hooksDir)) return hooksDir;
	// Fallbacks used by peon.sh when hooks dir is absent.
	return join(homedir(), '.openpeon');
}

export function packsDir(): string {
	return join(peonDir(), 'packs');
}

export function packDir(name: string): string {
	return join(packsDir(), name);
}

export function configPath(): string {
	return join(peonDir(), 'config.json');
}

export function statePath(): string {
	return join(peonDir(), '.state.json');
}

/** The peon CLI script (invoked as `bash <script>`). */
export function peonScript(): string {
	return join(peonDir(), 'peon.sh');
}

import { resolve, isAbsolute } from 'node:path';

/** Default library folder, used when the client hasn't chosen one. Auto-created. */
export function defaultLibDir(): string {
	return process.env.PEONPING_LIB_DIR || join(homedir(), '.peonping', 'local_lib');
}

/**
 * Resolve + validate the library directory (sent per-request via the `x-lib-dir` header).
 * When absent, falls back to the default folder and creates it. A client-chosen folder must
 * already exist (it comes from the native picker); the default is created on demand.
 */
export function resolveLibDir(raw: string | null | undefined): string {
	const usingDefault = !raw || !raw.trim();
	const chosen = usingDefault ? defaultLibDir() : (raw as string);
	const dir = chosen.startsWith('~') ? join(homedir(), chosen.slice(1)) : chosen;
	if (!isAbsolute(dir)) throw Object.assign(new Error('Library path must be absolute.'), { status: 400 });
	const abs = resolve(dir);
	if (!existsSync(abs)) {
		if (usingDefault) {
			mkdirSync(abs, { recursive: true });
		} else {
			throw Object.assign(new Error(`Library folder not found: ${abs}`), { status: 400 });
		}
	}
	return abs;
}

/** Guard a relative path against traversal, returning the resolved absolute path inside root. */
export function safeJoin(root: string, rel: string): string {
	const abs = resolve(root, rel);
	if (abs !== root && !abs.startsWith(root + '/')) {
		throw Object.assign(new Error('Path escapes the library folder.'), { status: 400 });
	}
	return abs;
}

export const REGISTRY_URL = 'https://peonping.github.io/registry/index.json';

export function rawGithubUrl(repo: string, ref: string, path: string, file: string): string {
	const base = `https://raw.githubusercontent.com/${repo}/${ref}`;
	const dir = path && path !== '.' ? `/${path.replace(/^\/+|\/+$/g, '')}` : '';
	const encoded = file
		.split('/')
		.map((seg) => encodeURIComponent(seg))
		.join('/');
	return `${base}${dir}/${encoded}`;
}
