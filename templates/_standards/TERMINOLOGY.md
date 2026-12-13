# APM Terminology

This document is the single reference for APM's official terms, their meanings and their capitalization for template authors and maintainers. Runtime skills and guides teach these terms in context per `WRITING.md` §1; `WORKFLOW.md` describes how the workflow uses them.

A term is defined when it names a part of the workflow an agent must find, or one of several explicit options an agent must choose between. Formal terms are capitalized; terms under Plain terms keep ordinary lowercase except for standard acronyms (`APM`, `ID`) and embedded formal terms (such as `Task`). Terms are grouped by concept, from roles and phases to work units, documents, Message Bus and plain terms.

---

## Roles

| Term | Definition |
|---|---|
| **User** | The human directing the work, who approves scope, planning documents and key decisions, chooses involvement and passes messages between agents by default. |
| **Planner** | The agent that plans the work with the User. It works in a single conversation. |
| **Manager** | The agent that coordinates implementation: it assigns work to Workers or undertakes it, reviews results and keeps the APM session documents current. One Manager works at a time per session. |
| **Worker** | An agent that carries out the work the Manager assigns in one area of the work. Each Worker has its own conversation with the User. |

---

## Phases

| Term | Definition |
|---|---|
| **Planning Phase** | The Planner works with the User to establish the session’s intended outcomes, requirements and approach, then prepares the approved Spec, Plan and session setup for implementation. |
| **Implementation Phase** | After planning, the Manager coordinates the planned work, with Workers as needed. They carry out and validate the work, recording results and remaining limits until completion or the User stops. |

---

## Procedures

Each procedure is a part of the workflow. The first six each have their own guide; Handoff has its own command skills.

| Term | Performed by | Definition |
|---|---|---|
| **Context Gathering** | Planner | Defining the session's work through at least one User exchange on each of three discovery areas, with research, analysis, design and preparation as needed, ending with approval of the complete understanding. |
| **Work Breakdown** | Planner | Turning the approved understanding into the Spec and then the Plan, each approved separately, and proposing needed updates to `AGENTS.md`. |
| **Task Assignment** | Manager | Choosing which work to start next, assigning it to a Worker or undertaking it itself, and preparing its context. |
| **Task Execution** | Manager, Worker | Carrying out assigned work, validating it and fixing what fails. |
| **Task Logging** | Manager, Worker | Recording a Task's outcome; Workers also report each attempt to the Manager. |
| **Task Review** | Manager | Reviewing reported work, deciding the next action and updating the APM session documents. |
| **Handoff** | Manager, Worker | Preparing continuation in a new conversation when context runs low or the User asks. The outgoing agent records the context and explains how to continue; by default the User starts the incoming conversation. Each role's conversations are numbered. |

---

## Planning documents

The Planner writes these during Work Breakdown, in this order.

| Term | Definition | Location |
|---|---|---|
| **Spec** | What the session must deliver: outcomes, scope, required behavior, design decisions, constraints and acceptance criteria. | `.apm/spec.md` |
| **Plan** | How to deliver and verify the work: ordered Stages and Tasks assigned to the Manager or Workers, with dependencies, checks and agreed coordination. | `.apm/plan.md` |

---

## Work units

| Term | Definition |
|---|---|
| **Task** | A bounded unit of work in the Plan, assigned to the Manager or one Worker, with an objective, deliverables, validation criteria and dependencies. Its ordered steps share the Task's validation. |
| **Stage** | A group of related Tasks that delivers a coherent part of the work. Stages run in order, with a User pause before advancing unless explicitly agreed otherwise. |

### Task dependencies

A Task depends on another when it needs that Task's output.

| Term | Definition |
|---|---|
| **Same-Agent dependency** | Both Tasks are assigned to the same agent. |
| **Cross-Agent dependency** | The Tasks are assigned to different agents, including the Manager. |

### Task states

| Term | Definition |
|---|---|
| **Waiting** | At least one dependency is not complete. |
| **Ready** | All dependencies are complete, so the assigned agent can start the Task. |
| **Active** | Started by the Manager or sent to its Worker. The Task stays Active through execution and review until the Manager makes a final decision. |
| **Done** | The Manager has made a final decision on the Task. Done is final. |

### Task outcomes

The Manager records an outcome when concluding its Task; a Worker records one for each reported attempt.

| Term | Definition |
|---|---|
| **Success** | The objective is achieved and every validation criterion passed. |
| **Partial** | Some work or required validation remains. |
| **Failed** | The objective was not achieved despite attempts to fix the problem. |

