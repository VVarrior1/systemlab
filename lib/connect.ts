import type { Architecture, NodeKind, SystemEdge, SystemNode, Workload } from "./types";
import { createSystemNode, normalizeWorkload } from "./templates";
import { LIMITS } from "./simulation/validate";

/** What the palette offers. A worker is a server with the worker role. */
export type AddKind = Exclude<NodeKind, "traffic"> | "worker";

/** Grid used by the curriculum and by the auto layout. */
export const GRID = { x: 40, y: 140, column: 192, row: 170 };

const isWorker = (node: SystemNode) => node.kind === "server" && node.role === "worker";
const isApp = (node: SystemNode) => node.kind === "server" && node.role !== "worker";
const isEntry = (node: SystemNode) => isApp(node) || node.kind === "load-balancer" || node.kind === "cdn" || node.kind === "rate-limiter";
const isLog = (node: SystemNode) => node.kind === "queue" || node.kind === "stream";

/** How many outgoing connections a component may have. */
function maxOut(node: SystemNode): number {
  if (node.kind === "database" || node.kind === "object-store") return 0;
  if (node.kind === "server") return LIMITS.dependencies;
  if (node.kind === "traffic" || node.kind === "load-balancer") return LIMITS.edges;
  return 1;
}

/** Mirrors the routing rules of validateSimulation, ignoring how many connections already exist. */
export function kindsConnect(source: SystemNode, target: SystemNode): boolean {
  if (source.id === target.id || target.kind === "traffic") return false;
  switch (source.kind) {
    case "traffic": case "cdn": case "rate-limiter": return isEntry(target);
    case "load-balancer": return isApp(target);
    case "cache": return target.kind === "database";
    case "queue": case "stream": return isWorker(target);
    case "server": return ["cache", "database", "queue", "stream", "object-store", "rate-limiter"].includes(target.kind) || isApp(target);
    default: return false;
  }
}

function reaches(edges: SystemEdge[], from: string, to: string): boolean {
  const seen = new Set<string>();
  const stack = [from];
  while (stack.length) {
    const id = stack.pop()!;
    if (id === to) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const edge of edges) if (edge.source === id) stack.push(edge.target);
  }
  return false;
}

/** Why this connection cannot be made, or null when it can. */
export function connectionProblem(architecture: Architecture, sourceId: string, targetId: string): string | null {
  const source = architecture.nodes.find((node) => node.id === sourceId);
  const target = architecture.nodes.find((node) => node.id === targetId);
  if (!source || !target) return "That component is gone.";
  if (architecture.edges.some((edge) => edge.source === sourceId && edge.target === targetId)) return "These are already connected.";
  if (!kindsConnect(source, target)) return `${source.label} can't send requests to ${target.label}.`;
  const out = architecture.edges.filter((edge) => edge.source === sourceId).length;
  if (out >= maxOut(source)) return `${source.label} can only connect to ${maxOut(source) === 1 ? "one component" : `${maxOut(source)} components`}. Remove a connection first.`;
  if (reaches(architecture.edges, targetId, sourceId)) return "That would make a loop.";
  return null;
}

export function connect(architecture: Architecture, source: string, target: string): Architecture {
  if (connectionProblem(architecture, source, target)) return architecture;
  return { ...architecture, edges: [...architecture.edges, { id: freeId(`${source}-${target}`, architecture.edges), source, target }] };
}

function freeId(base: string, taken: { id: string }[]): string {
  const ids = new Set(taken.map((item) => item.id));
  if (!ids.has(base)) return base;
  let index = 2;
  while (ids.has(`${base}-${index}`)) index++;
  return `${base}-${index}`;
}

const without = (architecture: Architecture, edge: SystemEdge): Architecture => ({ ...architecture, edges: architecture.edges.filter((item) => item !== edge) });

/** Puts `id` in the middle of an existing connection. */
function splice(architecture: Architecture, edge: SystemEdge, id: string): Architecture {
  return connect(connect(without(architecture, edge), edge.source, id), id, edge.target);
}

/** Left-to-right layout: a component's column is its longest distance from traffic. */
export function layout(architecture: Architecture): Architecture {
  const { nodes, edges } = architecture;
  const depth = new Map<string, number>(nodes.map((node) => [node.id, node.kind === "traffic" ? 0 : -1]));
  for (let pass = 0; pass < nodes.length; pass++) {
    for (const edge of edges) {
      const from = depth.get(edge.source) ?? -1;
      if (from >= 0 && from + 1 > (depth.get(edge.target) ?? -1) && from + 1 <= nodes.length) depth.set(edge.target, from + 1);
    }
  }
  const row = new Map<string, number>();
  const deepest = Math.max(0, ...depth.values());
  for (let column = 0; column <= deepest; column++) {
    const members = nodes.filter((node) => depth.get(node.id) === column).map((node) => {
      const parents = edges.filter((edge) => edge.target === node.id && row.has(edge.source)).map((edge) => row.get(edge.source)!);
      return { id: node.id, want: parents.length ? parents.reduce((sum, value) => sum + value, 0) / parents.length : 0 };
    }).sort((a, b) => a.want - b.want);
    const middle = members.reduce((sum, item) => sum + item.want, 0) / (members.length || 1);
    members.forEach((item, index) => row.set(item.id, middle + index - (members.length - 1) / 2));
  }
  // Anything traffic cannot reach yet waits in a line underneath.
  const loose = nodes.filter((node) => depth.get(node.id) === -1);
  const below = Math.max(0, ...row.values()) + 1;
  loose.forEach((node, index) => { depth.set(node.id, index + 1); row.set(node.id, below); });
  return {
    edges,
    nodes: nodes.map((node) => ({ ...node, position: { x: GRID.x + depth.get(node.id)! * GRID.column, y: Math.round(GRID.y + row.get(node.id)! * GRID.row) } })),
  };
}

