import type { Lesson, RubricItem } from "./types";

/**
 * Computes the weighted 0-100 total from rubric item scores (0-2 each).
 */
export function scoreTotal(lesson: Lesson, items: { id: string; score: number; note: string }[]): number {
  const rubric = lesson.defense.rubric;
  const byId = new Map<string, RubricItem>(rubric.map((item) => [item.id, item]));
  let earned = 0;
  let possible = 0;
  for (const item of items) {
    const rubricItem = byId.get(item.id);
    if (!rubricItem) continue;
    possible += rubricItem.weight;
    earned += (item.score / 2) * rubricItem.weight;
  }
  if (possible === 0) return 0;
  return Math.round((earned / possible) * 100);
}
