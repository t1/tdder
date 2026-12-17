---
name: skill-craft
description: >
  This skill should be used when the user asks to "create a new skill", "write a skill definition", "improve a skill definition",
  "write a subagent prompt", "write an agent prompt", "add an eval for a skill", "test whether a skill triggers",
  "check if a skill adds value", "check if a skill is just fluff", "prompt engineering for agent skills and subagents",
  or "reduce context bloat from skills and agents".
  Not applicable for using an existing skill or for ordinary coding tasks.
---

# Skill Craft

How to design, write, and evaluate skills and subagent prompts — in this repo and in any other project.

## 1. Anatomy of a Skill

- **Location/format per platform:** pi and Claude Code use `skills/<name>/SKILL.md`;
  subagents use `agents/<name>.md` (Claude Code) or `.opencode/agents/<name>.md` (OpenCode).
- **Frontmatter is the contract:** `name` (kebab-case, matches the directory) and `description`.
- **Body:** short, imperative instructions. Move detail into reference files next to `SKILL.md`
  and link them — SKILL.md is loaded into context, every extra line costs tokens on every use.

## 2. The Description Is the Trigger

The `description` decides when the skill loads. Treat it as the trigger contract:

- Write trigger phrases as **quoted user utterances** ("add a feature using TDD", "review this code"),
  not as topic nouns. Selection matches what users actually say.
- Add a **negative scope** clause: "Not applicable for …". This is what keeps the skill from
  firing on near-misses.
- For subagents, put realistic `<example>` blocks (context / user / assistant) in the frontmatter.

## 3. Evals — Required Before a Skill Is "Done"

Every skill/subagent gets cheap structural tests plus two kinds of LLM-backed evals.
Run the **structural tests first** — they are deterministic, free, and CI-friendly, and they catch
most breakage without an API call.

### 3a. Structural tests (deterministic, cheap, CI-friendly — run these first)

- Frontmatter parses; `name` matches the directory; `description` is non-empty and contains
  quoted trigger phrases.
- Every skill is a directory containing `SKILL.md` (the portable Agent Skills form — a standalone
  `.md` file is only discovered by pi).
- Internal markdown links resolve; references to other skills/agents point at existing files.
- Dual-format copies (e.g. `agents/x.md` vs `.opencode/agents/x.md`) both exist and their section
  headings match.

### 3b. Trigger evals: fires when wanted, silent when unwanted

1. Build an eval set: 5–10 utterances that **should** trigger the skill, and 5–10 **near-misses**
   that should **not** (similar wording, different intent — e.g. for a TDD skill, "explain what TDD is").
2. Run each utterance through skill selection in a fresh session with the candidate skill loaded;
   record which skills were chosen.
3. Assert: **100% recall on the positive set** (justify any miss explicitly) and **zero false
   positives** on the negative set.
4. Iterate on the description wording until both hold. Typical fixes: quote more exact phrases,
   add the negative clause, remove over-broad verbs.

### 3c. Value evals: does it help, or just fill context?

1. **Fluff test (A/B):** run a representative task twice in fresh sessions — once with the skill
   loaded, once without — and score both against a rubric.
2. If the outcomes are indistinguishable, the skill is **fluff**: cut it, or sharpen it until the
   with-skill run measurably wins.
3. **Compliance checklist:** extract every rule in the skill into a checkable item
   ("did the agent do X?"). A skill whose rules can't be checked is unverifiable — likely fluff.
4. **Cost check:** measure the skill's token length. Long skills must justify themselves with
   measurably better rubric scores in the A/B test; otherwise move content to reference files.

## 4. Iteration Loop

Draft → structural tests → trigger evals → value evals → refine.
Never consider a skill finished while it fails its own trigger evals or shows no value in the A/B test.

## 5. Platform Notes

- **pi:** skills are registered via the package's `pi.skills` array and auto-loaded; the
  `description` drives selection.
- **Claude Code:** same `SKILL.md` format; agents support `tools`, `model`, and `<example>`
  frontmatter.
- **OpenCode:** agents live under `.opencode/agents/`, registered via the `plugin` array.
- When a prompt exists in two platform formats, keep one canonical copy per format and let a
  structural test catch drift (see 3a).

## 6. Test Infrastructure (tdder-specific)

The tdder repo includes automated eval infrastructure under `tests/skills/`:

- `shared.mjs` — reusable utilities for structural checks (frontmatter, links, dual formats)
- `run.mjs` — discovers and runs per-skill test suites
- Each skill with evals has its own `tests/skills/<name>/test.mjs`

Trigger tests use a separate pi process to query which skills would load for a given prompt,
providing automated recall/false-positive validation. Value tests remain manual (A/B with rubric).
