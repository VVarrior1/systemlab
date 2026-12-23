"use client";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { Lesson } from "@/lib/types";
import { reads } from "@/lib/path";
import { ASSESSMENT_VERSION } from "@/lib/assessment-version";
import { saveProgress } from "@/lib/persistence";
import { Reading } from "./lesson";
import { Shell } from "./shell";

/** A written lesson: read it, press Next. */
export function ReadScreen({ lesson }: { lesson: Lesson }) {
  const next = reads[reads.findIndex((item) => item.id === lesson.id) + 1];
  const finish = () => {
    saveProgress({ lessonId: lesson.id, completedAt: new Date().toISOString(), bestP95: 0, cost: 0, assessmentVersion: ASSESSMENT_VERSION });
    window.dispatchEvent(new Event("progress-updated"));
  };
  return <Shell><article className="read">
    <h1>{lesson.title}</h1>
    <p className="lead">{lesson.subtitle}</p>
    <Reading lesson={lesson} />
    <Link className="button primary" href={next ? `/learn/${next.id}` : "/learn"} onClick={finish}>{next ? `Next: ${next.title}` : "All lessons"}<ArrowRight size={18} aria-hidden="true" /></Link>
  </article></Shell>;
}
