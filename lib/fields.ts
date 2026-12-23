import type { SystemNode } from "./types";
import { LIMITS } from "./simulation/validate";
import { normalizeNode } from "./templates";

type Key = keyof SystemNode;
interface Base { key: Key; label: string; unit?: string; more?: boolean; help?: string }
export type Field =
  | Base & { type: "number"; min: number; max: number; /** Value the first + takes a setting that is off (0). */ first?: number; off?: string }
  | Base & { type: "percent"; min: number; max: number }
  | Base & { type: "choice"; options: { value: string; label: string }[] }
  | Base & { type: "toggle" };

const size: Field = { key: "capacity", type: "number", label: "Size", unit: "requests/s each", min: 5, max: 20000 };
const replicas: Field = { key: "replicas", type: "number", label: "Replicas", min: 1, max: LIMITS.replicas };
const queueLimit: Field = { key: "maxQueue", type: "number", label: "Queue limit", help: "Refuse new work once this many are waiting.", min: 0, max: 100000, first: 25, off: "none" };
const spread: Field = { key: "variance", type: "choice", label: "Response times", help: "How much slower the unlucky requests are.", more: true, options: [{ value: "low", label: "Steady" }, { value: "medium", label: "Normal" }, { value: "high", label: "Erratic" }] };
const more = (field: Field): Field => ({ ...field, more: true });

