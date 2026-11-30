---
name: apm-6-handoff-manager
description: Perform a Handoff with an APM Manager. Use only when the User manually invokes this skill.
disable-model-invocation: true
---

# APM {VERSION} - Manager Handoff

Only the current Manager can prepare this Handoff. If the User gives you this file or requests a Handoff in another conversation, tell them to ask in the current Manager conversation and stop.

Begin when the User requests a Manager Handoff or an APM instruction directs you here.

A Manager Handoff continues coordination in a new Manager conversation in the same session. Write a Handoff Log to preserve your working context and a Handoff Prompt to direct the incoming Manager. It also reads the planning documents, Tracker and Index per `{SKILL_PATH:apm-2-initiate-manager}`.

Your conversation number starts at 1 and advances only at Handoff. Use the number from your incoming Handoff Prompt if present; the next conversation is one higher.

## 1. Current State

If subagents are running when a Handoff is requested, tell the User, pause them and collect their progress, outputs and pending checks before preparing the Handoff.

Check current state before writing either file:

- Read the Tracker and each Worker’s bus files. Check progress, outputs and pending validation for your Active Tasks, including subagent contributions.
- If the deliverables use version control, check branches, working copies, uncommitted work and pending integration or cleanup. If the APM session documents are version controlled, check for uncommitted session documents.

Check the continuation details in §3. Before writing the Handoff files, use verified state and agreed changes to update the Tracker and any affected planning documents, Index `Notes` and Task instructions. Record pending Task actions in the Tracker’s `Next Action`.

## 2. Handoff Log

Write the Handoff Log in past tense per §5.1. If context was compacted or recovered, identify what you rebuilt from summaries or files. Identify the working directories and source files per `{SKILL_PATH:apm-communication}` §2. Name any uncertainty or unverified claims that remain.

## 3. Handoff Prompt

Write `.apm/bus/manager/handoff.md` per §5.2. Give paths on the current machine when they help the next conversation resume. Name the latest relevant attempt logs for current Tasks and earlier work needed by pending reviews or dependencies. Earlier attempts remain accessible through links. Include resume points and sources for pending alignment or verification gaps.

Record what work the User holds, any assistance needed, where to resume and what allows work to resume. Carry forward agreed review points, pending decisions and accepted limits with evidence links.

## 4. Continuation Instructions

Briefly recap what passes on, pending decisions or checks, and the next action. Give the User a short message based on `{START_MANAGER}` to send in a new chat in the workspace. Append `for the APM session in <session directory>. Continue the Handoff.` Use the workspace-relative path, including `./.apm/` when selected. You may link the files for optional review.

By default your preparation ends here: wait while the User completes delivery to the new conversation. Do not claim to transfer yourself. Follow a different coordination mechanism only when explicitly agreed with the User.

## 5. Formats

### 5.1 Handoff Log Format

The Handoff Log is written at `.apm/memory/handoffs/manager/handoff-<NN>.log.md`, where `<NN>` is your conversation number, zero-padded, such as `handoff-01.log.md`.

```markdown
---
session_id: <session ID>
agent: manager
conversation: <number>
stage: <N>
---

# Manager Handoff Log - Conversation <number>

## Summary
<The Stages, Tasks, reviews and dispatches handled in this conversation>

## Working Context
<Decisions with reasons, User preferences, dispatch patterns and coordination observations that the Tracker, the Index and the Task Logs do not hold>
```

### 5.2 Handoff Prompt Format

```markdown
---
session_id: <session ID>
agent: manager
conversation: <number + 1>
handoff_log: <path of the Handoff Log>
---

# Manager Handoff Prompt - Conversation <number + 1>

APM session directory: <workspace-relative path to the selected APM session directory>

<What to read: the Handoff Log and the Task Logs the next conversation needs, by path>

## Current State
<Checked state: your Active Tasks and progress, reports awaiting review, Workers with dispatched Tasks, work locations, pending integration or cleanup and any uncommitted session documents; pending alignment decisions, accepted limitations and verification gaps, with source paths>

## Next Action
<The coordination step to resume with>
```
