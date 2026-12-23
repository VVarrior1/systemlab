/**
 * The short text a lesson shows: the problem in a sentence or two, and, once it is solved, why the
 * fix works. The long-form `brief` stays in the chapter files for the mock interview.
 */
export interface LessonSummary { problem: string; why: string }

export const summaries: Record<string, LessonSummary> = {
  // Foundations
  "first-request": {
    problem: "An internal orders tool gets 60 requests a second. This design already works: press Run to see what a healthy system looks like.",
    why: "Latency is the sum of every hop. Neither machine is busy, so nothing waits in line and requests take little more than the network and disk time.",
  },
  "find-the-bottleneck": {
    problem: "The catalog now gets 300 requests a second and it is timing out. Find the machine that can't keep up and fix it.",
    why: "A system is only as fast as its busiest machine. Giving the API room above 300 requests a second empties its queue; a bigger database would have changed nothing.",
  },
  "share-the-load": {
    problem: "You already pay for three API replicas, but the service still drowns at 320 requests a second. Get all three working.",
    why: "Traffic sent straight to a server only reaches one replica. A load balancer spreads it across all of them.",
  },
  "littles-law": {
    problem: "A ledger gets 300 requests a second and its database can handle 310. Nothing fails, but requests are waiting in line. Shorten the queue.",
    why: "Near 100% busy, any small burst makes a queue that takes ages to clear. Headroom, not average capacity, is what keeps queues short.",
  },
  "make-reads-cheaper": {
    problem: "A product catalog gets 400 requests a second, 95% of them repeat reads, and the database can only serve 120. Fix it on a budget.",
    why: "A cache answers most repeat reads, so the database only sees misses and writes. Cache capacity is far cheaper than database capacity.",
  },
  // Performance
  "survive-the-spike": {
    problem: "Checkout runs at 250 requests a second, but an evening email doubles that for about ten seconds. Make it hold through the spike.",
    why: "You size for the peak, not the average. Both machines sit in the path, so both need room for double the traffic.",
  },
  "spend-your-budget": {
    problem: "The profile service is fast but costs too much. Keep it fast at 350 requests a second, 92% reads, and get the bill under the cap.",
    why: "Database capacity gets more expensive the bigger it is. A cache takes the reads, so a much smaller database is enough.",
  },
  "the-tail-at-scale": {
    problem: "A product page calls three services at once and waits for all of them. The median page is quick but the slowest 1% is not. Speed up the slow ones.",
    why: "A page is as slow as its slowest call. The pricing service had wild response times, so taming that spread fixes the whole page.",
  },
  "flash-crowd": {
    problem: "A storefront at 200 requests a second goes viral and gets six times that for two seconds. You can't afford to serve everyone: turn some away and keep the rest fast.",
    why: "A short queue limit rejects the overflow at once instead of making everyone wait. The site recovers the moment the burst ends.",
  },
  // Workloads & queues
  "jobs-in-the-queue": {
    problem: "A photo service gets 100 uploads a second, but its one worker makes 60 thumbnails a second. Stop the queue from growing.",
    why: "A queue only buys time. Once the workers together finish more jobs than arrive, the backlog stays near zero.",
  },
  "drain-the-backlog": {
    problem: "A video tool gets 150 jobs a second, and a batch doubles that for nine seconds. Three workers can't clear the backlog. Make it drain.",
    why: "The backlog during a burst grows by arrivals minus what workers finish. Enough worker capacity for the burst means it never builds up.",
  },
  "when-caches-cannot-help": {
    problem: "An order service takes 300 requests a second and 85% are writes. It already has a good cache, and the database is still full. Fix it.",
    why: "Writes always reach the database, whatever the cache does. For a write-heavy load the database itself needs the capacity.",
  },
  "bounded-queues": {
    problem: "A webhook service gets 180 events a second and doubles during batches. The queue grows without limit, so every event ends up late. Keep accepted events fast without adding workers.",
    why: "A limit on the queue refuses what the workers could never finish in time. What gets in stays fast.",
  },
  // Caching deep dive
  "hot-keys": {
    problem: "A profile service gets 500 requests a second over 20,000 profiles, and a few are read constantly. The cache holds only 200 and the database is full.",
    why: "With skewed traffic you don't need to cache everything, just the popular part. Once it fits, the hit rate jumps.",
  },
  "cold-start-and-stampede": {
    problem: "A catalog serves 500 requests a second mostly from cache. Halfway through, the cache is wiped and every request hits the database. Survive it.",
    why: "Coalescing turns many misses for the same item into one database read. A little extra database room covers the rest of the refill.",
  },
  "ttl-and-staleness": {
    problem: "An inventory service caches stock counts forever, so almost 9% of reads are out of date. Get that under 5% without slowing it down.",
    why: "A short expiry time bounds how old an answer can be. It also sends more reads to the database, so that needs a bit more room.",
  },
  "edge-caching": {
    problem: "A docs site runs in Virginia, but 60% of its readers are in Asia and pay 90 ms to cross the ocean. Make it fast for them too.",
    why: "No amount of server capacity shortens the distance. A CDN edge in each region answers most reads right next to the reader.",
  },
  // Reliability
  "lose-a-server": {
    problem: "Checkout runs on two replicas at 300 requests a second. Halfway through, one dies for good. Keep orders flowing.",
    why: "The survivors must be able to carry all the traffic, and the balancer must notice the death quickly. You need both.",
  },
  "protect-the-database": {
    problem: "A ledger's database has a single copy, and it dies partway through. Make its death a blip instead of an outage.",
    why: "Followers keep serving reads and one is promoted to take writes. Fast failover keeps the gap for writes short.",
  },
  "detection-delay": {
    problem: "A search service has spare replicas, but its balancer checks their health only every eight seconds. One replica dies. Cut the errors without buying machines.",
    why: "Until the next check, the balancer keeps sending requests to the dead replica. Checking more often shrinks that window.",
  },
  "retry-storm": {
    problem: "The store behind a profile service gets five times slower for six seconds. The API gives up after 200 ms and retries three times, which makes it worse. Fix it.",
    why: "Retries multiply load on something already struggling. Fewer, more patient calls and some spare capacity let it recover.",
  },
  "circuit-breaker": {
    problem: "A payments database gets ten times slower for four seconds, and the API piles up behind it. Make the API fail fast so it can recover.",
    why: "A circuit breaker stops calling a failing dependency for a while. Callers get an instant no, and the database gets room to recover.",
  },
  "cascading-failure": {
    problem: "A gateway calls users, catalog and pricing on every request. When the pricing store slows down, everything stalls. Contain the damage.",
    why: "A timeout and a breaker on the pricing service stop its slow store from holding up every request in the system.",
  },
  "launch-day": {
    problem: "Launch day: 400 requests a second that double at the peak, a replica that dies right after, and a fixed budget. Hold through all of it.",
    why: "A better cache hit rate is the cheapest capacity. Enough replicas for the peak plus fast health checks absorb the dead one.",
  },
  // Replication & consistency
  "read-replicas": {
    problem: "A catalog gets 600 requests a second, 90% reads, and one database serves them all. No caches allowed. Give the reads somewhere to go.",
    why: "With a leader and followers, every follower adds read capacity while the leader keeps the only copy that takes writes.",
  },
  "replication-lag": {
    problem: "Editors save a price and still see the old one, because replicas run 400 ms behind. Make sure people see their own changes.",
    why: "Read-your-writes sends reads of just-changed data to the leader. That adds load there, so it needs a bit more room.",
  },
  "leader-failover": {
    problem: "A database has a leader and one follower, and failover takes three seconds. The leader dies halfway through. Ride it out.",
    why: "Faster failover shortens the time without writes. More followers mean the reads still have somewhere to go afterwards.",
  },
  // Partitioning
  "shard-the-writes": {
    problem: "A telemetry service takes 1,200 requests a second and 80% are writes. One database can't take them all, and one huge machine is over budget.",
    why: "Followers can't share writes. Sharding splits the data so each shard takes only its own part of the writes.",
  },
  "hot-shard": {
    problem: "The data is split over six shards by signup order, and the oldest accounts are the busiest. One shard is on fire while the rest idle. Even it out.",
    why: "Range sharding put all the busy accounts together. Hashing the key scatters them across every shard.",
  },
  "celebrity-problem": {
    problem: "One celebrity account gets most of 500 requests a second, 90% of them reads. It lives on one shard, and that shard is full.",
    why: "One key can't be split across shards. A cache in front serves that one profile from memory instead.",
  },
  // Traffic control
  "rate-limit-the-api": {
    problem: "A public API built for 300 requests a second is getting 500, about half from scrapers. There is no money for servers. Keep it fast for the requests you accept.",
    why: "A rate limiter turns the extra traffic away before it costs anything. The servers only see what they can handle.",
  },
  "burst-allowance": {
    problem: "A push notification doubles traffic from 300 to 600 requests a second for nine seconds. These are real customers, but the rate limiter turns many away. Let them in.",
    why: "A larger burst allowance lets a short surge through while still capping long-term traffic. The servers then need room to serve it.",
  },
  "backpressure-end-to-end": {
    problem: "A render pipeline gets 400 jobs a second and can finish 240. Nothing is ever refused, so most jobs miss their deadline. Refuse early and keep the rest fast.",
    why: "Work you can't finish is cheapest to refuse at the door. A limiter up front and a short queue keep workers on jobs that still matter.",
  },
  // Multi-region
  "far-away-users": {
    problem: "Everything runs in the US, but half the users are in Europe, 100 ms away. The servers are almost idle and Europe is still slow. Fix it.",
    why: "The time goes to distance, not load. An edge in each region answers nearly all reads without crossing the ocean.",
  },
  "active-active": {
    problem: "You have servers and caches in both the US and Europe, but one database in the US. Europe is still slow. Speed it up and stay in budget.",
    why: "Every cache miss in Europe still crosses the ocean. An edge in front of each stack removes most of them, and lets you shrink the servers.",
  },
  "region-outage": {
    problem: "Two regions each serve half the traffic. The US region goes dark for ten seconds and all its users land on Europe, which is sized for half. Survive it.",
    why: "Failover only works if the survivor can carry everything. The spare capacity in Europe is the price of losing a region safely.",
  },
  // Data systems
  "at-least-once-delivery": {
    problem: "A billing worker keeps crashing and restarting, and any job it was holding is lost. Lose no jobs, and don't bill anyone twice.",
    why: "At-least-once delivery hands a lost job to another worker. An idempotent worker spots repeats, so nothing is billed twice.",
  },
  "dead-letter-queue": {
    problem: "About one job in eight can never succeed, and the queue retries each of them up to ten times. The healthy jobs are stuck behind them.",
    why: "After a couple of tries, a job that keeps failing is set aside. The workers spend their time on jobs that can finish.",
  },
  "quorum-reads-and-writes": {
    problem: "A store has three equal copies, and every write needs all three to answer. One copy dies. Keep writes working without serving old data.",
    why: "Two of three for both reads and writes always overlap on one fresh copy. It also still works with one copy gone.",
  },
  "lost-writes-on-failover": {
    problem: "An orders database tells customers their order is saved before its followers have it. Then the leader dies. Lose as few orders as you can.",
    why: "Anything the followers hadn't received dies with the leader. Less replication lag means fewer orders in that gap.",
  },
  "gray-failure": {
    problem: "The checkout database starts failing 30% of requests but still passes every health check. Hide those failures from customers.",
    why: "Each failure is random, so trying again usually works. A few quick retries turn a 30% failure rate into almost none.",
  },
  "connection-pool-starvation": {
    problem: "An API calls a partner that takes 150 ms to answer, over eight connections per replica. Everything is timing out while every machine looks idle.",
    why: "Each connection is held for the whole 150 ms, so eight can only carry about 50 calls a second. More connections let the traffic through.",
  },
  "object-storage-and-egress": {
    problem: "A media API reads 2 MB files straight from storage. Storage is busy and most of the bill is for bytes sent. Cut both.",
    why: "Popular files don't change, so a CDN can serve most of them. The store sends far fewer bytes.",
  },
  "partitioned-streams": {
    problem: "An event stream has two partitions and two workers. One partition gets very slow for six seconds and holds up half of everything. Limit the damage.",
    why: "A slow partition only blocks its own events. With eight of them, one slow lane holds up an eighth of the traffic instead of half.",
  },
  "split-brain": {
    problem: "A network split leaves a ledger with two leaders, both taking writes, and one side's writes get thrown away. Make sure there is only ever one leader.",
    why: "With consensus, a leader needs a majority. The cut-off side refuses writes instead of accepting ones that will be lost.",
  },
  // Design briefs
  "url-shortener": {
    problem: "Design a link shortener for 800 requests a second. 99% are clicks, and a few thousand links get nearly all of them. An edited link can be a few seconds out of date.",
    why: "Almost everything is a repeat read of a small set of links. A cache that holds them all leaves the database very little to do.",
  },
  "news-feed": {
    problem: "Design a home feed for 700 requests a second, 90% reads. Posts from others can be a few seconds late, and a celebrity's post must not stall anyone.",
    why: "Caching ready-made timelines serves the reads. Sharding the store keeps up with the posts and spreads the busy accounts.",
  },
  "ticket-sale": {
    problem: "Design a ticket sale. Traffic is 350 requests a second and jumps to six times that when it opens. Turning some people away instantly is fine; slow pages are not.",
    why: "A limiter at the door takes what the system can serve and refuses the rest at once. People who get in see a fast page.",
  },
  "chat-and-notifications": {
    problem: "Design a chat service for 500 requests a second, three quarters of them sends. 40% of users are in Europe. Messages must be kept, even for people who are offline.",
    why: "A queue takes messages in quickly and workers store them. Sharding the store spreads all those writes.",
  },
  "metrics-ingestion": {
    problem: "Design metrics ingestion: 900 requests a second on average, 90% writes, climbing all day. The database gets three times slower for five seconds. Dropping a few samples is fine.",
    why: "Many shards leave enough room for the peak and for the slow spell. A limiter caps what can pile up.",
  },
  "payments-ledger": {
    problem: "Design a payments ledger for 240 requests a second, two thirds of them writes. One database copy dies halfway. No payment may be lost.",
    why: "A quorum write lives on several machines before it counts as saved. One dying copy can't take a payment with it.",
  },
  "ride-matching": {
    problem: "Design ride matching for 900 requests a second. 60% of traffic is on the US west coast and 40% in Europe, and a few busy areas get most of it.",
    why: "A full stack in each region avoids the ocean. A short-lived cache takes the reads for the few busiest areas.",
  },
  "log-search": {
    problem: "Design log search: 850 requests a second, 85% of them new log lines. The index gets three times slower for five seconds. Dropping a few lines is fine.",
    why: "The queue and spare shards absorb the slow spell. A limiter in front keeps the backlog small enough to clear.",
  },
  "video-upload-pipeline": {
    problem: "Design video uploads and playback: 600 requests a second, three quarters playback, with a six-fold jump at launch. A worker crashes partway through. Files go straight to storage; you handle the rest.",
    why: "Published video never changes, so the CDN takes most of the surge. The queue holds jobs safely while a worker is down.",
  },
  "collaborative-editing": {
    problem: "Design a shared document editor for 500 requests a second, 60% of them edits. Authors must always see their own typing; others can see it a moment later.",
    why: "Read-your-writes shows authors their own edits. The followers take the other reads.",
  },
  "leaderboard": {
    problem: "Design a game leaderboard: 900 requests a second, 95% reads, nearly all for the same top list. The cache is wiped halfway through. A second or two behind is fine.",
    why: "One cached list serves almost everyone. Coalescing means a wiped cache triggers one refill, not hundreds.",
  },
  "rate-limiter-service": {
    problem: "Design a shared rate limiter that other teams call 1,000 times a second, 55% from the US and 45% from Europe. A late answer is worse than a refusal.",
    why: "A stack in each region keeps every check local. Refusing the excess at once keeps the rest quick.",
  },
  "ad-click-aggregation": {
    problem: "Design ad click counting for 1,000 clicks a second. The counter store gets three times slower for six seconds. Never count a click twice: advertisers pay per click.",
    why: "The queue and extra shards ride out the slow store. Idempotent workers make a redelivered click harmless.",
  },
};
