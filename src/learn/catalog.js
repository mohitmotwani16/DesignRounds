// The Learn section's table of contents: categories and the metadata of every topic.
// This file ships in the main bundle (sidebar, SEO tags, sitemap); each topic's body
// lives in src/learn/topics/<slug>.js and is loaded only on its own page.
//
// level: Beginner | Intermediate | Advanced. description: the meta description and lede
// (aim for 120-160 characters, naming the concept the way people search for it).
// published: the date a topic first went live, for its structured data.
// A category's `track` links it to an interview discipline (src/data/prompts.js).
// Category ids are stored with community articles, so never rename one.

export const LEARN_PATH = "/learn";
export const LEARN_UPDATED = "2026-12-08";

const NEW = "2026-10-17";
const NOTES = "2026-10-20";
const ML_AI = "2026-10-29";
const GENAI_DEEP = "2026-11-05";
const TRENDS = "2026-12-08";

export const CATEGORIES = [
  {
    id: "roadmaps",
    title: "Learning roadmaps",
    blurb: "The core system design roadmap every role starts with, then one per role that goes deeper.",
    topics: [
      { slug: "system-design-roadmap", title: "System Design Roadmap 2026: Beginner to Advanced, Step by Step", short: "System design roadmap", level: "Beginner", description: "The core system design roadmap every engineer starts with: fundamentals, building blocks, distributed systems and interview practice, each step linked to a free guide.", published: NEW },
      { slug: "backend-system-design-roadmap", title: "Backend System Design Roadmap: LLD, Databases and Real Systems", short: "Backend roadmap", level: "Intermediate", description: "The backend (SDE) system design roadmap after the core: low-level design, API and database depth, reliable async work and the building blocks of classic questions.", published: NEW },
      { slug: "data-engineering-roadmap", title: "Data Engineering Roadmap 2026: From Pipelines to Interviews", short: "Data engineering roadmap", level: "Beginner", description: "A step-by-step data engineering roadmap for 2026: Spark batch, Kafka streaming, data modeling, lakehouse storage, data quality, backfills and interviews.", published: NEW, updated: "2026-10-21" },
      { slug: "machine-learning-system-design-roadmap", title: "ML System Design Roadmap 2026: How to Become an ML Engineer", short: "ML system design roadmap", level: "Intermediate", description: "A step-by-step ML system design roadmap: problem framing, training data, features, models, serving, evaluation, monitoring, ranking and worked interviews.", published: NEW, updated: ML_AI },
      { slug: "ai-engineering-roadmap", title: "AI Engineer Roadmap 2026: LLM Apps, RAG, Agents and Evals", short: "AI engineer roadmap", level: "Intermediate", description: "How to become an AI engineer, step by step: LLM basics, prompting, RAG, agents and tool calling, evals, guardrails, LLMOps, cost and system design interviews.", published: ML_AI },
      { slug: "platform-engineering-roadmap", title: "Platform Engineering and SRE Roadmap: Kubernetes to SLOs", short: "Platform and SRE roadmap", level: "Intermediate", description: "A platform engineering and SRE roadmap: containers, Kubernetes, infrastructure as code, CI/CD, observability, SLOs, incident response and resilience.", published: NEW },
      { slug: "distributed-systems-roadmap", title: "Distributed Systems Roadmap: Replication, Consensus, Consistency", short: "Distributed systems roadmap", level: "Advanced", description: "A distributed systems roadmap: failure models, replication and quorums, consistency, clocks, consensus with Raft, CRDTs and geo-replicated databases.", published: NEW },
      { slug: "frontend-system-design-roadmap", title: "Frontend System Design Roadmap: Web and Mobile Interviews", short: "Frontend system design roadmap", level: "Intermediate", description: "A frontend system design roadmap for web and mobile: rendering strategies, state, caching, performance, offline sync, security and release engineering.", published: NEW },
    ],
  },
  {
    id: "foundations",
    title: "Foundations",
    blurb: "The vocabulary every design discussion uses: scale, latency, availability, estimation and consistency.",
    topics: [
      { slug: "core-design-challenges", title: "Core System Design Challenges and How to Scale a System", short: "Core design challenges", level: "Beginner", description: "The four recurring challenges of web-scale systems (users, data, speed, consistency) and the scaling toolkit that solves them, with diagrams and numbers.", published: NOTES },
      { slug: "non-functional-requirements", title: "Non-Functional Requirements: Availability, Scalability, Latency, Consistency", short: "Non-functional requirements", level: "Beginner", description: "Non-functional requirements in system design: availability, scalability, latency and consistency, how to state them, and the patterns that deliver each one.", published: NOTES },
      { slug: "scalability", title: "Scalability: Vertical vs Horizontal Scaling", short: "Scalability", level: "Beginner", description: "What scalability means, vertical vs horizontal scaling, stateless services, and how real systems grow from one server to thousands." },
      { slug: "latency-vs-throughput", title: "Latency vs Throughput", short: "Latency vs throughput", level: "Beginner", description: "Latency vs throughput explained: percentiles (p50, p99), tail latency, Little's Law, and how to reason about both in system design." },
      { slug: "availability", title: "Availability, SLAs, SLOs and the Nines", short: "Availability and SLOs", level: "Beginner", description: "Availability explained: the nines, SLA vs SLO vs SLI, error budgets, and how redundancy and failover raise uptime in real systems." },
      { slug: "measuring-load-qps", title: "QPS, Load Parameters and Resource Estimation", short: "QPS and load", level: "Beginner", description: "How to describe load: DAU to QPS, read/write ratio, connections, throughput vs RPS, latency vs response time, what each QPS tier needs, with real examples.", published: NOTES },
      { slug: "back-of-the-envelope-estimation", title: "Back-of-the-Envelope Estimation", short: "Capacity estimation", level: "Beginner", description: "How to do back-of-the-envelope estimation for system design: QPS, storage, bandwidth, latency numbers and powers of two, with worked examples." },
      { slug: "data-modeling-for-system-design", title: "Data Modeling for System Design Interviews: Entities to Partition Keys", short: "Data modeling", level: "Beginner", description: "How to model data in a system design interview: entities, relationships, access patterns, choosing SQL, document or wide-column stores, keys, indexes and partitioning.", published: "2026-10-24" },
      { slug: "cap-theorem", title: "CAP Theorem and PACELC", short: "CAP theorem", level: "Intermediate", description: "The CAP theorem explained correctly: what partitions force you to choose, CP vs AP systems, and PACELC's latency vs consistency trade-off." },
      { slug: "consistency-models", title: "Consistency Models: Strong, Eventual and Causal", short: "Consistency models", level: "Intermediate", description: "Consistency models explained: linearizability, sequential, causal, read-your-writes and eventual consistency, with examples of where each fits." },
      { slug: "acid-vs-base", title: "ACID vs BASE", short: "ACID vs BASE", level: "Beginner", description: "ACID vs BASE explained: atomicity, consistency, isolation, durability, and the basically-available, eventually-consistent alternative." },
    ],
  },
  {
    id: "networking",
    title: "Networking & APIs",
    blurb: "How requests travel: DNS, HTTP, transports, API styles, real-time channels, load balancers and CDNs.",
    topics: [
      { slug: "dns", title: "How DNS Works", short: "DNS", level: "Beginner", description: "How DNS resolution works step by step: resolvers, root and TLD servers, record types, TTLs and caching, and DNS-based load balancing." },
      { slug: "http", title: "HTTP/1.1 vs HTTP/2 vs HTTP/3", short: "HTTP versions", level: "Beginner", description: "HTTP/1.1, HTTP/2 and HTTP/3 compared: connections, multiplexing, head-of-line blocking, QUIC, TLS, and what each means for performance." },
      { slug: "tcp-vs-udp", title: "TCP vs UDP", short: "TCP vs UDP", level: "Beginner", description: "TCP vs UDP explained: the three-way handshake, reliability, ordering and congestion control, and when to choose UDP for real-time traffic." },
      { slug: "api-styles", title: "REST vs gRPC vs GraphQL", short: "REST vs gRPC vs GraphQL", level: "Intermediate", description: "REST vs gRPC vs GraphQL compared: payloads, contracts, performance, streaming and caching, and which API style fits which system." },
      { slug: "api-design", title: "API Design Best Practices: Resources, Versioning and Errors", short: "API design", level: "Beginner", description: "REST API design best practices for system design: resource naming, status codes, versioning, pagination, idempotency, errors and backward compatibility.", published: NEW },
      { slug: "real-time-communication", title: "WebSockets vs Server-Sent Events vs Long Polling", short: "WebSockets, SSE, polling", level: "Intermediate", description: "WebSockets vs SSE vs long polling: how each pushes data to clients, connection costs at scale, and how chat and live feeds use them." },
      { slug: "load-balancing", title: "Load Balancing: L4 vs L7 and Algorithms", short: "Load balancing", level: "Beginner", description: "Load balancing explained: L4 vs L7 load balancers, round robin, least connections, consistent hashing, health checks and sticky sessions." },
      { slug: "api-gateway", title: "API Gateway: Features, Examples and Reverse Proxy vs Gateway", short: "API gateway", level: "Beginner", description: "What an API gateway does: routing, auth, rate limiting, protocol translation, transformation and aggregation, popular gateways, and reverse proxy vs gateway." },
      { slug: "cdn", title: "CDN vs Application Cache: How Content Delivery Networks Work", short: "CDN", level: "Beginner", description: "How a CDN works, what it caches well and what it can't, data-level caching in Redis, origin shielding, and a framework for deciding what goes where." },
    ],
  },
  {
    id: "databases",
    title: "Databases & storage",
    blurb: "Choosing and scaling storage: data models, indexes, replication, sharding, transactions, search and blobs.",
    topics: [
      { slug: "sql-vs-nosql", title: "SQL vs NoSQL vs Object Storage: How to Choose Storage", short: "SQL vs NoSQL", level: "Beginner", description: "The three kinds of storage (SQL, NoSQL and blob storage) and how to choose: data model, transactions, consistency, query needs, \"just use Postgres\" and hybrid designs.", published: NOTES },
      { slug: "relational-databases", title: "Relational (SQL) Databases: Tables, Keys and ACID Transactions", short: "Relational databases", level: "Beginner", description: "How relational databases work: schemas, primary and foreign keys, joins, ACID transactions and the WAL, where SQL fits, popular engines and how they scale.", published: NOTES },
      { slug: "nosql-database-types", title: "NoSQL Databases: Key-Value, Document, Wide-Column and Graph", short: "NoSQL databases", level: "Beginner", description: "Why NoSQL exists (schema rigidity, horizontal scaling), the four families with examples, when to use NoSQL and what it gives up compared with SQL.", published: NOTES },
      { slug: "key-value-databases", title: "Key-Value Databases: Redis, DynamoDB and When to Use Them", short: "Key-value databases", level: "Beginner", description: "Key-value databases explained: the Dynamo idea, get/put/delete by key, why lookups are fast and scaling is easy, key design, and real uses at Dropbox, Snap and Disney+.", published: NOTES },
      { slug: "document-databases", title: "Document Databases: MongoDB, JSON Documents and When to Use Them", short: "Document databases", level: "Beginner", description: "Document databases explained: the ORM problem, self-contained JSON documents, embedding vs referencing, where they fit, where they don't, and MongoDB basics.", published: NOTES },
      { slug: "oltp-vs-olap", title: "OLTP vs OLAP: Transactional vs Analytical Databases", short: "OLTP vs OLAP", level: "Beginner", description: "OLTP vs OLAP explained: small key lookups vs huge scans, why warehouses use column storage and compression, star schemas, and how ETL connects the two.", published: NOTES },
      { slug: "database-indexing", title: "Database Indexing and Storage Engines: Hash Indexes, B-Trees and LSM Trees", short: "Indexing and storage engines", level: "Intermediate", description: "How databases store and find data: sequential vs random I/O, hash indexes, B-tree search and node splits, LSM trees, composite and covering indexes, and when an index hurts.", published: NOTES },
      { slug: "lsm-trees-sstables", title: "LSM Trees and SSTables: How Write-Heavy Databases Work", short: "LSM trees and SSTables", level: "Advanced", description: "LSM trees and SSTables explained: sparse indexes, memtables and the WAL, leveled compaction, tombstones, Bloom-filtered reads and write amplification, with runnable code.", published: NOTES },
      { slug: "scaling-databases", title: "How to Scale a Database: Replication, Caching and Sharding", short: "Scaling databases", level: "Beginner", description: "How to scale a database step by step: vertical vs horizontal, replicas and caching for reads, partitioning for writes, and combining partitions with replicas.", published: NOTES },
      { slug: "replication", title: "Database Replication: Leader-Follower, Multi-Leader and Leaderless", short: "Replication", level: "Intermediate", description: "Database replication explained: single-leader, multi-leader and leaderless designs, replication logs, sync vs async and semi-sync, failover, and a Redis hands-on.", published: NOTES },
      { slug: "change-data-capture", title: "Change Data Capture (CDC): Syncing Search, Caches and Warehouses", short: "Change data capture", level: "Intermediate", description: "Change data capture explained: the dual-write problem, log-based CDC with Debezium and Kafka, trigger and polling alternatives, use cases and trade-offs.", published: NOTES },
      { slug: "sharding", title: "Database Sharding and Partitioning: Keys, Indexes and Rebalancing", short: "Sharding", level: "Intermediate", description: "Sharding explained: range vs hash vs composite keys, choosing a shard key, hot spots and salting, local vs global secondary indexes, rebalancing and a MySQL demo.", published: NOTES },
      { slug: "consistent-hashing", title: "Consistent Hashing", short: "Consistent hashing", level: "Intermediate", description: "Consistent hashing explained with diagrams: the hash ring, virtual nodes, minimal data movement, and its use in caches and databases." },
      { slug: "transactions-isolation-levels", title: "Transactions and Isolation Levels", short: "Isolation levels", level: "Advanced", description: "Transaction isolation levels explained: dirty reads, non-repeatable reads, phantoms, write skew, MVCC, snapshot isolation and serializability." },
      { slug: "optimistic-vs-pessimistic-locking", title: "Optimistic vs Pessimistic Locking", short: "Optimistic vs pessimistic locking", level: "Intermediate", description: "Optimistic vs pessimistic locking explained: version columns, SELECT FOR UPDATE, lost updates, and how ticket booking avoids selling the same seat twice.", published: NEW },
      { slug: "connection-pooling", title: "Database Connection Pooling", short: "Connection pooling", level: "Intermediate", description: "Database connection pooling explained: why connections are expensive, pool sizing, PgBouncer-style poolers, serverless pitfalls and pool exhaustion.", published: NEW },
      { slug: "database-optimization", title: "Database Optimization: Indexes, Hot/Cold Data, Denormalization and Views", short: "Database optimization", level: "Intermediate", description: "Practical database optimization: choosing indexes, EXPLAIN, separating hot and cold data, denormalization and materialized views, with the trade-offs of each.", published: NOTES },
      { slug: "normalization-denormalization", title: "Normalization vs Denormalization", short: "Normalization", level: "Beginner", description: "Normalization vs denormalization: normal forms, joins vs duplication, read vs write trade-offs, and how to model data for access patterns." },
      { slug: "time-series-databases", title: "Time-Series Databases", short: "Time-series databases", level: "Intermediate", description: "Time-series databases explained: append-heavy writes, compression, downsampling, retention and how metrics and IoT systems store data." },
      { slug: "search-and-inverted-index", title: "Full-Text Search and the Inverted Index", short: "Search and inverted index", level: "Intermediate", description: "How full-text search works: inverted indexes, tokenization, relevance ranking with BM25, and keeping a search index in sync with a database." },
      { slug: "object-storage", title: "Object Storage and Blob Stores", short: "Object storage", level: "Beginner", description: "Object storage explained: buckets, keys and metadata, durability, presigned URLs, multipart uploads, and storing media in system design." },
      { slug: "geospatial-indexing", title: "Geospatial Indexing: Geohash, Quadtrees and S2", short: "Geospatial indexing", level: "Advanced", description: "Geospatial indexing explained: geohash, quadtrees and S2 cells, nearby search, and how ride-hailing and maps find what is close." },
    ],
  },
  {
    id: "caching",
    title: "Caching",
    blurb: "Making reads fast without serving wrong data: placement, strategies, eviction and invalidation.",
    topics: [
      { slug: "caching", title: "Caching: How It Works, Where It Lives and Why It Matters", short: "Caching basics", level: "Beginner", description: "Caching explained: the speed gap, power laws, time-bounded copies, hit rate math, and the four caching layers from browser and CDN to Redis and the database." },
      { slug: "cache-strategies", title: "Cache-Aside vs Read-Through vs Write-Through vs Write-Behind", short: "Cache strategies", level: "Intermediate", description: "Caching strategies compared with labs: cache-aside, read-through, write-through, write-behind and write-around, consistency, data loss and pollution." },
      { slug: "cache-eviction", title: "Cache Eviction Policies: LRU vs LFU and Sizing a Cache", short: "Eviction policies", level: "Intermediate", description: "Cache eviction explained: LRU, LFU, Redis approximations, choosing a policy, memory math for sizing a cache, and monitoring evictions and hit rate." },
      { slug: "cache-invalidation", title: "Cache Invalidation: TTLs, Explicit Invalidation and Stale-While-Revalidate", short: "Invalidation and stampedes", level: "Advanced", description: "How to keep cached data fresh: choosing TTLs, explicit and event-driven invalidation, TTL as a safety net, stale-while-revalidate and TTL jitter." },
      { slug: "cache-key-design", title: "Cache Key Design: Namespaces, Versioning and Key Size", short: "Cache key design", level: "Beginner", description: "How to design cache keys: namespaced and versioned keys, key size, common key patterns, hash tags, and avoiding collisions and unbounded key spaces.", published: NOTES },
      { slug: "cache-consistency", title: "Cache Consistency: Dual Writes, Races and Delete vs Update", short: "Cache consistency", level: "Advanced", description: "Why caches go stale: the dual-write problem, read/write races, why delete beats update, delayed double delete, version stamps and a staleness spectrum.", published: NOTES },
      { slug: "distributed-caching", title: "Distributed Caching: Sharding, Redis Cluster and Hot Keys", short: "Distributed caching", level: "Intermediate", description: "Sharding a cache across nodes: modulo vs consistent hashing, Redis Cluster hash slots and hash tags, client vs proxy routing, and hot key fixes.", published: NOTES },
      { slug: "cache-high-availability", title: "Cache High Availability: Replicas, Sentinel and Redis Cluster", short: "Cache high availability", level: "Intermediate", description: "Keeping a cache up when nodes fail: primary-replica replication, Redis Sentinel failover, split brain, Redis Cluster HA, and graceful degradation.", published: NOTES },
      { slug: "cache-warming", title: "Cache Warming and Cold Starts", short: "Cache warming", level: "Intermediate", description: "Why a cold cache can take down a database, when cold starts happen, warm-up strategies (gradual, ramped, pre-loaded) and protecting the database.", published: NOTES },
      { slug: "cache-failure-modes", title: "Cache Penetration, Avalanche and Stampede (Thundering Herd)", short: "Cache failure modes", level: "Intermediate", description: "The three cache failure modes and their defenses: Bloom filters and null caching, TTL jitter, request coalescing, stale-while-revalidate, with labs.", published: NOTES },
      { slug: "cache-security-and-monitoring", title: "Cache Security and Monitoring: What Not to Cache, What to Measure", short: "Cache security and monitoring", level: "Intermediate", description: "Cache security risks (auth leakage, cached credentials, PII) and the four metrics to monitor: hit rate, latency, evictions and memory, with alert thresholds.", published: NOTES },
      { slug: "caching-in-interviews", title: "How to Discuss Caching in a System Design Interview", short: "Caching in interviews", level: "Intermediate", description: "An eight-point checklist for caching in system design interviews, worked through an e-commerce product page: what to say, common mistakes and what interviewers want.", published: NOTES },
      { slug: "cache-first-pattern", title: "The Cache-First Pattern: Caching at 100M Users", short: "Cache-first pattern", level: "Beginner", description: "Why caching becomes mandatory at large scale: protection, speed and cost, what to cache, which strategy, when not to cache, and how to present it.", published: NOTES },
      { slug: "redis", title: "Redis in System Design: Data Structures and Use Cases", short: "Redis", level: "Beginner", description: "Redis explained for system design: strings, hashes, sorted sets and streams, caching, leaderboards, rate limits, persistence, replication and Redis Cluster.", published: NEW },
    ],
  },
  {
    id: "messaging",
    title: "Messaging & async processing",
    blurb: "Decoupling work in time: queues, pub/sub, event logs, delivery guarantees and distributed transactions.",
    topics: [
      { slug: "message-queues", title: "Message Queues", short: "Message queues", level: "Beginner", description: "Message queues explained: producers, consumers, acknowledgements, visibility timeouts, dead-letter queues, and when to make work async." },
      { slug: "pub-sub", title: "Publish-Subscribe Messaging", short: "Pub/sub", level: "Beginner", description: "Publish-subscribe explained: topics, fan-out to many subscribers, push vs pull delivery, and how pub/sub differs from a work queue." },
      { slug: "event-streaming-kafka", title: "Event Streaming and Kafka: Log-Based Message Brokers", short: "Event streaming (Kafka)", level: "Intermediate", description: "How Kafka and log-based brokers work: partitions, offsets, consumer groups, retention, ordering guarantees and replay." },
      { slug: "delivery-semantics", title: "Delivery Guarantees: At-Most-Once, At-Least-Once and Exactly-Once", short: "Delivery guarantees", level: "Intermediate", description: "Message delivery semantics explained: at-most-once, at-least-once and effectively-once processing, duplicates, and how to handle them." },
      { slug: "idempotency", title: "Idempotency and Idempotency Keys", short: "Idempotency", level: "Intermediate", description: "Idempotency in APIs and consumers: idempotency keys, dedup tables, safe retries for payments, and designing idempotent operations." },
      { slug: "backpressure", title: "Backpressure and Flow Control", short: "Backpressure", level: "Intermediate", description: "Backpressure explained: bounded queues, flow control, dropping vs blocking vs buffering, and keeping fast producers from sinking slow consumers." },
      { slug: "event-sourcing-cqrs", title: "CQRS and Event Sourcing: Separating Reads from Writes", short: "Event sourcing and CQRS", level: "Advanced", description: "CQRS explained with real examples (MySQL + Elasticsearch, DynamoDB notifications), lightweight CQRS, cloud implementations, and event sourcing." },
      { slug: "outbox-pattern", title: "Transactional Outbox and Change Data Capture", short: "Outbox and CDC", level: "Advanced", description: "The transactional outbox pattern and change data capture: avoiding dual writes, publishing events reliably, and Debezium-style CDC." },
      { slug: "saga-pattern", title: "The Saga Pattern for Distributed Transactions", short: "Sagas", level: "Advanced", description: "The saga pattern explained: orchestration vs choreography, compensating actions, and keeping data consistent across microservices." },
      { slug: "two-phase-commit", title: "Two-Phase Commit (2PC)", short: "Two-phase commit", level: "Advanced", description: "Two-phase commit explained: prepare and commit phases, the coordinator, blocking failures, and why most microservices prefer sagas." },
    ],
  },
  {
    id: "distributed",
    title: "Distributed systems",
    track: "distributed-systems",
    blurb: "Getting many machines to agree: failures, quorums, consensus, leaders, locks, clocks, IDs, gossip and CRDTs.",
    topics: [
      { slug: "fallacies-of-distributed-computing", title: "Partial Failure and the Fallacies of Distributed Computing", short: "Partial failure and fallacies", level: "Intermediate", description: "Why distributed systems are hard: partial failure, unreliable networks, the eight fallacies of distributed computing, and crash to Byzantine failure models.", published: NEW },
      { slug: "two-generals-and-flp", title: "The Two Generals Problem and FLP Impossibility", short: "Two generals and FLP", level: "Advanced", description: "The Two Generals Problem and the FLP impossibility result explained simply, and why real systems still reach agreement with timeouts and majorities.", published: NEW },
      { slug: "quorums", title: "Quorum Reads and Writes: R + W > N, Sloppy Quorums and Hinted Handoff", short: "Quorums", level: "Advanced", description: "Quorum replication explained: N, R and W, why R + W > N gives overlapping reads, sloppy quorums, hinted handoff, read repair and tunable consistency.", published: NEW },
      { slug: "dynamo-style-key-value-store", title: "How Dynamo-Style Key-Value Stores Work", short: "Dynamo-style KV stores", level: "Advanced", description: "How Dynamo-style key-value stores work: partitioning on a hash ring, replication, quorums, vector clocks, anti-entropy and failure handling, step by step.", published: NEW },
      { slug: "write-ahead-log", title: "Write-Ahead Logging (WAL) and Durability", short: "Write-ahead log", level: "Intermediate", description: "Write-ahead logging explained: why databases log before they write, fsync and group commit, checkpoints, crash recovery and log-based replication.", published: NEW },
      { slug: "merkle-trees", title: "Merkle Trees and Anti-Entropy Repair", short: "Merkle trees", level: "Advanced", description: "Merkle trees explained: hash trees that compare large datasets cheaply, anti-entropy repair between replicas, and their use in Cassandra, Git and blockchains.", published: NEW },
      { slug: "consensus", title: "Consensus Algorithms: Raft and Paxos", short: "Consensus (Raft, Paxos)", level: "Advanced", description: "Consensus explained through Raft: leader election, log replication, majorities and terms, plus where Paxos, etcd and ZooKeeper fit." },
      { slug: "leader-election", title: "Leader Election", short: "Leader election", level: "Advanced", description: "Leader election in distributed systems: leases, heartbeats, split brain, fencing, and electing a leader with etcd or ZooKeeper." },
      { slug: "distributed-locks", title: "Distributed Locks and Fencing Tokens", short: "Distributed locks", level: "Advanced", description: "Distributed locks explained: lease-based locks, why process pauses break them, fencing tokens, and when to avoid locking entirely." },
      { slug: "clocks-and-ordering", title: "Time, Clocks and Ordering: Lamport and Vector Clocks", short: "Clocks and ordering", level: "Advanced", description: "Ordering events without a global clock: clock skew, Lamport timestamps, vector clocks, hybrid logical clocks and TrueTime." },
      { slug: "crdts", title: "CRDTs: Conflict-Free Replicated Data Types", short: "CRDTs", level: "Advanced", description: "CRDTs explained: counters, sets and sequences that merge without conflicts, state vs operation based CRDTs, and how collaborative editors use them.", published: NEW },
      { slug: "hot-partitions", title: "Hot Keys and Hot Partitions: Detecting and Fixing Skew", short: "Hot keys and partitions", level: "Intermediate", description: "Hot keys and hot partitions explained: why skew breaks sharded systems, detecting them, key salting, splitting, caching and request coalescing fixes.", published: NEW },
      { slug: "distributed-sql", title: "Distributed SQL Databases: Spanner, CockroachDB and NewSQL", short: "Distributed SQL", level: "Advanced", description: "How distributed SQL databases work: range sharding, Raft-replicated ranges, distributed transactions and clocks in Spanner, CockroachDB and similar systems.", published: NEW },
      { slug: "geo-replication", title: "Geo-Replication: Multi-Region Databases and Active-Active", short: "Geo-replication", level: "Advanced", description: "Geo-replication explained: single-leader vs multi-leader (active-active) across regions, conflict resolution, follower reads, failover and data residency.", published: NEW },
      { slug: "unique-id-generation", title: "Unique ID Generation: Snowflake, UUID, ULID and Custom IDs", short: "Unique IDs", level: "Intermediate", description: "Generating unique IDs in distributed systems: why auto-increment breaks, Snowflake bit layout and code, UUID vs ULID vs partitioned sequences, and Stripe-style IDs.", published: NOTES },
      { slug: "gossip-protocol", title: "Gossip Protocols and Failure Detection", short: "Gossip and failure detection", level: "Advanced", description: "Gossip protocols explained: epidemic dissemination, membership, phi-accrual failure detection, and how Cassandra and Consul use gossip." },
      { slug: "probabilistic-data-structures", title: "Bloom Filter vs HyperLogLog vs Count-Min Sketch, Explained", short: "Bloom filters and sketches", level: "Intermediate", description: "Probabilistic data structures explained: Bloom filters for membership, HyperLogLog for distinct counts, count-min sketch for frequencies, error rates and real uses." },
    ],
  },
  {
    id: "reliability",
    title: "Reliability & resilience",
    blurb: "Staying up when parts fail: rate limits, timeouts, circuit breakers, shedding load and recovering from disasters.",
    topics: [
      { slug: "rate-limiting", title: "Rate Limiting Algorithms: Token Bucket to Sliding Window", short: "Rate limiting", level: "Intermediate", description: "Rate limiting algorithms explained: token bucket, leaky bucket, fixed and sliding windows, and building a distributed rate limiter." },
      { slug: "circuit-breaker", title: "Circuit Breakers and Bulkheads", short: "Circuit breakers", level: "Intermediate", description: "The circuit breaker pattern explained: closed, open and half-open states, bulkheads, and stopping one slow dependency from taking down everything." },
      { slug: "fallbacks-graceful-degradation", title: "Fallbacks and Graceful Degradation", short: "Fallbacks", level: "Intermediate", description: "Fallback strategies when a dependency fails: cached responses, safe defaults, graceful degradation and placeholders, and how they pair with circuit breakers.", published: NOTES },
      { slug: "retries-and-timeouts", title: "Timeouts, Retries and Exponential Backoff", short: "Timeouts and retries", level: "Intermediate", description: "Timeouts and retries done right: exponential backoff with jitter, retry budgets, deadlines, and avoiding retry storms." },
      { slug: "load-shedding", title: "What Is Load Shedding in System Design? Graceful Degradation", short: "Load shedding", level: "Advanced", description: "What load shedding is in system design and how to do it: concurrency limits, priorities, bounded queues, fast 503s and graceful degradation under overload." },
      { slug: "disaster-recovery", title: "Disaster Recovery: RPO, RTO and Multi-Region", short: "Disaster recovery", level: "Advanced", description: "Disaster recovery explained: RPO and RTO, backups, warm and hot standbys, active-active multi-region, and testing failover." },
      { slug: "health-checks-failover", title: "Health Checks and Failover", short: "Health checks and failover", level: "Intermediate", description: "Health checks and failover: liveness vs readiness, deep vs shallow checks, failure detection, and automatic failover without flapping." },
    ],
  },
  {
    id: "architecture",
    title: "Architecture patterns",
    blurb: "Shaping whole systems: service boundaries, dataflow, discovery, serverless, API conventions and fan-out.",
    topics: [
      { slug: "monolith-vs-microservices", title: "Monolith vs Microservices", short: "Monolith vs microservices", level: "Beginner", description: "Monolith vs microservices: deployment, team ownership, data boundaries and operational cost, plus the modular monolith in between." },
      { slug: "sync-vs-async-communication", title: "Synchronous vs Asynchronous Communication Between Microservices", short: "Sync vs async communication", level: "Beginner", description: "How microservices communicate: blocking request/response vs messages and events, cascading failures, thread pool exhaustion, and when to use each.", published: NOTES },
      { slug: "database-per-service", title: "Database per Microservice", short: "Database per service", level: "Intermediate", description: "The database-per-service pattern: each microservice owns its data behind an API, the benefits, the consistency and cross-service query costs, and when not to use it.", published: NOTES },
      { slug: "stateless-vs-stateful", title: "Stateless vs Stateful Servers: Sessions, Sticky Sessions and Shared State", short: "Stateless vs stateful", level: "Beginner", description: "Why scalable web servers are stateless: the lost shopping cart, sticky sessions, client-side storage options and shared session stores like Redis.", published: NOTES },
      { slug: "service-discovery", title: "Service Discovery", short: "Service discovery", level: "Intermediate", description: "Service discovery explained: client-side vs server-side discovery, service registries, DNS-based discovery and Kubernetes services." },
      { slug: "service-mesh", title: "Service Mesh and the Sidecar Pattern", short: "Service mesh", level: "Advanced", description: "What a service mesh does: sidecar proxies, mTLS, retries, traffic shifting and observability, and when it is worth the complexity." },
      { slug: "serverless", title: "Serverless Architecture", short: "Serverless", level: "Beginner", description: "Serverless architecture explained: functions as a service, cold starts, scaling to zero, limits, pricing, and the workloads it suits.", updated: "2026-10-21" },
      { slug: "pagination", title: "Cursor vs Offset Pagination in APIs: How Each Works", short: "Pagination", level: "Beginner", description: "API pagination explained: offset vs cursor (keyset) pagination, how each works, stable ordering, performance on large tables, and designing opaque cursors." },
      { slug: "webhooks", title: "Webhooks", short: "Webhooks", level: "Beginner", description: "How webhooks work: event delivery over HTTP, signatures, retries and idempotency, ordering, and building a reliable webhook system." },
      { slug: "dataflow-patterns", title: "Dataflow Patterns: Database, Service Calls, Message Queues, Push vs Pull", short: "Dataflow and push vs pull", level: "Beginner", description: "How data moves between services: a shared database, synchronous calls or message queues, and push vs pull delivery with long polling and server-sent events.", published: NOTES },
      { slug: "fan-out", title: "Fan-Out on Write vs Fan-Out on Read (and Fan-Out/Fan-In)", short: "Fan-out", level: "Intermediate", description: "Fan-out on write vs fan-out on read for timelines, Twitter's hybrid for celebrities, and the general fan-out/fan-in pattern for search, feeds and notifications.", published: NOTES },
      { slug: "precomputation-pattern", title: "The Pre-Computing Pattern: Compute on Write, Not on Read", short: "Pre-computing", level: "Intermediate", description: "Pre-computing explained: move expensive, repeated queries to write time with materialized views, denormalization, indexes and fan-out; trade-offs and hybrids.", published: NOTES },
      { slug: "two-stage-processing", title: "Two-Stage Processing: Fast Filter, Then Precise Ranking", short: "Two-stage processing", level: "Intermediate", description: "The two-stage pattern behind search, recommendations and fraud detection: a cheap high-recall filter, then expensive ranking on a small candidate set.", published: NOTES },
    ],
  },
  {
    id: "building-blocks",
    title: "Real-world building blocks",
    track: "software-engineering",
    blurb: "The specific mechanisms behind classic design questions: typeahead, video delivery, payments, uploads and scheduling.",
    topics: [
      { slug: "video-streaming-adaptive-bitrate", title: "Video Streaming: Transcoding, HLS, DASH and Adaptive Bitrate", short: "Video streaming (HLS, DASH)", level: "Intermediate", description: "How video streaming works: upload, transcoding ladders, HLS and DASH segments, adaptive bitrate players and CDN delivery behind YouTube and Netflix.", published: NEW },
      { slug: "payment-system-ledger", title: "Payment Systems: Ledgers, Double-Entry Accounting and Reconciliation", short: "Payments and ledgers", level: "Advanced", description: "How payment systems stay correct: double-entry ledgers, payment state machines, idempotent PSP calls, webhooks and daily reconciliation, step by step.", published: NEW },
      { slug: "resumable-file-uploads", title: "Large File Uploads: Chunking, Resumable Uploads and Deduplication", short: "Resumable uploads", level: "Intermediate", description: "Designing large file uploads: chunking, resumable and multipart uploads, presigned URLs, checksums, content-defined deduplication and sync for cloud storage.", published: NEW },
      { slug: "distributed-task-scheduler", title: "Distributed Job Scheduling: Cron, Delayed Jobs and Leases", short: "Job scheduling", level: "Advanced", description: "How distributed job schedulers work: cron and delayed jobs, time-bucketed queues, leases and heartbeats, retries, at-least-once execution and dead letters.", published: NEW },
    ],
  },
  {
    id: "low-level-design",
    title: "Low-level design (LLD)",
    track: "software-engineering",
    blurb: "Designing the code inside a service: object-oriented design, SOLID principles and the patterns LLD rounds expect.",
    topics: [
      { slug: "hld-vs-lld", title: "High-Level Design vs Low-Level Design (HLD vs LLD)", short: "HLD vs LLD", level: "Beginner", description: "HLD vs LLD explained: what each interview round tests, the deliverables of high-level and low-level design, and how to prepare for both with examples.", published: NEW },
      { slug: "solid-principles", title: "SOLID Principles Explained with Examples", short: "SOLID principles", level: "Beginner", description: "The SOLID principles explained with code examples: single responsibility, open-closed, Liskov substitution, interface segregation and dependency inversion.", published: NEW },
      { slug: "design-patterns", title: "LLD Design Patterns: Strategy, Observer, Factory for Interviews", short: "Design patterns", level: "Intermediate", description: "The design patterns that come up in LLD (low-level design) interviews: strategy, observer, factory, builder, singleton, decorator, adapter and state, with examples.", published: NEW },
    ],
  },
  {
    id: "data-engineering",
    title: "Data engineering",
    track: "data-engineering",
    blurb: "Move data from operational sources into trusted, queryable products with reliable pipelines and clear ownership.",
    topics: [
      { slug: "data-engineering-system-design-interview", title: "Data Engineering System Design Interview: Framework and Example", short: "Data engineering interview", level: "Beginner", description: "How to answer data engineering system design interview questions: a six-step framework, requirement questions, back-of-the-envelope math and a worked example.", published: "2026-10-21" },
      { slug: "data-engineering-architecture", title: "Data Engineering Architecture: From Sources to Trusted Data Products", short: "Data engineering architecture", level: "Intermediate", description: "Design an end-to-end data platform: ingestion, lake and warehouse layers, batch and streaming pipelines, data quality, governance, and serving." },
      { slug: "etl-vs-elt", title: "ETL vs ELT: Differences, Pros and Cons, and When to Use Each", short: "ETL vs ELT", level: "Beginner", description: "ETL vs ELT explained: where transformations run, how cloud warehouses changed the trade-off, data quality and cost, and how to choose for a pipeline.", published: NEW },
      { slug: "backfill-and-reprocessing", title: "Backfills and Reprocessing in Data Pipelines", short: "Backfill and reprocessing", level: "Intermediate", description: "How to reprocess historical data safely: full reload, incremental backfill and parallel versioning, idempotent writes, atomic partitions and designing for replays.", published: NOTES },
      { slug: "pipeline-error-handling", title: "Data Pipeline Error Handling: Dead-Letter Queues, Retries and Monitoring", short: "Pipeline error handling", level: "Intermediate", description: "Handling failures in data pipelines: dead-letter queues, failure categories, retries with backoff and jitter, circuit breakers and the metrics to monitor.", published: NOTES },
      { slug: "materialized-views", title: "Materialized Views and Pre-Aggregation", short: "Materialized views", level: "Intermediate", description: "Materialized views explained: compute on write instead of read, a streaming page-views example, dimension explosion, late events and the 80/20 two-tier approach.", published: NOTES },
      { slug: "real-time-analytics-architecture", title: "Real-Time Analytics Architecture: Stream to Cache, TSDB and Hot/Cold", short: "Real-time analytics", level: "Intermediate", description: "Three real-time analytics architectures (stream to cache, time-series database, hybrid hot and cold), how to choose and evolve, and handling late data and cardinality.", published: NOTES },
      { slug: "data-engineering-design-patterns", title: "Data Engineering Design Patterns: Lambda, Kappa, Mesh, Lakehouse", short: "Data engineering patterns", level: "Intermediate", description: "Seven data architecture patterns with real examples: Lambda and Kappa architecture, event-driven and serverless pipelines, CQRS, data mesh and lakehouse.", published: "2026-10-21" },
      { slug: "data-warehouse-vs-data-lake", title: "Data Warehouse vs Data Lake vs Lakehouse", short: "Warehouse vs lake vs lakehouse", level: "Beginner", description: "Data warehouse vs data lake vs lakehouse: storage, schemas, query engines, governance and cost compared, and how to choose an analytics architecture.", published: NEW },
      { slug: "lakehouse-architecture", title: "What Is a Data Lakehouse? Lakehouse Architecture Explained", short: "Lakehouse architecture", level: "Intermediate", description: "Data lakehouse architecture explained: lakehouse vs data lake vs warehouse, why plain Parquet falls short, Delta Lake and Iceberg, catalogs and query engines.", published: "2026-10-21" },
      { slug: "data-mesh", title: "What Is Data Mesh? Principles, Architecture and Examples", short: "Data mesh", level: "Advanced", description: "What is data mesh? Its four principles, how domains share data products without copying, federated governance, data mesh vs lakehouse, and when to use it.", published: "2026-10-21" },
      { slug: "medallion-architecture", title: "Medallion Architecture: Bronze, Silver and Gold Layers", short: "Medallion architecture", level: "Beginner", description: "The medallion architecture explained: bronze, silver and gold layers in a lakehouse, what belongs in each, data quality gates and common mistakes.", published: NEW },
      { slug: "batch-vs-stream-processing", title: "Batch vs Stream Processing", short: "Batch vs stream", level: "Intermediate", description: "Batch vs stream processing: MapReduce and Spark vs Flink and Kafka Streams, windows, event time, late data, and lambda vs kappa." },
      { slug: "mapreduce", title: "MapReduce and Unix Pipelines: How Batch Processing Scales", short: "MapReduce", level: "Intermediate", description: "From Unix pipelines to MapReduce: map, shuffle and reduce with word count, why the shuffle dominates, combiners, fault tolerance and multi-stage limits.", published: NOTES },
      { slug: "distributed-file-systems", title: "Distributed File Systems: How HDFS Works", short: "Distributed file systems", level: "Intermediate", description: "HDFS explained: 128 MB blocks and 3× replication, NameNode vs DataNodes, read and pipelined write paths, failover, rack awareness and data locality.", published: NOTES },
      { slug: "stream-processing-windows-watermarks", title: "Stream Processing: Windows, Watermarks and Late Data", short: "Windows and watermarks", level: "Advanced", description: "Stream processing concepts explained: event time vs processing time, tumbling, sliding and session windows, watermarks, late data and stateful operators.", published: NEW },
      { slug: "stream-processing", title: "What Is Stream Processing? Unbounded Data, Brokers and State", short: "Stream processing", level: "Beginner", description: "Stream processing explained: bounded vs unbounded data, Kafka as the input layer, the read-process-write loop, state, and when streaming beats batch.", published: NOTES },
      { slug: "stream-processing-frameworks", title: "Stream Processing Frameworks: Flink, Kafka Streams, Spark and Beam", short: "Flink, Kafka Streams and Beam", level: "Intermediate", description: "What stream frameworks provide, Flink vs Kafka Streams deployment, unified batch and stream processing in Flink, Spark Structured Streaming and Beam, and how to choose.", published: NOTES },
      { slug: "lambda-vs-kappa-architecture", title: "Lambda vs Kappa Architecture: Differences and When to Use Each", short: "Lambda vs Kappa", level: "Intermediate", description: "Lambda (batch + speed + serving layers) vs Kappa (one stream pipeline, reprocess by replay): worked examples, maintenance costs and how to choose.", published: NOTES },
      { slug: "apache-spark-architecture", title: "How Apache Spark Works: Driver, Executors, Partitions and Shuffles", short: "Apache Spark architecture", level: "Intermediate", description: "Apache Spark architecture explained: driver and executors, lazy DAGs, partitions, shuffles, broadcast joins, data skew and tuning Spark jobs at scale.", published: NEW },
      { slug: "columnar-file-formats", title: "Columnar File Formats and Partitioning: Parquet, ORC and Avro", short: "Parquet, ORC and Avro", level: "Intermediate", description: "Parquet vs ORC vs Avro explained: row vs columnar storage, compression, predicate pushdown, partitioning, the small files problem and choosing a format.", published: NEW },
      { slug: "open-table-formats", title: "Open Table Formats: Apache Iceberg, Delta Lake and Hudi", short: "Iceberg, Delta and Hudi", level: "Advanced", description: "Open table formats explained: how Apache Iceberg, Delta Lake and Hudi add ACID transactions, time travel, schema evolution and compaction to data lakes.", published: NEW },
      { slug: "data-layout-optimization", title: "Partitioning vs Bucketing vs Liquid Clustering, Explained", short: "Partitioning and clustering", level: "Intermediate", description: "Partitioning vs bucketing vs liquid clustering and Z-ordering for Spark and lakehouse tables, and fixing the small file problem with compaction.", published: "2026-10-21" },
      { slug: "data-pipeline-orchestration", title: "Data Pipeline Orchestration: Airflow, DAGs and Backfills", short: "Pipeline orchestration", level: "Intermediate", description: "Data pipeline orchestration explained: DAGs, scheduling, dependencies, retries, idempotent tasks and backfills in Airflow, Dagster and similar tools.", published: NEW },
      { slug: "data-quality", title: "Data Observability vs Data Quality: Checks, SLAs and Alerts", short: "Data quality", level: "Intermediate", description: "Data observability vs data quality: the dimensions of data quality, freshness, volume, schema and distribution checks, data SLAs, where to test and alerting.", published: NEW, updated: TRENDS },
      { slug: "data-contracts-schema-evolution", title: "Data Contracts and Schema Evolution", short: "Data contracts and schemas", level: "Advanced", description: "Data contracts and schema evolution explained: producer-owned schemas, compatibility rules, schema registries, breaking changes and versioning events.", published: NEW },
    ],
  },
  {
    id: "dimensional-modeling",
    title: "Dimensional modeling",
    track: "data-engineering",
    blurb: "Kimball-style warehouse modeling for interviews: grain, facts, dimensions, history, integration, and two complete worked models.",
    topics: [
      { slug: "dimensional-modeling-interview-guide", title: "Dimensional Modeling Interview Questions and How to Answer Them", short: "Modeling interview guide", level: "Intermediate", description: "How to answer dimensional data modeling interview questions: a step-by-step method, what interviewers probe, common traps, and model answers to frequent questions.", published: "2026-10-24" },
      { slug: "dimensional-modeling", title: "Star Schema and Dimensional Modeling: Facts, Dimensions, 3NF", short: "Dimensional modeling", level: "Intermediate", description: "What a star schema is: fact and dimension tables, grain, star vs snowflake schema, 3NF vs star schema, surrogate keys and designing a warehouse model.", published: NEW, updated: TRENDS },
      { slug: "four-step-dimensional-design", title: "Kimball's 4-Step Dimensional Design Process, With an Example", short: "Four-step design process", level: "Beginner", description: "Kimball's four-step dimensional design process explained: choose the business process, declare the grain, identify dimensions and facts, with a worked example.", published: "2026-10-24" },
      { slug: "fact-table-types", title: "Fact Table Types: Transaction, Periodic and Accumulating Snapshots", short: "Fact table types", level: "Intermediate", description: "Fact table types explained: transaction, periodic snapshot, accumulating snapshot and factless facts, additive vs semi-additive measures, and when to use each.", published: "2026-10-24" },
      { slug: "dimension-table-techniques", title: "Dimension Table Techniques: Surrogate Keys, Role-Playing, Junk and More", short: "Dimension techniques", level: "Intermediate", description: "Dimension table design techniques: surrogate and durable keys, date dimensions, role-playing, degenerate, junk, mini and audit dimensions, and late-arriving data.", published: "2026-10-24" },
      { slug: "slowly-changing-dimensions", title: "SCD Type 1 vs Type 2 vs Type 3: Slowly Changing Dimensions", short: "Slowly changing dimensions", level: "Intermediate", description: "SCD Type 1 vs 2 vs 3 explained: overwrite, add a row or add a column; effective dates, current flags, surrogate keys and loading SCD Type 2 with MERGE.", published: NEW, updated: "2026-10-24" },
      { slug: "hierarchies-and-bridge-tables", title: "Hierarchies and Bridge Tables in Dimensional Modeling", short: "Hierarchies and bridge tables", level: "Advanced", description: "Modeling hierarchies and many-to-many relationships in a warehouse: fixed and ragged hierarchies, flattening, bridge tables, weighting factors and double counting.", published: "2026-10-24" },
      { slug: "conformed-dimensions-bus-matrix", title: "Conformed Dimensions and the Data Warehouse Bus Matrix", short: "Conformed dimensions and bus matrix", level: "Intermediate", description: "Conformed dimensions and facts, the enterprise bus matrix, shrunken dimensions and drilling across: how separate fact tables stay consistent and combinable.", published: "2026-10-24" },
      { slug: "dimensional-model-example-ecommerce", title: "Dimensional Modeling Example: E-commerce Orders, Returns and Inventory", short: "Example: e-commerce warehouse", level: "Intermediate", description: "A complete dimensional model for an online store: bus matrix, order-line and returns facts, a shipment accumulating snapshot, daily inventory, and the SQL it answers.", published: "2026-10-24" },
      { slug: "dimensional-model-example-ride-hailing", title: "Dimensional Modeling Example: Ride-Hailing Trips and Drivers", short: "Example: ride-hailing warehouse", level: "Advanced", description: "A complete dimensional model for a ride-hailing app like Uber: trip facts, a trip lifecycle snapshot, driver activity, role-playing locations, surge and shared rides.", published: "2026-10-24" },
    ],
  },
  {
    id: "machine-learning",
    title: "Machine learning systems",
    track: "machine-learning",
    blurb: "Connect data, training, features, model deployment, online inference and feedback into a system that can be operated.",
    topics: [
      { slug: "ml-system-design-interview", title: "ML System Design Interview: A 7-Step Framework With Examples", short: "ML system design interview", level: "Beginner", description: "How to answer ML system design interview questions: a 7-step framework, a 45-minute time plan, what each level must show and the most common mistakes.", published: ML_AI },
      { slug: "machine-learning-system-architecture", title: "Machine Learning System Architecture: Data to Production Models", short: "ML system architecture", level: "Advanced", description: "How production ML systems connect data pipelines, training, feature stores, model registries, deployment, online serving, and drift monitoring." },
      { slug: "ml-problem-framing", title: "ML Problem Framing: From Business Goal to Label and ML Objective", short: "ML problem framing", level: "Beginner", description: "How to frame an ML problem: turn a business goal into an ML objective, choose inputs, outputs and labels, pick the task type, and know when not to use ML.", published: ML_AI },
      { slug: "ml-training-data", title: "Training Data for ML Systems: Sampling, Splits, Imbalance and Leakage", short: "ML training data", level: "Intermediate", description: "Building ML training data: data sources, sampling strategies, time-based splits, class imbalance, negative sampling, data leakage and dataset versioning.", published: ML_AI },
      { slug: "data-labeling", title: "Data Labeling for ML: Human Labels, Weak Supervision and Active Learning", short: "Data labeling", level: "Intermediate", description: "How ML systems get labels: natural labels from behaviour, human annotation, label quality, weak supervision, active learning and LLM-assisted labeling.", published: ML_AI },
      { slug: "feature-engineering", title: "Feature Engineering for ML Systems: Encoding, Scaling and Aggregates", short: "Feature engineering", level: "Intermediate", description: "Feature engineering for production ML: scaling, bucketing, one-hot and hashing, embeddings, feature crosses, windowed aggregates and training-serving skew.", published: ML_AI },
      { slug: "feature-store", title: "Feature Stores: Online vs Offline Features and Training-Serving Skew", short: "Feature stores", level: "Advanced", description: "Feature stores explained: offline and online stores, point-in-time correct training data, streaming features and how they prevent training-serving skew.", published: NEW },
      { slug: "embeddings", title: "Embeddings in ML Systems: How to Train, Serve and Version Vectors", short: "Embeddings", level: "Intermediate", description: "Embeddings for system design: what they are, how two-tower and contrastive models learn them, embedding tables, serving and refreshing vectors, versioning.", published: ML_AI },
      { slug: "ml-model-selection", title: "Choosing an ML Model: Baselines, GBDTs, Deep Nets and Multi-Task", short: "Choosing a model", level: "Intermediate", description: "How to choose a model in an ML system design interview: heuristic baselines, logistic regression, gradient-boosted trees, deep nets and multi-task models.", published: ML_AI },
      { slug: "distributed-training", title: "Distributed Model Training: Data, Model and Pipeline Parallelism", short: "Distributed training", level: "Advanced", description: "Distributed training explained: data, model and pipeline parallelism, all-reduce, sharded optimizers, checkpointing and failure recovery on GPU clusters.", published: NEW },
      { slug: "continual-learning", title: "Continual Learning and Model Retraining: When and How to Retrain", short: "Retraining and continual learning", level: "Intermediate", description: "Model retraining strategies: scheduled vs triggered retraining, stateless vs incremental training, online learning, training pipelines and safe promotion.", published: ML_AI },
      { slug: "mlops-model-registry", title: "MLOps Model Registry and CI/CD for Machine Learning Models", short: "MLOps and model registry", level: "Intermediate", description: "MLOps explained: what a model registry holds, experiment tracking, versioned data and code, CI/CD for models, approvals, rollback and reproducible training.", published: NEW },
      { slug: "model-serving", title: "ML Model Serving: Batch vs Real-Time Inference", short: "Model serving", level: "Intermediate", description: "ML model serving explained: batch vs online inference, latency budgets, dynamic batching, GPU utilisation, model versioning, shadow and canary deployments.", published: NEW },
      { slug: "model-compression", title: "Model Compression: Quantization, Pruning and Knowledge Distillation", short: "Model compression", level: "Advanced", description: "Model compression for faster, cheaper inference: post-training quantization and quantization-aware training, pruning, distillation and on-device ML.", published: ML_AI },
      { slug: "ml-evaluation-metrics", title: "ML Evaluation: Offline Metrics, Online Metrics and Choosing Both", short: "ML evaluation", level: "Intermediate", description: "How to evaluate ML systems: precision, recall, AUC, NDCG and calibration offline, then CTR and guardrails online, and why offline wins don't always ship.", published: NEW },
      { slug: "ab-testing-experimentation", title: "A/B Testing and Experimentation Platforms", short: "A/B testing", level: "Intermediate", description: "A/B testing for system design: randomisation units, assignment, metrics and guardrails, sample size, peeking, and building an experimentation platform.", published: NEW },
      { slug: "multi-armed-bandits", title: "Multi-Armed Bandits: Epsilon-Greedy, UCB and Thompson Sampling", short: "Multi-armed bandits", level: "Advanced", description: "Multi-armed and contextual bandits: the explore-exploit trade-off, epsilon-greedy, UCB, Thompson sampling, logging propensities and bandits vs A/B tests.", published: ML_AI },
      { slug: "ml-model-monitoring", title: "ML Model Monitoring: Data Drift, Concept Drift and Feedback", short: "Model monitoring", level: "Intermediate", description: "ML model monitoring explained: data drift vs concept drift, delayed labels, prediction and feature monitoring, alerting and when to retrain a model.", published: NEW },
      { slug: "ml-feedback-loops", title: "Feedback Loops and Bias in ML Systems: Position and Selection Bias", short: "Feedback loops and bias", level: "Advanced", description: "How ML systems bias their own training data: degenerate feedback loops, position, selection and popularity bias, exploration, debiasing and fairness checks.", published: ML_AI },
      { slug: "recommendation-system-design", title: "Recommendation System Design: Candidate Generation and Ranking", short: "Recommendation systems", level: "Advanced", description: "How recommendation systems are designed: candidate generation, two-tower retrieval, multi-stage ranking, re-ranking for diversity and feedback loops.", published: NEW },
      { slug: "learning-to-rank", title: "Learning to Rank: Pointwise, Pairwise and Listwise Ranking Models", short: "Learning to rank", level: "Advanced", description: "Learning to rank for search and recommendations: pointwise, pairwise and listwise losses, LambdaMART, ranking features, NDCG and serving a multi-stage ranker.", published: ML_AI },
      { slug: "cold-start-problem", title: "Cold Start Problem in Recommender Systems: How to Solve It", short: "Cold start problem", level: "Intermediate", description: "What the cold start problem in recommender systems is and how to solve it for new users and items: popularity and content fallbacks, onboarding, embeddings, bandits.", published: ML_AI },
      { slug: "ml-platform-architecture", title: "ML Platform Architecture: Self-Service Training, Features and Serving", short: "ML platform architecture", level: "Advanced", description: "How companies build an internal ML platform: feature store, training orchestration, model registry, serving, monitoring and the self-service workflow.", published: ML_AI },
    ],
  },
  {
    id: "ml-case-studies",
    title: "ML system design examples",
    track: "machine-learning",
    blurb: "Classic machine learning system design interview problems solved end to end: framing, data, features, models, serving and evaluation.",
    topics: [
      { slug: "design-video-recommendation-system", title: "Design a Video Recommendation System Like YouTube: ML System Design", short: "Design video recommendations", level: "Advanced", description: "ML system design for YouTube-style video recommendations: framing watch time, two-tower retrieval, a multi-task ranker, serving at scale and A/B tests.", published: ML_AI },
      { slug: "design-ad-click-prediction", title: "Design Ad Click Prediction (CTR Prediction): ML System Design", short: "Design ad click prediction", level: "Advanced", description: "ML system design for ad click-through rate (CTR) prediction: delayed labels, sparse features, calibration, the ad auction, continual training and serving.", published: ML_AI },
      { slug: "design-news-feed-ranking", title: "Design News Feed Ranking: ML System Design for a Personalized Feed", short: "Design feed ranking", level: "Advanced", description: "ML system design for a personalized news feed like Facebook or LinkedIn: multi-objective engagement prediction, ranking, integrity and freshness.", published: ML_AI },
      { slug: "design-search-ranking", title: "Design a Search Ranking System: ML System Design Walkthrough", short: "Design search ranking", level: "Advanced", description: "ML system design for search ranking: query understanding, BM25 and embedding retrieval, learning-to-rank features, relevance labels, NDCG and online tests.", published: ML_AI },
      { slug: "design-fraud-detection-system", title: "Design a Fraud Detection System: Real-Time ML System Design", short: "Design fraud detection", level: "Advanced", description: "ML system design for real-time payment fraud detection: imbalanced, delayed labels, streaming velocity features, rules plus models and review queues.", published: ML_AI },
      { slug: "design-harmful-content-detection", title: "Design Harmful Content Detection: ML Content Moderation System", short: "Design content moderation", level: "Advanced", description: "ML system design for harmful content detection: multimodal classifiers, per-harm thresholds, human review queues, prevalence, appeals and adversaries.", published: ML_AI },
      { slug: "design-people-you-may-know", title: "Design People You May Know: Graph-Based Friend Recommendations", short: "Design People You May Know", level: "Advanced", description: "ML system design for People You May Know: friends-of-friends candidates, graph embeddings, link prediction, batch precomputation and accepted connections.", published: ML_AI },
      { slug: "design-visual-search", title: "Design a Visual Search System: Image Search With Embeddings", short: "Design visual search", level: "Advanced", description: "ML system design for visual image search like Pinterest Lens: contrastive image embeddings, an ANN index, re-ranking, indexing new images and evaluation.", published: ML_AI },
      { slug: "design-eta-prediction", title: "Design ETA Prediction for Food Delivery and Ride-Hailing Apps", short: "Design ETA prediction", level: "Advanced", description: "ML system design for delivery and ride ETA prediction: framing the label, real-time traffic and kitchen features, quantile losses and serving at scale.", published: ML_AI },
    ],
  },
  {
    id: "ai-architecture",
    title: "AI engineering: LLM apps, RAG and agents",
    track: "ai-engineering",
    blurb: "Build products on foundation models: prompting, structured output, retrieval-augmented generation, agents, tools, memory and fine-tuning.",
    topics: [
      { slug: "ai-engineer-system-design-interview", title: "AI Engineer System Design Interview: A Framework for LLM Systems", short: "AI engineer interview", level: "Beginner", description: "How to answer AI engineer and LLM system design interview questions: a framework covering quality, context, agents, evals, guardrails, cost and latency.", published: ML_AI },
      { slug: "ai-application-architecture", title: "AI Application Architecture: Retrieval, Tools and Guardrails", short: "AI application architecture", level: "Advanced", description: "Design an AI application around foundation models: request orchestration, retrieval-augmented generation, tools, safety, evaluation, and cost controls." },
      { slug: "how-llms-work", title: "How LLMs Work for Engineers: Tokens, Context Windows and Sampling", short: "How LLMs work", level: "Beginner", description: "What engineers need to know about large language models: tokens, the transformer at a high level, context windows, temperature and sampling, and pricing.", published: ML_AI },
      { slug: "choosing-an-llm", title: "How to Choose an LLM: Open vs Closed Models, Size, Cost and Latency", short: "Choosing an LLM", level: "Beginner", description: "How to choose an LLM for a product: hosted APIs vs open-weight models, model size, benchmarks vs your own evals, cost, latency, privacy and lock-in.", published: ML_AI },
      { slug: "prompt-engineering", title: "Prompt Engineering for Production LLM Apps: Templates and Versioning", short: "Prompt engineering", level: "Beginner", description: "Prompt engineering for production: system prompts, instructions and examples, few-shot prompting, chain of thought, templates, versioning and eval tests.", published: ML_AI },
      { slug: "llm-structured-outputs", title: "LLM Structured Outputs: JSON Mode, Schemas and Validation", short: "Structured outputs", level: "Intermediate", description: "Reliable structured output from LLMs: JSON mode, schema-constrained decoding, validation and repair, retries, semantic checks and versioned contracts.", published: ML_AI },
      { slug: "retrieval-augmented-generation", title: "RAG Architecture Explained: Retrieval-Augmented Generation", short: "RAG architecture", level: "Intermediate", description: "RAG architecture explained: chunking, embeddings, vector and hybrid search, re-ranking, prompt assembly, citations and evaluating retrieval quality.", published: NEW },
      { slug: "rag-chunking-strategies", title: "RAG Chunking Strategies: Parsing, Chunk Size, Overlap and Metadata", short: "RAG chunking strategies", level: "Intermediate", description: "Chunking strategies for RAG: document parsing, fixed vs recursive vs semantic chunking, chunk size and overlap, parent-child chunks, metadata and re-indexing.", published: ML_AI },
      { slug: "vector-databases", title: "Vector Databases and Approximate Nearest Neighbor Search", short: "Vector databases", level: "Intermediate", description: "Vector databases explained: embeddings, cosine similarity, ANN indexes like HNSW and IVF, filtering, recall vs latency and scaling vector search.", published: NEW },
      { slug: "hybrid-search-reranking", title: "Hybrid Search and Reranking: BM25, Vectors, RRF and Cross-Encoders", short: "Hybrid search and reranking", level: "Intermediate", description: "Hybrid search for RAG and search: BM25 keyword search plus vector search, reciprocal rank fusion, cross-encoder reranking and the latency each step costs.", published: ML_AI },
      { slug: "advanced-rag", title: "Advanced RAG: Query Rewriting, Multi-Hop, Agentic RAG and GraphRAG", short: "Advanced RAG", level: "Advanced", description: "Advanced RAG techniques: query rewriting and decomposition, HyDE, multi-hop and agentic retrieval, GraphRAG, long context vs RAG, permission-aware retrieval.", published: ML_AI },
      { slug: "ai-agent-architecture", title: "AI Agent Architecture: The Agent Loop, Tools, Planning and Limits", short: "AI agent architecture", level: "Intermediate", description: "How AI agents are designed: workflows vs agents, the tool-calling loop, planning, state, stop conditions, budgets, human approval and common agent patterns.", published: ML_AI },
      { slug: "llm-tool-calling-mcp", title: "LLM Tool Calling and MCP (Model Context Protocol) Explained", short: "Tool calling and MCP", level: "Intermediate", description: "How LLM function calling works, designing tool schemas, executing tools safely, and how the Model Context Protocol (MCP) connects agents to tools and data.", published: ML_AI },
      { slug: "multi-agent-systems", title: "Multi-Agent Systems: Orchestrator-Workers, Handoffs and Trade-Offs", short: "Multi-agent systems", level: "Advanced", description: "Multi-agent LLM system design: orchestrator-worker, handoffs and parallel subagents, shared state, failure handling, cost, and when a single agent is better.", published: ML_AI },
      { slug: "agent-memory", title: "AI Agent Memory: Short-Term Context, Long-Term Memory and Summaries", short: "Agent memory", level: "Intermediate", description: "How AI agents remember: context window management, conversation summarization, long-term memory stores, retrieval of memories, privacy and memory poisoning.", published: ML_AI },
      { slug: "context-engineering", title: "Context Engineering for AI Agents: Budgets, Compaction, Notes", short: "Context engineering", level: "Advanced", description: "Context engineering for LLM agents: what goes in the context window, token budgets, ordering for caching, compaction, notes, sub-agents and context rot.", published: TRENDS },
      { slug: "llm-fine-tuning", title: "Fine-Tuning vs RAG vs Prompting: LoRA, SFT, DPO and Distillation", short: "Fine-tuning vs RAG", level: "Advanced", description: "When to prompt, use RAG or fine-tune an LLM: supervised fine-tuning, LoRA and QLoRA, preference tuning with DPO, distillation and serving adapters.", published: ML_AI },
    ],
  },
  {
    id: "llm-production",
    title: "LLM evaluation, safety and operations",
    track: "ai-engineering",
    blurb: "Run LLM systems in production: evaluation, guardrails, prompt injection defences, serving, gateways, caching, cost and LLMOps.",
    topics: [
      { slug: "llm-evaluation", title: "LLM Evaluation: Golden Datasets, LLM-as-a-Judge and RAG Metrics", short: "LLM evaluation", level: "Intermediate", description: "How to evaluate LLM applications: golden datasets, code-based checks, LLM-as-a-judge and its biases, RAG retrieval and faithfulness metrics, release gates.", published: ML_AI },
      { slug: "agent-evaluation", title: "AI Agent Evaluation: Outcomes, Trajectories and pass^k", short: "Agent evaluation", level: "Advanced", description: "How to evaluate AI agents: grade outcomes and trajectories, sandboxed environments, simulated users, pass@k vs pass^k, graders, CI gates and online metrics.", published: TRENDS },
      { slug: "llm-guardrails", title: "LLM Guardrails: Input and Output Filtering, PII and Moderation", short: "LLM guardrails", level: "Intermediate", description: "Designing LLM guardrails: input and output classifiers, content moderation, PII redaction, topic and schema checks, grounding checks and fallbacks.", published: ML_AI },
      { slug: "prompt-injection", title: "Prompt Injection and LLM Security: The OWASP LLM Top 10 Explained", short: "Prompt injection and LLM security", level: "Advanced", description: "Prompt injection explained: direct vs indirect injection, data exfiltration through tools, the OWASP Top 10 for LLM applications and defences that hold.", published: ML_AI },
      { slug: "llm-inference-serving", title: "LLM Inference and Serving: Batching, KV Cache and Latency", short: "LLM serving", level: "Advanced", description: "How LLM serving works: prefill and decode, the KV cache, continuous batching, streaming tokens, quantization, routing between models and cost per request.", published: NEW },
      { slug: "llm-gateway", title: "LLM Gateway Design: Model Routing, Fallbacks, Rate Limits and Budgets", short: "LLM gateway", level: "Intermediate", description: "How to design an LLM gateway: one entry point for model calls, provider fallback, model routing, token rate limits, per-tenant budgets and observability.", published: ML_AI },
      { slug: "llm-caching", title: "LLM Caching: Prompt Caching, Semantic Caching and KV Cache Reuse", short: "LLM caching", level: "Intermediate", description: "Caching for LLM apps: exact response caches, provider prompt caching, semantic caching with embeddings and its risks, KV cache prefix reuse, and invalidation.", published: ML_AI },
      { slug: "llm-cost-optimization", title: "LLM Cost Optimization: Cost per Task, Routing, Batching and Context", short: "LLM cost optimization", level: "Intermediate", description: "How to cut LLM costs without hurting quality: measure cost per task, route to smaller models, trim context, cache, batch offline work and cap agent loops.", published: ML_AI },
      { slug: "llmops-observability", title: "LLMOps: Tracing, Prompt Versioning, Eval Gates and Incidents", short: "LLMOps and observability", level: "Intermediate", description: "LLMOps for production AI: tracing model and tool calls, versioning prompts and configs, eval gates in CI, canary releases, feedback and incident response.", published: ML_AI },
    ],
  },
  {
    id: "genai-case-studies",
    title: "Generative AI system design examples",
    track: "ai-engineering",
    blurb: "LLM and generative AI interview problems solved end to end: requirements, architecture, evaluation, safety, cost and scale.",
    topics: [
      { slug: "design-chatgpt", title: "Design ChatGPT: LLM Chat Assistant System Design Walkthrough", short: "Design ChatGPT", level: "Advanced", description: "System design for a ChatGPT-style assistant: conversation storage, streaming responses, context management, GPU serving, rate limits, safety and cost.", published: ML_AI, updated: GENAI_DEEP },
      { slug: "design-rag-chatbot", title: "Design a RAG Chatbot for Company Documents (Enterprise AI Search)", short: "Design a RAG chatbot", level: "Advanced", description: "System design for an enterprise RAG chatbot over company documents: connectors, permission-aware retrieval, hybrid search, citations, evals, freshness.", published: ML_AI, updated: GENAI_DEEP },
      { slug: "design-customer-support-ai-agent", title: "Design a Customer Support AI Agent With Tools and Human Handoff", short: "Design a support AI agent", level: "Advanced", description: "AI agent system design for customer support: intent routing, RAG over help docs, tool calls with approvals, escalation to humans, evals, guardrails and cost.", published: ML_AI, updated: GENAI_DEEP },
      { slug: "design-ai-code-assistant", title: "Design an AI Code Assistant Like GitHub Copilot: System Design", short: "Design an AI code assistant", level: "Advanced", description: "System design for an AI coding assistant like Copilot: completion latency, repository context, fill-in-the-middle models, agent mode, metrics and privacy.", published: ML_AI, updated: GENAI_DEEP },
      { slug: "design-ai-voice-agent", title: "Design a Real-Time Voice AI Agent: Speech, LLM and TTS Latency", short: "Design a voice AI agent", level: "Advanced", description: "System design for a real-time voice AI agent: streaming speech recognition, turn detection, LLM and tools, streaming text-to-speech, interruptions, latency.", published: ML_AI, updated: GENAI_DEEP },
      { slug: "design-text-to-image-service", title: "Design a Text-to-Image Generation Service: GPUs, Queues and Safety", short: "Design text-to-image", level: "Advanced", description: "System design for a text-to-image service like Midjourney: diffusion inference on GPUs, job queues and priorities, prompt and image safety, storage and cost.", published: ML_AI, updated: GENAI_DEEP },
      { slug: "design-document-ingestion-pipeline", title: "Design a Document Processing Pipeline for LLMs and RAG", short: "Design document ingestion", level: "Advanced", description: "System design for ingesting millions of documents for LLMs and RAG: parsing PDFs and scans, chunking, embedding at scale, incremental updates and deletes.", published: ML_AI, updated: GENAI_DEEP },
      { slug: "design-ai-answer-engine", title: "Design an AI Search Answer Engine Like Perplexity: System Design", short: "Design an AI answer engine", level: "Advanced", description: "System design for an AI answer engine: query planning, web search, fetching and ranking sources, grounded answers with citations, latency and cost.", published: ML_AI, updated: GENAI_DEEP },
      { slug: "design-ai-voice-platform", title: "Design an AI Voice Platform Like ElevenLabs: Text-to-Speech at Scale", short: "Design an AI voice platform", level: "Advanced", description: "System design for an AI voice platform like ElevenLabs: streaming text-to-speech, GPU serving, voice cloning, long-form audio, usage billing and safety.", published: GENAI_DEEP },
      { slug: "design-ai-video-generation", title: "Design an AI Video Generator Like Seedance: Architecture and Scale", short: "Design AI video generation", level: "Advanced", description: "How AI video generators like Seedance work: diffusion transformers, multi-shot models, GPU job scheduling, drafts, distillation, delivery and deepfake safety.", published: GENAI_DEEP },
    ],
  },
  {
    id: "operations",
    title: "Platform engineering & SRE",
    track: "platform-infrastructure",
    blurb: "Running systems in production: containers, Kubernetes, infrastructure as code, delivery, observability and incidents.",
    topics: [
      { slug: "containers-vs-virtual-machines", title: "Physical Servers vs VMs vs Containers vs Serverless", short: "Containers vs VMs", level: "Beginner", description: "Physical servers, virtual machines, containers and serverless compared: how each isolates workloads, pros and cons, and when to use which.", published: NEW },
      { slug: "kubernetes-architecture", title: "Kubernetes Architecture: Control Plane, Nodes, Pods and Services", short: "Kubernetes architecture", level: "Intermediate", description: "Kubernetes architecture explained: API server, etcd, scheduler and controllers, nodes and kubelet, pods, deployments, services and the reconciliation loop.", published: NEW },
      { slug: "infrastructure-as-code", title: "Infrastructure as Code: Terraform, State and Drift", short: "Infrastructure as code", level: "Intermediate", description: "Infrastructure as code explained: declarative vs imperative, Terraform plan and apply, remote state and locking, modules, drift detection and policy checks.", published: NEW },
      { slug: "ci-cd-pipelines", title: "CI/CD Pipelines: From Commit to Production", short: "CI/CD pipelines", level: "Beginner", description: "CI/CD pipelines explained: continuous integration, build artifacts, test stages, continuous delivery vs deployment, environment promotion and rollback.", published: NEW },
      { slug: "deployment-strategies", title: "Deployment Strategies: Blue-Green, Canary and Rolling", short: "Deployment strategies", level: "Intermediate", description: "Deployment strategies compared: rolling, blue-green and canary releases, feature flags, database migrations and fast rollback." },
      { slug: "feature-flags", title: "Feature Flags and Dynamic Configuration", short: "Feature flags", level: "Intermediate", description: "Feature flags explained: release, experiment and kill-switch flags, targeting rules, evaluating flags safely at scale, config propagation and flag debt.", published: NEW },
      { slug: "observability", title: "Observability: Logs, Metrics and Traces", short: "Observability", level: "Beginner", description: "Observability explained: logs, metrics and distributed traces, RED and USE methods, cardinality, and alerting on symptoms." },
      { slug: "incident-management", title: "Incident Management, On-Call and Blameless Postmortems", short: "Incident management", level: "Intermediate", description: "Incident management explained: severity levels, on-call, incident roles, mitigation before root cause, status updates and writing blameless postmortems.", published: NEW },
      { slug: "autoscaling", title: "Autoscaling", short: "Autoscaling", level: "Intermediate", description: "Autoscaling explained: horizontal and vertical scaling, target metrics, scale-up lag, cooldowns, predictive scaling and warm pools." },
      { slug: "capacity-planning", title: "Capacity Planning and Load Testing", short: "Capacity planning", level: "Intermediate", description: "Capacity planning explained: forecasting demand, headroom and utilisation targets, load testing methods, finding the bottleneck and planning for peaks.", published: NEW },
      { slug: "multi-tenancy", title: "Multi-Tenancy: Isolation Models for SaaS and Platforms", short: "Multi-tenancy", level: "Advanced", description: "Multi-tenant architecture explained: silo, pool and bridge models, tenant isolation, noisy neighbours, per-tenant limits, data partitioning and cost.", published: NEW },
      { slug: "secrets-management", title: "Secrets Management: Vaults, Rotation and Workload Identity", short: "Secrets management", level: "Intermediate", description: "Secrets management explained: why secrets don't belong in code, vaults and KMS, dynamic short-lived credentials, rotation, workload identity and auditing.", published: NEW },
      { slug: "internal-developer-platform", title: "Internal Developer Platforms and Golden Paths", short: "Internal developer platforms", level: "Advanced", description: "Internal developer platforms explained: golden paths, service templates, self-service infrastructure, service catalogs, guardrails and measuring adoption.", published: NEW },
      { slug: "chaos-engineering", title: "Chaos Engineering and Resilience Testing", short: "Chaos engineering", level: "Advanced", description: "Chaos engineering explained: steady-state hypotheses, fault injection, blast radius, game days and building confidence that a system survives failure.", published: NEW },
    ],
  },
  {
    id: "frontend-mobile",
    title: "Frontend & mobile",
    track: "frontend-mobile",
    blurb: "Client-side system design: rendering, state, caching, performance, offline sync and shipping to millions of devices.",
    topics: [
      { slug: "frontend-system-design-interview", title: "Frontend System Design Interview: A Framework and Example", short: "Frontend interview framework", level: "Beginner", description: "How to approach a frontend system design interview: requirements, component architecture, data model, API interface and optimisations, with a worked example.", published: NEW },
      { slug: "rendering-strategies", title: "CSR vs SSR vs SSG vs ISR: Web Rendering Strategies", short: "CSR vs SSR vs SSG", level: "Intermediate", description: "Web rendering strategies compared: client-side rendering, server-side rendering, static generation, ISR, hydration and streaming, and when to use each.", published: NEW },
      { slug: "core-web-vitals", title: "Web Performance and Core Web Vitals: LCP, INP and CLS", short: "Core Web Vitals", level: "Intermediate", description: "Web performance explained: Core Web Vitals (LCP, INP, CLS), the critical rendering path, code splitting, lazy loading and performance budgets.", published: NEW },
      { slug: "frontend-state-management", title: "Frontend State Management: Local, Global and Server State", short: "State management", level: "Intermediate", description: "Frontend state management explained: local vs global vs server state, stores, data-fetching caches, normalisation, optimistic updates and when to use each.", published: NEW },
      { slug: "browser-caching", title: "Browser Caching: HTTP Cache Headers and Service Workers", short: "Browser caching", level: "Intermediate", description: "Browser caching explained: Cache-Control, ETags and revalidation, immutable hashed assets, service worker caching strategies and what never to cache.", published: NEW },
      { slug: "list-virtualization", title: "Infinite Scroll and List Virtualization", short: "Infinite scroll and virtualization", level: "Intermediate", description: "Infinite scroll done right: cursor pagination, prefetching, windowed list virtualization, image placeholders, scroll restoration and accessibility.", published: NEW },
      { slug: "image-optimization", title: "Image Optimization: Formats, Responsive Images and Lazy Loading", short: "Image optimization", level: "Beginner", description: "Image optimization explained: AVIF and WebP, responsive srcset and sizes, lazy loading, placeholders, image CDNs and avoiding layout shift.", published: NEW },
      { slug: "offline-first-sync", title: "Offline-First Apps: Local Storage, Sync and Conflict Resolution", short: "Offline-first sync", level: "Advanced", description: "Offline-first app design explained: local databases, an outbox of pending changes, delta sync with cursors, conflict resolution and background sync.", published: NEW },
      { slug: "push-notifications", title: "How Push Notifications Work: APNs, FCM and Web Push", short: "Push notifications", level: "Intermediate", description: "How push notifications work: device tokens, APNs, FCM and Web Push, delivery guarantees, fan-out at scale, preferences, quiet hours and deduplication.", published: NEW },
      { slug: "mobile-release-engineering", title: "Mobile Release Engineering: Staged Rollouts and Forced Updates", short: "Mobile releases", level: "Intermediate", description: "Mobile release engineering explained: app store review, phased rollouts, feature flags, minimum supported versions, forced updates and crash monitoring.", published: NEW },
      { slug: "micro-frontends", title: "Micro-Frontends: Architecture, Composition and Trade-offs", short: "Micro-frontends", level: "Advanced", description: "Micro-frontends explained: splitting a web app by team, build-time vs runtime composition, module federation, shared dependencies and when to avoid them.", published: NEW },
      { slug: "frontend-security", title: "Frontend Security: XSS, CSRF, CORS and Content Security Policy", short: "Frontend security", level: "Intermediate", description: "Frontend security explained: XSS and how to prevent it, CSRF and SameSite cookies, CORS, Content Security Policy and storing tokens safely in the browser.", published: NEW },
    ],
  },
  {
    id: "security",
    title: "Security",
    blurb: "Knowing who is calling, what they may do, and keeping data private in transit and at rest.",
    topics: [
      { slug: "authentication-authorization", title: "API Authentication: API Keys vs Sessions vs JWT", short: "Authentication", level: "Intermediate", description: "API authentication compared: API keys for apps, server-side sessions, self-contained JWTs, revocation and refresh tokens, and Sign in with Google (OIDC)." },
      { slug: "authorization-rbac-abac-oauth", title: "Authorization: RBAC vs ABAC vs OAuth Scopes", short: "Authorization", level: "Intermediate", description: "Authorization models explained: role-based (RBAC), attribute-based (ABAC), OAuth scopes, ReBAC and ACLs, with policy code and how to choose and combine them.", published: NOTES },
      { slug: "encryption", title: "Encryption in Transit and at Rest", short: "Encryption", level: "Beginner", description: "Encryption in system design: TLS in transit, encryption at rest, envelope encryption with a KMS, key rotation and hashing passwords." },
    ],
  },
  {
    id: "interview",
    title: "Interview prep",
    blurb: "How system design interviews work, what to practice, and how to practise it well.",
    topics: [
      { slug: "system-design-interview", title: "System Design Interview Guide: The 6-Step Framework and How to Prepare", short: "Interview preparation", level: "Beginner", description: "What a system design interview tests, the 6-step framework, how staff and startup rounds differ, what each level must show, common mistakes and a 4-week plan.", published: "2026-10-14" },
      { slug: "system-design-template", title: "The System Design Template: Write to a Queue, Read from a Cache", short: "System design template", level: "Beginner", description: "The master system design template: stateless services, a queue on the write path, a cache on the read path, and how it solves Twitter and WhatsApp.", published: NOTES },
      { slug: "problem-decomposition-framework", title: "Problem Decomposition: Verbs, Nouns and Adjectives in System Design", short: "Decomposition framework", level: "Beginner", description: "Turn a vague system design prompt into requirements: verbs become use cases, nouns become owned entities, adjectives become constraints that justify components.", published: NOTES },
      { slug: "system-design-interview-questions", title: "System Design Interview Questions to Practice, by Role and Level", short: "Interview questions", level: "Beginner", description: "System design interview questions grouped by role (SDE, data engineering, ML, platform, distributed systems, frontend) and level, with what each one tests.", published: "2026-10-14" },
      { slug: "ml-system-design-interview-questions", title: "ML System Design Interview Questions: 30 Problems and What They Test", short: "ML interview questions", level: "Beginner", description: "ML system design interview questions asked at Meta, Google, Amazon and startups, grouped by type, with what each tests and a worked answer to study.", published: ML_AI },
      { slug: "genai-system-design-interview-questions", title: "Generative AI and LLM System Design Interview Questions (2026)", short: "GenAI interview questions", level: "Beginner", description: "LLM, RAG and AI agent system design interview questions asked of AI engineers, grouped by theme, with what interviewers probe and a worked answer for each.", published: ML_AI },
      { slug: "how-to-practice-system-design", title: "How to Study and Practice System Design (Without Memorizing Answers)", short: "How to practice", level: "Beginner", description: "How to study system design: why memorized answers fail, what to learn in which order, and how books, mock interviews and AI practice fit together.", published: "2026-10-14" },
      { slug: "best-system-design-interview-resources", title: "Best System Design Interview Prep Resources and Tools (2026)", short: "Best prep resources", level: "Beginner", description: "The best system design interview resources compared: books, guides, AI practice platforms and mock interviews, what each costs and which to pick.", published: "2026-10-21" },
    ],
  },
  {
    id: "case-studies",
    title: "Worked design problems",
    blurb: "Classic interview problems solved end to end: requirements, APIs, data model, diagrams and deep dives.",
    topics: [
      { slug: "design-twitter", title: "Design Twitter: A Step-by-Step System Design Walkthrough", short: "Design Twitter", level: "Intermediate", description: "Design Twitter step by step: use cases, entities and constraints, APIs, an incremental high-level design, and deep dives on celebrities, trends and search.", published: NOTES },
      { slug: "design-url-shortener", title: "Design a URL Shortener (bit.ly): Step-by-Step System Design", short: "Design a URL shortener", level: "Beginner", description: "Design a URL shortener step by step: requirements, estimates, data model, APIs, caching and 302 redirects, unique IDs with base62, and sharding by ID prefix.", published: NOTES },
      { slug: "design-pastebin", title: "Design Pastebin: Object Storage, CDN and Edge Expiry", short: "Design Pastebin", level: "Intermediate", description: "Design Pastebin: metadata in a database, text in object storage behind a CDN, random IDs, surviving write spikes, scaling to 1B users, edge expiry and tombstones.", published: NOTES },
      { slug: "design-webhook-service", title: "Design a Webhook Service: Reliable, Secure Event Ingestion", short: "Design a webhook service", level: "Intermediate", description: "Design a webhook receiver: queue-buffered ingestion, failure handling per component, HMAC signatures, idempotent duplicates and out-of-order events.", published: NOTES },
      { slug: "typeahead-autocomplete", title: "Design Typeahead / Autocomplete: Ranked Tries and Precomputed Top-K", short: "Design typeahead", level: "Intermediate", description: "Design search autocomplete: a ranked trie with precomputed top-K in memory, prefix sharding, hot-prefix caching, offline builds with atomic swaps and trending.", published: NOTES },
      { slug: "design-tinder", title: "Design Tinder: Geo Feeds, Swipes and Mutual Matches", short: "Design Tinder", level: "Advanced", description: "Design Tinder: a geo-indexed candidate feed, a swipe firehose sharded by swiper, derived matches with deterministic IDs, and a Bloom-filter seen set.", published: NOTES },
      { slug: "social-media-comment-system", title: "Build a Social Media Comment System: Kafka, MongoDB and Redis", short: "Comment system (hands-on)", level: "Beginner", description: "A hands-on build of a comment system with separate read and write paths: Flask, Kafka as a buffer, MongoDB, Redis, a load test and eventual consistency.", published: NOTES },
      { slug: "design-food-delivery-analytics", title: "Design a Real-Time Analytics Pipeline (Food Delivery Example)", short: "Design food delivery analytics", level: "Intermediate", description: "Data engineering system design example: a real-time analytics pipeline for a food delivery app like Uber Eats or Swiggy, using Kafka, Spark and Redis.", published: "2026-10-21" },
    ],
  },
];

