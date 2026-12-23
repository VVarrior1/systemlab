"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { nextUnsolved } from "@/lib/path";
import { readProgress } from "@/lib/persistence";

/** Progress lives in the browser, so `/` finds the next unsolved lesson here and goes straight to it. */
export function Home() {
  const router = useRouter();
  useEffect(() => {
    const next = nextUnsolved(new Set(readProgress().map((record) => record.lessonId)));
    router.replace(next ? `/learn/${next.id}` : "/learn");
  }, [router]);
  return <main className="stage" aria-busy="true"><p className="canvas-hint">Opening your next lesson…</p></main>;
}
