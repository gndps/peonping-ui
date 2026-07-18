// Generic child-process runner (args as array, never shell-interpolated).
import { execFile } from 'node:child_process';

export interface ExecResult {
	ok: boolean;
	stdout: string;
	stderr: string;
	code: number | null;
}

export function run(
	cmd: string,
	args: string[],
	opts: { timeoutMs?: number; maxBuffer?: number } = {}
): Promise<ExecResult> {
	const { timeoutMs = 180_000, maxBuffer = 64 * 1024 * 1024 } = opts;
	return new Promise((resolve) => {
		execFile(cmd, args, { timeout: timeoutMs, maxBuffer, env: process.env }, (err, stdout, stderr) => {
			const code = err ? ((err as unknown as { code?: number }).code ?? 1) : 0;
			resolve({
				ok: !err,
				stdout: stdout?.toString() ?? '',
				stderr: stderr?.toString() ?? '',
				code: typeof code === 'number' ? code : 1
			});
		});
	});
}

export async function runOrThrow(cmd: string, args: string[], opts?: { timeoutMs?: number }): Promise<string> {
	const r = await run(cmd, args, opts);
	if (!r.ok) {
		throw Object.assign(new Error(`${cmd} failed: ${r.stderr || r.stdout || `code ${r.code}`}`.slice(0, 2000)), {
			status: 500
		});
	}
	return r.stdout;
}