// The handbook's table of contents in four families, used by the sidebar and the hub so
// readers see the same map everywhere. Every category belongs to exactly one group.
export const GROUPS = [
  { id: "start", title: "Start here", blurb: "Roadmaps, interview guides and worked problems.", categories: ["roadmaps", "interview", "case-studies"] },
  { id: "core", title: "Core concepts", blurb: "The building blocks every design uses.", categories: ["foundations", "networking", "databases", "caching", "messaging"] },
  { id: "scale", title: "Distributed systems and reliability", blurb: "Agreement, failure and the shape of whole systems.", categories: ["distributed", "reliability", "architecture", "security"] },
  { id: "disciplines", title: "By discipline", blurb: "What each role's interviews go deep on.", categories: ["building-blocks", "low-level-design", "data-engineering", "dimensional-modeling", "machine-learning", "ml-case-studies", "ai-architecture", "llm-production", "genai-case-studies", "operations", "frontend-mobile"] },
];

// Categories community authors can write in (roadmaps and interview guides are editorial).
export const WRITABLE_CATEGORY_IDS = CATEGORIES.map((category) => category.id).filter((id) => !["interview", "roadmaps", "case-studies", "ml-case-studies", "genai-case-studies"].includes(id));

// A suggested reading order for newcomers.
export const START_HERE = [
  "system-design-interview", "scalability", "latency-vs-throughput", "back-of-the-envelope-estimation", "load-balancing",
  "caching", "sql-vs-nosql", "replication", "sharding", "message-queues", "cap-theorem", "rate-limiting",
];

