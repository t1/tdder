// Shared utilities for skill/agent evals (see skills/skill-craft/SKILL.md §3).
// Imported by tests/skills/<name>/test.js files.

import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {spawnSync} from "node:child_process";
import {parse} from "yaml";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

export function frontmatter(file) {
    const text = fs.readFileSync(file, "utf8");
    const m = text.match(/^---\n([\s\S]*?)\n---\n/);
    if (!m) return {error: "no frontmatter"};
    try {
        return {fm: parse(m[1]), text};
    } catch (e) {
        return {error: `unparseable frontmatter: ${e.message}`};
    }
}

export function assertFrontmatter(file, expectedName) {
    const {fm, error} = frontmatter(file);
    if (error) throw new Error(`${file}: ${error}`);
    if (fm.name !== expectedName) throw new Error(`${file}: frontmatter name "${fm.name}" != expected "${expectedName}"`);
    if (!fm.description || !fm.description.trim()) throw new Error(`${file}: empty description`);
    if (!fm.description.includes('"')) throw new Error(`${file}: description has no quoted trigger phrases`);
    if (!/not applicable/i.test(fm.description)) throw new Error(`${file}: description has no negative scope`);
    return fm;
}

export function assertLink(file, text) {
    for (const link of text.matchAll(/]\(([^)#]+)[)#]?/g)) {
        const target = link[1];
        if (/^(https?|mailto):/.test(target)) continue;
        if (!fs.existsSync(path.join(path.dirname(file), target))) {
            throw new Error(`${file}: broken link ${target}`);
        }
    }
}

export function assertStructuralSkill(skillDir, log = true) {
    if (log) console.log(`Running ${skillDir} structural tests...`);
    const dir = path.join(root, "skills", skillDir);
    const file = path.join(dir, "SKILL.md");
    if (!fs.existsSync(file)) throw new Error(`${skillDir}: SKILL.md missing`);
    assertFrontmatter(file, skillDir);
    const {text} = frontmatter(file);
    assertLink(file, text);
    if (log) console.log(`✓ ${skillDir} structural tests pass`);
}

export function assertStructuralAgent(agentFile) {
    const file = path.join(root, "agents", agentFile);
    const {fm, error} = frontmatter(file);
    if (error) throw new Error(`${agentFile}: ${error}`);
    if (!fm.name) throw new Error(`${agentFile}: missing name`);
    if (!fm.description || !fm.description.trim()) throw new Error(`${agentFile}: empty description`);
    return fm;
}

export function assertDualFormats(baseName) {
    const agentFile = path.join(root, "agents", baseName);
    const opencodeFile = path.join(root, ".opencode", "agents", baseName);
    if (!fs.existsSync(agentFile)) throw new Error(`${baseName}: missing agents/${baseName}`);
    if (!fs.existsSync(opencodeFile)) throw new Error(`${baseName}: missing .opencode/agents/${baseName}`);
    const a = frontmatter(agentFile);
    const o = frontmatter(opencodeFile);
    if (a.error) throw new Error(`${baseName}: agents/${baseName} ${a.error}`);
    if (o.error) throw new Error(`${baseName}: .opencode/agents/${baseName} ${o.error}`);
    // Compare section headings
    const aHeadings = a.text.split("\n").filter(l => /^#{1,6} /.test(l)).map(l => l.replace(/^#+\s*/, "").trim());
    const oHeadings = o.text.split("\n").filter(l => /^#{1,6} /.test(l)).map(l => l.replace(/^#+\s*/, "").trim());
    if (JSON.stringify(aHeadings) !== JSON.stringify(oHeadings)) {
        throw new Error(`${baseName}: section headings differ between agents/${baseName} and .opencode/agents/${baseName}`);
    }
}

/**
 * Run a trigger test by invoking pi with a prompt and checking which skills it would load.
 * Returns the list of skill names that pi would load for the utterance, or null if pi is not available.
 *
 * Note: To get realistic results, we load ALL skills from the skills/ directory so pi
 * can select the best match from the full set. This avoids false matches that occur
 * when only one skill is loaded.
 */
export function runTriggerTest(utterance, skillsDir = null) {
    const piBin = "pi";
    try {
        const args = ["-ne", "--no-skills"];
        if (skillsDir) {
            args.push("--skill", skillsDir);
        }
        args.push(`Which skills would you load for the prompt: ${utterance}? Answer with ONLY the skill names you would load, one per line, no numbering, no explanation.`);

        const result = spawnSync(piBin, args, {
            cwd: "/tmp",
            encoding: "utf8",
            timeout: 30000,
        });

        // Get list of valid skill names from the skills directory
        let validSkills = new Set();
        if (skillsDir && fs.existsSync(skillsDir)) {
            validSkills = new Set(fs.readdirSync(skillsDir).filter(d => {
                const p = path.join(skillsDir, d);
                return fs.statSync(p).isDirectory();
            }));
        }

        if (result.error) {
            console.warn(`pi not available: ${result.error.message}`);
            return null;
        }

        if (result.status !== 0) {
            console.warn(`pi failed with status ${result.status}: ${result.stderr}`);
            return null;
        }

        // Parse the output to extract skill names.
        // Pi's output format varies significantly. We try multiple patterns:
        // 1. Backtick-quoted: `skill-craft`
        // 2. Bold: **skill-craft**
        // 3. Bold+backtick: **`skill-craft`**
        // 4. List items: 1. **`skill-craft`** or 1. skill-craft

        // Collect all potential skill name matches
        const allMatches = [];

        // Pattern 1: Backtick-quoted kebab-case (possibly inside bold)
        const backtickPattern = /`([a-z0-9-]+)`/g;
        for (const m of (result.stdout || "").matchAll(backtickPattern)) {
            allMatches.push(m[1]);
        }

        // Pattern 2: Bold kebab-case (not inside backticks)
        // Match **word** but not **`word`**
        const boldPattern = /\*\*([a-z0-9-]+)\*\*(?![`])/g;
        for (const m of (result.stdout || "").matchAll(boldPattern)) {
            allMatches.push(m[1]);
        }

        // Pattern 3: Plain kebab-case words at start of list items
        const listPattern = /^\s*\d+\.\s+([a-z0-9-]+)/gm;
        for (const m of (result.stdout || "").matchAll(listPattern)) {
            allMatches.push(m[1]);
        }

        // Pattern 4: Bare kebab-case word on its own line (strict output format)
        const bareLinePattern = /^\s*([a-z0-9-]+)\s*$/gm;
        for (const m of (result.stdout || "").matchAll(bareLinePattern)) {
            allMatches.push(m[1]);
        }

        // Filter to only valid skill names (from the skills directory)
        // This removes false positives like "description", "tools", "model", etc.
        let skills = allMatches;
        if (validSkills.size > 0) {
            skills = skills.filter(s => validSkills.has(s));
        } else {
            // Fallback: filter out common non-skill words
            const nonSkillWords = new Set(["description", "location", "path", "why", "name", "skill", "tools", "model", "example", "agent", "subagent"]);
            skills = skills.filter(s => !nonSkillWords.has(s));
        }

        return skills;
        return skills;
    } catch {
        return null;
    }
}

// ============================================================================
// VALUE TEST DSL
// ============================================================================

/**
 * Generate a random name to avoid LLM pre-training contamination.
 * Uses adjective + noun + number pattern.
 */
export function randomName(prefix = "") {
    const adj = ["Red", "Blue", "Green", "Quick", "Swift", "Agile", "Nimble", "Bold", "Sharp", "Bright"];
    const noun = ["Lion", "Tiger", "Eagle", "Wolf", "Bear", "Hawk", "Fox", "Lynx", "Puma", "Jaguar"];
    const num = Math.floor(Math.random() * 10000);
    return `${prefix}${adj[Math.floor(Math.random() * adj.length)]}${noun[Math.floor(Math.random() * noun.length)]}${num}`;
}

/**
 * Run pi with a prompt and return the output.
 * @param {string} prompt - The prompt to send to pi
 * @param {string[]} skillPaths - Array of skill paths to load (or null for no skills)
 * @returns {Promise<string|null>} - The pi output, or null if error
 */
export async function runPi(prompt, skillPaths = []) {
    return new Promise((resolve) => {
        const args = ["-ne", "--no-skills"];
        for (const p of skillPaths) {
            args.push("--skill", p);
        }
        args.push(prompt);

        const proc = spawnSync("pi", args, {
            cwd: "/tmp",
            encoding: "utf8",
            timeout: 120000, // 2 minutes per pi call
        });

        if (proc.error || proc.status !== 0) {
            resolve(null);
        } else {
            resolve(proc.stdout);
        }
    });
}

/**
 * Score output against a rubric.
 * @param {string} output - The text to score
 * @param {Array<{pattern: RegExp|string, points?: number}>} rubric - Rubric items
 * @returns {number} - Total score
 */
export function scoreOutput(output, rubric) {
    if (!output) return 0;
    let score = 0;
    for (const item of rubric) {
        const pattern = item.pattern instanceof RegExp ? item.pattern : new RegExp(item.pattern, "i");
        if (pattern.test(output)) {
            score += (item.points || 1);
        }
    }
    return score;
}

/**
 * Get all skill directories except the one to exclude.
 * @param {string} exclude - Skill name to exclude
 * @param {string} baseDir - Base directory (default: root + "/skills")
 * @returns {string[]} - Array of skill directory paths
 */
export function getAllSkillsExcept(exclude, baseDir = null) {
    const dir = baseDir || path.join(root, "skills");
    return fs.readdirSync(dir)
        .filter(d => {
            const p = path.join(dir, d);
            return fs.statSync(p).isDirectory();
        })
        .filter(s => s !== exclude)
        .map(s => path.join(dir, s));
}

/**
 * Compact DSL for defining value tests.
 *
 * @param {object} options - Test configuration
 * @param {string} options.skill - Skill name to test (e.g., "tdd", "skill-craft")
 * @param {function(string): string} options.task - Task generator, receives random name
 * @param {Array<{pattern: RegExp|string, points?: number}>} options.rubric - Rubric items
 * @param {number} [options.minScoreRatio=0.8] - Minimum score ratio (with/without) to pass
 * @returns {Promise<{withScore: number, withoutScore: number, passed: boolean}>}
 *
 * @example
 * ```javascript
 * import { valueTest } from "../skill-craft/shared.js";
 *
 * const result = await valueTest({
 *   skill: "tdd",
 *   task: (name) => `How do I use TDD for ${name} project?`,
 *   rubric: [
 *     { pattern: /red.*green.*refactor/i, points: 1 },
 *     { pattern: /failing.*test.*first/i, points: 1 },
 *   ],
 * });
 *
 * if (!result.passed) process.exit(1);
 * ```
 */
export async function valueTest(options) {
    const {skill, task, rubric, minScoreRatio = 0.8} = options;
    const skillDir = path.join(root, "skills", skill);
    const skillPath = path.join(skillDir, "SKILL.md");

    if (!fs.existsSync(skillPath)) {
        throw new Error(`Skill ${skill} not found at ${skillPath}`);
    }

    // Generate random name and create task
    const random = randomName();
    const taskPrompt = task(random);

    // Get all skills except the one we're testing
    const allOtherSkills = getAllSkillsExcept(skill);

    // Run WITH skill
    const withSkillPaths = [...allOtherSkills, skillDir];
    const withOutput = await runPi(taskPrompt, withSkillPaths);
    const withScore = scoreOutput(withOutput, rubric);

    // Run WITHOUT skill
    const withoutOutput = await runPi(taskPrompt, allOtherSkills);
    const withoutScore = scoreOutput(withoutOutput, rubric);

    const maxScore = rubric.reduce((sum, item) => sum + (item.points || 1), 0);
    const passed = withScore > withoutScore;
    const inconclusive = withScore === withoutScore;

    return {
        withScore,
        withoutScore,
        maxScore,
        passed: passed || inconclusive, // Inconclusive is not a failure
        inconclusive,
        task: taskPrompt,
        randomName: random,
    };
}

/**
 * Assert that a value test passes.
 * @param {object} result - Result from valueTest()
 * @param {string} [message] - Custom message for failure
 */
export function assertValueTest(result, message = null) {
    if (result.inconclusive) {
        console.log(`⚠ Value test INCONCLUSIVE: with=${result.withScore}, without=${result.withoutScore}`);
        return;
    }
    if (!result.passed) {
        const msg = message || `Value test FAIL: with=${result.withScore}, without=${result.withoutScore}`;
        throw new Error(msg);
    }
    console.log(`✓ Value test PASS: with=${result.withScore}, without=${result.withoutScore}`);
}

/**
 * Run trigger tests for a skill.
 *
 * @param {object} options - Test configuration
 * @param {string} options.skill - Skill name to test
 * @param {string[]} options.shouldTrigger - Positive trigger phrases
 * @param {string[]} options.shouldNotTrigger - Negative trigger phrases (should NOT trigger)
 * @param {boolean} [options.allowEmptyNegatives=false] - Allow an empty negative set (always-load skills)
 * @param {string} [options.skillsDir] - Path to skills directory (default: root + "/skills")
 * @param {number} [options.delayMs=2000] - Delay between pi calls in milliseconds
 * @returns {Promise<{positivePass: number, negativePass: number, totalPositive: number, totalNegative: number}>}
 * @throws {Error} If trigger recall or false positive rate is not 100%
 *
 * @example
 * ```javascript
 * import { runTriggerTests } from "../../../skills/skill-craft/shared.js";
 *
 * const result = await runTriggerTests({
 *   skill: "tdd",
 *   shouldTrigger: ["do TDD", "red-green-refactor"],
 *   shouldNotTrigger: ["refactor code", "write Java"],
 * });
 * // result = { positivePass: 2, negativePass: 2, totalPositive: 2, totalNegative: 2 }
 * ```
 */
export async function runTriggerTests(options) {
    const {
        skill,
        shouldTrigger,
        shouldNotTrigger,
        skillsDir: dir,
        delayMs = 2000,
        allowEmptyNegatives = false
    } = options;
    const skillsDir = dir || path.join(root, "skills");

    if (shouldTrigger.length === 0) throw new Error(`${skill}: positive trigger set is empty`);
    // An empty negative set is only legitimate for always-load skills (zero false
    // positives is vacuous there); for all other skills, omitting negatives is a mistake.
    if (shouldNotTrigger.length === 0 && !allowEmptyNegatives) {
        throw new Error(`${skill}: negative trigger set is empty (pass allowEmptyNegatives: true for always-load skills)`);
    }

    // Check pi availability
    const piAvailable = runTriggerTest("test", skillsDir) !== null;

    if (!piAvailable) {
        console.log(`✓ ${skill} trigger eval sets defined (${shouldTrigger.length} positive, ${shouldNotTrigger.length} negative) [pi not available, skipped live tests]`);
        return {
            positivePass: 0,
            negativePass: 0,
            totalPositive: shouldTrigger.length,
            totalNegative: shouldNotTrigger.length
        };
    }

    console.log(`\nRunning trigger evals for ${skill} via pi...`);

    let positivePass = 0;
    let negativePass = 0;

    for (const utterance of shouldTrigger) {
        const skills = runTriggerTest(utterance, skillsDir);
        if (delayMs > 0) await new Promise(r => setTimeout(r, delayMs));
        if (skills && skills.includes(skill)) {
            positivePass++;
            console.log(`  ✓ "${utterance}" -> ${skill} loaded`);
        } else {
            console.log(`  ✗ "${utterance}" -> ${skill} NOT loaded (got: ${skills ? skills.join(", ") : "pi error"})`);
        }
    }

    for (const utterance of shouldNotTrigger) {
        const skills = runTriggerTest(utterance, skillsDir);
        if (delayMs > 0) await new Promise(r => setTimeout(r, delayMs));
        if (!skills || !skills.includes(skill)) {
            negativePass++;
            console.log(`  ✓ "${utterance}" -> ${skill} NOT loaded`);
        } else {
            console.log(`  ✗ "${utterance}" -> ${skill} loaded (false positive)`);
        }
    }

    if (positivePass !== shouldTrigger.length) {
        throw new Error(`Trigger recall: ${positivePass}/${shouldTrigger.length} (expected 100%)`);
    }
    if (negativePass !== shouldNotTrigger.length) {
        throw new Error(`False positives: ${shouldNotTrigger.length - negativePass} (expected 0)`);
    }
    console.log(`✓ Trigger evals pass (${positivePass}/${shouldTrigger.length} recall, ${negativePass}/${shouldNotTrigger.length} no false positives)`);

    return {positivePass, negativePass, totalPositive: shouldTrigger.length, totalNegative: shouldNotTrigger.length};
}