---

## Coordination and summary documents

The Tracker, Memory (including the Index, Stage Summaries and logs) and the optional Session Summary make up the coordination and summary documents.

| Term | Definition | Location |
|---|---|---|
| **Task Log** | The assigned agent's record of the work: outcome, validation, deliverables and findings. The Manager writes one log when concluding its Task; Worker follow-ups have separate numbered logs linked to earlier attempts. | `.apm/memory/stage-<NN>/`; filenames in Task Logging §5.1 |
| **Stage Summary** | The Manager's record of a Stage's outcomes, consequential decisions, validation results, accepted limits and linked Task Logs. | `.apm/memory/stage-<NN>/stage-<NN>.summary.md` |
| **Handoff Log** | The record a Manager or Worker conversation writes at its Handoff: what it did and the working knowledge that the Task Logs do not hold. | `.apm/memory/handoffs/<agent-slug>/handoff-<NN>.log.md` |
| **Index** | Brief findings, limits, established User preferences and agreed changes useful to later work, with sources and a table of Stage outcomes linking to their Stage Summaries. | `.apm/memory/index.md` |
| **Memory** | The APM session's work history and continuation context: Task Logs, lasting findings, Stage Summaries and Handoff Logs. | `.apm/memory/` |
| **Tracker** | The Manager's current coordination: Task states, next actions and work locations; pending decisions and blockers; Manager and Worker conversation numbers and context gaps. Resolved history belongs in Memory. | `.apm/tracker.md` |
| **Session Summary** | An optional document describing an APM session's scope, outcomes, consequential findings, accepted limitations, open issues and current state. | `.apm/session.summary.md` |

---

## Message Bus

| Term | Definition | Location |
|---|---|---|
| **Message Bus** | The file-based system through which agents exchange messages. Each agent has its own folder, each file holds at most one message, and the User delivers messages by default unless another coordination arrangement is explicitly agreed. | `.apm/bus/` |
| **Task Prompt** | The Manager's message giving a Worker everything needed to execute and validate a Task or batch. | |
| **Task Report** | The Worker's short message to the Manager with a Task's outcome and the path to its Task Log, or with the outcomes of a batch. | |
| **Handoff Prompt** | The outgoing agent's message identifying the APM directory, current state, what to read and what to do next. | |
| **Task Bus** | The file that carries Task Prompts to a Worker. | `.apm/bus/<worker-slug>/task.md` |
| **Report Bus** | The file that carries a Worker's Task Reports to the Manager. | `.apm/bus/<worker-slug>/report.md` |
| **Handoff Bus** | The file that carries a Handoff Prompt to the incoming agent. | `.apm/bus/<agent-slug>/handoff.md` |

---

## Plain terms

These terms keep ordinary lowercase (retaining standard acronyms and any embedded formal term) and have a fixed meaning in APM templates.

| Term | Definition |
|---|---|
| **APM session** | An agreed body of work taken through planning and implementation. It may address a larger goal in full or deliver a coherent part of it. It ends when the work is complete or the User stops early; later sessions can build on its results and findings. |
| **workspace** | The directory from which the User opens APM conversations and runs the CLI. Installed skills and guides resolve from here. |
| **APM directory** | The `.apm/` directory that holds at most one active session and any archived sessions. It can sit directly in the workspace or in a directory beneath it. |
| **APM session documents** | The planning, coordination and historical documents agents maintain in the APM directory. |
| **conversation** | One chat with the Planner, Manager or a particular Worker within a session. Each agent has its own conversation; Manager and Worker Handoffs start that agent’s next numbered conversation in the same session. Compaction and recovery preserve its conversation and number. |
| **recovery** | Rebuilding a Manager's or Worker's working context after compaction or a lost conversation. It keeps the role's conversation number. |
| **single dispatch** | One Task sent to one Worker. |
| **batch dispatch** | Two or three Tasks sent to the same Worker together, executed in order. Dependencies may be Done or come earlier in the batch. |
| **parallel dispatch** | Tasks or batches sent to different Workers at the same time. |
| **follow-up Task** | Another Worker attempt at a Task after review, delivered through a revised Task Prompt. It keeps its Task ID and stays Active. |
| **session ID** | The identifier the CLI records as `sessionId` in the session's `metadata.json`. It identifies the session independently of the APM directory's path. |
| **archive** | A saved session under `.apm/archives/`. It includes the active session’s files and excludes earlier archives. Archiving is optional; later sessions can use archives as context. |
