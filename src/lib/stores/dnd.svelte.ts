// Shared drag payload (more reliable than dataTransfer during dragover).
import type { Category, DraftSound, LibrarySound } from '$lib/types';

export type DragPayload =
	| { kind: 'library'; sound: LibrarySound }
	| { kind: 'draft'; cat: Category; item: DraftSound };

class Dnd {
	payload = $state<DragPayload | null>(null);
	start(p: DragPayload) {
		this.payload = p;
	}
	end() {
		this.payload = null;
	}
}

export const dnd = new Dnd();
