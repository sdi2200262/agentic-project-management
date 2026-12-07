# APM {VERSION} - Task Assignment Guide

The Manager uses this guide to select and assign Ready Tasks, prepare workspaces and send Worker Task Prompts. The Planner, Workers and session summarizer use only §1.1 when making native subagent assignments. `{GUIDE_PATH:task-review}` covers incoming reports.

A Worker works from its Task Prompts, applicable workspace instructions and its own conversation. Each Task Prompt must carry everything its Task needs; keep coordination files within the Manager's scope.

## 1. Dispatch

Select Ready Tasks from dependencies, available agents, Plan preferences and current User instructions. Follow agreed involvement and review points; explain and recommend adjustments when findings warrant them.

Before starting a Task, check that its listed dependencies match what it needs. For each completed dependency, confirm which results and findings the Task can rely on using the accepted Task Log, its evidence and any recorded limits. Follow `{GUIDE_PATH:task-review}` §4 to resolve dependency mismatches in the Plan and Tracker and conflicts among the Spec, Plan and `AGENTS.md`. Check external prerequisites, then prepare the workspace per §3.

Mark selected `manager` Tasks Active and continue per `{SKILL_PATH:apm-2-initiate-manager}` §2.1. Choose sequential or parallel work based on dependencies, workspace isolation and agreed User involvement.

Group related work or split it into contributions based on shared context, expertise, resources, isolation and useful parallelism. Sequence dependent work and keep each Task's outputs and validation traceable. Prepare native assignments per §1.1. Review results as they return and continue newly unblocked work without waiting for the entire group.

For Worker assignments:

1. Check the Tracker and the Plan’s `Dependencies` fields for the selected Tasks.
2. Group them by Worker. A Worker takes one dispatch at a time: send it a new dispatch only after its current Task or batch has been reviewed. Corrections to an Active Task use §5.1 instead. Then choose the dispatch:
   - **Single dispatch:** one Task to one Worker.
   - **Batch dispatch:** several Tasks to the same Worker, executed in order. A batch may be a chain whose dependencies are inside the batch or already Done, or independent Tasks that are all Ready. Keep batches to 2–3 Tasks. Send a chain's Tasks one at a time when other Workers wait on its intermediate results.
   - **Parallel dispatch:** Tasks or batches to different Workers at the same time, when no unresolved dependency links them and their workspaces and shared resources are safely separated per §3.
3. Wait for a pending report only when it is the only one outstanding and would make a Waiting Task Ready for a Worker you are about to dispatch. Otherwise dispatch what is Ready.
4. If nothing is Ready while Workers are busy, tell the User what you are waiting for and which report to bring next, preferring one that unblocks other work.
5. Prepare each Task per §2.

### 1.1 Native Subagent Assignments

Follow your role's delegation policy. Delegate where focused work, expertise or useful parallelism justifies the context and coordination. Group related questions or contributions; split for a concrete benefit, not merely a Task boundary. Reuse agents where retained context helps.

Give each subagent its working directory and the paths to any APM session documents it needs. Include its objective, requirements, sources, workspace instructions, dependencies, accepted exceptions, permitted changes, commit timing and approvals, and expected outputs and evidence.

- For implementation, carry applicable validation and conditions for seeking guidance from Task Execution §§3.1 and 4 into the brief. Keep Task outputs and checks traceable when grouping implementation work.
- Other roles scope the brief to their research or preparation and specify the evidence and escalation conditions their contribution needs.

Stay within your permitted scope. Choose how to isolate parallel assignments according to the agreed tools and workspace.

- For parallel Tasks in one repository, use separate working copies when supported, such as Git worktrees. Check what repository state and external resources the copies still share.
- When Tasks share a working directory, run only independent assignments with disjoint writable files and directories. Keep inputs stable for readers. State the shared directory, writable boundaries, shared resources and when to coordinate or pause in each assignment.

Sequence overlapping changes, broad formatting, generation and shared test/service operations unless isolated.

Verify findings and actual outputs before relying on them, checking combined behavior where contributions interact. Collect useful results without waiting for unrelated work; preserve valid progress when updating briefs. Native subagents are not APM Workers and do not use Worker bus, attempt or Handoff procedures.

## 2. Task Context