/** Connects a freshly added component where there is one obvious place for it. */
function wire(start: Architecture, node: SystemNode, selected: SystemNode | undefined): Architecture {
  let next = start;
  const { nodes } = start;
  const byId = (id: string) => nodes.find((item) => item.id === id)!;
  const out = (id: string) => next.edges.filter((edge) => edge.source === id);
  const into = (id: string) => next.edges.filter((edge) => edge.target === id);
  const traffic = nodes.find((item) => item.kind === "traffic");
  const apps = nodes.filter((item) => isApp(item) && item.id !== node.id);
  /** The server a new dependency most likely belongs to: the selected one, else the only or last one. */
  const caller = selected && selected.kind === "server" ? selected : apps[apps.length - 1];

  if (node.kind === "load-balancer") {
    const isFront = (edge: SystemEdge) => ["traffic", "cdn", "rate-limiter"].includes(byId(edge.source).kind) && isApp(byId(edge.target));
    const fronts = next.edges.filter(isFront);
    const chosen = fronts.filter((edge) => edge.target === selected?.id);
    for (const edge of chosen.length ? chosen : fronts) next = splice(next, edge, node.id);
    // Splicing several edges needs each target connected once; connect() ignores repeats.
    if (!fronts.length && traffic) {
      const open = nodes.find((item) => (item.kind === "cdn" || item.kind === "rate-limiter") && !out(item.id).length) ?? (out(traffic.id).length ? undefined : traffic);
      if (open) next = connect(next, open.id, node.id);
      for (const app of apps) if (!into(app.id).length) next = connect(next, node.id, app.id);
    }
  } else if (node.kind === "cdn" || node.kind === "rate-limiter") {
    if (!traffic) return next;
    const fronts = out(traffic.id);
    const same = fronts.filter((edge) => byId(edge.target).kind === node.kind);
    const open = fronts.filter((edge) => byId(edge.target).kind !== node.kind);
    const edge = open.find((item) => item.target === selected?.id) ?? open[0];
    if (edge) next = splice(next, edge, node.id);
    else if (node.kind === "cdn" && same.length) {
      // A second edge location sits beside the first one, in front of the same origin.
      const origin = out(same[0].target)[0];
      next = connect(next, traffic.id, node.id);
      if (origin) next = connect(next, node.id, origin.target);
    } else if (!fronts.length) next = connect(next, traffic.id, node.id);
  } else if (node.kind === "cache") {
    const reads = next.edges.filter((edge) => byId(edge.source).kind === "server" && byId(edge.target).kind === "database");
    const edge = reads.find((item) => item.source === selected?.id || item.target === selected?.id) ?? reads.find((item) => isApp(byId(item.source))) ?? reads[0];
    if (edge) {
      const callers = reads.filter((item) => item.target === edge.target);
      next = splice(next, edge, node.id);
      for (const other of callers) if (other !== edge) next = connect(without(next, other), other.source, node.id);
    } else {
      if (caller) next = connect(next, caller.id, node.id);
      const store = nodes.find((item) => item.kind === "database" && !into(item.id).length);
      if (store) next = connect(next, node.id, store.id);
    }
  } else if (node.kind === "database" || node.kind === "object-store") {
    const waiting = node.kind === "database"
      ? nodes.filter((item) => (item.kind === "cache" || item.kind === "server") && !out(item.id).length)
      : [];
    if (selected && !connectionProblem(next, selected.id, node.id)) next = connect(next, selected.id, node.id);
    else if (waiting.length) for (const item of waiting) next = connect(next, item.id, node.id);
    else if (caller) next = connect(next, caller.id, node.id);
  } else if (isLog(node)) {
    if (caller && isApp(caller)) {
      const worker = nodes.find((item) => isWorker(item) && !into(item.id).length);
      if (worker) next = connect(next, node.id, worker.id);
      next = connect(next, caller.id, node.id);
    }
  } else if (isWorker(node)) {
    const log = nodes.find((item) => isLog(item) && !out(item.id).length);
    if (log) {
      const producer = into(log.id)[0]?.source;
      next = connect(next, log.id, node.id);
      // Work that now goes through the queue is stored by the worker, not by the server in front of it.
      const direct = producer ? out(producer).find((edge) => byId(edge.target).kind === "database") : undefined;
      const store = direct ? byId(direct.target) : nodes.find((item) => item.kind === "database");
      if (store) next = connect(next, node.id, store.id);
    }
  } else if (isApp(node)) {
    const sibling = selected && isApp(selected) ? selected : apps.find((item) => into(item.id).some((edge) => byId(edge.source).kind !== "server"));
    const balancer = selected?.kind === "load-balancer" ? selected : nodes.find((item) => item.kind === "load-balancer" && !out(item.id).length);
    if (balancer) next = connect(next, balancer.id, node.id);
    else if (sibling) for (const edge of into(sibling.id)) next = connect(next, edge.source, node.id);
    else {
      const open = nodes.find((item) => (item.kind === "cdn" || item.kind === "rate-limiter") && !out(item.id).length) ?? (traffic && !out(traffic.id).length ? traffic : undefined);
      if (open) next = connect(next, open.id, node.id);
    }
    if (sibling) for (const edge of out(sibling.id)) next = connect(next, node.id, edge.target);
    else {
      const store = nodes.find((item) => (item.kind === "cache" || item.kind === "object-store" || isLog(item)) && !into(item.id).length)
        ?? nodes.find((item) => item.kind === "database" && !into(item.id).length);
      if (store) next = connect(next, node.id, store.id);
    }
  }
  return next;
}

