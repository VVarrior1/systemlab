"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, X } from "lucide-react";
import type { Lesson, SimulationResult } from "@/lib/types";
import { summaries } from "@/lib/curriculum/summaries";
import { nextAfter, problems } from "@/lib/path";
import { assessmentSeeds, validateMissionArchitecture } from "@/lib/assessment";
import { ASSESSMENT_VERSION } from "@/lib/assessment-version";
import { retargetFailures } from "@/lib/connect";
import { diagnose, scoreRows, targetRows, type ScoreRow } from "@/lib/scorecard";
import { readDraft, saveProgress } from "@/lib/persistence";
import { useEditor } from "@/lib/editor-store";
import { ArchitectureCanvas } from "./architecture-canvas";
import { PHONE, useDraft, useSimulator, useSolved } from "./hooks";
import { Modal } from "./ui";

interface Run { rows: ScoreRow[]; result: SimulationResult; passed: boolean; problem: string; revision: number }

/** How a row moved since the previous run. Changes under 1% are noise. */
function change(row: ScoreRow, before: ScoreRow | undefined): "better" | "worse" | null {
  if (!before || before.value === row.value) return null;
  if (Number.isFinite(row.raw) && Number.isFinite(before.raw) && Math.abs(row.raw - before.raw) <= Math.abs(before.raw) * 0.01) return null;
  return (row.raw < before.raw) === row.lowerIsBetter ? "better" : "worse";
}

const typing = (target: EventTarget | null) => target instanceof HTMLElement && !!target.closest("input, select, textarea, [role=dialog]");

