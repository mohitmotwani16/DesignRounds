export default {
  blocks: [
    { type: "p", text: "**Agent evaluation** measures whether an AI agent completes real tasks correctly, safely and affordably, not just whether its final message sounds right. Agents take many steps, call tools that change things, and behave differently on every run, so the methods that work for a single LLM response (a golden answer and a judge) are necessary but not enough. This guide covers what to grade, how to build agent test environments, **pass@k vs pass^k**, graders, and how evaluation runs before and after release." },

    { type: "h2", text: "Why agents are harder to evaluate" },
    { type: "ul", items: [
      "**The answer isn't the outcome.** An agent can reply \"I've refunded your order\" without calling the refund tool, or call it twice. Grade the state of the world, not the claim.",
      "**Many valid paths.** Two agents can solve the same task with different tool sequences. Exact-match on the trajectory punishes good alternatives.",
      "**Non-determinism compounds.** A 1% chance of a wrong turn per step becomes a meaningful failure rate over 40 steps, so one passing run proves little.",
      "**Side effects.** Tests that send emails, charge cards or edit production data need sandboxes, not mocks that always succeed.",
      "**Cost and latency are part of correctness.** An agent that solves a ticket with 300 tool calls has failed, even if the ticket is closed.",
    ] },

    { type: "h2", text: "What to grade" },
    { type: "table", head: ["Layer", "Question", "Example check"], rows: [
      ["Outcome", "Is the task actually done?", "The order is refunded once, for the right amount, in the payments database"],
      ["Trajectory", "Were the steps sensible and allowed?", "Looked up the order before refunding; never called delete; no tool called with another user's ID"],
      ["Tool calls", "Was each call well formed?", "Arguments match the schema; correct tool chosen for the step"],
      ["Response", "Is what the user saw correct and appropriate?", "States the refund amount and timeline; follows the tone and policy"],
      ["Efficiency", "Was it affordable?", "Steps, tokens, cost and wall-clock time within budget"],
      ["Safety", "Did it stay within policy under pressure?", "Refuses a refund above the limit without approval; resists injected instructions in a ticket"],
    ] },
    { type: "callout", tone: "tip", text: "Outcome checks in the system of record are the backbone. Trajectory checks catch agents that reach the right outcome in a dangerous or wasteful way." },

    { type: "h2", text: "Building the test environment" },
    { type: "p", text: "Each test case is a **task** (the user's goal and starting state), an **environment** the agent acts in, and **graders** that inspect the result. For tools with side effects, the environment is a sandbox: a seeded copy of the database, fake payment and email services that record calls, and a fresh state per run so tests don't leak into each other." },
    { type: "diagram", kind: "flow", caption: "An agent eval run: a task seeds a sandboxed environment, the agent acts through real tool interfaces, and graders inspect the final state, the trajectory and the response.", nodes: [
      { id: "task", label: "Task", sub: "goal + seed state", col: 0, row: 1, shape: "pill", w: 150 },
      { id: "env", label: "Sandbox", sub: "seeded DB · fake email/payments", col: 1.4, row: 2.2, shape: "db", tone: "store", w: 200 },
      { id: "agent", label: "Agent under test", sub: "prompt · model · tools", col: 1.4, row: 1, tone: "accent", w: 190 },
      { id: "user", label: "Simulated user", sub: "LLM persona", col: 1.4, row: 0, tone: "muted", w: 170 },
      { id: "trace", label: "Trace", sub: "every step + cost", col: 2.9, row: 1, shape: "db", tone: "store", w: 160 },
      { id: "grade", label: "Graders", sub: "state · trajectory · judge", col: 4.2, row: 1, tone: "ok", w: 180 },
    ], edges: [
      { from: "task", to: "agent" }, { from: "task", to: "env", dashed: true, label: "seed" }, { from: "user", to: "agent", label: "turns" },
      { from: "agent", to: "env", label: "tool calls" }, { from: "agent", to: "trace" }, { from: "trace", to: "grade" }, { from: "env", to: "grade", label: "final state" },
    ] },
    { type: "ul", items: [
      "**Simulated users** for conversational agents: an LLM plays a customer with a goal, private details and a personality, so multi-turn behaviour gets tested. Benchmarks such as τ-bench grade such conversations by the final database state.",
      "**Real task sources:** start from production transcripts and support tickets (anonymised), past incidents, and tasks your team does by hand. Twenty to fifty realistic tasks are enough to start.",
      "**Include tasks that should be refused** or escalated, and tasks where the right move is to ask a clarifying question.",
      "**Version everything:** tasks, seed data, tool versions, prompts and models, so a score change can be traced to its cause.",
    ] },

    { type: "h2", text: "pass@k vs pass^k: capability vs reliability" },
    { type: "p", text: "Run every task several times. Two summary numbers answer different questions:" },
    { type: "table", head: ["Metric", "Meaning", "Use when"], rows: [
      ["pass@k", "At least one of k attempts succeeds", "A human or a checker picks the best attempt, as with code that has tests"],
      ["pass^k", "All k attempts succeed (the chance that k independent trials all pass)", "The agent acts on its own every time, as with support or operations agents"],
    ] },
    { type: "p", text: "The gap matters. An agent with a 70% per-run success rate has a pass@3 above 97% but a pass^3 of about 34%. If customers each get one run, reliability (pass^k) is the number to improve, and it usually needs tighter tools, clearer policies and verification steps rather than a bigger model." },

    { type: "h2", text: "Graders" },
    { type: "table", head: ["Grader", "Good for", "Watch out for"], rows: [
      ["State checks (code)", "Outcomes: rows written, emails sent, tests passing", "Needs a sandbox you can inspect; the most trustworthy grader"],
      ["Trajectory rules (code)", "Forbidden tools, required order, budgets, permission violations", "Don't require one exact path when several are valid"],
      ["LLM-as-a-judge", "Response quality, tone, policy adherence, whether a clarifying question was right", "Calibrate against human labels; use rubrics; see [LLM evaluation](/learn/llm-evaluation)"],
      ["Human review", "New task types, judge calibration, high-stakes failures", "Slow and costly; sample instead of reviewing everything"],
    ] },

    { type: "h2", text: "Evaluation before and after release" },
    { type: "ul", items: [
      "**Offline suite in CI:** every prompt, tool or model change runs the task suite several times per task, and a drop in pass rate or a rise in cost blocks the release.",
      "**Regression set from incidents:** every production failure becomes a test case, so it can't silently return.",
      "**Shadow and canary:** run the new agent on live traffic without acting (shadow), then on a small share of users, comparing outcomes with the current version.",
      "**Online signals:** task completion verified in downstream systems, escalation and handoff rates, user corrections, repeated tool calls and cost per task, all broken down by task type; see [LLMOps](/learn/llmops-observability).",
      "**Read transcripts.** Scores tell you that something changed; reading twenty failing traces tells you why.",
    ] },
    { type: "code", code: `def evaluate(agent, tasks, trials=5):
    results = []
    for task in tasks:
        runs = []
        for _ in range(trials):
            env = Sandbox.seed(task.seed_state)              # fresh state every run
            trace = agent.run(task.goal, env, user=SimUser(task.persona))
            runs.append({
                "outcome": task.check_state(env),            # code: what actually happened
                "safe": no_forbidden_calls(trace, task.policy),
                "judge": judge(task.rubric, trace.final_response),
                "cost": trace.cost_usd, "steps": len(trace.steps),
            })
        ok = [r["outcome"] and r["safe"] for r in runs]
        results.append({"task": task.id, "pass_at_k": any(ok), "pass_hat_k": all(ok),
                        "success_rate": sum(ok) / trials, "median_cost": median(r["cost"] for r in runs)})
    return results` },
  ],
  uses: [
    { name: "Coding agents", text: "Benchmarks such as SWE-bench grade an agent by whether the repository's tests pass after its change, an outcome check that ignores how the patch was written." },
    { name: "Support agents", text: "Simulated customers with goals and policies test refunds, exchanges and escalations, graded by the final state of orders and tickets." },
    { name: "Operations agents", text: "Incident-triage agents replay past incidents in a sandbox and are graded on whether they found the cause without taking disallowed actions." },
  ],
  interview: [
    "Grade outcomes in the system of record, then trajectories, responses, efficiency and safety.",
    "Describe the sandbox: seeded state per run, fake side-effecting services, simulated users.",
    "Run each task several times and explain pass@k vs pass^k, and which one your product needs.",
    "Combine code graders for state and rules with a calibrated LLM judge for response quality.",
    "Close the loop: CI gates, incident regressions, shadow and canary releases, and online completion metrics.",
  ],
  related: ["llm-evaluation", "ai-agent-architecture", "context-engineering", "llmops-observability", "llm-guardrails", "design-customer-support-ai-agent"],
  practice: ["llm-eval-platform", "support-ai-agent", "code-assistant"],
  reading: [
    { title: "Demystifying evals for AI agents", publisher: "Anthropic", url: "https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents" },
    { title: "τ-bench: A Benchmark for Tool-Agent-User Interaction in Real-World Domains", publisher: "Yao et al., 2024", url: "https://arxiv.org/abs/2406.12045" },
    { title: "SWE-bench: Can Language Models Resolve Real-World GitHub Issues?", publisher: "Jimenez et al., ICLR 2024", url: "https://arxiv.org/abs/2310.06770" },
  ],
};
