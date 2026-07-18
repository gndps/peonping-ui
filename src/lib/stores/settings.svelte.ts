// Persistent client settings (localStorage): the chosen library folder and the
// ElevenLabs API key. The key is NEVER read from disk by the server — it is sent
// per-request from here.
const LIB_KEY = 'peonping.libDir';
const EL_KEY = 'peonping.elevenLabsKey';

class Settings {
	libDir = $state<string>('');
	elevenLabsKey = $state<string>('');
	loaded = $state(false);

	load() {
		if (typeof localStorage === 'undefined') return;
		this.libDir = localStorage.getItem(LIB_KEY) ?? '';
		this.elevenLabsKey = localStorage.getItem(EL_KEY) ?? '';
		this.loaded = true;
	}

	setLibDir(dir: string) {
		this.libDir = dir;
		if (typeof localStorage !== 'undefined') localStorage.setItem(LIB_KEY, dir);
	}

	setKey(key: string) {
		this.elevenLabsKey = key.trim();
		if (typeof localStorage !== 'undefined') localStorage.setItem(EL_KEY, this.elevenLabsKey);
	}

	clearKey() {
		this.elevenLabsKey = '';
		if (typeof localStorage !== 'undefined') localStorage.removeItem(EL_KEY);
	}

	/** Headers for library-scoped requests. */
	libHeaders(): Record<string, string> {
		return this.libDir ? { 'x-lib-dir': this.libDir } : {};
	}

	/** Headers for ElevenLabs requests. */
	ttsHeaders(): Record<string, string> {
		return this.elevenLabsKey ? { 'x-elevenlabs-key': this.elevenLabsKey } : {};
	}
}

export const settings = new Settings();