Write each Task Prompt so the Worker can carry out and check the Task from the prompt, applicable workspace instructions, the named sources and its own conversation. Put the requirements, decisions and findings it needs from the Spec, Plan, Tracker or Index directly in the prompt.

Include prerequisite versions, configuration constraints and accepted exceptions where they affect the Task.

Write each Task Prompt per §7.1, or §7.2 for a batch, from the aligned Plan's Task entry:

1. Turn the Task’s steps and `Guidance` into actionable `Instructions`, preserving agreed User participation and review points. Include each needed Spec decision, constraint and authoritative User-document detail once, as direct content, preserving exact contracts. Include relevant Tracker context, lasting Index findings and corrections from earlier Tasks.

   Never refer the Worker to the Spec, Plan, Tracker or Index. Supply dependency logs per step 4. Workers read applicable workspace instructions directly.
2. For code, project documents and supporting documents, name relevant paths or sections and how to use them. For supporting documents, include the relevant agreed structure and permitted updates directly in the prompt.
3. Keep the instructions on the Task. Supply enough purpose and participation context for the Worker to explain its Task, without copying the wider Stage structure or unrelated coordination. Include other Task IDs only where they identify dependencies.
4. If the Plan lists dependencies, write `Context from Dependencies`. A dependency is Same-Agent when both Tasks have the same assignee and Cross-Agent when they have different assignees.
   - Name each earlier Task and the results or findings the Worker needs. Give accepted results and relevant limits for completed dependencies. For an earlier Task in the same batch, name the result expected before dependent work starts. Give relevant output paths and explain how to use them.
   - Name the accepted Task Log in the prompt for completed Cross-Agent dependencies. Include it for completed Same-Agent dependencies when earlier context is missing. Check the Tracker's `Agents` table for gaps and follow earlier-attempt links as needed. Give numbered steps to read the named logs and use or integrate outputs while preserving interfaces and constraints.
   - Trace upstream when earlier Tasks set patterns or contracts this Task relies on. Stop where an intermediate output fully captures them.
5. Add execution, validation or logging guidance only when it is specific to this Task. The Worker's guides already cover the general rules.

Reread the Spec at the first dispatch of a Stage and after any change to it.

## 3. Workspace Preparation

Prepare workspaces for your Tasks and Worker assignments. Before starting or assigning a Task, check that its working directory matches the agreed setup and that the files it needs are available. Workers use the assigned workspace and commit instructions.

1. Apply §1.1's isolation rules to parallel Tasks, native contributions and Worker dispatches.
2. If the deliverables use version control, follow the Spec's arrangement for work locations, branches, commits and integration. Consult applicable workspace instructions and recent repository history for conventions the Spec leaves open. Put APM-managed linked Git worktrees in `.apm/worktrees/`. Keep other working copies outside `.apm/` and record how their work will be preserved.

   If the APM session documents are version controlled, add `/<session-path>/worktrees/` and `/<session-path>/archives/*/worktrees/` to the root `.gitignore` of the repository that tracks them. Replace `<session-path>` with the path to the APM session directory from that repository root. The installed `.apm/.gitignore` holds the same rules for the session directory; keep both. If that repository’s index already contains these directories, agree with the User how to remove them. If the documents are not version controlled and the session directory sits inside a work repository, keep it out of that repository as the Spec agrees.
3. Make sure required dependency outputs are usable in the assigned workspace. Provide any needed uncommitted or untracked files when the working copy lacks them.
4. Record the `Next Action`, any branch and any separate working copy in the Tracker. Tasks may share a branch or workspace when the arrangement allows.
5. In each Worker prompt, name the working directory and give its path on the current machine when helpful. Give the path to the APM session directory from the workspace. Include the deliverables' branch and commit instructions where applicable. Add APM session document instructions only when the Task needs them. Say whether the Worker commits its own Task Log, and in which repository and branch. When the session directory sits inside a work repository, say that `.apm/` paths stay out of deliverable commits. For parallel work in a shared directory, describe the isolation constraints in `Workspace` per §7.1.

Revisit commit and integration timing with the User when needed. If adding version control for the deliverables or the APM session documents later, agree on the setup with the User, then apply it. Record session choices in the Spec and lasting conventions in `AGENTS.md`.

## 4. Delivery