// Each interview discipline's roadmap, categories and first three guides, for the hub.
export const DISCIPLINES = {
  "software-engineering": { roadmap: "backend-system-design-roadmap", categories: ["building-blocks", "low-level-design"], guides: ["system-design-interview", "api-design", "caching"] },
  "data-engineering": { roadmap: "data-engineering-roadmap", categories: ["data-engineering", "dimensional-modeling"], guides: ["data-engineering-architecture", "etl-vs-elt", "dimensional-modeling"] },
  "machine-learning": { roadmap: "machine-learning-system-design-roadmap", categories: ["machine-learning", "ml-case-studies"], guides: ["ml-system-design-interview", "recommendation-system-design", "feature-store"] },
  "ai-engineering": { roadmap: "ai-engineering-roadmap", categories: ["ai-architecture", "llm-production", "genai-case-studies"], guides: ["ai-engineer-system-design-interview", "retrieval-augmented-generation", "ai-agent-architecture"] },
  "platform-infrastructure": { roadmap: "platform-engineering-roadmap", categories: ["operations"], guides: ["kubernetes-architecture", "observability", "incident-management"] },
  "distributed-systems": { roadmap: "distributed-systems-roadmap", categories: ["distributed"], guides: ["fallacies-of-distributed-computing", "quorums", "consensus"] },
  "frontend-mobile": { roadmap: "frontend-system-design-roadmap", categories: ["frontend-mobile"], guides: ["frontend-system-design-interview", "rendering-strategies", "core-web-vitals"] },
};