export function LessonScreen({ lesson }: { lesson: Lesson }) {
  const router = useRouter();
  const { architecture, initialize, setArchitecture, select, revision } = useEditor();
  const { simulate, cancel } = useSimulator();
  const solved = useSolved();
  const [ready, setReady] = useState(false);
  const [run, setRun] = useState<Run | null>(null);
  const [previous, setPrevious] = useState<Run | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [hints, setHints] = useState(0);
  const [reading, setReading] = useState(false);
  const runButton = useRef<HTMLButtonElement>(null);
  const nextLink = useRef<HTMLAnchorElement>(null);

  const summary = summaries[lesson.id];
  const index = problems.findIndex((item) => item.id === lesson.id);
  const next = nextAfter(lesson.id, solved);
  const nextHref = next ? `/learn/${next.id}` : "/learn";

  useEffect(() => {
    // The traffic always comes from the lesson; only the design is restored.
    initialize(readDraft(lesson.id)?.architecture ?? lesson.architecture, lesson.workload);
    setReady(true);
  }, [lesson, initialize]);
  useDraft(lesson.id, architecture, lesson.workload, ready);
  useEffect(() => { router.prefetch(nextHref); }, [router, nextHref]);

  const start = useCallback(async () => {
    if (!ready || running) return;
    const { architecture: design, revision: version } = useEditor.getState();
    const snapshot = structuredClone(design);
    const focused = document.activeElement === runButton.current;
    setRunning(true); setError("");
    try {
      const workload = retargetFailures(lesson.workload, snapshot, lesson.reference);
      const results = await Promise.all(assessmentSeeds(lesson).map((seed) => simulate(snapshot, { ...workload, seed })));
      const rows = scoreRows(lesson, results, snapshot);
      const rule = validateMissionArchitecture(lesson, snapshot);
      const passed = rows.every((row) => row.passed) && !rule;
      const missed = rows.filter((row) => !row.passed && row.metric).map((row) => row.metric!);
      // Show the seed that struggled most, so the canvas agrees with the numbers in the list.
      const shown = results.find((result) => scoreRows(lesson, [result], snapshot).some((row) => !row.passed)) ?? results[0];
      const found = passed ? null : diagnose(snapshot, shown, missed);
      setRun((current) => { setPrevious(current); return { rows, result: shown, passed, problem: missed.length || !rule ? found?.text ?? "" : rule, revision: version }; });
      // On a phone the results sit above the design, which may be scrolled out of view.
      if (window.matchMedia(PHONE).matches) window.scrollTo({ top: 0 });
      if (passed) {
        const saved = saveProgress({ lessonId: lesson.id, completedAt: new Date().toISOString(), bestP95: Math.max(...results.map((result) => result.p95)), cost: results[0].cost, assessmentVersion: ASSESSMENT_VERSION });
        if (!saved.ok) setError(saved.error);
        window.dispatchEvent(new Event("progress-updated"));
        select(null);
        if (focused) requestAnimationFrame(() => nextLink.current?.focus());
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The run failed. Try again.");
    } finally { setRunning(false); }
  }, [ready, running, lesson, simulate, select]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat || typing(event.target)) return;
      if (event.key === "r") void start();
      if (event.key === "n") router.push(nextHref);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [start, router, nextHref]);

  const load = (design: typeof architecture) => { cancel(); setRunning(false); setArchitecture(structuredClone(design)); select(null); setError(""); };
  const stale = !!run && run.revision !== revision;
  const passed = !!run?.passed && !stale;
  const empty = architecture.nodes.length <= 1;

  return <main className="stage">
    {ready && <ArchitectureCanvas result={run?.result ?? null} running={running} stale={stale} calm={!!run?.passed} allowedKinds={lesson.allowedKinds} inset={400} />}
    {ready && empty && <p className="canvas-hint">Add components from the bar below. They connect themselves.</p>}
    <section className="panel" aria-label="Problem">
      <nav><Link href="/learn"><ArrowLeft size={16} aria-hidden="true" />All lessons</Link><span>{index + 1} of {problems.length}{solved.has(lesson.id) && <> <Check size={16} aria-label="solved" /></>}</span></nav>
      <h1>{lesson.title}</h1>
      <p>{summary.problem}</p>
      <ul className={`targets ${stale ? "targets-stale" : ""}`} aria-label="Targets">
        {run ? run.rows.map((row) => {
          const before = previous?.rows.find((item) => item.id === row.id);
          const moved = change(row, before);
          return <li key={row.id} className={row.passed ? "met" : "missed"}>
            <span className="mark">{row.passed ? <Check size={16} strokeWidth={3} aria-label="Met" /> : <X size={16} strokeWidth={3} aria-label="Missed" />}</span>
            <span className="name">{row.name}<small>{row.target}</small></span>
            <span className="value">{row.value}{moved && <small className={moved}>{moved}, was {before!.value}</small>}</span>
          </li>;
        }) : targetRows(lesson).map((row) => <li key={row.id}><span className="mark" /><span className="name">{row.name}</span><span className="value">{row.target}</span></li>)}
      </ul>
      <div className="verdict" aria-live="polite">
        {error ? <p className="bad">{error}</p>
          : stale ? <p>You changed the design. Run it again to compare.</p>
            : passed ? <p><strong>Solved.</strong> {summary.why} <button className="text-button" onClick={() => setReading(true)}>Read more</button></p>
              : run ? <p className="bad">{run.problem}</p> : null}
      </div>
      <div className="actions">
        <button ref={runButton} className={`button ${passed ? "" : "primary"}`} onClick={() => void start()} disabled={!ready} aria-busy={running} title="Run (R)">{running ? "Running…" : passed ? "Run again" : "Run"}</button>
        <Link ref={nextLink} className={`button ${passed ? "primary" : ""}`} href={nextHref} title="Next (N)">{next ? "Next" : "All lessons"}<ArrowRight size={18} aria-hidden="true" /></Link>
      </div>
      <details className="help">
        <summary>Stuck?</summary>
        {lesson.hints.slice(0, hints + 1).map((hint) => <p key={hint}>{hint}</p>)}
        <div>
          {hints + 1 < lesson.hints.length && <button className="text-button" onClick={() => setHints(hints + 1)}>Another hint</button>}
          <button className="text-button" onClick={() => load(lesson.reference)}>Show a solution</button>
          <button className="text-button" onClick={() => load(lesson.architecture)}>Start over</button>
        </div>
      </details>
    </section>
    <Modal open={reading} onOpenChange={setReading} title={lesson.title}><Reading lesson={lesson} /></Modal>
  </main>;
}

/** The long explanation and the outside links for a lesson. */
export function Reading({ lesson }: { lesson: Lesson }) {
  return <div className="prose">
    {lesson.learning.map((text) => <p key={text}>{text}</p>)}
    <h2>Read elsewhere</h2>
    <ul>{lesson.readings.map((item) => <li key={item.url}><a href={item.url} target="_blank" rel="noreferrer">{item.title}</a>, {item.source}</li>)}</ul>
  </div>;
}
