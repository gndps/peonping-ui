// Fetch + cache the OpenPeon registry index, and proxy raw-GitHub audio for previews.
import { REGISTRY_URL, rawGithubUrl } from './paths';
import type { RegistryPack } from '$lib/types';

interface Cache {
	at: number;
	packs: RegistryPack[];
}
let cache: Cache | null = null;
const TTL = 10 * 60 * 1000; // 10 min

export async function getRegistry(force = false): Promise<RegistryPack[]> {
	if (!force && cache && Date.now() - cache.at < TTL) return cache.packs;
	const res = await fetch(REGISTRY_URL);
	if (!res.ok) throw new Error(`registry fetch failed: ${res.status}`);
	const json = (await res.json()) as { packs?: RegistryPack[] };
	const packs = Array.isArray(json.packs) ? json.packs : [];
	cache = { at: Date.now(), packs };
	return packs;
}

export async function findRegistryPack(name: string): Promise<RegistryPack | undefined> {
	return (await getRegistry()).find((p) => p.name === name);
}

/** Resolve a registry pack sound file to its raw GitHub URL. */
export function registrySoundUrl(pack: RegistryPack, file: string): string | null {
	if (!pack.source_repo || !pack.source_ref) return null;
	return rawGithubUrl(pack.source_repo, pack.source_ref, pack.source_path ?? '.', file);
}
