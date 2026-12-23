import { describe, expect, it } from "vitest";
import type { Architecture, Lesson } from "./types";
import { getLesson, lessons } from "./curriculum";
import { assessmentSeeds } from "./assessment";
import { runSimulation } from "./simulation";
import { diagnose, formatMetric, formatTarget, scoreRows, targetRows } from "./scorecard";
import { nextAfter, nextUnsolved, problems, reads } from "./path";

const run = (lesson: Lesson, design: Architecture) => assessmentSeeds(lesson).map((seed) => runSimulation(design, { ...lesson.workload, seed }));
const verdict = (id: string) => {
  const lesson = getLesson(id)!;
  const results = run(lesson, lesson.architecture);
  const rows = scoreRows(lesson, results, lesson.architecture);
  return diagnose(lesson.architecture, results[0], rows.flatMap((row) => (!row.passed && row.metric ? [row.metric] : [])));
};

describe("score rows", () => {
  it("reports the worst seed and agrees with the pass rule", () => {
    const lesson = getLesson("find-the-bottleneck")!;
    const results = run(lesson, lesson.reference);
    const rows = scoreRows(lesson, results, lesson.reference);
    expect(rows.every((row) => row.passed)).toBe(true);
    expect(rows.find((row) => row.id === "p95")!.raw).toBe(Math.max(...results.map((result) => result.p95)));
    expect(rows.find((row) => row.id === "throughput")!.raw).toBe(Math.min(...results.map((result) => result.throughput)));
  });

  it("lists the balanced-replica rule as a target", () => {
    const lesson = getLesson("share-the-load")!;
    expect(targetRows(lesson).map((row) => row.name)).toContain("Balanced replicas");
    expect(scoreRows(lesson, run(lesson, lesson.architecture), lesson.architecture).find((row) => row.id === "balanced")).toMatchObject({ value: "0", passed: false });
  });

  it("writes metrics the way people read them", () => {
    expect(formatMetric("errorRate", 0.004)).toBe("0.4%");
    expect(formatMetric("p95", 1234.4)).toBe("1,234 ms");
    expect(formatTarget({ metric: "throughput", operator: "gte", target: 285 })).toBe("≥ 285/s");
  });
});

describe("diagnosis", () => {
  it.each([
    ["find-the-bottleneck", /API server can't keep up/, "api"],
    ["share-the-load", /3 replicas, but only one gets traffic/, "api"],
    ["hot-shard", /One shard of Database/, "db"],
    ["spend-your-budget", /costs too much/, "db"],
    ["split-brain", /second leader/, "db"],
  ] as const)("%s names what broke", (id, text, nodeId) => {
    const found = verdict(id);
    expect(found.text).toMatch(text);
    expect(found.nodeId).toBe(nodeId);
  });

  it("says something for every starter that fails", () => {
    for (const lesson of lessons.filter((item) => item.kind === "sim" && item.number > 1)) expect(verdict(lesson.id).text.length, lesson.id).toBeGreaterThan(20);
  });
});

describe("the path", () => {
  it("starts at the first lesson, skips solved ones, and comes back for skipped ones", () => {
    expect(nextUnsolved(new Set())!.id).toBe("first-request");
    expect(nextUnsolved(new Set(["first-request"]))!.id).toBe("find-the-bottleneck");
    expect(nextAfter("first-request", new Set(["find-the-bottleneck"]))!.id).toBe("share-the-load");
    expect(nextAfter(problems[problems.length - 1].id, new Set(["first-request"]))!.id).toBe("find-the-bottleneck");
    expect(nextUnsolved(new Set(problems.map((lesson) => lesson.id)))).toBeUndefined();
  });

  it("keeps written lessons out of it", () => {
    expect(problems.length + reads.length).toBe(lessons.length);
    expect(problems.some((lesson) => lesson.kind === "written")).toBe(false);
  });
});
