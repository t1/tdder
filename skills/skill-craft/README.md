# Skill-Craft: Design, Write, and Evaluate Skills

This skill helps developers design, write, and evaluate skills and subagent prompts. It includes automated testing infrastructure for verifying skill effectiveness.

> **🎯 Core Principle:** Skills should have *quoted trigger phrases* and *negative scope* in their descriptions. This makes them deterministic and testable.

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
   
   **Why quoted phrases?** Pi matches skills based on description text. Quoted phrases ensure:
   - Exact matching (not partial/keyword matching)
   - Testability (we can verify the skill triggers on these exact phrases)
   - Clarity (users and maintainers understand the contract)

3. **Test your skill:**
   ```bash
   # Run structural tests (deterministic)
   node skills/skill-craft/run.js
   
   # Or run a specific skill's tests
   node skills/my-skill/test.js
   ```

## Test Infrastructure

This skill includes three types of automated evals:

### 1. Structural Tests (Deterministic, CI-friendly)

Located in `shared.js`, these validate:
- ✅ Frontmatter exists with `name` and `description`
- ✅ Description has quoted trigger phrases
- ✅ Description has negative scope ("Not applicable for...")
- ✅ Internal links use relative paths
- ✅ Dual-format agents have matching copies (agents/ → .opencode/agents/)

Run all structural tests:
```bash
node scripts/check-skills.js
```

### 2. Trigger Tests (Live pi calls)

Located in `test.js`, these verify:
- ✅ Skill triggers on representative positive phrases
- ✅ Skill does NOT trigger on negative phrases

Run trigger tests:
```bash
node skills/skill-craft/test.js
```

**Note:** Trigger tests use pi subprocess calls which may have flakiness due to pi's internal caching. For most reliable results:
- Run tests manually with `pi --no-skills --skill <path>`
- Increase delay between automated test calls
- Use a fresh pi session for each test

### 3. Value Tests (A/B comparison with rubric scoring)

Located in `value-test.js`, these verify the skill actually improves outcomes:
1. Run a task WITH the skill loaded
2. Run the same task WITHOUT the skill loaded
3. Score both outputs against a rubric
4. Assert that with-skill output scores higher

Run value tests:
```bash
node skills/skill-craft/value-test.js
```

**Note:** Value tests cost 2 LLM calls per test and may be slow. They are recommended for widely-used meta-skills like skill-craft itself.

## File Structure

```
skills/skill-craft/
├── SKILL.md              # The skill definition
├── README.md             # This file
├── run.js               # Test runner (discovers and runs all skill tests from tests/skills/)
└── shared.js            # Shared utilities and DSL for tests

tests/skills/
├── <skill-name>/
│   └── test.js          # Skill-specific tests: structural + trigger + value
```

**Note:** All test files live in `tests/skills/<name>/test.js`, not in the skills directory itself.
This separates test code from skill definitions.

## Creating Tests for Your Skill

1. Create a `test.js` file in `tests/skills/<name>/`
2. Import utilities from `../../../skills/skill-craft/shared.js`
3. Define your trigger test sets and/or value tests
4. Run with `node tests/skills/<name>/test.js` or use the runner

**Example test file (`tests/skills/my-skill/test.js`):**
```javascript
import { assertStructuralSkill, runTriggerTest } from "../../../skills/skill-craft/shared.js";
import { valueTest, assertValueTest } from "../../../skills/skill-craft/shared.js";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout } from "node:timers/promises";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

(async function main() {
  // Structural tests
  assertStructuralSkill("my-skill");

  // Trigger tests
  const shouldTrigger = ["do X", "perform Y"];
  const shouldNotTrigger = ["unrelated task", "different domain"];
  const skillsDir = path.join(root, "skills");

  if (runTriggerTest("test", skillsDir) !== null) {
    for (const u of shouldTrigger) {
      const skills = runTriggerTest(u, skillsDir);
      await setTimeout(2000);
      if (!skills.includes("my-skill")) throw new Error(`Failed: ${u}`);
    }
    for (const u of shouldNotTrigger) {
      const skills = runTriggerTest(u, skillsDir);
      await setTimeout(2000);
      if (skills.includes("my-skill")) throw new Error(`False positive: ${u}`);
    }
  }

  // Value tests (optional)
  const result = await valueTest({
    skill: "my-skill",
    task: (name) => `How do I ${name}?`,
    rubric: [{ pattern: /expected output/i, points: 1 }],
  });
  assertValueTest(result);
})();
```

## Best Practices

### Writing Good Descriptions

**✅ Good Example (from `tdd` skill):**
```markdown
description: >
  This skill should be used when the user asks to "add a feature using TDD", "fix a bug with TDD",
  "do TDD", "red-green-refactor", "write a failing test first", "use test-driven development",
  "start TDD", "test first approach", "TDD loop", "TDD cycle",
  or mentions TDD workflow, baby steps, guessing game, or red-green-refactor cycles.
  Not applicable for pure refactoring without new tests.
```

