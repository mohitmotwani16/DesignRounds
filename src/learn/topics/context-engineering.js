export default {
  blocks: [
    { type: "p", text: "**Context engineering** is deciding what goes into an LLM's context window on every call: which instructions, tools, retrieved documents, memories and earlier steps the model sees, in what order and at what length. For a single prompt this is prompt engineering. For an [agent](/learn/ai-agent-architecture) that runs for dozens of steps, the context is rebuilt and grows on every turn, and how you curate it decides quality, latency and cost more than the wording of any one prompt." },
    { type: "p", text: "The goal is the **smallest set of high-signal tokens** that lets the model take the right next step. More context is not free: it costs money and time on every call, and past a point it makes the model worse." },

    { type: "h2", text: "Why more context makes models worse" },
    { type: "ul", items: [
      "**Attention is spread thin.** Models use information at the start and end of a long input more reliably than information in the middle (the \"lost in the middle\" effect). A key fact buried in step 14 of a long trace may as well not be there.",
      "**Context rot.** Accuracy on even simple retrieval tasks becomes less reliable as input length grows, especially when the input contains distractors that look relevant but aren't.",
      "**Distraction and confusion.** Stale tool results, abandoned plans and contradictory instructions pull the model toward old states. An agent that sees its own earlier mistake three times is more likely to repeat it.",
      "**Cost and latency scale with tokens.** Every step re-sends the whole context. A 100-step agent with a 60k-token context processes millions of input tokens per task; see [LLM cost optimization](/learn/llm-cost-optimization).",
    ] },
    { type: "callout", tone: "tip", text: "A long context window is a ceiling, not a target. Treat context as a budget you spend on purpose, like memory in a hot loop." },

    { type: "h2", text: "What goes into the context" },
    { type: "table", head: ["Part", "What it holds", "How to keep it lean"], rows: [
      ["System prompt", "Role, rules, output format, what good looks like", "Clear sections; principles over long lists of edge cases; a few canonical examples, not every example"],
      ["Tool definitions", "Names, descriptions, argument schemas", "Few, distinct tools with no overlap; load rarely used tools only when needed"],
      ["Retrieved knowledge", "Documents, code, records fetched for this step", "Retrieve just in time with tight queries; return snippets and identifiers, not whole files"],
      ["Memory", "Facts and preferences from earlier sessions", "Retrieve only memories relevant to this task; see [agent memory](/learn/agent-memory)"],
      ["Conversation and trace", "User turns, tool calls, tool results so far", "Trim old tool output, compact finished work into summaries"],
      ["Working state", "Plan, to-do list, notes, intermediate results", "Keep it structured and short; overwrite instead of appending"],
    ] },

    { type: "h2", text: "The context assembly pipeline" },
    { type: "p", text: "In production, context isn't a string someone typed. A **context builder** assembles it on every call from several sources, each with a token budget, and records exactly what was sent so failures can be debugged." },
    { type: "diagram", kind: "flow", caption: "A context builder assembles each call from budgeted sources: stable instructions and tools first (cache-friendly), then task-specific knowledge, memory and the compacted trace.", nodes: [
      { id: "sys", label: "Instructions + tools", sub: "stable prefix", col: 0, row: 0, tone: "muted", w: 170 },
      { id: "ret", label: "Retriever", sub: "docs · code · records", col: 0, row: 1, w: 170 },
      { id: "mem", label: "Memory store", sub: "relevant facts only", col: 0, row: 2, shape: "db", tone: "store", w: 170 },
      { id: "trace", label: "Trace", sub: "compacted history", col: 0, row: 3, shape: "db", tone: "store", w: 170 },
      { id: "build", label: "Context builder", sub: "budgets · order · dedupe", col: 1.6, row: 1.5, tone: "accent", w: 190 },
      { id: "llm", label: "LLM call", col: 3.1, row: 1.5, shape: "pill", w: 130 },
      { id: "log", label: "Context log", sub: "what was sent, per call", col: 3.1, row: 2.8, shape: "db", tone: "store", w: 170 },
    ], edges: [
      { from: "sys", to: "build" }, { from: "ret", to: "build" }, { from: "mem", to: "build" }, { from: "trace", to: "build" },
      { from: "build", to: "llm" }, { from: "build", to: "log", dashed: true },
    ] },
    { type: "ul", items: [
      "**Budget per source.** For example: instructions and tools 4k tokens, retrieved knowledge 12k, memory 1k, trace 20k. When a source overflows, it is summarised or cut, never allowed to push others out.",
      "**Order deliberately.** Stable content first (system prompt, tools) so [prompt caching](/learn/llm-caching) can reuse it; the current task and the most relevant evidence near the end, where models attend best.",
      "**Deduplicate.** The same document retrieved in three steps should appear once, with a reference the model can cite.",
      "**Log the exact context.** Most agent bugs are context bugs: the right document wasn't there, or a stale one was. Without the assembled context in the trace, you can't tell; see [LLMOps](/learn/llmops-observability).",
    ] },

    { type: "h2", text: "Techniques for long-running agents" },
    { type: "table", head: ["Technique", "How it works", "Trade-off"], rows: [
      ["Tool result clearing", "After a tool result has been used, replace it with a one-line stub (\"read file X: 240 lines\")", "Cheapest and safest; the model can call the tool again if it needs the details"],
      ["Compaction", "When the context nears its budget, summarise the history (decisions, open problems, key facts) and continue from the summary", "Can drop a detail that matters later; tune the summary prompt on real traces"],
      ["Structured notes", "The agent writes progress, decisions and to-dos to a file or store outside the context and reads them back when needed", "Survives compaction and restarts; costs extra tool calls"],
      ["Just-in-time retrieval", "Keep lightweight references (paths, IDs, URLs) in context and load the content only when a step needs it", "Slower per step than pre-loading, far smaller context"],
      ["Sub-agents", "Delegate a focused search or subtask to a fresh context; it returns a short, distilled result", "Keeps the main context clean; more total tokens and coordination; see [multi-agent systems](/learn/multi-agent-systems)"],
    ] },
    { type: "code", code: `def build_context(task, state, budget):
    parts = [STATIC_PREFIX]                                    # system prompt + tool schemas, cacheable
    parts += retrieve(task.query, k=6, max_tokens=budget.knowledge)
    parts += memory.search(task.user_id, task.query, max_tokens=budget.memory)
    history = clear_used_tool_results(state.messages)          # stubs for results already acted on
    if tokens(history) > budget.trace:
        state.summary = compact(history, keep=["decisions", "open_questions", "file_refs"])
        history = [state.summary] + history[-4:]               # summary + the last few steps verbatim
    parts += history + [state.plan, task.current_instruction]  # most relevant last
    log_context(task.id, parts)                                # debug what the model actually saw
    return parts` },

    { type: "h2", text: "Context engineering for RAG" },
    { type: "p", text: "In [RAG](/learn/retrieval-augmented-generation), context engineering is the half of quality that happens after retrieval. Retrieve more candidates than you need, [rerank](/learn/hybrid-search-reranking) them, keep the few that answer the question, and drop near-duplicates. Put the instruction to answer only from the sources, with citations, next to the sources. Ten precise chunks usually beat fifty loosely related ones, and cost a fraction as much." },

    { type: "h2", text: "Failure modes to design against" },
    { type: "ul", items: [
      "**Context poisoning:** a hallucinated or wrong fact enters the trace and every later step builds on it. Verify important facts against the system of record before they go into notes or memory.",
      "**Instruction drift:** rules stated once at the start lose weight as the trace grows. Restate critical constraints in the current-step instruction.",
      "**Tool overload:** dozens of overlapping tools make the model pick the wrong one. If a human can't say which tool fits a step, the model can't either.",
      "**Untrusted content as instructions:** retrieved pages, emails and tool output can carry [prompt injection](/learn/prompt-injection). Mark them as data and enforce permissions in the tool runtime, not the prompt.",
      "**Silent truncation:** a framework cuts the oldest messages, which often include the task itself. Truncate on purpose, by policy, never by accident.",
    ] },
  ],
  uses: [
    { name: "Coding agents", text: "Keep file paths and symbols in context, read files on demand, clear old tool output, and write progress notes so long sessions survive compaction." },
    { name: "Customer support agents", text: "Assemble the customer's account, the relevant policy sections and recent tickets per turn instead of loading every policy document up front." },
    { name: "Research agents", text: "Send sub-agents to search in parallel with their own contexts, then merge their short findings into the lead agent's context." },
  ],
  interview: [
    "Treat context as a budget: name the sources, give each a token budget and say what happens when one overflows.",
    "Order the context for caching and attention: stable prefix first, the task and best evidence last.",
    "For long-running agents, explain tool result clearing, compaction and external notes, and what each risks losing.",
    "Log the assembled context per call so failures can be traced to missing or stale context.",
    "Name the failure modes: lost in the middle, context poisoning, tool overload and prompt injection through retrieved content.",
  ],
  related: ["ai-agent-architecture", "agent-memory", "llm-caching", "retrieval-augmented-generation", "multi-agent-systems", "agent-evaluation"],
  practice: ["code-assistant", "support-ai-agent", "rag-search"],
  reading: [
    { title: "Effective context engineering for AI agents", publisher: "Anthropic", url: "https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents" },
    { title: "Lost in the Middle: How Language Models Use Long Contexts", publisher: "Liu et al., TACL 2023", url: "https://arxiv.org/abs/2307.03172" },
    { title: "Context Rot: How Increasing Input Tokens Impacts LLM Performance", publisher: "Chroma", url: "https://www.trychroma.com/research/context-rot" },
  ],
};
