// Learning roadmaps: an ordered path through handbook topics.
//
// There is one core roadmap ("system-design") that every role starts with; it is also
// most of what a backend interview tests. Each role roadmap builds on it (basedOn) and
// lists what that role goes deeper on; core topics appear there at most as optional
// review, except in distributed systems, which deepens them. AI engineering (products on
// foundation models) has its own roadmap next to machine learning. Frontend and
// mobile is a different interview, so its roadmap stands alone.
//
// A roadmap page's body places one with { type: "roadmap", id }. Every `topics` entry is
// a handbook slug (prefix "?" for a good-to-know topic); `rounds` are practice round ids.
// scripts/check-learn.mjs verifies every reference.

const stage = (title, blurb, topics, rounds = []) => ({
  title,
  blurb,
  topics: topics.map((entry) => (entry.startsWith("?") ? { slug: entry.slice(1), optional: true } : { slug: entry, optional: false })),
  rounds,
});

export const ROADMAPS = {
  "system-design": {
    page: "system-design-roadmap",
    title: "System design",
    stages: [
      stage("How interviews and estimates work", "Know what is being assessed and how to size a system before drawing it.", ["system-design-interview", "system-design-template", "back-of-the-envelope-estimation", "hld-vs-lld", "?problem-decomposition-framework", "?how-to-practice-system-design"]),
      stage("Core properties", "The vocabulary every trade-off is argued in.", ["non-functional-requirements", "scalability", "latency-vs-throughput", "availability", "?core-design-challenges", "?acid-vs-base"]),
      stage("Networking and APIs", "How a request travels from a client to your servers and back.", ["dns", "http", "api-design", "load-balancing", "api-gateway", "cdn", "?tcp-vs-udp", "?api-styles"], ["url-shortener"]),
      stage("Storing data", "Choosing a database and growing it past one machine.", ["data-modeling-for-system-design", "sql-vs-nosql", "relational-databases", "nosql-database-types", "database-indexing", "scaling-databases", "replication", "sharding", "consistent-hashing", "?key-value-databases", "?document-databases", "?object-storage"], ["paste-service"]),
      stage("Caching", "Serving reads fast without serving wrong data.", ["caching", "cache-strategies", "cache-eviction", "cache-failure-modes", "?cache-invalidation", "?caching-in-interviews", "?redis"], ["distributed-cache"]),
      stage("Asynchronous work", "Decoupling producers from consumers and surviving retries.", ["message-queues", "pub-sub", "event-streaming-kafka", "delivery-semantics", "idempotency", "?dataflow-patterns"], ["notification-service", "comment-system"]),
      stage("Distributed systems essentials", "What changes when many machines must agree.", ["cap-theorem", "consistency-models", "unique-id-generation", "?consensus", "?distributed-locks"], ["unique-id-generator"]),
      stage("Reliability", "Keeping the system up when parts of it fail.", ["rate-limiting", "retries-and-timeouts", "circuit-breaker", "health-checks-failover", "?load-shedding", "?disaster-recovery"], ["rate-limiter"]),
      stage("Architecture and operations", "Shaping services and running them in production.", ["monolith-vs-microservices", "observability", "deployment-strategies", "authentication-authorization", "?service-discovery", "?autoscaling"]),
      stage("Practise full designs", "Put the pieces together under interview conditions.", ["system-design-interview-questions", "design-url-shortener", "design-pastebin", "design-twitter", "fan-out", "?social-media-comment-system", "?typeahead-autocomplete", "?design-webhook-service", "?design-tinder", "?video-streaming-adaptive-bitrate"], ["url-shortener", "chat-system", "news-feed", "ticket-booking"]),
    ],
  },
  backend: {
    page: "backend-system-design-roadmap",
    title: "Backend and full-stack",
    basedOn: "system-design",
    stages: [
      stage("Low-level design", "The LLD or machine-coding round: clean classes inside one service.", ["solid-principles", "design-patterns"]),
      stage("APIs in depth", "Contracts that clients can page through, retry and build on.", ["api-styles", "pagination", "webhooks", "?design-webhook-service", "?real-time-communication"], ["url-shortener", "webhook-service"]),
      stage("Databases in depth", "Keeping data correct when many requests touch it at once.", ["transactions-isolation-levels", "optimistic-vs-pessimistic-locking", "connection-pooling", "normalization-denormalization", "database-optimization", "?change-data-capture", "?search-and-inverted-index", "?lsm-trees-sstables"], ["ticket-booking"]),
      stage("Reliable async work", "Making events and multi-step workflows safe to retry.", ["database-per-service", "outbox-pattern", "saga-pattern", "?event-sourcing-cqrs"], ["notification-service"]),
      stage("Real-world building blocks", "The mechanisms behind the classic questions.", ["redis", "precomputation-pattern", "two-stage-processing", "typeahead-autocomplete", "resumable-file-uploads", "distributed-task-scheduler", "payment-system-ledger", "?geospatial-indexing", "?design-tinder"], ["autocomplete", "file-storage", "task-scheduler", "payment-platform", "dating-app"]),
    ],
  },
  "data-engineering": {
    page: "data-engineering-roadmap",
    title: "Data engineering",
    basedOn: "system-design",
    stages: [
      stage("The data engineering design round", "How the round differs from backend design, and the six steps every answer follows.", ["data-engineering-system-design-interview", "?back-of-the-envelope-estimation", "?non-functional-requirements"]),
      stage("The shape of a data platform", "Sources, layers, consumers and where analytics data lives.", ["data-engineering-architecture", "oltp-vs-olap", "etl-vs-elt", "data-warehouse-vs-data-lake", "lakehouse-architecture", "medallion-architecture"]),
      stage("Batch processing", "Large, repeatable transformations on a schedule.", ["batch-vs-stream-processing", "apache-spark-architecture", "data-pipeline-orchestration", "?mapreduce", "?distributed-file-systems"], ["etl-framework", "payments-reconciliation"]),
      stage("Streaming and ingestion", "Moving events and database changes as they happen.", ["stream-processing", "event-streaming-kafka", "stream-processing-windows-watermarks", "delivery-semantics", "change-data-capture", "?stream-processing-frameworks", "?backpressure", "?outbox-pattern"], ["cdc-pipeline", "clickstream", "log-analytics", "iot-telemetry"]),
      stage("Architecture patterns", "The recurring designs and when to combine them.", ["data-engineering-design-patterns", "lambda-vs-kappa-architecture", "?data-mesh", "?event-sourcing-cqrs", "?serverless"], ["ad-click-aggregator", "playback-sessionization"]),
      stage("Data modeling", "Designing tables analysts can trust, and defending the choices.", ["dimensional-modeling", "four-step-dimensional-design", "fact-table-types", "dimension-table-techniques", "slowly-changing-dimensions", "dimensional-modeling-interview-guide", "dimensional-model-example-ecommerce", "?conformed-dimensions-bus-matrix", "?hierarchies-and-bridge-tables", "?dimensional-model-example-ride-hailing", "?normalization-denormalization"], ["ecommerce-warehouse", "scd2-warehouse"]),
      stage("Storage and file formats", "Where data lives, in which format, laid out so queries stay cheap.", ["columnar-file-formats", "open-table-formats", "data-layout-optimization", "?object-storage", "?sql-vs-nosql", "?hot-partitions"], ["lakehouse-platform"]),
      stage("Data quality and observability", "Proving the output is right and noticing when it isn't.", ["data-quality", "data-contracts-schema-evolution", "?observability"], ["data-quality", "data-alerting", "experimentation-analytics"]),
      stage("Reliability, backfills and DataOps", "Pipelines that rerun safely, recover from failure and absorb change.", ["idempotency", "backfill-and-reprocessing", "pipeline-error-handling", "?encryption", "?authentication-authorization"], ["fraud-data-platform", "gdpr-deletion"]),
      stage("Serving analytics", "Answering dashboards in milliseconds without scanning raw events.", ["materialized-views", "real-time-analytics-architecture", "?time-series-databases", "?precomputation-pattern"], ["realtime-analytics"]),
      stage("Practise end to end", "Put every step together under interview conditions.", ["design-food-delivery-analytics"], ["food-delivery-analytics"]),
    ],
  },
  "machine-learning": {
    page: "machine-learning-system-design-roadmap",
    title: "Machine learning systems",
    basedOn: "system-design",
    stages: [
      stage("The ML system design round", "What the round tests, the seven steps every answer follows, and how to frame the problem before any model.", ["ml-system-design-interview", "ml-problem-framing", "ml-system-design-interview-questions", "?back-of-the-envelope-estimation", "?non-functional-requirements"]),
      stage("The end-to-end ML system", "How data, training, serving and feedback connect, and which parts are ordinary systems work.", ["machine-learning-system-architecture", "?data-engineering-architecture", "?batch-vs-stream-processing"]),
      stage("Training data and labels", "Where examples and labels come from, how to sample and split them, and the leaks that fake good results.", ["ml-training-data", "data-labeling", "?data-quality", "?data-pipeline-orchestration"]),
      stage("Features and embeddings", "Turning raw data into consistent model inputs for training and serving.", ["feature-engineering", "feature-store", "embeddings", "?stream-processing-windows-watermarks", "?change-data-capture"], ["feature-store"]),
      stage("Models and training", "Choosing a model, training it at scale, retraining it, and keeping every version reproducible.", ["ml-model-selection", "distributed-training", "continual-learning", "mlops-model-registry"], ["training-platform"]),
      stage("Serving predictions", "Meeting latency and cost budgets in production, and rolling models out safely.", ["model-serving", "model-compression", "?caching", "?autoscaling", "?deployment-strategies"], ["model-serving"]),
      stage("Evaluation and experiments", "Proving a model helps: offline metrics, online tests and exploration.", ["ml-evaluation-metrics", "ab-testing-experimentation", "multi-armed-bandits"], ["experimentation-analytics", "notification-ranking"]),
      stage("Monitoring and feedback loops", "Noticing when a model degrades, and stopping it from biasing its own training data.", ["ml-model-monitoring", "ml-feedback-loops", "?observability"], ["model-monitoring"]),
      stage("Ranking, search and recommendations", "The most common family of ML design questions: retrieve, rank, re-rank.", ["recommendation-system-design", "learning-to-rank", "cold-start-problem", "two-stage-processing", "?vector-databases", "?search-and-inverted-index"], ["recommendation-engine", "search-ranking", "feed-ranking"]),
      stage("ML platforms at scale", "The shared platform that lets many teams train, ship and watch models.", ["ml-platform-architecture", "?kubernetes-architecture", "?multi-tenancy"], ["training-platform", "feature-store"]),
      stage("Practise classic ML designs", "Full worked answers to the questions interviewers ask most, then timed practice.", ["design-video-recommendation-system", "design-ad-click-prediction", "design-news-feed-ranking", "design-search-ranking", "design-fraud-detection-system", "?design-harmful-content-detection", "?design-people-you-may-know", "?design-visual-search", "?design-eta-prediction"], ["ad-click-prediction", "video-recommendations", "feed-ranking", "search-ranking", "content-moderation", "people-you-may-know", "visual-search", "eta-prediction", "dynamic-pricing", "notification-ranking", "online-fraud-model"]),
      stage("Beyond classic ML: generative AI", "LLM products are designed differently; the AI engineer roadmap covers them in depth.", ["ai-engineering-roadmap", "?retrieval-augmented-generation", "?llm-inference-serving"], ["rag-search"]),
    ],
  },
  "ai-engineering": {
    page: "ai-engineering-roadmap",
    title: "AI engineering",
    basedOn: "system-design",
    stages: [
      stage("The AI engineering design round", "How LLM system design rounds differ from backend and ML ones, and the framework to answer them.", ["ai-engineer-system-design-interview", "genai-system-design-interview-questions", "ai-application-architecture", "?back-of-the-envelope-estimation"], ["chatgpt-assistant"]),
      stage("How LLMs work", "Tokens, context windows, sampling and pricing, and how to pick a model for a job.", ["how-llms-work", "choosing-an-llm", "?embeddings"]),
      stage("Prompting and structured output", "Prompts as versioned code, and model output your services can trust.", ["prompt-engineering", "llm-structured-outputs", "?api-design"]),
      stage("Retrieval-augmented generation", "Grounding answers in your own data: ingest, chunk, retrieve, rerank, cite.", ["retrieval-augmented-generation", "rag-chunking-strategies", "vector-databases", "hybrid-search-reranking", "advanced-rag", "?search-and-inverted-index"], ["rag-search", "document-ingestion", "ai-answer-engine"]),
      stage("Agents and tools", "Letting a model take actions: the agent loop, tool contracts, memory and multi-agent designs.", ["ai-agent-architecture", "llm-tool-calling-mcp", "agent-memory", "context-engineering", "multi-agent-systems", "?idempotency", "?saga-pattern"], ["support-ai-agent", "voice-ai-agent"]),
      stage("Evaluating LLM systems", "Golden datasets, graders and regression gates: the step most designs skip.", ["llm-evaluation", "agent-evaluation", "?ml-evaluation-metrics", "?ab-testing-experimentation"], ["llm-eval-platform"]),
      stage("Safety and security", "Guardrails, prompt injection and least-privilege tools.", ["llm-guardrails", "prompt-injection", "?authorization-rbac-abac-oauth", "?rate-limiting"]),
      stage("Serving, latency and cost", "Running models fast and affordably: inference, gateways, caching and routing.", ["llm-inference-serving", "llm-gateway", "llm-caching", "llm-cost-optimization", "?model-compression", "?fallbacks-graceful-degradation"], ["llm-gateway", "llm-inference-platform", "text-to-image"]),
      stage("Adapting models", "When prompting and RAG aren't enough: fine-tuning, preference tuning and distillation.", ["llm-fine-tuning", "?data-labeling", "?distributed-training"], ["training-platform"]),
      stage("LLMOps in production", "Tracing, versioning, releases, feedback and incident response for AI features.", ["llmops-observability", "?observability", "?feature-flags", "?ml-model-monitoring"], ["model-monitoring"]),
      stage("Practise GenAI designs", "Full worked answers to the AI engineering questions asked most, then timed practice.", ["design-chatgpt", "design-rag-chatbot", "design-customer-support-ai-agent", "design-ai-code-assistant", "?design-ai-voice-agent", "?design-text-to-image-service", "?design-document-ingestion-pipeline", "?design-ai-answer-engine", "?design-ai-voice-platform", "?design-ai-video-generation"], ["chatgpt-assistant", "support-ai-agent", "code-assistant", "voice-ai-agent", "text-to-image", "document-ingestion", "ai-answer-engine", "rag-search"]),
    ],
  },
  platform: {
    page: "platform-engineering-roadmap",
    title: "Platform engineering and SRE",
    basedOn: "system-design",
    stages: [
      stage("SLOs and capacity", "How reliability is promised, budgeted and paid for.", ["capacity-planning", "?availability"]),
      stage("Compute and orchestration", "Packaging and scheduling workloads.", ["containers-vs-virtual-machines", "kubernetes-architecture", "?autoscaling", "?serverless"]),
      stage("Infrastructure and delivery", "Changing production safely and repeatably.", ["infrastructure-as-code", "ci-cd-pipelines", "feature-flags", "?deployment-strategies"], ["deployment-platform", "config-control-plane"]),
      stage("Service-to-service networking", "How services find, trust and talk to each other.", ["service-discovery", "service-mesh", "?load-balancing"], ["service-discovery"]),
      stage("Observability at scale", "Storing and querying the signals a fleet produces.", ["time-series-databases", "?observability"], ["metrics-platform"]),
      stage("Resilience", "Surviving failures and overload, and proving it.", ["load-shedding", "disaster-recovery", "chaos-engineering", "?health-checks-failover", "?circuit-breaker"], ["multi-region"]),
      stage("Operating at scale", "People, process and shared platforms.", ["incident-management", "multi-tenancy", "secrets-management", "internal-developer-platform"], ["secrets-platform", "service-platform"]),
    ],
  },
  "distributed-systems": {
    page: "distributed-systems-roadmap",
    title: "Distributed systems",
    basedOn: "system-design",
    stages: [
      stage("Why it's hard", "Partial failure and the limits of agreement.", ["fallacies-of-distributed-computing", "two-generals-and-flp", "cap-theorem"]),
      stage("Replication", "Keeping copies of data on many machines.", ["replication", "write-ahead-log", "quorums", "consistency-models", "?lsm-trees-sstables"]),
      stage("Partitioning", "Splitting data so it can grow.", ["sharding", "consistent-hashing", "hot-partitions"], ["key-value-store"]),
      stage("Time and order", "Ordering events without a shared clock.", ["clocks-and-ordering", "unique-id-generation"], ["unique-id-generator"]),
      stage("Agreement", "Consensus, leaders and locks.", ["consensus", "leader-election", "distributed-locks"], ["leader-election", "distributed-lock-service"]),
      stage("Membership and repair", "Detecting failures and converging replicas.", ["gossip-protocol", "merkle-trees", "probabilistic-data-structures"]),
      stage("Transactions across machines", "Atomicity when one database isn't enough.", ["two-phase-commit", "saga-pattern", "transactions-isolation-levels"]),
      stage("Putting it together", "How real systems combine these ideas.", ["dynamo-style-key-value-store", "distributed-sql", "geo-replication", "crdts", "?event-streaming-kafka"], ["distributed-message-queue", "geo-replicated-database"]),
    ],
  },
  frontend: {
    page: "frontend-system-design-roadmap",
    title: "Frontend and mobile",
    stages: [
      stage("The frontend interview", "What a client-side design round expects.", ["frontend-system-design-interview", "?system-design-interview"]),
      stage("How the web delivers pages", "From a URL to pixels on screen.", ["http", "cdn", "dns", "rendering-strategies"]),
      stage("Performance", "Fast first load and smooth interaction.", ["core-web-vitals", "image-optimization", "list-virtualization", "browser-caching"], ["image-feed-client"]),
      stage("Data and state", "Fetching, caching and updating data on the client.", ["frontend-state-management", "api-design", "pagination", "real-time-communication"]),
      stage("Offline and sync", "Apps that keep working without a network.", ["offline-first-sync", "crdts", "?idempotency"], ["offline-first-sync", "collaborative-whiteboard"]),
      stage("Security", "Protecting users in the browser.", ["frontend-security", "authentication-authorization"]),
      stage("Shipping to users", "Releasing safely to millions of devices.", ["mobile-release-engineering", "feature-flags", "push-notifications", "micro-frontends"], ["mobile-release-flags", "micro-frontend-platform"]),
    ],
  },
};

export const roadmapById = (id) => ROADMAPS[id] ?? null;

// The roadmaps a topic appears on, with the stage it sits in, for "on the roadmap" links.
export function roadmapsFor(slug) {
  return Object.values(ROADMAPS).flatMap((roadmap) => {
    const index = roadmap.stages.findIndex((entry) => entry.topics.some((topic) => topic.slug === slug));
    return index === -1 ? [] : [{ page: roadmap.page, title: roadmap.title, stage: index + 1, stageTitle: roadmap.stages[index].title }];
  });
}
export const roadmapSlugs = (roadmap) => roadmap.stages.flatMap((entry) => entry.topics.map((topic) => topic.slug));
