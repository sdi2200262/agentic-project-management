# Changelog

APM versions its CLI (npm) and templates (GitHub Releases) separately using [Semantic Versioning](https://semver.org/). Entries follow [Keep a Changelog](https://keepachangelog.com/en/1.0.0/). See [CONTRIBUTING.md](CONTRIBUTING.md#releases) for release rules.

## CLI v1.1.1 - 2026-12-14

### Changed

* `apm status` warns when the selected `.apm/` directory does not exist, and marks missing metadata and differing or missing instructions with `Warning.`.
* Show the template source (`Official templates` or the custom repository) alongside the release version in `archive --list`, `update`, `init`, `custom`, `add`, and `remove`.

## CLI v1.1.0 + Templates v1.4.0 - 2026-12-13

### Breaking Changes

* **CLI v1.1.0 required.** Run `npm install -g agentic-pm@latest`, then `apm update`. Older CLIs cannot install Templates v1.4.0.

### Added

* **Built-in help.** Every target includes help (`apm-help`, or `apm` in single-skill targets) so you can ask your agent about APM, setup, troubleshooting or migration before or during a session. Replaces the standalone `apm-assist` skill.
* **Instruction verification.** Session metadata records SHA-256 hashes of expected instruction files. `apm status` checks workspace instructions offline against those hashes, and `apm restore` verifies downloaded release files against recorded hashes before writing when hashes are present.
* `apm status --verbose` lists missing, differing and unverified instruction paths alongside session metadata, and `apm status --json` outputs structured status.
* `apm archive --dry-run` previews the archive destination, session files and linked worktree moves without changing files. The Session Summary workflow previews archival before moving session files.

### Changed

* Redesigned CLI terminal layout with quieter colours, reversible prompts, command-specific help screens and clearer error messages.
* `apm status` inspects the selected APM directory, showing the workspace, archive count and immediate contents even without an active session.
* `--dir` aliases `--session-dir` to pass the parent of `.apm/`. Templates and CLI output call `.apm/` the **APM directory**.
* Maintainer customisation guidance moves from the standalone `apm-customization` skill to `CUSTOMISATION.md`. If you installed the retired standalone skills manually, you can remove their copies from your assistant's skills directory.

### Fixed

* The CLI rejects workspaces inside `.apm/` or `~/.apm/` (including through symlinks), rejects conflicting file contents across targets at the same path before writing, and lists archive folders whose metadata is missing or unreadable.

## Templates v1.3.1 - 2026-12-07

Requires CLI v1.0.5 or later.

### Fixed

* Agents explain work-specific terms the first time they use them. They explain APM terms only to you, not to other agents.
* Planning explains when subagents or Workers fit, that options can be mixed, and that you can take on any part of the work.
* When session documents are version controlled, the Planner agrees their commit timing with you. It recommends one commit per complete change, not one per interim update.
* Clearer wording on Task Prompts, validation and requests for your actions.

## CLI v1.0.5 + Templates v1.3.0 - 2026-11-30

### Breaking Changes

* **CLI v1.0.5 required.** Run `npm install -g agentic-pm@latest`, then `apm update`. Older CLIs cannot install Templates v1.3.0.

### Added

* **Separate sessions from workspace instructions.** Installed skills and guides stay in the current workspace while `--session-dir <dir>` places session files in `<dir>/.apm/`. This lets you keep `.apm/` in its own repository checkout or run more than one active APM session from the same workspace. Every role carries a non-default session directory through startup, Tasks, Handoffs and recovery.
* `apm restore` recreates or repairs installed skills and guides from `.apm/metadata.json`, such as after cloning a repository that tracks `.apm/`. Matching files stay untouched; differing files prompt before replacement.
* **Session identity.** Each new session gets a generated ID (`YYYY-MM-DD-<6-hex>`) and an optional `--name` on `init` and `custom`, so you and your agents can distinguish active and archived sessions. Both appear in metadata, APM documents, `apm status`, archive listings and confirmations, and set the default archive folder name. Agents also check the session ID on Message Bus and Handoff files.
* Templates include `.apm/.gitignore` to exclude active and archived linked Git worktrees.

### Changed

* `apm archive` clears only the selected session's active files and metadata, leaving installed skills and guides in place.
* `init`, `custom`, `add` and `restore` skip unchanged skills and guides and confirm before overwriting differing ones. `--force` skips prompts.
* `apm update` validates and downloads the new release first, removes only obsolete installed skills and guides, and rechecks approvals before changing files.
* `apm status` separates session metadata from installed skills and guides, notes that file contents are not verified, and suggests `apm restore` for missing paths.
* Version control is agreed separately for your project and for `.apm/`. Templates also support projects without version control, and integration includes pushing or publishing when agreed.
* Agents report a release mismatch between installed skills and guides and session metadata before writing.
* Tightened planning reviews, shortened agent replies, aligned APM terms and document formats, and updated the Archive Index rule to preserve older table formats.

### Fixed

* CLI commands reject stray arguments, refuse symlinked metadata, skip malformed archive metadata, resolve overlapping bundle paths cleanly, and abort `update` or `archive` if metadata changes during confirmation.
* Scoped Task dependencies to each role, improved recovery of missing dispatch or conversation details, and made file references in saved records easier to locate after a move or on another machine.
* Build placeholders render per-target startup and check messages (`{START_WORKER}`, `{CHECK_TASKS}`, `{CHECK_REPORTS}`).

## CLI v1.0.4 + Templates v1.2.0 - 2026-11-24

### Breaking Changes

* **CLI v1.0.4 required.** Run `npm install -g agentic-pm@latest`, then `apm update`. Older CLIs may show a manifest error for this release.
* **Rules removed.** The Planner no longer writes Rules in an `APM_RULES` block. `AGENTS.md` holds ordinary workspace instructions that the Manager and Workers maintain across sessions. If the file is missing, the Planner proposes its contents and asks whether to create it. When updating, keep useful rules as ordinary instructions and delete the `APM_RULES` markers; the CLI does not change `AGENTS.md`.

### Added

* **Manager execution and User-led work.** The Manager can carry out Tasks through subagents, alongside separate Worker conversations. You can also do any Task, or part of one, yourself with agent assistance, within APM’s workflow. These changes bring the benefits of APM Auto and APM Semi into APM's core.
* Independent review is the default for substantial implementation or consequential uncertainty. Related results can share a review, and useful reviewer context can be reused.
* `agents-single-skill` and `claude-single-skill` targets (research preview) provide the same workflow through one `apm` skill. Choose one format for `agents` and one for `claude`; the two can differ.
* Optional documents can be added for use within an APM session, such as research under `.apm/research/`. The Planner or Manager agrees their purpose, location, structure and ownership with you. The Spec describes them in a Supporting Documents section, and the Plan assigns any work needed to create them.

### Changed

* CLI package metadata now matches the Node.js range declared by its existing dependencies. The range is Node.js 18.17 or newer in the 18.x series, or Node.js 20.5 or later.
* The Planner and Manager suggest how you stay involved, instead of involvement being hardwired through user-mediated coordination. You choose the arrangement of how work gets reviewed and can change it later.
* You and the Planner agree how to use version control. The Manager explains its setup before starting and makes earlier Task outputs available, including uncommitted work. Parallel work can use separate working copies such as Git worktrees.
* Worker batches now stop at partly done Tasks. Agreed User reviews happen before the Worker reports.
* Handoffs, recovery, and early closure account for work you do yourself and any running subagents. Current files and version control state take precedence over older records. At session close, the Manager explains the options to save a summary, archive the session, or do both.
* CLI v1.0.4 shows each release's startup steps and rejects incompatible targets, such as both formats for `claude`, before changing files.

### Fixed

* Stronger planning and review safeguards reinforce work definition during planning, evidence-based acceptance and continued progress on unaffected work while checks or decisions are pending.
* The CLI downloads all selected bundles before changing project files during installation, target addition or update. Bundle extraction refuses to write through existing symbolic links inside the project.
* The CLI reports unreadable installation metadata and stops before cleanup if a recorded file path is unsafe to remove.
* The template release workflow builds the selected commit and stops if the requested tag already points elsewhere.

## CLI v1.0.3 + Templates v1.1.0 - 2026-10-29

### Breaking Changes

* **CLI v1.0.3 required.** Run `npm update -g agentic-pm`, then `apm update`.
* **Two installation targets.** `agents` supports assistants using `AGENTS.md` and `.agents/skills/`; `claude` supports Claude Code. Updates consolidate previous non-Claude targets into `agents`. Skills and guides install under `.agents/` or `.claude/`; Claude Code commands move to `.claude/skills/`.
* **Shared Rules.** All targets use workspace-root `AGENTS.md`. For Claude Code, the Planner adds an import to an existing `CLAUDE.md`.

### Changed

* Runtime template files are about 42% shorter, with simpler instructions and replies. Native subagents are optional.
* Planning adapts the work breakdown to the project, agrees Git conventions and can scope larger goals across sessions.
* Clearer responsibilities and simpler formats for the Spec, Plan, Rules, Tracker and Memory. Removed the Plan's dependency graph; Stage summaries and follow-up attempts have separate linked records, and Task/Handoff records identify numbered conversations.
* The Manager can complete small amounts of remaining work and run final validation during review, and summarize completed or stopped sessions with unfinished work and validation limits.
* `apm status` lists missing files. CLI messages give clearer next steps and GitHub rate-limit guidance.
* Builds require an explicit template `VERSION` and validate release manifests.

### Fixed

* Conflicting assistant instructions in shared skills.
* Archival breaking worktree Git connections; archives now preserve worktrees and uncommitted files. Deletion confirmations identify worktrees and unfinished changes.
* `apm init`, `apm custom` and `apm update` detect missing bundle assets before installation files change.
* Archive names could overwrite existing sessions.
* npm packages could include local assistant settings and development files.
* Commands silently failing without a terminal or returning a successful exit status after errors.

## CLI v1.0.2 + Templates v1.0.3 - 2026-10-15

### Added

* Minimum CLI version requirements in template releases, checked before installation.

### Changed

* Antigravity commands move from `.agents/workflows/` to `.agents/skills/`; Copilot commands move from `.github/prompts/` to `.github/skills/`. Both remain user-invoked.
* Updated assistant-specific subagent and new-chat instructions, archive-explorer definitions and Codex command invocations.
* Clearer archive/update confirmations, version errors and CLI help.

### Fixed

* Removing an assistant retains shared files needed by remaining assistants and removes empty assistant directories. Warns when retained files contain the removed assistant's instructions.
* `apm status` detects missing installed files and gives repair instructions.
* Explicit release tags are looked up directly, including releases outside the latest listing. Release listings include up to 100 entries.

### Security

* Updated `axios` to 1.20.0 and `adm-zip` to 0.6.1 for security fixes.

### Known Issues

* Codex and Antigravity overwrite each other's instructions in shared skill files when installed together; the last installation wins.

## Templates v1.0.2 - 2026-06-08

### Breaking Changes

* Replaced Gemini CLI with Antigravity CLI and IDE support. Configuration moves from `.gemini/` to `.agents/`, Rules from `GEMINI.md` to `AGENTS.md`, and TOML commands to Markdown workflows in `.agents/workflows/`.

## Templates v1.0.1 - 2026-04-23

### Fixed

* Codex commands and skills now install under `.agents/skills/` instead of `.codex/skills/`.

## CLI v1.0.0 + Templates v1.0.0 - 2026-04-09

Complete redesign of the APM workflow, agent roles and session files.

### Breaking Changes

* **Planning and implementation.** The Planner replaces the Setup Agent, gathering context and producing a Spec, Plan and Rules before implementation. Workers replace Implementation Agents; the Manager coordinates their work. Native subagents replace Ad-Hoc Agents and Delegate commands.
* **Session files.** Spec, Plan, Rules, Tracker and indexed Task/Handoff Logs replace the Implementation Plan and Memory Root. The Plan organises Stages, Tasks, dependencies and validation criteria; the Tracker records live progress.
* **Installation and updates.** `apm init` is for fresh installations. `apm update` archives the active session and installs fresh templates. Metadata tracks individual installed files.
* **Assistant support.** Six targets: Claude Code, Codex, Cursor, GitHub Copilot, Gemini CLI and OpenCode. Removed Windsurf, Kilo Code, Roo Code, Auggie CLI, Google Antigravity and Qwen Code.
* **Versioning.** CLI and templates version independently with a shared major version.

### Added

* **Message Bus** in `.apm/bus/` for Task Prompts, Task Reports and Handoff Prompts. The User delivers messages between agent chats.
* **Dispatch choices.** Single Tasks, batches and parallel Workers, with feature branches and isolated worktrees for parallel execution. Workers receive self-contained Task Prompts; the Manager retains planning and coordination context.
* **Continuity.** Persistent Handoff Logs and temporary Handoff Prompts transfer context to successor agents. A recovery command rebuilds context after compaction. Session summaries and archives carry completed work into later planning.
* Five CLI commands: `archive` for session archives, `add` and `remove` for assistants, `status` for installation checks, and `custom` for third-party template repositories.
* Codex support, nine assistant commands, and standalone skills for APM help, migration and customisation.

### Changed

* Template sources separate commands, guides, skills and agent definitions under shared authoring standards. Guides install in assistant directories.
* Replaced the build script with a modular pipeline producing assistant bundles and an `apm-release.json` manifest.

## CLI v0.5.4 + Templates v0.5.4 - 2026-01-24

### Added

* Google Antigravity as the eleventh assistant, with commands in `.agent/workflows/`.

### Changed

* Setup ends after plan approval or optional review. The Manager reads `Memory_Root.md` to distinguish first initialization from a handover, then loads the plan and guides.
* Manager Handoffs include explicit instructions for reading prior Memory Logs.

### Removed

* The copy-paste Bootstrap Prompt between Setup and Manager. Users can start the Manager directly after Setup.

## CLI v0.5.3 - 2025-12-05

### Fixed

* Excluded generated `dist/` bundles from the npm package.

## CLI v0.5.2 + Templates v0.5.2 - 2025-12-04

### Added

* Initial `Implementation_Plan.md` and `Memory_Root.md` headers, populated by the Setup and Manager Agents.
* Documentation website with search and setup videos.

### Changed

* Setup uses four steps: Context Synthesis, Project Breakdown, optional Plan Review and Bootstrap Prompt creation. All four question rounds must finish before Project Breakdown.
* Project Breakdown alternates phase analysis with writing that phase to the plan. Managers validate task fields and dependencies, maintain plan structure and update references when tasks change.
* Implementation Agents register an identity, reject assignments for another agent and provide a copyable Task Report for the User to return to the Manager.
* Managers inspect deliverables when logs flag important findings or compatibility issues. Debugging must delegate after three failed attempts.

### Removed

* The separate Enhancement step and Implementation Plan guide.

## CLI v0.5.1 + Templates v0.5.1 - 2025-11-03

First stable CLI release, following the v0.5.0 pre-releases.

### Added

* **npm CLI.** `agentic-pm` provides `apm init` and `apm update`. Installation selects assistants, downloads a compatible template release and creates session files. `--tag` selects a specific release.
* **Template updates.** Compatibility checks select newer template builds, warn when a CLI update is needed, and back up installations with restoration on failure.
* **Assistant bundles.** Ten targets: Cursor, GitHub Copilot, Claude Code, Gemini CLI, Qwen Code, OpenCode, Windsurf, Kilo Code, Auggie CLI and Roo Code.
* **Build system.** `scripts/build.js` generates assistant-specific Markdown/TOML bundles from shared `templates/` sources, resolving paths and placeholders.
* Installation metadata in `.apm/metadata.json` and a Troubleshooting Guide.

### Changed

* CLI installation replaces cloning or using the repository as a template. Guides install into `.apm/guides/`, with commands in assistant directories; users customise those installed files.
* Prompts and guides use Dynamic-MD memory and leave installation checks to the CLI. Handover guides become command prompts.

### Removed

* JSON planning/log formats and the single-file Simple Memory Bank.
* The user-facing `/prompts/` layout and PDF guides.

## Templates v0.4.0 - 2025-08-19

### Breaking Changes

* Rebuilt the workflow around Setup and Task Loop phases. A new Setup Agent gathers requirements and writes the plan; the Manager coordinates implementation. Existing v0.3 projects require reinitialisation with the new assets.
* Changed the license from MIT to MPL-2.0.

### Added

* **Four agent roles.** Setup, Manager and Implementation Agents, plus Ad-Hoc Agents for debugging and research delegation.
* **Project discovery and planning.** Four-round Context Synthesis, phase-by-phase task breakdown, agent assignments and dependency analysis, with optional systematic plan review.
* **Memory variants.** Simple, Dynamic-MD and experimental Dynamic-JSON storage. Dynamic variants use a Memory Root, phase directories, per-task logs and phase summaries created as work progresses.
* **Task execution.** Single-step and multi-step patterns, cross-agent dependency context and debugging delegation.
* **Handovers.** Separate Manager and Implementation handover procedures with context validation and repair.
* Rewritten documentation for workflow, customisation, context management and token costs, plus PDF user guides and experimental JSON schemas.

### Changed

* Reorganised prompts into role-specific directories and shared guides under `prompts/`.

## Templates v0.3.0 - 2025-05-21

### Added

* Recent conversation context and unlogged User directives in Handover artifacts.

### Changed

* Memory Bank paths must match the current Implementation Plan and be checked before creation.
* Plans assign agents explicitly and include task-specific guidance; assignment prompts carry that guidance to Implementation Agents.
* Logs use concise summaries and artifact references. Managers include logging requirements in assignments.
* Reorganised the Handover artifact format.

## Templates v0.2.0 - 2025-05-14

### Added

* Manager initiation and codebase guidance, with guides for planning, Memory Bank setup, task assignment, review and Handover.
* Standard formats for Memory Bank logs and Handover artifacts, plus Implementation Agent onboarding.
* Three Cursor rules for discovery, Memory Bank structure and plan formats.
* Workflow, Getting Started, core concepts, Cursor integration and troubleshooting documentation.
* Code of Conduct and a bug-report issue template.

### Changed

* Manager initiation includes asset checks and Memory Bank setup.

## Templates v0.1.0 - 2025-05-12

### Added

* Initial framework overview: Managers plan and assign work, Implementation Agents execute and log it, and specialist agents support delegated tasks. Memory Banks and Handovers preserve project context.
* README, MIT license, contributing guide and changelog.
