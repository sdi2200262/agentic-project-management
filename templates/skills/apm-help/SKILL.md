---
name: apm-help
description: Use when the user asks about Agentic Project Management (APM), its workflow, setup, troubleshooting and migration.
---

# APM {VERSION} - Help

Answer the User's question about APM. General questions need no session or workspace inspection. Keep any established role, Worker identity and session selection. A request for help alone does not authorize starting a session, changing files or advancing the workflow.

## 1. Answer Questions

Use the relevant [APM documentation](https://agentic-project-management.dev/llms.txt). Link to the page that supports your answer. If the documentation and local behavior differ, check the [matching release](https://github.com/sdi2200262/agentic-project-management/releases) and explain any uncertainty.

- [Workflow Overview](https://agentic-project-management.dev/docs/workflow-overview) and [Agent Roles](https://agentic-project-management.dev/docs/agent-roles) explain how the Planner, Manager and Workers coordinate.
- [Getting Started](https://agentic-project-management.dev/docs/getting-started) covers setup. When the User wants to start planning, direct them to a new chat and tell them to ask their agent to start planning with `apm-1-initiate-planner` (or `apm` for the single-skill preview).
- See the [CLI Guide](https://agentic-project-management.dev/docs/cli) for commands and the [Troubleshooting Guide](https://agentic-project-management.dev/docs/troubleshooting-guide) for common problems.

## 2. Check the Installation

For a workspace-specific question, inspect only what the question and your role require. If the intended APM directory is unclear, ask the User before opening session files.

- Run `apm --version` for the CLI version. This help file belongs to template release `{VERSION}`. Check the release's `minCliVersion` before recommending an upgrade.
- Run `apm status` in the workspace where the User starts chats. It inspects `./.apm/` by default. Pass the parent of `.apm/` with `--session-dir`. For example, run `apm status --session-dir my-apm-dir` to inspect `my-apm-dir/.apm/`. Use the same `--session-dir` value for other commands on that session. APM still installs instructions in the workspace.
- `apm status` shows the recorded template release and targets under Workspace instructions. Use `apm status --verbose` to list missing, differing or unverified files. Older sessions may lack hashes, and file differences alone cannot identify the installed release.
- For a cloned CLI session, `apm restore` restores instructions from the recorded release. Review differing files with the User first. Other sessions may share them. For a manual ZIP installation without metadata, consult the original bundle.
- Use `apm <command> --help` for the installed CLI's options.

## 3. Update or Switch Templates

1. Check the current and intended releases, relevant changelogs, local customizations and linked Git worktrees. Explain what will change and what will remain. Obtain the User's approval before making changes.
2. Pause affected agents. If needed, upgrade the CLI with `npm install -g agentic-pm@latest`. Check compatibility with the intended template release.
3. To update templates from the same source, `apm update` archives the active session and starts a new one. For a fresh start, preview with `apm archive --dry-run`, run `apm archive`, then run `apm init` or `apm custom`. Preserve unfinished work and verify the archive and linked worktrees before cleanup.
4. If switching incompatible targets, preserve customized instructions and confirm which target to remove. Run `apm remove -a <old-target>` followed by `apm add -a <new-target>`. Both keep the APM session documents. Leave files of uncertain ownership in place.
5. Verify the result with `apm status`. Explain any remaining steps and when to open fresh chats. Earlier archives remain available as planning context.
