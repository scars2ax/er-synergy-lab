import type { PatchIndex, PatchSnapshot } from "@/engine";

/**
 * Static-export / GitHub Pages friendly data loader.
 * All JSON lives in `public/data/*` and is served under the optional basePath
 * (e.g. `/er-synergy-lab` on GitHub Pages project sites).
 */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

export function dataUrl(file: string): string {
  return `${BASE_PATH}/data/${file}`;
}

const snapshotCache = new Map<string, Promise<PatchSnapshot>>();
let indexCache: Promise<PatchIndex> | null = null;

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "no-cache" });
  if (!res.ok) {
    throw new Error(`데이터를 불러오지 못했습니다 (${res.status}) — ${url}`);
  }
  return (await res.json()) as T;
}

export function loadPatchIndex(): Promise<PatchIndex> {
  if (!indexCache) {
    indexCache = fetchJson<PatchIndex>(dataUrl("patches.json")).catch(async (err) => {
      // Fallback: synthesize an index from latest.json so the app still works.
      try {
        const latest = await fetchJson<PatchSnapshot>(dataUrl("latest.json"));
        snapshotCache.set(latest.patchVersion, Promise.resolve(latest));
        const idx: PatchIndex = {
          latest: latest.patchVersion,
          patches: [
            {
              version: latest.patchVersion,
              releaseDate: latest.releaseDate,
              sourceTitle: latest.sourceTitle,
              file: `patch-${latest.patchVersion}.json`,
            },
          ],
        };
        return idx;
      } catch {
        indexCache = null;
        throw err;
      }
    });
  }
  return indexCache;
}

export function loadPatchSnapshot(version: string, index?: PatchIndex | null): Promise<PatchSnapshot> {
  const cached = snapshotCache.get(version);
  if (cached) return cached;
  const file = index?.patches.find((p) => p.version === version)?.file ?? `patch-${version}.json`;
  const p = fetchJson<PatchSnapshot>(dataUrl(file)).catch((err) => {
    snapshotCache.delete(version);
    throw err;
  });
  snapshotCache.set(version, p);
  return p;
}

export interface PatchBundle {
  index: PatchIndex;
  current: PatchSnapshot;
  previous: PatchSnapshot | null;
}

/** Loads the selected patch (default: latest) plus its previous patch for live diffing. */
export async function loadPatchBundle(version?: string | null): Promise<PatchBundle> {
  const index = await loadPatchIndex();
  const target = version && index.patches.some((p) => p.version === version) ? version : index.latest;
  const current = await loadPatchSnapshot(target, index);

  let prevVersion = current.previousPatchVersion;
  if (!prevVersion) {
    const sorted = index.patches.map((p) => p.version);
    const i = sorted.indexOf(target);
    prevVersion = i >= 0 ? sorted[i + 1] : undefined;
  }
  let previous: PatchSnapshot | null = null;
  if (prevVersion && prevVersion !== target) {
    previous = await loadPatchSnapshot(prevVersion, index).catch(() => null);
  }
  return { index, current, previous };
}