/** The region a new component should start in, or undefined for single-region workloads. */
function pickRegion(architecture: Architecture, node: SystemNode, workload: Workload): string | undefined {
  const regions = normalizeWorkload(workload).regions.map((region) => region.name);
  if (regions.length < 2 || node.kind === "traffic") return undefined;
  const neighbours = architecture.edges.filter((edge) => edge.source === node.id || edge.target === node.id)
    .map((edge) => architecture.nodes.find((item) => item.id === (edge.source === node.id ? edge.target : edge.source)))
    .filter((item): item is SystemNode => !!item && item.kind !== "traffic");
  const near = neighbours.map((item) => item.region).find((region) => region && regions.includes(region));
  if (node.kind === "cdn") {
    const covered = architecture.nodes.filter((item) => item.kind === "cdn" && item.id !== node.id).map((item) => item.region);
    if (near && !covered.includes(near)) return near;
    return regions.find((region) => !covered.includes(region)) ?? regions[0];
  }
  return near ?? regions[0];
}

/** Adds one component, connects it, and lays the design out again. */
export function addComponent(architecture: Architecture, kind: AddKind, workload: Workload, selectedId?: string | null): { architecture: Architecture; nodeId: string; connected: boolean } {
  const nodeKind: NodeKind = kind === "worker" ? "server" : kind;
  const id = freeId(kind, architecture.nodes);
  const node = createSystemNode(nodeKind, id, { x: 0, y: 0 });
  if (kind === "worker") { node.role = "worker"; node.label = "Worker"; }
  const alike = architecture.nodes.filter((item) => item.kind === nodeKind && isWorker(item) === (kind === "worker"));
  if (alike.length) {
    const labels = new Set(architecture.nodes.map((item) => item.label));
    let index = alike.length + 1;
    while (labels.has(`${node.label} ${index}`)) index++;
    node.label = `${node.label} ${index}`;
  }
  let next = wire({ nodes: [...architecture.nodes, node], edges: architecture.edges }, node, architecture.nodes.find((item) => item.id === selectedId));
  const region = pickRegion(next, node, workload);
  if (region) next = { ...next, nodes: next.nodes.map((item) => (item.id === id ? { ...item, region } : item)) };
  return { architecture: layout(next), nodeId: id, connected: next.edges.some((edge) => edge.target === id) };
}

/** Removes a component and, where it sat in the middle of a route, joins the two ends back up. */
export function removeComponent(architecture: Architecture, id: string): Architecture {
  const node = architecture.nodes.find((item) => item.id === id);
  if (!node || node.kind === "traffic") return architecture;
  const sources = architecture.edges.filter((edge) => edge.target === id).map((edge) => edge.source);
  const targets = architecture.edges.filter((edge) => edge.source === id).map((edge) => edge.target);
  let next: Architecture = {
    nodes: architecture.nodes.filter((item) => item.id !== id),
    edges: architecture.edges.filter((edge) => edge.source !== id && edge.target !== id),
  };
  if (["load-balancer", "cdn", "rate-limiter", "cache"].includes(node.kind)) {
    for (const source of sources) for (const target of targets) next = connect(next, source, target);
  }
  return next;
}

/**
 * Failure events name the component they hit by id. A design built from scratch has other ids, so an
 * event whose target is missing is pointed at the component with the same kind and role instead.
 */
export function retargetFailures(workload: Workload, architecture: Architecture, reference?: Architecture): Workload {
  if (!workload.failures?.some((failure) => failure.target)) return workload;
  return {
    ...workload,
    failures: workload.failures.map((failure) => {
      if (!failure.target || architecture.nodes.some((node) => node.id === failure.target)) return failure;
      const original = reference?.nodes.find((node) => node.id === failure.target);
      const stand = original && architecture.nodes.find((node) => node.enabled && node.kind === original.kind && isWorker(node) === isWorker(original));
      const { target: _missing, ...rest } = failure;
      return stand ? { ...rest, target: stand.id } : rest;
    }),
  };
}