**❌ Bad Example:**
```markdown
description: Use this skill for TDD and testing
```
*Why bad?* No quoted phrases, no negative scope, too vague.

**✅ Good Example (from `clean-code` skill):**
```markdown
description: >
  This skill should be used when the user asks to "refactor code", "review code quality",
  "apply clean code principles", "check for code smells", "improve code design",
  "do a clean code review", "apply SOLID principles", "fix naming", "reduce complexity",
  or when performing the refactor phase of a TDD cycle.
  Not applicable for writing new features from scratch or non-refactoring tasks.
```

### Trigger Phrases
- Use quoted phrases in the description: `"do X"`, `"perform Y"`
- Make phrases specific and unique to avoid false positives
- Include negative scope: "Not applicable for..."
- Cover all the ways users might ask for this skill
- Avoid generic words that appear in many contexts (e.g., "write", "test", "code")

### Negative Scope
- Always include a "Not applicable for..." clause
- This prevents false positives on near-miss prompts
- Example: `Not applicable for pure refactoring without new tests` (from tdd)
- Example: `Not applicable for non-Java/Kotlin languages` (from java)

### Testing
- Start with structural tests (fast, deterministic)
- Add trigger tests for key phrases (5-10 positive, 5-7 negative)
- Consider value tests for important skills (costs 2 LLM calls per test)
- Document known limitations (e.g., pi caching issues)

### Rubric Design (for Value Tests)

A good rubric has:
- **5-7 observable criteria** that indicate the skill was applied
- **Specific patterns** (regex or string matches) for each criterion
- **Clear scoring** (typically 1 point per criterion)

**✅ Good Rubric Example (from skill-craft value-test.js):**
```javascript
const skillCraftRubric = [
  { name: "mentions frontmatter contract", pattern: /frontmatter.*name.*description/i, points: 1 },
  { name: "mentions quoted trigger phrases", pattern: /quoted.*trigger.*phrase/i, points: 1 },
  { name: "mentions negative scope clause", pattern: /negative.*scope|not applicable/i, points: 1 },
  { name: "mentions structural tests", pattern: /structural.*test|deterministic/i, points: 1 },
  { name: "mentions trigger evals", pattern: /trigger.*eval|recall.*false positive/i, points: 1 },
  { name: "mentions value evals or fluff test", pattern: /value.*eval|fluff.*test|A\/B/i, points: 1 },
];
```

**Tips for rubric criteria:**
- Focus on **unique, observable** elements from the skill
- Avoid generic terms that might appear by chance
- Test your rubric manually before automating

## Integration with CI

Add to your `package.json`:
```json
{
  "scripts": {
    "test": "node scripts/check-skills.js && node skills/skill-craft/run.js"
  }
}
```

**What each command does:**
- `scripts/check-skills.js` - Structural tests (fast, deterministic, CI-friendly)
- `skills/skill-craft/run.js` - Trigger + value tests (slower, requires pi and LLM)

**Recommendation:**
- Run structural tests in CI on every commit
- Run trigger/value tests nightly or on demand (due to LLM costs and time)
- Use `--offline` flag with Maven tests when running in CI without network

## Troubleshooting

### Trigger Tests Fail Intermittently

**Symptom:** Same prompt sometimes triggers the skill, sometimes doesn't.

**Causes:**
1. **Output format variation:** Pi's natural language output varies (backticks, bold, lists)
2. **Rate limiting:** Pi or LLM provider may throttle rapid requests

**Solutions:**
- Use `cwd: "/tmp"` to avoid cwd-based skill discovery
- Load ALL skills with `--skill skills/` to create realistic competition
- Filter parsed skills against valid skill names from the directory
- Add delays (2s) between pi calls

### Skill Not Triggering When It Should

**Checklist:**
1. Does the description have **quoted trigger phrases**?
2. Does the description have a **negative scope** clause?
3. Is the skill in the `skills/` directory with a `SKILL.md` file?
4. Run manually: `pi --no-skills --skill skills/ -ne "Which skills for: YOUR_PROMPT"`

### False Positives in Trigger Tests

**Symptom:** Skill triggers on negative test phrases.

**Causes:**
- Trigger phrases are too generic (e.g., "write", "test", "code")
- Description lacks negative scope
- Pi's matching is too broad

**Solutions:**
- Make trigger phrases more specific (e.g., "write a skill definition" vs "write")
- Add explicit negative scope
- Test with all skills loaded to create competition

### Value Tests Are Slow

**Expected:** Value tests cost 2 LLM calls per test (with/without skill).

**Mitigations:**
- Only add value tests for widely-used, high-impact skills
- Run value tests separately from CI (e.g., nightly, or on demand)
- Use organization-specific prompts to avoid LLM pre-training contamination

## See Also

- [SKILL.md](SKILL.md) - The skill definition and methodology
- [skill-craft SKILL.md §3](SKILL.md#3-automated-evals) - Detailed eval methodology
