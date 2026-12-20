---
name: learn
description: >
  This skill should be used when the user says "learn", "remember this", or "update skills",
  or when the user asks to "reflect on the session" or "extract patterns from this work".
  Reflect on the current session to extract reusable patterns, pitfalls, and user corrections,
  then create or update skills and instruction files.
  Not applicable for active coding tasks or mid-session work.
---

# Session Learn

Review the current session and persist high-value lessons so future sessions avoid repeating mistakes or re-discovering
workflows.

## 1. Extract Worthwhile Learnings

Scan the conversation for:

- **User corrections:** Preferences, conventions, or domain rules the user had to clarify.
- **Friction & fixes:** Non-obvious bugs, environment quirks, or multi-step workarounds that cost significant time.
- **Repeatable workflows:** Multi-step procedures successfully executed that will be needed again.

*Skip one-off typos, transient task details, or anything already obvious from the codebase.*

## 2. Check Existing Knowledge First

Before writing anything, inspect existing instruction files (e.g., `AGENTS.md`, `CLAUDE.md`, `.cursorrules`,
`.github/instructions/`) and skill directories (e.g., `.agents/skills/`, `.claude/skills/`, `.github/skills/`) to avoid
duplicates or contradictions.

## 3. Route the Update

Choose the smallest durable home for each learning. **Decide yourself where it fits best** — if an existing skill
already covers the topic, update it rather than creating a new skill; create a new skill only for a distinct, reusable
multi-step procedure or domain guide no existing skill covers.

- **Update an existing rule/instruction** (1–4 lines): Fits naturally into an existing project rule or coding
  convention.
- **Update an existing `SKILL.md`**: Refines, fixes, or adds edge cases to a workflow skill already in the repo.
- **Create a new skill** (`<skills-dir>/<kebab-case-name>/SKILL.md`): Only if the lesson is of generic interest —
  reusable across projects and sessions, not tied to this project's specifics. The lesson must be a distinct, reusable
  multi-step procedure or domain guide. Include clear YAML frontmatter (`name`, `description` with trigger phrases) and
  concise, actionable steps.

## 4. Propose & Apply

1. Present a brief diff or bulleted summary of proposed changes (target file + exact addition/edit) and ask for
   confirmation—unless the user explicitly instructed you to apply updates directly.
2. If the target file cannot be edited directly (e.g., a read-only checkout), do not force the edit: produce a unified
   diff (`git diff` format) of the proposed change and offer it to the user to apply where the file is writable.
3. Keep entries concrete, imperative, and free of session-specific noise.
