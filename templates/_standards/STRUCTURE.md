# APM Structure Standards

These standards define runtime file layout, navigation and artifact contracts for template authors and maintainers. `WRITING.md` covers prose; `TERMINOLOGY.md` defines APM terms.

## 1. Organize for Use

Open each file with its purpose, intended reader and result. Distinguish role initiation from procedures used by an established agent. Keep each section on one part of the work, in the order the agent acts. State each rule once at its point of use; repeat a brief reminder only where a separate reader or decision point needs it.

| File | Content |
|---|---|
| Initiation skill | Role, place in APM, scope, required reading and responsibilities for first start, continuation, recovery, receipt and ongoing work. Frame role-specific actions as responsibilities and reference shared procedures. The Planner has no Handoff. |
| Utility or recovery skill | Purpose, applicability, arguments, procedure or route to the owning role procedure, and completion. |
| Handoff skill | Role, transfer procedure, Handoff Log and Prompt formats. |
| Guide | Procedure context, ordered steps and branches, then Formats for any file artifacts it owns. End where the next guide begins and point to it. |
| Shared skill or guide | Named readers, purpose and genuinely shared instructions. Communication and APM help serve all roles; execution and logging serve Manager and Workers. |
| Single-skill entry | Briefly explains APM so an agent can assess its suitability, then directs requested actions to the owning role or procedure. Keep workflow procedures in the shared sources. |

Keep artifact contracts in a final Formats section of their owning file, one subsection per artifact.

Give each instruction and kind of information one authoritative home. Repeat essential context only where the reader cannot access its owner. References and summaries do not create another source of requirements. Use `WORKFLOW.md` for the document admission rules and `WRITING.md` for how to express them.

Share a procedure when its actions and meaning match across roles. Use a short reading note for differences in inputs or applicability. Give each role its own instructions in its initiation file when authority, actions or sequence differ substantially. Keep the six guides mapped to their procedures.

## 2. Sources and Frontmatter

Sources live under `templates/`:

| Source | Path | Frontmatter |
|---|---|---|
| Command skill | `skills/apm-<N>-<action>/SKILL.md` | `name`, `description`, `disable-model-invocation: true` |
| Shared skill | `skills/<name>/SKILL.md` | `name`, `description` |
| Skill support file | Beside its `SKILL.md` | As required by its format |
| Guide | `guides/<name>.md` | None |
| Single-skill entry | `entrypoints/apm/SKILL.md` | `name`, `description` |
| Initial artifact | `apm/<path>.md` | As required by its schema |
| Authoring standard | `_standards/<NAME>.md` | None |

Use kebab-case names; each skill's `name` matches its directory. Descriptions identify purpose and activation. Valid YAML frontmatter starts on the first line between `---` delimiters.

Build targets select an assistant (`agents` or `claude`) and format (`multi-skill` or `single-skill`). The assistant determines assistant-specific text; configured directories determine installation paths.

- Multi-skill targets install numbered and shared skills under `skills/`, with guides under `apm-guides/`, rooted at `.claude/` or `.agents/`.
- Single-skill targets are a research preview. They install one `skills/apm/SKILL.md` entry. Initiation sources become `roles/{planner,manager,worker}.md`. The six guides and Handoff, recovery and summary instructions go under `guides/`; communication and bus support go under `communication/`. The entry routes APM questions to `help.md` at the root of the skill. Reference documents have no skill frontmatter. Check Tasks/Reports wrappers are omitted; the entry routes to the owning receipt procedure.

All targets use the same workflow sources, workspace-root `AGENTS.md` and initial APM session documents. The build maps instruction paths relative to the workspace and strips reference frontmatter without rewriting workflow prose. In runtime paths to session files, `.apm/` stands for the selected APM directory. Markdown links between documents resolve from the document containing the link.

## 3. Navigation

Title runtime files `APM {VERSION} - <Name>`. Use one H1, numbered H2 sections (`## 1. Title`) and numbered subsections (`### 1.1 Title`). Use short Title Case headings that fit any kind of work.

References use section numbers: `§4` locally, or `{GUIDE_PATH:task-logging} §5.1` across files. Update references when sections move. Use explicit paths and the placeholders below. Refer to another file only when the reading role may load it; otherwise include the needed instruction locally.

## 4. Artifact Contracts

Define each artifact's location, naming, schema, allowed values, required and conditional fields, and non-obvious field meanings. Initial artifacts match their owning formats.

- `<value>` marks a value to fill; `[optional]` marks conditional content; `...` marks continuation.
- `<N>` and `<M>` are integers; `<NN>` and `<MM>` are zero-padded path identifiers.
- Task IDs use `N.M` in prose, integers in YAML (`stage: 2`, `task: 3`) and zero padding in paths (`stage-02/task-02-03.log.md`).
- APM session document names use kebab-case; logs end in `.log.md` and summaries in `.summary.md`, including `session.summary.md`.

Root APM session document paths at `.apm/`. When a Task Prompt or Handoff Prompt names the APM directory itself, give its path relative to the workspace. Preserve field names, values, separators and identity rules used by the CLI and other roles. YAML frontmatter records `metadata.json`'s `sessionId` and `sessionName` as `session_id` and `session_name`; formats omit a missing ID or name. Distinguish literal content from fill-in values in format examples.

Optional supporting documents use the session-specific paths and structures agreed in the Spec. Plan Tasks carry their implementation instructions. Their use follows `WORKFLOW.md` §3.6.

## 5. Build Placeholders and Checks

Supported placeholders resolve through `build/processors/placeholders.js` and the output mapping in `build/processors/paths.js`:

| Placeholder | Result |
|---|---|
| `{VERSION}` | Template version |
| `{SKILL_PATH:name}` | The source skill's output file: a skill, role or procedure reference, depending on the target |
| `{SKILL_DIR:name}` | The mapped file's directory, for support files |
| `{GUIDE_PATH:name}` | `<configured guides directory>/<name>.md` |
| `{OTHER_SKILLS_DIR}` | Where to check which APM skills are installed for the other assistant |
| `{START_MANAGER}`, `{START_WORKER}`, `{CHECK_TASKS}`, `{CHECK_REPORTS}` | User messages for the installation target |
| `{CLAUDE_ONLY:text}` | Text kept only for Claude Code targets; start with a space when following a sentence |

Build all four targets after changes. Check schemas, formats, initial artifacts, references, summary links and resolved paths and placeholders. Single-skill bundles contain exactly one `SKILL.md`; existing multi-skill output must remain equivalent to its sources. Unmapped single-skill references fail the build.
