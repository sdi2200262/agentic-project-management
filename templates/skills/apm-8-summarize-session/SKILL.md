---
name: apm-8-summarize-session
description: Summarize and optionally archive an APM session. Use only when the User manually invokes this skill.
disable-model-invocation: true
---

# APM {VERSION} - Session Summary

Follow these instructions only when the User requests a Session Summary or an APM instruction directs you here. Otherwise, stop.

When requested, write a short, dated account of the whole session and link the files a future Planner may need when consulting the archive. Follow the User’s archive choice.

Use these instructions in a new chat without adopting an APM role, or as the Manager at completion or early stopping. If you are the Planner or a Worker, tell the User and stop.

Apply the session selection and metadata checks in `{SKILL_PATH:apm-communication}` before reading session documents.

## 1. Summary and Archive

1. Read `.apm/spec.md`, `.apm/plan.md`, `.apm/tracker.md` and `.apm/memory/index.md`.
2. Check the recorded state of Active Tasks, including subagent and User-performed work. Use the Manager’s or User’s confirmation that active work has stopped when it is still current. Otherwise ask the User to pause affected work and collect its current state before continuing.
3. Check the planning documents, Tracker and Stage Summaries against the latest relevant Task Logs, Handoff Logs, deliverables and any version control state. Include unfinished worktrees where present. Follow earlier-attempt links as needed. Record material differences, validation gaps and any uncertainty from reconstructed context, with sources.
4. Write `.apm/session.summary.md` per §2.1. Count unique Task IDs from the session records and ignore copies in worktrees. Summarize conclusions where they belong and link the evidence. Say which work you remember and which you reconstructed from files or a compaction summary. In a new chat, all of it comes from the files.
5. Link the saved summary, briefly state its conclusions and invite corrections. Apply any corrections the User gives.
6. If the User chose a summary only, stop after reporting it. If `.apm/metadata.json` is missing, tell the User that CLI archival requires it and stop.

   Run `apm archive --dry-run` from the workspace for the selected APM directory. Add `--name <name>` if the User chose an archive name. Use the name shown in the archive path for the final command.

   Check the archive path, contents and worktree moves. Unless the User already approved these effects, explain them and ask whether to proceed.

   - The CLI copies active session records from `.apm/` to the same relative paths under `.apm/archives/<name>/`.
   - Any linked Git worktrees under `.apm/worktrees/` move to the archive’s `worktrees/` directory at the same relative paths. They keep their uncommitted changes and links to their source repositories.
   - The CLI verifies the moves before clearing the active session material. Installed workspace instructions remain available.
   - Other working copies outside `.apm/` and ordinary project-directory changes stay in place. Task and branch states remain unchanged.

7. With the User's approval, run `apm archive --force --name <name>` using the previewed folder name and APM directory. If either command reports that the name is taken, ask for another name and repeat the preview. For any other failure, stop, report the obstacle and current paths, and follow the CLI's recovery guidance. Continue only after the CLI confirms success.
8. Read `.apm/archives/index.md` and add the new archive at the top of the table that matches §2.2. If the index is missing, create it. If it exists without a matching table, leave its contents intact and append a table in the current format.
9. If the APM session documents are version controlled, commit the archive records and the removal of the active files per the Spec's arrangement for the APM session documents. Keep linked worktrees out of that repository’s index. Tell the User the archive's path and any relocated worktrees the CLI reported. To start a new session, the User runs `apm init` (or `apm custom`) and opens a new Planner conversation. Reuse the same `--session-dir` if continuing in that location.

### 1.1 Subagents

You may delegate useful source review or independent checks of deliverables and workspace state. Read only `{GUIDE_PATH:task-assignment}` §1.1 for shared native assignment guidance. Stay within the permitted summary sources, verify findings and write the final account yourself.

## 2. Formats

### 2.1 Session Summary Format

```markdown
---
session_id: <session ID>
session_name: <session name>
date: <YYYY-MM-DDTHH:MM:SSZ>
stages_completed: <N>
tasks_completed: <N Done>
total_tasks: <N planned>
outcome: <complete | partial | incomplete>
---

# APM Session Summary — <session name>

## Scope
<The session’s intended outcomes and scope, why the work was needed, what it achieved, and any work left for later sessions>

## Stages and Outcomes
<Per Stage: objective, accepted results, key validation counts and scope, accepted Partial outcomes and material limits, with links to Stage Summaries>

## Key Deliverables
<Main outputs with paths>

## Codebase State
<Which planned deliverables exist, which are partial or missing, where the deliverables differ from the Spec and Plan, and any unfinished outputs, branches, worktrees and uncommitted changes>

## Notable Findings
<Consequential findings and decisions, their implications and reasons, with sources; record remaining problems in Known Issues>

## Known Issues
<Unresolved problems, accepted limitations and required checks not run, with source links; None only when supported by the sources>

## Sources
<Name the author and say which parts come from the author's memory and which files support the rest. Identify the files per {SKILL_PATH:apm-communication} §2.>

This summary reflects the session as of <date>. The deliverables may have changed since.
```

`outcome` is `complete` when the Tracker marks every Stage in the Plan `Complete`, `partial` when at least one Stage is complete, and `incomplete` when none is. These values describe workflow progress; the body preserves accepted Partial outcomes and validation limits.

### 2.2 Archive Index Format

```markdown
# APM Archive Index

| Archive | Session ID | Date | Scope | Stages | Tasks |
|---------|------------|------|-------|--------|-------|
| [<archive name>](<relative link path>) | <session ID> | <YYYY-MM-DD> | <What the session addressed, in brief> | <Stages completed> | <Total Tasks> |
```

List newest archives first in the current table. Link each archive name to its Session Summary (`<archive>/session.summary.md`), or to its folder (`<archive>/`) if no summary exists. URL-encode the archive folder name in the link path when needed. Use `—` for a missing session ID.
