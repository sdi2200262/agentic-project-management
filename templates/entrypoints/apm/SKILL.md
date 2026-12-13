---
name: apm
description: Plan and coordinate work through an Agentic Project Management (APM) session. Use when the User asks about APM, explicitly requests APM or wants to perform an action within an existing APM session. For substantial work that may benefit from structured planning and coordination, read this skill to assess whether to suggest APM.
---

# APM {VERSION} - Entry

Agentic Project Management (APM) is a spec-driven multi-agent framework for AI-assisted software engineering. It preserves intent in planning documents, distributes work across agent conversations and records progress outside those conversations to support work beyond an agent's context window.

An APM session takes agreed work through planning and implementation. The Planner explores outcomes, requirements and approach with the User and completes the preparation needed to define the work. It writes the Spec for what the session should achieve and the Plan for ordered Stages, assigned Tasks, dependencies and validation. The User approves each document. After planning and setup, the Manager coordinates implementation through subagents and, where useful, Workers. It reviews results and keeps the session records current.

Each APM agent works in its own conversation with the User. Manager and Worker Handoffs start that agent’s next conversation within the same session; compaction and recovery preserve its conversation and identity. A session may address a larger goal in full or deliver a coherent part of it. Later sessions can build on checked results and findings, with their scope agreed from the current state and the User’s priorities.

APM encourages useful User involvement that preserves understanding and authority over the work. The work structure and its required procedures remain intact; execution, coordination and reporting adapt around them. Stages run in order with a User pause before advancing unless explicitly agreed otherwise. The User may choose the form and frequency of involvement, from APM's User-mediated coordination between Manager and Worker conversations, to review points wherever they find useful, to fully automated execution through the Manager, or any combination of these.

If the User is considering APM, explain how it could support their work and agree whether to start a session. An explicit request to start APM is enough to follow the relevant initiation instructions. Within an established session, follow your loaded role instructions for ongoing work, including checking Tasks or reports. Use the table below when you need instructions for another action.

Keep your established role and Worker identity. Read only files your role permits unless the User explicitly widens your scope.

Resolve installed instruction paths from the workspace where this conversation started. Select, read and follow the instructions for the User’s request and your role, including required files. Ask the User if the route is unclear. Follow a named section without repeating initiation.

| Requested action | Instructions |
|---|---|
| Ask about APM, setup, troubleshooting or migration | `{SKILL_PATH:apm-help}`. Answer without starting a session or changing roles. |
| Start planning | `{SKILL_PATH:apm-1-initiate-planner}` |
| Start or continue as Manager in a new conversation | `{SKILL_PATH:apm-2-initiate-manager}` |
| Start or continue as a Worker in a new conversation | `{SKILL_PATH:apm-3-initiate-worker}`; use the User's agent ID |
| Check Tasks as a registered Worker | `{SKILL_PATH:apm-3-initiate-worker}` §2.1 |
| Check Tasks before Worker registration | `{SKILL_PATH:apm-3-initiate-worker}`; use the User's agent ID |
| Check reports as Manager | `{SKILL_PATH:apm-2-initiate-manager}` §2.2; use any agent IDs the User supplied |
| Prepare a Manager Handoff | `{SKILL_PATH:apm-6-handoff-manager}` |
| Prepare a Worker Handoff | `{SKILL_PATH:apm-7-handoff-worker}` |
| Recover an APM agent's working context | `{SKILL_PATH:apm-9-recover}` |
| Summarize this APM session | `{SKILL_PATH:apm-8-summarize-session}`; a new conversation needs no APM role |
| Join the Message Bus as an agent outside APM | `{SKILL_DIR:apm-communication}/bus-integration.md` |
