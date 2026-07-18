// Typed wrappers over the peon CLI. All state-changing peon-ping operations
// (activate, install, remove, volume, rotation) flow through here so that peon
// can sync per-IDE adapters — never by hand-editing config.json.
import { execFile } from 'node:child_process';
import { peonScript } from './paths';

export interface PeonResult {
	ok: boolean;
	stdout: string;
	stderr: string;
	code: number | null;
}

/** Run `bash peon.sh <args...>` safely (args are passed as an array, never shell-interpolated). */
export function runPeon(args: string[], opts: { timeoutMs?: number; input?: string } = {}): Promise<PeonResult> {
	const { timeoutMs = 120_000, input } = opts;
	return new Promise((resolve) => {
		const child = execFile(
			'bash',
			[peonScript(), ...args],
			{ timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024, env: process.env },
			(err, stdout, stderr) => {
				const code =
					err && typeof (err as NodeJS.ErrnoException & { code?: number }).code === 'number'
						? ((err as unknown as { code: number }).code ?? null)
						: err
							? 1
							: 0;
				resolve({
					ok: !err,
					stdout: stdout?.toString() ?? '',
					stderr: stderr?.toString() ?? '',
					code
				});
			}
		);
		// Feed confirmation input (e.g. for `packs remove`'s [y/N] prompt), then close stdin.
		if (child.stdin) {
			if (input) child.stdin.write(input);
			child.stdin.end();
		}
	});
}

async function must(args: string[], opts?: { input?: string }): Promise<PeonResult> {
	const r = await runPeon(args, opts);
	if (!r.ok) {
		throw new Error(`peon ${args.join(' ')} failed (code ${r.code}): ${r.stderr || r.stdout}`);
	}
	return r;
}

export const peon = {
	status: () => runPeon(['status']),
	installLocal: (dir: string) => must(['packs', 'install-local', dir, '--force']),
	use: (name: string) => must(['packs', 'use', name]),
	remove: (name: string) => must(['packs', 'remove', name], { input: 'y\n' }),
	install: (names: string[]) => must(['packs', 'install', names.join(',')]),
	setVolume: (v: number) => must(['volume', String(v)]),
	getVolume: () => runPeon(['volume']),
	setRotation: (mode: string) => must(['rotation', mode]),
	listRegistryRaw: () => runPeon(['packs', 'list', '--registry'])
};
