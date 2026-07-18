import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

// Fixed, uncommon port (not registered to any popular service). strictPort ensures the
// dev/preview origin never drifts — keeping localStorage (settings, ElevenLabs key) and
// the chosen library folder stable across restarts.
const PORT = 47653;

export default defineConfig({
	plugins: [sveltekit()],
	server: { port: PORT, strictPort: true },
	preview: { port: PORT, strictPort: true }
});
