# Systemlab

MIT licensed. Built by Abdelrahman Mohamed.

Practise system design by fixing systems that break. You get a short problem and a few targets, you change the design, you press Run, and you see which machine gave way. When every target passes, the lesson is solved. There is nothing to write.

**Live:** https://system-design-playground-pi.vercel.app

![A lesson after a failing run: the overloaded machine is red and the targets show what missed](docs/screenshots/lesson.png)

![The lesson list](docs/screenshots/lessons.png)

## Run locally

Use Node.js 22 LTS or newer and npm. Install the locked dependencies, then start the app:

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). To select another port, run `npm run dev -- --port 3001`.

No credentials are needed. Optional settings for the mock interview and cloud accounts are listed in `.env.example`.

## How it works

- **`/` opens your next unsolved lesson.** `/learn` lists all of them and shows what is done and what is next.
- **A lesson is one screen.** The problem and its targets are in a panel; the canvas fills the rest. Add a component with one click and it connects itself where the place is obvious. Select a component to change its replicas, size, hit rate and other settings.
- **Run (or press R)** simulates the design on three seeds and shows the worst value for each target. Each machine fills up with its load and turns red when it is full or dropping requests. After the second run, each target says whether it got better or worse.
- **Next (or press N)** is always available, solved or not.
- **Optional help** sits under "Stuck?": hints, a solution, and starting over. After you pass, one line says why it worked, and "Read more" opens the longer explanation and outside links.
- **58 lessons to solve and 12 short reads.** Thirteen of the lessons are design briefs that start from an empty canvas. The short reads are optional and are not counted in your progress.
- **Linked from the bottom of the lesson list:** a sandbox with templates and your own traffic and failures, saved designs with JSON import and export, an estimation gym (`/gym`), a spoken mock interview (`/mock`), and an optional account to sync between devices.

## What the engine models

- **Engine 2.3.** Heavy-tailed service times; object stores with payload transfer time, storage and egress cost; partitioned streams with consumer groups, per-partition ordering and replay; leader election by heartbeat or consensus with network partitions and split-brain conflicts; at-least-once delivery with visibility timeouts, redelivery, duplicates, idempotent workers and dead-letter queues; quorum databases with tunable W and R; lost writes on leader failover; gray failures (slow servers, flapping replicas, error bursts that health checks miss); connection pools that starve on slow dependencies; tunable circuit breakers and deadlines; keyed caches with hot keys, TTLs, cold starts and request coalescing; leader-follower databases with replication lag, read-your-writes and failover; sharded databases with hash or range partitioning and hot shards; timeouts, retries with backoff and jitter, circuit breakers; bounded queues and token-bucket rate limiters that shed instead of timing out; load balancers with health-check delay and least-connections; parallel fan-out; regions with cross-region latency and geo routing; failure events that recover (server, database, cache flush, slow database, region outage).
- **Cost 2.3.** Per-kind nonlinear provisioned pricing plus usage-based cost from measured traffic (database operations, cache and CDN hits, queue deliveries, cross-region crossings, bytes stored and bytes served), so a cache, a read replica, a bigger database and a queue are genuinely different strategies, with a per-component breakdown of both.

## Architecture

`app/` contains the Next.js App Router pages and `app/api/interview`, the only server route. `components/lesson.tsx` is the lesson screen, `components/architecture-canvas.tsx` the React Flow canvas and toolbar, and `components/inspector.tsx` the settings for the selected component. `lib/editor-store.ts` owns editing state with Zustand.

`lib/connect.ts` decides where a new component goes and how it connects. `lib/scorecard.ts` turns results into target rows and the sentence that says what broke. `lib/path.ts` picks the next lesson. `lib/fields.ts` lists the settings each component offers.

`lib/curriculum/` holds the curriculum: one file per chapter under `chapters/`, the short problem and explanation for every lesson in `summaries.ts`, shared authoring helpers in `shared.ts`, and the index that numbers lessons. `lib/readings/` holds the reading lists. `lib/templates.ts` defines component defaults and sandbox templates. `lib/drills.ts` defines the gym. `lib/interview.ts` and `lib/grading.ts` serve the mock interview.

`lib/simulation/` is independent of React and uses SIM.JS for discrete event scheduling: `index.ts` (engine), `distributions.ts` (seeded RNG, lognormal service times, power-law keys), `cache.ts` (keyed LRU with TTL and coalescing), `insights.ts` (mechanistic explanations), `validate.ts` (topology and limits). `lib/simulation.worker.ts` runs the engine in a browser worker so simulation does not block the editor. `lib/types.ts` defines the contracts shared by the editor, curriculum, simulator, and persistence.

`lib/persistence.ts` validates imported and stored data, versions the storage format, bounds payload sizes, and reports storage failures. Drafts are separate for each lesson and the sandbox. Saved designs are limited to 100 per browser or account. Browser storage is specific to the current browser and deployment origin; clearing it removes local saves. Exported design files provide portable copies.

## Verification

```sh
npm test
npm run typecheck
npm run build
```

The tests cover the engine, cost, curriculum rules (every reference solution passes its targets on three seeds, every starter fails at least one after the first lesson, hints contain no numbers), automatic connections, scoring and diagnosis, the lesson path, drills, the mock interview, and persistence.

For a production server locally:

```sh
npm run build
npm run start
```

## Mock interview

