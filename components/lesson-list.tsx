"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { chapters } from "@/lib/curriculum";
import { nextUnsolved, problems, reads } from "@/lib/path";
import { AccountDialog } from "./account-dialog";
import { useSolved } from "./hooks";
import { Shell } from "./shell";

export function LessonList() {
  const solved = useSolved();
  const [account, setAccount] = useState(false);
  const next = nextUnsolved(solved);
  const done = problems.filter((lesson) => solved.has(lesson.id)).length;
  return <Shell>
    <div className="lessons">
      <h1>{done === 0 ? `${problems.length} problems to solve` : next ? `${done} of ${problems.length} solved` : `All ${problems.length} solved`}</h1>
      {next && <Link className="button primary next-up" href={`/learn/${next.id}`}>{done === 0 ? "Start" : "Next"}: {next.title}<ArrowRight size={18} aria-hidden="true" /></Link>}
      {chapters.map((chapter) => {
        const items = problems.filter((lesson) => lesson.chapter === chapter);
        return items.length > 0 && <section key={chapter}>
          <h2>{chapter}</h2>
          <ol>{items.map((lesson) => <li key={lesson.id}><Link href={`/learn/${lesson.id}`} className={solved.has(lesson.id) ? "done" : lesson.id === next?.id ? "upcoming" : ""}>
            <span className="mark">{solved.has(lesson.id) && <Check size={16} strokeWidth={3} aria-label="Solved" />}</span>{lesson.title}
          </Link></li>)}</ol>
        </section>;
      })}
      <section>
        <h2>Short reads, optional</h2>
        <ol>{reads.map((lesson) => <li key={lesson.id}><Link href={`/learn/${lesson.id}`} className={solved.has(lesson.id) ? "done" : ""}><span className="mark">{solved.has(lesson.id) && <Check size={16} strokeWidth={3} aria-label="Read" />}</span>{lesson.title}</Link></li>)}</ol>
      </section>
      <footer>
        <Link href="/sandbox">Sandbox</Link><Link href="/designs">Saved designs</Link><Link href="/gym">Estimation gym</Link><Link href="/mock">Mock interview</Link>
        <button className="text-button" onClick={() => setAccount(true)}>Account</button>
      </footer>
    </div>
    <AccountDialog open={account} onOpenChange={setAccount} />
  </Shell>;
}
