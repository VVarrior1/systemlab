import type { Lesson } from "./types";
import { lessons } from "./curriculum";

/** The main path: every lesson you solve on the canvas, in order. */
export const problems: Lesson[] = lessons.filter((lesson) => lesson.kind !== "written");
/** Written lessons are optional short reads, outside the main path. */
export const reads: Lesson[] = lessons.filter((lesson) => lesson.kind === "written");

/** The first unsolved problem, or undefined when everything is done. */
export function nextUnsolved(solved: ReadonlySet<string>): Lesson | undefined {
  return problems.find((lesson) => !solved.has(lesson.id));
}

/** Where Next goes: the next unsolved problem after this one, wrapping round to any skipped earlier. */
export function nextAfter(id: string, solved: ReadonlySet<string>): Lesson | undefined {
  const index = problems.findIndex((lesson) => lesson.id === id);
  const rest = [...problems.slice(index + 1), ...problems.slice(0, Math.max(0, index))];
  return rest.find((lesson) => !solved.has(lesson.id));
}