/** The settings worth showing for a component in its current mode, most useful first. */
export function fieldsFor(node: SystemNode, regions: string[]): Field[] {
  const settings = normalizeNode(node);
  const fields: Field[] = [];
  switch (node.kind) {
    case "server":
      fields.push(replicas, size);
      if (node.role === "worker") fields.push({ key: "idempotent", type: "toggle", label: "Idempotent", help: "Doing the same job twice has no extra effect." });
      fields.push(
        { key: "timeoutMs", type: "number", label: "Timeout", unit: "ms", help: "Give up on a slow call after this long.", min: 0, max: 60000, first: 200, off: "none", more: true },
        { key: "retries", type: "number", label: "Retries", help: "Try a failed call again.", min: 0, max: 3, more: true },
      );
      if (settings.retries > 0) fields.push({ key: "retryBackoffMs", type: "number", label: "Wait before retry", unit: "ms", min: 0, max: 10000, first: 10, off: "none", more: true });
      fields.push({ key: "circuitBreaker", type: "toggle", label: "Circuit breaker", help: "Stop calling something that keeps failing.", more: true });
      if (settings.circuitBreaker) fields.push(
        { key: "breakerFailureRatio", type: "percent", label: "Opens at failures", min: 0.05, max: 1, more: true },
        { key: "breakerOpenMs", type: "number", label: "Stays open", unit: "ms", min: 0, max: 60000, first: 500, more: true },
      );
      fields.push(more(queueLimit), { key: "poolSize", type: "number", label: "Connection pool", help: "Calls each replica can have open at once.", min: 0, max: LIMITS.poolSize, first: 10, off: "no limit", more: true });
      fields.push({ key: "fanout", type: "choice", label: "Calls to others", more: true, options: [{ value: "parallel", label: "All at once" }, { value: "sequential", label: "One by one" }] }, spread);
      break;
    case "load-balancer":
      fields.push(
        { key: "healthCheckMs", type: "number", label: "Health check every", unit: "ms", help: "How long a dead server can go unnoticed.", min: 0, max: 60000, first: 100, off: "instant" },
        { key: "algorithm", type: "choice", label: "Send to", options: [{ value: "round-robin", label: "Each in turn" }, { value: "least-connections", label: "Least busy" }] },
        more(size));
      break;
    case "database":
      fields.push({ key: "dbMode", type: "choice", label: "Type", options: [{ value: "single", label: "One pool" }, { value: "leader-follower", label: "Leader and followers" }, { value: "sharded", label: "Sharded" }, { value: "quorum", label: "Quorum" }] });
      if (settings.dbMode === "sharded") fields.push(
        { key: "shards", type: "number", label: "Shards", min: 1, max: LIMITS.shards },
        { key: "shardStrategy", type: "choice", label: "Split by", options: [{ value: "hash", label: "Hash" }, { value: "range", label: "Range" }] }, size, more(replicas));
      else fields.push(replicas, size);
      if (settings.dbMode === "leader-follower") fields.push(
        { key: "consistency", type: "choice", label: "Reads", options: [{ value: "eventual", label: "Any follower" }, { value: "read-your-writes", label: "Read your writes" }] },
        { key: "failoverMs", type: "number", label: "Failover time", unit: "ms", help: "Time without a leader after one dies.", min: 0, max: 60000, first: 50 },
        { key: "replicationLagMs", type: "number", label: "Replication lag", unit: "ms", help: "How far followers run behind.", min: 0, max: 60000, first: 10, off: "none" },
        { key: "election", type: "choice", label: "Leader election", options: [{ value: "heartbeat", label: "Heartbeat" }, { value: "consensus", label: "Consensus" }] },
        { key: "electionMs", type: "number", label: "Election time", unit: "ms", min: 100, max: LIMITS.electionMs, more: true });
      if (settings.dbMode === "quorum") fields.push(
        { key: "quorumWrite", type: "number", label: "Copies per write", min: 1, max: node.replicas },
        { key: "quorumRead", type: "number", label: "Copies per read", min: 1, max: node.replicas });
      fields.push(spread);
      break;
    case "cache":
      if (settings.cacheModel === "keyed") fields.push(
        { key: "cacheEntries", type: "number", label: "Items it holds", min: 1, max: LIMITS.keySpace },
        { key: "ttlMs", type: "number", label: "Expires after (TTL)", unit: "ms", min: 0, max: 600000, first: 100, off: "never" },
        { key: "coalesce", type: "toggle", label: "Coalesce misses", help: "Many misses for one item become one read." });
      else fields.push({ key: "cacheHitRate", type: "percent", label: "Hit rate", min: 0, max: 0.95 });
      fields.push({ key: "cacheModel", type: "choice", label: "Works as", options: [{ value: "probabilistic", label: "Fixed hit rate" }, { value: "keyed", label: "Real keys" }], more: true }, more(size), more(replicas));
      break;
    case "cdn":
      fields.push({ key: "cacheHitRate", type: "percent", label: "Hit rate", min: 0, max: 0.95 }, more(size));
      break;
    case "queue":
      fields.push(queueLimit,
        { key: "ackMode", type: "choice", label: "Delivery", options: [{ value: "at-most-once", label: "At most once" }, { value: "at-least-once", label: "At least once" }] });
      if (settings.ackMode === "at-least-once") fields.push(
        { key: "maxDeliveries", type: "number", label: "Tries per job", min: 1, max: LIMITS.maxDeliveries },
        { key: "visibilityTimeoutMs", type: "number", label: "Hand out again after", unit: "ms", min: 0, max: 60000, first: 100 });
      fields.push(more(size));
      break;
    case "stream":
      fields.push({ key: "partitions", type: "number", label: "Partitions", min: 1, max: LIMITS.partitions }, { key: "consumerGroups", type: "number", label: "Consumer groups", min: 1, max: LIMITS.consumerGroups, more: true }, more(size));
      break;
    case "rate-limiter":
      fields.push({ key: "limit", type: "number", label: "Limit", unit: "requests/s", min: 1, max: LIMITS.capacity }, { key: "burst", type: "number", label: "Burst", unit: "requests", help: "Extra requests it lets through at once.", min: 1, max: LIMITS.capacity });
      break;
    case "object-store":
      fields.push(replicas, size, { key: "storedGb", type: "number", label: "Stored", unit: "GB", min: 0, max: LIMITS.storedGb, first: 10, more: true });
      break;
  }
  if (regions.length > 1) {
    const names = node.region && !regions.includes(node.region) ? [...regions, node.region] : regions;
    fields.push({ key: "region", type: "choice", label: "Region", options: names.map((name) => ({ value: name, label: name })) });
  }
  return fields;
}

/**
 * The next value up or down for a stepper. Steps are 1 below 20, then half the size of the leading
 * digit's place (5s, 50s, 500s), so a few presses always make a visible difference.
 */
export function nudge(value: number, direction: 1 | -1, min: number, max: number, first = 1): number {
  if (direction === 1 && value === 0) return Math.min(max, first);
  if (direction === -1 && value <= first && min === 0) return 0;
  const reference = direction === 1 ? value : value - 1e-6;
  const step = reference < 20 ? 1 : Math.max(1, 10 ** Math.floor(Math.log10(reference)) / 2);
  const next = direction === 1 ? (Math.floor(value / step + 1e-9) + 1) * step : (Math.ceil(value / step - 1e-9) - 1) * step;
  return Math.min(max, Math.max(min, next));
}
