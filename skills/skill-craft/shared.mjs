// Shared utilities for skill/agent evals (see skills/skill-craft/SKILL.md §3).
// Imported by tests/skills/<name>/test.mjs files.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { parse } from "yaml";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

export function frontmatter(file) {
  const text = fs.readFileSync(file, "utf8");
  const m = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!m) return { error: "no frontmatter" };
  try { return { fm: parse(m[1]), text }; }
  catch (e) { return { error: `unparseable frontmatter: ${e.message}` }; }
}

export function assertFrontmatter(file, expectedName) {
  const { fm, error } = frontmatter(file);
  if (error) throw new Error(`${file}: ${error}`);
  if (fm.name !== expectedName) throw new Error(`${file}: frontmatter name "${fm.name}" != expected "${expectedName}"`);
  if (!fm.description || !fm.description.trim()) throw new Error(`${file}: empty description`);
  if (!fm.description.includes('"')) throw new Error(`${file}: description has no quoted trigger phrases`);
  if (!/not applicable/i.test(fm.description)) throw new Error(`${file}: description has no negative scope`);
  return fm;
}

export function assertLink(file, text) {
  for (const link of text.matchAll(/\]\(([^)#]+)[)#]?/g)) {
    const target = link[1];
    if (/^(https?|mailto):/.test(target)) continue;
    if (!fs.existsSync(path.join(path.dirname(file), target))) {
      throw new Error(`${file}: broken link ${target}`);
    }
  }
}

export function assertStructuralSkill(skillDir) {
  const dir = path.join(root, "skills", skillDir);
  const file = path.join(dir, "SKILL.md");
  if (!fs.existsSync(file)) throw new Error(`${skillDir}: SKILL.md missing`);
  assertFrontmatter(file, skillDir);
  const { text } = frontmatter(file);
  assertLink(file, text);
}

export function assertStructuralAgent(agentFile) {
  const file = path.join(root, "agents", agentFile);
  const { fm, error } = frontmatter(file);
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
    args.push(`Which skills would you load for the prompt: ${utterance}`);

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
