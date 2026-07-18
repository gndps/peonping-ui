import type { RequestHandler } from './$types';
import { run } from '$lib/server/exec';
import { ok, fail } from '$lib/server/http';

// Open a native macOS folder picker and return the chosen absolute path.
// Used for first-run library setup; the client persists the result in localStorage.
export const POST: RequestHandler = async () => {
	try {
		const script =
			'try\n' +
			'set f to choose folder with prompt "Select your PeonPing snippet library folder"\n' +
			'POSIX path of f\n' +
			'on error number -128\n' +
			'return ""\n' +
			'end try';
		const r = await run('osascript', ['-e', script], { timeoutMs: 120_000 });
		if (!r.ok) return fail(Object.assign(new Error(r.stderr || 'picker failed'), { status: 500 }));
		const path = r.stdout.trim().replace(/\/$/, '');
		return ok({ path: path || null });
	} catch (e) {
		return fail(e);
	}
};