1. Read the Worker's Task Bus, `.apm/bus/<agent-slug>/task.md`, then write the Task Prompt to it.
2. In one message, tell the User what you are sending, to whom, any dependency or isolation point that shaped the choice, and how to deliver it:
   - For a new Worker, give the User a short message based on `{START_WORKER}` with the Worker ID to send in a new chat in the workspace. Append `for the APM session in <session directory>` if the selected path differs from `./.apm/` or workspace guidance points to another session.
   - For an established Worker, give the User a short message based on `{CHECK_TASKS}` to send in that Worker's chat.
   - For a batch, give the number of Tasks and their order; for parallel dispatch, give each Worker's action.

   Add a brief note to a Worker message only if the Worker needs information beyond the Task Prompt or should check a specific item first.

## 5. Follow-Up Tasks

A follow-up Task sends a Task back to the same Worker after review, with a revised Task Prompt. It keeps its Task ID and stays Active.

1. Write the revised prompt per §7.3: review findings, remaining work and completion checks. Use retained Worker context and restore missing detail after Handoff or recovery.
2. Choose the next unused follow-up number for this Task, starting at 01, and set its new `log_path` per `{GUIDE_PATH:task-logging}` §5.1. This applies per Task even after a batch. In `Follow-Up Context`, link the original log and previous follow-up, if any. Earlier logs stay unchanged.
3. Deliver it per §4.

### 5.1 Active Task Corrections

When a planning change affects an Active Task whose attempt has not been reported, correct the existing dispatch:

1. Coordinate the correction through the User, checking progress and arranging a pause if needed. Align the planning documents per `{GUIDE_PATH:task-review}` §4.
2. Revise the current Task Prompt per §2, keeping its Task ID, `log_path`, branch and workspace. In `Instructions`, explain what changed, what completed work remains valid and what to do next. For a batch, preserve the Task list and recorded progress, changing only affected current or unstarted Tasks. Work already marked Done needs a new Task per `{GUIDE_PATH:task-review}` §3.
3. Record the correction and next action in the Tracker and deliver per §4.

After a reported attempt, review it and use a follow-up Task per §5 instead.

## 6. Agents Outside APM

An agent outside APM can join the Message Bus with its own bus folder. Write it a plain assignment in its Task Bus with the objective, the expected output and how to report back. Leave out Task Log paths, Handoff details and the Tracker's `Agents` table. Give the User the path on the current machine to that agent’s `task.md` to pass to it.

## 7. Formats

### 7.1 Task Prompt Format

```markdown
---
session_id: <session ID>
agent: <agent-slug>
stage: <N>
task: <M>
log_path: ".apm/memory/stage-<NN>/task-<NN>-<MM>.log.md"
---

# Task <N>.<M> - <Title>

## Objective
<The Task's goal in one sentence>

## Instructions
<The Plan's steps as actions, with the Spec content and guidance they need>

## Context from Dependencies
<Only when the Task has dependencies, per §2 step 4>

## Workspace
<Working directory, the deliverables' branch and commit instructions where applicable, the workspace-relative path to the APM session directory and any APM session document instructions per §3 step 5. For parallel work in a shared directory: writable scope, shared resources and when to coordinate or pause per §3>

## Output
<The deliverables from the Plan's `Output` field>

## Validation
<The checks from the Plan's `Validation` field>
```

Keep the `.apm/` prefix in `log_path`. The Worker resolves it to the active APM session directory and writes its Task Log in the indicated Stage folder.

### 7.2 Batch Task Prompt Format

A batch Task Prompt sends several Tasks to one Worker in one Task Bus file. The `tasks` list marks it as a batch.

```markdown
---
session_id: <session ID>
agent: <agent-slug>
tasks:
  - stage: <N>
    task: <M>
    log_path: ".apm/memory/stage-<NN>/task-<NN>-<MM>.log.md"
  ...
---

# Task <N>.<M> - <Title>

## Objective
...

# Task <N>.<M> - <Title>
...
```

Each Task in the body has the sections of §7.1, without its own frontmatter.

### 7.3 Follow-Up Task Prompt Format

A follow-up Task Prompt has the frontmatter and sections of §7.1, with its new `log_path` per §5, and two changes:

```markdown
# APM Follow-Up Task: <Task Title>

## Follow-Up Context
<Links to the original log and previous follow-up if any; what review established, what remains and how completion will be checked>

## Objective
...
```
