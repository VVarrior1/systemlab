import { describe, expect, it } from "vitest";
import type { Architecture } from "./types";
import { addComponent, connect, connectionProblem, layout, removeComponent, retargetFailures, type AddKind } from "./connect";
import { getLesson, lessons } from "./curriculum";
import { runSimulation, validateSimulation } from "./simulation";
import { defaultWorkload } from "./templates";
import { nudge } from "./fields";

const routes = (architecture: Architecture) => architecture.edges.map((edge) => `${edge.source}>${edge.target}`).sort();
const blank = getLesson("url-shortener")!;
const build = (kinds: AddKind[], start: Architecture = blank.architecture, workload = defaultWorkload) => kinds.reduce((design, kind) => addComponent(design, kind, workload).architecture, start);

describe("adding a component", () => {
  it("puts a load balancer between traffic and the server", () => {
    const lesson = getLesson("share-the-load")!;
    const { architecture } = addComponent(lesson.architecture, "load-balancer", lesson.workload);
    expect(routes(architecture)).toEqual(["api>db", "load-balancer>api", "traffic>load-balancer"]);
  });

  it("puts a cache between the server and its database", () => {
    const lesson = getLesson("make-reads-cheaper")!;
    expect(routes(addComponent(lesson.architecture, "cache", lesson.workload).architecture)).toEqual(["api>cache", "cache>db", "traffic>api"]);
  });

  it("puts a second CDN beside the first, one per region", () => {
    const lesson = getLesson("edge-caching")!;
    const architecture = build(["cdn", "cdn"], lesson.architecture, lesson.workload);
    expect(routes(architecture)).toEqual(expect.arrayContaining(["traffic>cdn", "traffic>cdn-2", "cdn>balancer", "cdn-2>balancer"]));
    expect(architecture.nodes.filter((node) => node.kind === "cdn").map((node) => node.region).sort()).toEqual(["ap-south", "us-east"]);
    validateSimulation(architecture, lesson.workload);
  });

  it("fronts each regional stack with its own CDN", () => {
    const lesson = getLesson("active-active")!;
    const architecture = build(["cdn", "cdn"], lesson.architecture, lesson.workload);
    expect(routes(architecture)).toEqual(expect.arrayContaining(["cdn>lb-us", "cdn-2>lb-eu"]));
    validateSimulation(architecture, lesson.workload);
  });

  const orders: AddKind[][] = [
    ["server", "database"], ["database", "server"], ["server", "load-balancer", "database", "cache"], ["load-balancer", "server", "cache", "database"],
    ["server", "database", "server", "load-balancer"], ["server", "queue", "worker", "database"], ["rate-limiter", "load-balancer", "server", "queue", "worker", "database"],
    ["server", "database", "queue", "worker"], ["cdn", "server", "object-store"], ["server", "database", "rate-limiter", "cdn"], ["server", "stream", "worker", "database"],
  ];
  it.each(orders.map((order) => [order.join(", "), order] as const))("gives a runnable design from an empty canvas: %s", (_, order) => {
    const architecture = build(order);
    expect(() => validateSimulation(architecture, defaultWorkload)).not.toThrow();
  });

  it("never lays two components on top of each other", () => {
    for (const lesson of lessons.filter((item) => item.kind !== "written")) {
      const spots = layout(lesson.reference).nodes.map((node) => `${node.position.x},${node.position.y}`);
      expect(new Set(spots).size, lesson.id).toBe(spots.length);
    }
  });
});

describe("connections", () => {
  it("allows every connection the reference designs use", () => {
    for (const lesson of lessons.filter((item) => item.kind !== "written")) {
      const rebuilt = lesson.reference.edges.reduce((design, edge) => connect(design, edge.source, edge.target), { ...lesson.reference, edges: [] } as Architecture);
      expect(routes(rebuilt), lesson.id).toEqual(routes(lesson.reference));
    }
  });

  it("explains a refused connection", () => {
    const { architecture } = getLesson("share-the-load")!;
    expect(connectionProblem(architecture, "db", "api")).toMatch(/can't send requests/);
    expect(connectionProblem(architecture, "api", "db")).toMatch(/already connected/);
  });

  it("joins the route back up when a component in the middle is removed", () => {
    const lesson = getLesson("hot-keys")!;
    expect(routes(removeComponent(removeComponent(lesson.architecture, "cache"), "balancer"))).toEqual(["api>db", "traffic>api"]);
  });
});

describe("failures in a design built from scratch", () => {
  it("hits the component with the same role when the lesson's own id is missing", () => {
    const lesson = getLesson("video-upload-pipeline")!;
    const design = build(["server", "queue", "worker", "database"]);
    const workload = retargetFailures(lesson.workload, design, lesson.reference);
    expect(workload.failures![0].target).toBe("worker");
    expect(() => runSimulation(design, { ...workload, duration: 2 })).not.toThrow();
    expect(retargetFailures(lesson.workload, build(["server", "database"]), lesson.reference).failures![0]).not.toHaveProperty("target");
  });
});

describe("steppers", () => {
  it("moves by visible steps, turns settings on and off, and stays in range", () => {
    expect(nudge(180, 1, 5, 20000)).toBe(200);
    expect(nudge(200, 1, 5, 20000)).toBe(250);
    expect(nudge(200, -1, 5, 20000)).toBe(150);
    expect(nudge(100, -1, 5, 20000)).toBe(95);
    expect(nudge(1, 1, 1, 16)).toBe(2);
    expect(nudge(16, 1, 1, 16)).toBe(16);
    expect(nudge(0, 1, 0, 600000, 100)).toBe(100);
    expect(nudge(100, -1, 0, 600000, 100)).toBe(0);
  });
});
