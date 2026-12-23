import type { Architecture, Lesson, NodeMetric, Objective, ObjectiveMetric, SimulationResult } from "./types";
import { balancedReplicas, objectivePasses } from "./assessment";
import { architectureCost, nodeCost } from "./cost";

export const metricNames: Record<ObjectiveMetric, string> = {
  p95: "p95 latency", p99: "p99 latency", throughput: "Throughput", errorRate: "Errors", rejectedRate: "Turned away", successRate: "Successful",
  cost: "Cost", maxQueueDepth: "Longest queue", staleReadRate: "Stale reads", duplicateRate: "Duplicates", deadLetterRate: "Dead letters",
  lostWrites: "Lost writes", conflictingWrites: "Conflicting writes", egressGb: "Data sent",
};
const shares: ObjectiveMetric[] = ["errorRate", "rejectedRate", "successRate", "staleReadRate", "duplicateRate", "deadLetterRate"];

const number = (value: number, digits = 0) => value.toLocaleString("en-US", { maximumFractionDigits: digits });

export function formatMetric(metric: ObjectiveMetric, value: number): string {
  if (!Number.isFinite(value)) return "none";
  if (shares.includes(metric)) return `${number(value * 100, value > 0 && value < 0.1 ? 1 : 0)}%`;
  if (metric === "p95" || metric === "p99") return `${number(value)} ms`;
  if (metric === "throughput") return `${number(value)}/s`;
  if (metric === "cost") return number(value, 1);
  if (metric === "egressGb") return `${number(value)} GB`;
  return number(value);
}

export const formatTarget = (objective: Pick<Objective, "metric" | "operator" | "target">) =>
  `${objective.operator === "lte" ? "≤" : "≥"} ${formatMetric(objective.metric, objective.target)}`;

export interface ScoreRow { id: string; name: string; target: string; metric: ObjectiveMetric | null; value: string; raw: number; passed: boolean; lowerIsBetter: boolean }

/** One row per target, holding the worst value over the graded seeds. */
export function scoreRows(lesson: Lesson, results: SimulationResult[], architecture: Architecture): ScoreRow[] {
  const rows: ScoreRow[] = lesson.objectives.map((objective) => {
    const lowerIsBetter = objective.operator === "lte";
    const values = results.map((result) => ((objective.metric === "p95" || objective.metric === "p99") && result.completed === 0 ? Infinity : result[objective.metric]));
    const raw = lowerIsBetter ? Math.max(...values) : Math.min(...values);
    return {
      id: objective.id, name: metricNames[objective.metric], target: formatTarget(objective), metric: objective.metric,
      value: formatMetric(objective.metric, raw), raw, lowerIsBetter, passed: results.every((result) => objectivePasses(result, objective)),
    };
  });
  if (lesson.requiredBalancedReplicas) {
    const count = balancedReplicas(architecture);
    rows.push({ ...balancedTarget(lesson.requiredBalancedReplicas), value: String(count), raw: count, passed: count >= lesson.requiredBalancedReplicas });
  }
  return rows;
}

const balancedTarget = (count: number) => ({ id: "balanced", name: "Balanced replicas", target: `≥ ${count}`, metric: null, lowerIsBetter: false });

/** The same rows before anything has run. */
export function targetRows(lesson: Lesson): { id: string; name: string; target: string }[] {
  const rows = lesson.objectives.map((objective) => ({ id: objective.id, name: metricNames[objective.metric], target: formatTarget(objective) }));
  return lesson.requiredBalancedReplicas ? [...rows, balancedTarget(lesson.requiredBalancedReplicas)] : rows;
}

/** How busy the busiest part of a component is, 0..1. */
export function pressure(metric: NodeMetric | undefined): number {
  if (!metric) return 0;
  return Math.max(metric.utilization, ...(metric.shards ?? metric.replicas?.map((replica) => replica.utilization) ?? []));
}
export const FULL = 0.9;

/** Insight titles worth repeating for a metric that missed its target. */
const evidence: Partial<Record<ObjectiveMetric, RegExp>> = {
  lostWrites: /lost on failover/, conflictingWrites: /second leader/, staleReadRate: /stale data/, duplicateRate: /redelivered/, deadLetterRate: /redelivered/, egressGb: /^Egress/,
};

const sentence = (text: string) => (/[.!?]$/.test(text) ? text : `${text}.`);

/** One plain sentence about what broke. `failing` holds the metrics that missed their target. */
export function diagnose(architecture: Architecture, result: SimulationResult, failing: ObjectiveMetric[]): { text: string; nodeId?: string } {
  const insight = (pattern: RegExp) => result.insights.find((item) => pattern.test(item.title));
  const say = (item: { title: string; nodeId?: string }) => ({ text: sentence(item.title).replace(/(\d+)\.\d+%/g, "$1%"), nodeId: item.nodeId });

  if (failing.length && failing.every((metric) => metric === "cost")) {
    const dearest = [...architecture.nodes].sort((a, b) => nodeCost(b) - nodeCost(a))[0];
    const share = Math.round((nodeCost(dearest) / (architectureCost(architecture.nodes) || 1)) * 100);
    return { text: `It works, but it costs too much. ${dearest.label} is ${share}% of what you pay for machines.`, nodeId: dearest.id };
  }
  for (const metric of failing) {
    const found = evidence[metric] && insight(evidence[metric]);
    if (found) return say(found);
  }
  const specific = insight(/could not assemble a quorum|while still reporting healthy|connection pool slot/);
  if (specific) return say(specific);

  const busy = result.nodes.map((metric) => ({ metric, node: architecture.nodes.find((node) => node.id === metric.nodeId), load: pressure(metric) }))
    .filter((item) => item.node && item.node.kind !== "traffic" && item.load >= FULL)
    .sort((a, b) => b.load - a.load || b.metric.queueDepth - a.metric.queueDepth);
  if (busy.length) {
    const { metric, node, load } = busy[0];
    const parts = metric.shards ?? metric.replicas?.map((replica) => replica.utilization) ?? [];
    const idle = parts.filter((value) => value < 0.02).length;
    const label = node!.label;
    if (metric.shards && parts.length > 1 && Math.min(...parts) < load * 0.6) return { text: `One shard of ${label} is ${Math.round(load * 100)}% busy while the others have room.`, nodeId: node!.id };
    if (!metric.shards && idle > 0 && node!.kind === "server") return { text: `${label} has ${parts.length} replicas, but ${idle === parts.length - 1 ? "only one gets" : `${idle} get no`} traffic.`, nodeId: node!.id };
    const waiting = metric.queueDepth > 5 ? `, with up to ${number(metric.queueDepth)} requests waiting` : "";
    return { text: `${label} can't keep up. It is ${Math.round(load * 100)}% busy${waiting}.`, nodeId: node!.id };
  }
  const known = insight(/kept routing to a dead endpoint|flapped between|second leader|partition \d+ waits|crossed a region|times? higher|x higher|amplified|Circuit breakers/);
  if (known) return say(known);
  if (failing.includes("rejectedRate")) return { text: `${formatMetric("rejectedRate", result.rejectedRate)} of requests were turned away.` };
  const died = result.nodes.find((metric) => { const node = architecture.nodes.find((item) => item.id === metric.nodeId); return node && node.kind !== "traffic" && (metric.healthyReplicas ?? node.replicas) < node.replicas; });
  if (died) return { text: `${architecture.nodes.find((node) => node.id === died.nodeId)!.label} lost a replica during the run.`, nodeId: died.nodeId };
  return { text: "No machine is full, so look at the time each step adds and how evenly the work is spread." };
}
