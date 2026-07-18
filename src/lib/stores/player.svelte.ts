// A single shared <audio> so only one preview plays at a time.
class Player {
	current = $state<string | null>(null);
	private audio: HTMLAudioElement | null = null;

	private el(): HTMLAudioElement {
		if (!this.audio) {
			this.audio = new Audio();
			this.audio.addEventListener('ended', () => (this.current = null));
			this.audio.addEventListener('error', () => (this.current = null));
		}
		return this.audio;
	}

	toggle(url: string) {
		const a = this.el();
		if (this.current === url) {
			a.pause();
			this.current = null;
			return;
		}
		a.src = url;
		a.currentTime = 0;
		this.current = url;
		a.play().catch(() => (this.current = null));
	}

	stop() {
		if (this.audio) this.audio.pause();
		this.current = null;
	}
}

export const player = new Player();
