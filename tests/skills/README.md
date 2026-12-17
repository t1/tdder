# Skill Evals

Per-skill evals that implement the checks described in `skills/skill-craft/SKILL.md` §3.

## Structure

Each skill that has evals gets its own directory under `tests/skills/<name>/` containing:

- `test.mjs` — executable eval suite for that skill (structural + trigger + value checks)
- Any other fixtures the evals need

## Running

- **All skill evals:** `node tests/skills/run.mjs`
- **One skill:** `node tests/skills/<name>/test.mjs`
- **Full test suite:** `npm test` (runs structural checks + skill evals + maven tests)

## Adding Evals for a New Skill

1. Create `tests/skills/<name>/test.mjs`
2. Import utilities from `./../shared.mjs` for structural checks and trigger testing
3. Define trigger eval sets (positive/negative utterances) and value eval checks
4. The runner will pick it up automatically

## Shared Utilities

`shared.mjs` provides reusable functions for the evals described in
`skills/skill-craft/SKILL.md`:

- **Structural checks ( §3a):**
  - `frontmatter(file)` — parse YAML frontmatter
  - `assertFrontmatter(file, expectedName)` — assert name, description, quoted phrases, negative scope
  - `assertLink(file, text)` — assert all internal markdown links resolve
  - `assertStructuralSkill(skillDir)` — full structural check for a skill
  - `assertStructuralAgent(agentFile)` — structural check for an agent
  - `assertDualFormats(baseName)` — assert agents/ and .opencode/agents/ copies match

- **Trigger testing ( §3b):**
  - `runTriggerTest(utterance, skillPath)` — starts a pi process and asks which skills would load
    for the given utterance. Returns array of skill names or null if pi is unavailable.

## Current Status

- **Structural tests** (`scripts/check-skills.mjs`): intentionally RED — existing skills need to be
  brought up to the §3a bar (quoted trigger phrases + negative scope in descriptions, dual-format
  copies for agents).
- **Per-skill evals** (`tests/skills/`): GREEN for skills that have them (currently skill-craft).
- **Trigger tests**: Automated via pi subprocess — skill-craft achieves 100% recall and 0 false positives.

This is intentional — the bar in `skill-craft` is the target, not the current state.
