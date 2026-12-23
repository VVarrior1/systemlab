import { describe, expect, it } from "vitest";
import type { Lesson } from "./types";
import { scoreTotal } from "./grading";

function makeLesson(overrides: Partial<Lesson> = {}): Lesson {
  return {
    id: "test-lesson",
    number: 1,
    chapter: "Foundations",
    title: "Test lesson",
    subtitle: "A lesson for tests",
    kind: "sim",
    difficulty: "Beginner",
    minutes: 10,
    concept: "Testing",
    brief: "A brief description of the problem.",
    learning: ["Point one.", "Point two."],
    hints: [],
    objectives: [],
    architecture: { nodes: [], edges: [] },
    workload: {
      requestRate: 100,
      readRatio: 0.8,
      duration: 30,
      seed: 1,
      pattern: "steady",
      failure: "none",
    },
    allowedKinds: [],
    reference: { nodes: [], edges: [] },
    estimation: [],
    defense: {
      prompt: "Explain your design and two alternatives you rejected.",
      followUps: ["What happens at 10x traffic?", "What if the cache is cold?"],
      rubric: [
        { id: "tradeoffs", criterion: "Names concrete tradeoffs", weight: 60 },
        { id: "failure", criterion: "Addresses failure modes", weight: 40 },
      ],
      modelAnswer: "A model answer that would score full marks on every rubric item.",
    },
    readings: [],
    reflection: { question: "?", options: ["a", "b"], answer: 0, explanation: "" },
    remixable: false,
    ...overrides,
  };
}

describe("scoreTotal", () => {
  it("computes a weighted 0-100 total", () => {
    const lesson = makeLesson();
    const total = scoreTotal(lesson, [
      { id: "tradeoffs", score: 2, note: "good" },
      { id: "failure", score: 1, note: "partial" },
    ]);
    // tradeoffs: 2/2 * 60 = 60, failure: 1/2 * 40 = 20 -> 80/100
    expect(total).toBe(80);
  });

  it("returns 0 when all items score 0", () => {
    const lesson = makeLesson();
    const total = scoreTotal(lesson, [
      { id: "tradeoffs", score: 0, note: "" },
      { id: "failure", score: 0, note: "" },
    ]);
    expect(total).toBe(0);
  });

  it("returns 100 when all items score full marks", () => {
    const lesson = makeLesson();
    const total = scoreTotal(lesson, [
      { id: "tradeoffs", score: 2, note: "" },
      { id: "failure", score: 2, note: "" },
    ]);
    expect(total).toBe(100);
  });

  it("ignores items whose id is not in the rubric", () => {
    const lesson = makeLesson();
    const total = scoreTotal(lesson, [
      { id: "tradeoffs", score: 2, note: "" },
      { id: "failure", score: 2, note: "" },
      { id: "unknown", score: 2, note: "" },
    ]);
    expect(total).toBe(100);
  });
});
