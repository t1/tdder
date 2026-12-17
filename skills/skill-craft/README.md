# Skill-Craft: Design, Write, and Evaluate Skills

This skill helps developers design, write, and evaluate skills and subagent prompts. It includes automated testing infrastructure for verifying skill effectiveness.

## Quick Start

### For Skill Developers

When working on a new skill:

1. **Create the skill structure:**
   ```bash
   mkdir -p skills/my-skill
   touch skills/my-skill/SKILL.md
   ```

2. **Add frontmatter with trigger phrases:**
   ```markdown
   ---
   name: my-skill
   description: >
     This skill should be used when the user asks to "do X", "perform Y",
     or "handle Z".
     Not applicable for unrelated tasks.
   ---
   ```

3. **Test your skill:**
   ```bash
   # Run structural tests (deterministic)
   node skills/skill-craft/run.mjs
   
   # Or run a specific skill's tests
   node skills/my-skill/test.mjs
   ```

## Test Infrastructure

This skill includes three types of automated evals:

### 1. Structural Tests (Deterministic, CI-friendly)

Located in `shared.mjs`, these validate:
- ✅ Frontmatter exists with `name` and `description`
- ✅ Description has quoted trigger phrases
- ✅ Description has negative scope ("Not applicable for...")
- ✅ Internal links use relative paths
- ✅ Dual-format agents have matching copies (agents/ → .opencode/agents/)

Run all structural tests:
```bash
node scripts/check-skills.mjs
```

### 2. Trigger Tests (Live pi calls)

Located in `test.mjs`, these verify:
- ✅ Skill triggers on representative positive phrases
- ✅ Skill does NOT trigger on negative phrases

Run trigger tests:
```bash
node skills/skill-craft/test.mjs
```

**Note:** Trigger tests use pi subprocess calls which may have flakiness due to pi's internal caching. For most reliable results:
- Run tests manually with `pi --no-skills --skill <path>`
- Increase delay between automated test calls
- Use a fresh pi session for each test

### 3. Value Tests (A/B comparison with rubric scoring)

Located in `value-test.mjs`, these verify the skill actually improves outcomes:
1. Run a task WITH the skill loaded
2. Run the same task WITHOUT the skill loaded
3. Score both outputs against a rubric
4. Assert that with-skill output scores higher

Run value tests:
```bash
node skills/skill-craft/value-test.mjs
```

**Note:** Value tests cost 2 LLM calls per test and may be slow. They are recommended for widely-used meta-skills like skill-craft itself.

## File Structure

```
skills/skill-craft/
├── SKILL.md              # The skill definition
├── README.md             # This file
├── run.mjs               # Test runner (discovers and runs all skill tests)
├── shared.mjs            # Shared utilities for structural tests
├── test.mjs              # skill-craft specific tests (trigger evals)
└── value-test.mjs        # Value evals with rubric scoring
```

## Creating Tests for Your Skill

1. Create a `test.mjs` file in your skill directory
2. Import utilities from `../skill-craft/shared.mjs`
3. Define your trigger test sets
4. Run with `node skills/your-skill/test.mjs`

Example:
```javascript
import { assertStructuralSkill, runTriggerTest } from "../skill-craft/shared.mjs";

// Structural tests
assertStructuralSkill("my-skill");

// Trigger tests
const shouldTrigger = ["do X", "perform Y"];
const shouldNotTrigger = ["unrelated task", "different domain"];

for (const u of shouldTrigger) {
  const skills = runTriggerTest(u, "/path/to/my-skill");
  if (!skills.includes("my-skill")) throw new Error(`Failed: ${u}`);
}
```

## Best Practices

### Trigger Phrases
- Use quoted phrases in the description: `"do X"`, `"perform Y"`
- Make phrases specific and unique to avoid false positives
- Include negative scope: "Not applicable for Z"

### Testing
- Start with structural tests (fast, deterministic)
- Add trigger tests for key phrases
- Consider value tests for important skills
- Document known limitations (e.g., pi caching issues)

## Integration with CI

Add to your `package.json`:
```json
{
  "scripts": {
    "test": "node scripts/check-skills.mjs && node skills/skill-craft/run.mjs"
  }
}
```

## See Also

- [SKILL.md](SKILL.md) - The skill definition and methodology
- [skill-craft SKILL.md §3](SKILL.md#3-automated-evals) - Detailed eval methodology
