"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { SavedDesign } from "@/lib/types";
import { deleteDesign, getPersistenceWarning, readDesigns, saveDesign, validateDesign } from "@/lib/persistence";
import { Shell } from "./shell";
import { Modal } from "./ui";

export function Designs() {
  const [designs, setDesigns] = useState<SavedDesign[] | null>(null);
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState<SavedDesign | null>(null);
  const upload = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const refresh = () => { setDesigns(readDesigns()); const warning = getPersistenceWarning(); if (warning) setError(warning); };
    refresh(); window.addEventListener("playground:storage", refresh); window.addEventListener("storage", refresh);
    return () => { window.removeEventListener("playground:storage", refresh); window.removeEventListener("storage", refresh); };
  }, []);
  const download = (design: SavedDesign) => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(design, null, 2)], { type: "application/json" }));
    const link = document.createElement("a"); link.href = url; link.download = `${design.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "design"}.json`; link.click(); URL.revokeObjectURL(url);
  };
  const load = async (file?: File) => {
    if (!file) return;
    setError("");
    try {
      if (file.size > 1_000_000) throw new Error("Choose a file smaller than 1 MB.");
      const outcome = saveDesign({ ...validateDesign(JSON.parse(await file.text())), id: crypto.randomUUID(), updatedAt: new Date().toISOString() });
      if (!outcome.ok) throw new Error(outcome.error);
      setDesigns(readDesigns());
    } catch (caught) { setError(caught instanceof SyntaxError ? "That file is not a saved design." : caught instanceof Error ? caught.message : "That file could not be opened."); }
    if (upload.current) upload.current.value = "";
  };
  return <Shell><div className="lessons">
    <h1>Saved designs</h1>
    {error && <p className="bad" role="alert">{error}</p>}
    {designs?.length === 0 && <p>Nothing saved yet. Build something in the <Link href="/sandbox">sandbox</Link> and save it there.</p>}
    {!!designs?.length && <ul className="designs">{designs.map((design) => <li key={design.id}>
      <Link href={`/sandbox?design=${encodeURIComponent(design.id)}`}>{design.name}</Link>
      <span>{design.architecture.nodes.length} components, {design.workload.requestRate.toLocaleString("en-US")} requests/s</span>
      <button className="text-button" aria-label={`Download ${design.name}`} onClick={() => download(design)}>Download</button>
      <button className="text-button" aria-label={`Delete ${design.name}`} onClick={() => setDeleting(design)}>Delete</button>
    </li>)}</ul>}
    <button className="button" onClick={() => upload.current?.click()}>Open a design file</button>
    <input className="sr-only" tabIndex={-1} ref={upload} type="file" accept=".json,application/json" aria-label="Design file" onChange={(event) => void load(event.target.files?.[0])} />
  </div>
  <Modal open={!!deleting} onOpenChange={(open) => { if (!open) setDeleting(null); }} title={`Delete ${deleting?.name ?? "design"}?`}>
    <p>This can&apos;t be undone.</p>
    <div className="actions"><button className="button" onClick={() => setDeleting(null)}>Keep it</button><button className="button danger" onClick={() => { if (!deleting) return; const outcome = deleteDesign(deleting.id); if (!outcome.ok) setError(outcome.error); setDesigns(readDesigns()); setDeleting(null); }}>Delete</button></div>
  </Modal></Shell>;
}