export const TOPICS = CATEGORIES.flatMap((category) => category.topics.map((topic) => ({ ...topic, category: category.id })));
const bySlug = new Map(TOPICS.map((topic) => [topic.slug, topic]));

export const topicMeta = (slug) => bySlug.get(slug) ?? null;
export const categoryById = (id) => CATEGORIES.find((category) => category.id === id) ?? null;
export const topicPath = (slug) => `${LEARN_PATH}/${slug}`;

// The whole handbook in sidebar order (groups, then categories, then topics), so "read next"
// carries on into the next category instead of stopping at the end of one.
const READING_ORDER = [...new Set([...GROUPS.flatMap((group) => group.categories), ...CATEGORIES.map((category) => category.id)])]
  .flatMap((id) => (categoryById(id)?.topics ?? []).map((topic) => ({ ...topic, category: id })));

// Previous and next topics in reading order, for the end of each article. `next.categoryTitle`
// is set when the next topic starts a different category.
export function neighbours(slug) {
  const index = READING_ORDER.findIndex((item) => item.slug === slug);
  if (index === -1) return { previous: null, next: null };
  const current = READING_ORDER[index];
  const withSection = (topic) => topic && ({ ...topic, categoryTitle: topic.category === current.category ? null : categoryById(topic.category).title });
  return { previous: withSection(READING_ORDER[index - 1] ?? null), next: withSection(READING_ORDER[index + 1] ?? null) };
}
