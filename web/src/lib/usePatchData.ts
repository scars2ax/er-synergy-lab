"use client";

import { useEffect, useState } from "react";
import { loadPatchBundle, type PatchBundle } from "./dataLoader";

export type PatchDataState =
  | { status: "loading"; bundle: PatchBundle | null; error: null }
  | { status: "ready"; bundle: PatchBundle; error: null }
  | { status: "error"; bundle: PatchBundle | null; error: string };

/** Client-only hook: loads selected patch + previous patch. Keeps the old bundle visible while switching. */
export function usePatchData(version: string | null, reloadKey = 0): PatchDataState {
  const [state, setState] = useState<PatchDataState>({ status: "loading", bundle: null, error: null });

  useEffect(() => {
    let alive = true;
    setState((s) => ({ status: "loading", bundle: s.bundle, error: null }));
    loadPatchBundle(version)
      .then((bundle) => {
        if (alive) setState({ status: "ready", bundle, error: null });
      })
      .catch((e: unknown) => {
        if (alive)
          setState((s) => ({
            status: "error",
            bundle: s.bundle,
            error: e instanceof Error ? e.message : String(e),
          }));
      });
    return () => {
      alive = false;
    };
  }, [version, reloadKey]);

  return state;
}
