#!/usr/bin/env node
// Structural tests for skills and agents (see skills/skill-craft/SKILL.md §3a).
// Deterministic and dependency-light so they can run in CI on every `npm test`.
// Kept outside skills/ on purpose: those directories ship as pi package resources
// and must contain only prompt content.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let failures = 0;
let warnings = 0;

function fail(msg) { console.error("FAIL:", msg); failures++; }
function warn(msg) { console.warn("WARN:", msg); warnings++; }

function frontmatter(file) {
  const text = fs.readFileSync(file, "utf8");
  const m = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!m) return { error: "no frontmatter" };
  try { return { fm: parse(m[1]), text }; }
  catch (e) { return { error: `unparseable frontmatter: ${e.message}` }; }
}

function headings(text) {
  return text.split("\n").filter(l => /^#{1,6} /.test(l)).map(l => l.replace(/^#+\s*/, "").trim());
}

// --- skills -------------------------------------------------------------
for (const entry of fs.readdirSync(path.join(root, "skills"))) {
  const dir = path.join(root, "skills", entry);
  if (!fs.statSync(dir).isDirectory()) { fail(`skills/${entry} is not a directory (portable form is skills/<name>/SKILL.md)`); continue; }
  const file = path.join(dir, "SKILL.md");
  if (!fs.existsSync(file)) { fail(`skills/${entry}/SKILL.md missing`); continue; }
  const { fm, text, error } = frontmatter(file);
  if (error) { fail(`skills/${entry}: ${error}`); continue; }
  if (fm.name !== entry) fail(`skills/${entry}: frontmatter name "${fm.name}" != directory "${entry}"`);
  if (!fm.description || !fm.description.trim()) fail(`skills/${entry}: empty description`);
  else {
    if (!fm.description.includes('"')) fail(`skills/${entry}: description has no quoted trigger phrases`);
    if (!/not applicable/i.test(fm.description)) fail(`skills/${entry}: description has no negative scope`);
  }
  for (const link of text.matchAll(/\]\(([^)#]+)[)#]?/g)) {
    const target = link[1];
    if (/^(https?|mailto):/.test(target)) continue;
    if (!fs.existsSync(path.join(dir, target))) fail(`skills/${entry}: broken link ${target}`);
  }
}

// --- agents -------------------------------------------------------------
const agentDirs = ["agents", ".opencode/agents"];
const agentFiles = new Map(); // base name -> [files]
for (const d of agentDirs) {
  const dir = path.join(root, d);
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith(".md"))) {
    const file = path.join(dir, f);
    const { fm, error } = frontmatter(file);
    if (error) { fail(`${d}/${f}: ${error}`); continue; }
    // OpenCode takes the agent name from the filename; Claude Code requires it in frontmatter.
    if (d === "agents" && !fm.name) fail(`${d}/${f}: missing name`);
    if (!fm.description || !fm.description.trim()) fail(`${d}/${f}: empty description`);
    if (!agentFiles.has(f)) agentFiles.set(f, []);
    agentFiles.get(f).push(file);
  }
}
// dual-format copies must exist in both variants and keep the same headings
for (const [f, files] of agentFiles) {
  if (files.length === 1) fail(`${f}: exists only in ${path.relative(root, path.dirname(files[0]))} — no dual-format copy`);
  if (files.length === 2) {
    const [h1, h2] = files.map(file => headings(fs.readFileSync(file, "utf8")));
    if (JSON.stringify(h1) !== JSON.stringify(h2)) fail(`${f}: section headings differ between ${files.map(x => path.relative(root, x)).join(" and ")}`);
  }
}

if (failures) { console.error(`\n${failures} failure(s), ${warnings} warning(s)`); process.exit(1); }
console.log(`skills/agents structural tests pass (${warnings} warning(s))`);
