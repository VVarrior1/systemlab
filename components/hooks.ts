"use client";
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import type { Architecture, SimulationResult, Workload } from "@/lib/types";
import { readProgress, saveDraft } from "@/lib/persistence";

/** Runs the engine in browser workers. `cancel` stops everything in flight. */
export function useSimulator() {
  const workers = useRef(new Set<Worker>());
  const cancel = useCallback(() => { for (const worker of workers.current) worker.terminate(); workers.current.clear(); }, []);
  useEffect(() => cancel, [cancel]);
  const simulate = useCallback((architecture: Architecture, workload: Workload) => new Promise<SimulationResult>((resolve, reject) => {
    const worker = new Worker(new URL("../lib/simulation.worker.ts", import.meta.url));
    workers.current.add(worker);
    const finish = () => { clearTimeout(timeout); worker.terminate(); workers.current.delete(worker); };
    const timeout = setTimeout(() => { finish(); reject(new Error("That run took too long. Try a simpler design.")); }, 20000);
    worker.onmessage = (event: MessageEvent<{ result?: SimulationResult; error?: string }>) => {
      finish();
      if (event.data.result) resolve(event.data.result); else reject(new Error(event.data.error ?? "The run returned nothing. Try again."));
    };
    worker.onerror = (event) => { finish(); reject(new Error(event.message || "The simulation could not start. Reload the page.")); };
    worker.postMessage({ id: 1, architecture, workload });
  }), []);
  return { simulate, cancel };
}

/** Saves the working design shortly after each change, and again when the page goes away. */
export function useDraft(key: string, architecture: Architecture, workload: Workload, ready: boolean) {
  const pending = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!ready) return;
    const save = () => { saveDraft(key, architecture, workload); pending.current = null; };
    pending.current = save;
    const timer = setTimeout(save, 500);
    return () => clearTimeout(timer);
  }, [key, architecture, workload, ready]);
  useEffect(() => {
    const flush = () => pending.current?.();
    window.addEventListener("pagehide", flush);
    return () => { window.removeEventListener("pagehide", flush); flush(); };
  }, []);
}

const EVENTS = ["progress-updated", "playground:storage", "storage"];
let cachedKey = "";
let cached: ReadonlySet<string> = new Set();
const empty: ReadonlySet<string> = new Set();
function solvedSnapshot(): ReadonlySet<string> {
  // Completions from every earlier version count: the lesson was solved, whatever the rules were then.
  const ids = readProgress().map((record) => record.lessonId);
  const key = ids.join("|");
  if (key !== cachedKey) { cachedKey = key; cached = new Set(ids); }
  return cached;
}
const subscribe = (notify: () => void) => {
  for (const event of EVENTS) window.addEventListener(event, notify);
  return () => { for (const event of EVENTS) window.removeEventListener(event, notify); };
};
/** Ids of every lesson completed in this browser. */
export function useSolved(): ReadonlySet<string> {
  return useSyncExternalStore(subscribe, solvedSnapshot, () => empty);
}

export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (notify) => { const media = window.matchMedia(query); media.addEventListener("change", notify); return () => media.removeEventListener("change", notify); },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
export const PHONE = "(max-width: 760px)";