The mock interview at `/mock` is scripted by default. Set `GEMINI_API_KEY` (from [Google AI Studio](https://aistudio.google.com/apikey)) and, optionally, `GRADER_MODEL` to have Gemini play the interviewer and grade the session. Nothing else in the app calls an AI service.

## Optional cloud accounts

Without cloud environment variables, the account dialog says your work is saved in this browser. Email sign-in and cloud sync become available when a Supabase project is configured.

1. Create a Supabase project and apply `supabase/migrations/202609070001_playground.sql` followed by `supabase/migrations/202609100001_v2_progress.sql` using the SQL editor or your Supabase migration workflow.
2. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in `.env.local` and in the matching Vercel environment. Use the public anon or publishable key; never use a service-role or secret key in these variables.
3. Enable email authentication. Configure the Site URL and allowed redirect URLs for the app, including `http://localhost:3000/learn` for local development and the deployed `/learn` URL. Configure an email provider suitable for your production traffic.
4. Restart or rebuild the app after changing public environment variables. Open Account at the bottom of the lesson list, request a sign-in link, then use Sync saved work.

The migrations enable row-level security on designs and progress. A transactional, authenticated `sync_playground` function merges newer designs, retains deletion markers, preserves the earliest lesson completion and best latency result with its associated cost, and keeps the highest attempt, estimation and defense scores. Cloud sync is manual; drafts, attempts and gym progress remain local. Browser saves remain on the device after sign-out, so shared computers require the usual care with browser data.

Cloud merging uses saved timestamps, so device clocks should be reasonably synchronized. Progress records are learning aids, not tamper-proof credentials. There is no public sharing service or server-verified certification.

No Supabase project or credentials are included. Live email delivery, deployed database migrations, and isolation between two real users require verification against your configured project before enabling cloud accounts for users. Official references: [email sign-in](https://supabase.com/docs/reference/javascript/auth-signinwithotp) and [row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security).

## Vercel

Import the repository as a Next.js project. The build command is `npm run build`; Vercel detects the framework output automatically. The guest experience needs no environment variables. Configure `GEMINI_API_KEY` for the AI interviewer and the optional Supabase variables for each environment that should offer cloud accounts, and include that deployment's sign-in redirect URL in Supabase.

## Simulation assumptions and scope

The simulator teaches relationships and tradeoffs; it is not a real infrastructure benchmark. In short:

- Identical ordered architecture, settings, seed and engine version reproduce results byte for byte. Every request is simulated individually, with a five-second end-to-end deadline; supported runs are 1-60 seconds at 1-3,000 requests per second with up to 48 components.
- Service time is 1,000 / capacity ms multiplied by a lognormal draw (low, medium or high variance), so tails are heavy and p99 is not p50 plus a constant. Configured latency is added after the processing lane is released. A lane is busy only while processing; dependency waits are asynchronous, and thread limits and memory pressure are not modeled.
- Requests carry a key drawn from a power law over the configured key space and skew, a read/write flag, and an origin region. Hot keys are what make keyed caches, shards and coalescing behave differently from a hit-rate dial.
- A direct connection to an application server reaches replica 1 only; a load balancer spreads requests over (server, replica) endpoints, round robin or least connections, and refreshes its health view on the configured interval. Workers pull from a shared queue.
- Keyed caches are an LRU with optional TTL, populated write-through; a read served after a later write to the same key counts as stale. Probabilistic caches only model a hit rate and a warm-up ramp.
- Leader-follower databases send writes to the leader and reads to followers; reads inside the replication lag are stale unless read-your-writes routes them to the leader; losing the leader fails writes for the failover time, then promotes a follower, and writes acknowledged inside the lag before the leader died are counted as lost writes. Quorum databases treat replicas as peers with tunable W and R; R + W > N never reads stale data. Sharded databases are independent pools keyed by hash or range.
- At-least-once queues redeliver after a worker death or an expired visibility timeout, count duplicates unless the worker is idempotent, and dead-letter a message after its maximum deliveries. Streams are partitioned logs: every consumer group receives every message, a partition is owned by one worker in a group, and a dead consumer replays from its last committed offset.
- A network partition isolates one database replica with the clients that hash onto it. Heartbeat election produces two leaders and conflicting writes that are discarded when the partition heals; consensus election makes the minority refuse writes instead.
- Timeouts abandon a dependency call while the downstream work keeps consuming capacity; retries back off with full jitter; a circuit breaker opens on a tunable failure ratio over a rolling window and closes on a successful probe. A per-server connection pool caps in-flight dependency calls, so a slow dependency can starve a server whose own utilization looks low. Rate limiters and bounded queues reject on arrival, and rejections are reported separately from errors.
- Gray failures are partial: slow servers and databases, flapping replicas, and error bursts that keep passing health checks.
- Cross-region hops add the configured latency; a CDN is treated as being in the caller's region; a region outage removes every replica in that region until it recovers. Object stores hold whole payloads, so transfer time is part of latency and bytes served count as egress.
- Costs are teaching credits, not provider prices: a per-kind nonlinear provisioned curve plus usage priced from measured operations, storage per GB-month and egress per GB.

Shard rebalancing, cross-shard transactions, secondary indexes, read repair and anti-entropy, stream retention and consumer-group rebalancing, leases and fencing tokens, thread limits, memory pressure, and real billing remain out of scope. The lessons, simulation and result explanations run entirely in the browser; only the optional mock interview calls an AI service.
