#!/usr/bin/env node
/**
 * Validates all harness manifests, MCP configs, skills, and slash commands
 * in the assertum-plugins repository.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

const ANTIGRAVITY_ALLOWED_KEYS = new Set([
  'name',
  'displayName',
  'version',
  'description',
  'logo',
  'suggestedPrompts',
  'author',
  'homepage',
  'repository',
  'disabled',
]);

const CURSOR_MARKETPLACE_PLUGIN_KEYS = new Set([
  'name',
  'source',
  'description',
  'minClientVersions',
]);

const KEBAB_CASE_RE = /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/;
const SEMVER_RE = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;
const EXPECTED_MCP_URL = 'http://127.0.0.1:7171/mcp';

function readJson(relPath, errors) {
  const full = path.join(REPO_ROOT, relPath);
  if (!fs.existsSync(full)) {
    errors.push(`Missing required JSON file: ${relPath}`);
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(full, 'utf8'));
  } catch (err) {
    errors.push(`Invalid JSON in ${relPath}: ${err.message}`);
    return null;
  }
}

function assertExists(relPath, context, errors) {
  const full = path.resolve(REPO_ROOT, relPath);
  if (!fs.existsSync(full)) {
    errors.push(`${context}: referenced path does not exist: ${relPath}`);
  }
}

function parseFrontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) return null;
  const fields = {};
  for (const line of match[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (kv) {
      fields[kv[1]] = kv[2].trim();
    }
  }
  return { fields, body: match[2].trim() };
}

export function validateRepo() {
  const errors = [];

  const pkg = readJson('package.json', errors);
  const claudePlugin = readJson('.claude-plugin/plugin.json', errors);
  const claudeMarket = readJson('.claude-plugin/marketplace.json', errors);
  const codexPlugin = readJson('.codex-plugin/plugin.json', errors);
  const codexMarket = readJson('.agents/plugins/marketplace.json', errors);
  const cursorPlugin = readJson('.cursor-plugin/plugin.json', errors);
  const cursorMarket = readJson('.cursor-plugin/marketplace.json', errors);
  const agyPlugin = readJson('plugin.json', errors);
  const mcpJson = readJson('.mcp.json', errors);
  const agyMcp = readJson('mcp_config.json', errors);
  const opencodeJson = readJson('opencode/opencode.json', errors);

  // Version consistency across all manifests
  const versioned = [
    ['package.json', pkg?.version],
    ['.claude-plugin/plugin.json', claudePlugin?.version],
    ['.codex-plugin/plugin.json', codexPlugin?.version],
    ['.cursor-plugin/plugin.json', cursorPlugin?.version],
    ['plugin.json', agyPlugin?.version],
  ];
  const expectedVersion = pkg?.version;
  for (const [file, ver] of versioned) {
    if (!ver || !SEMVER_RE.test(ver)) {
      errors.push(`${file}: invalid or missing semver version (${ver})`);
    } else if (expectedVersion && ver !== expectedVersion) {
      errors.push(`${file}: version ${ver} does not match package.json version ${expectedVersion}`);
    }
  }

  // Claude Code manifest & marketplace
  if (claudePlugin) {
    if (!KEBAB_CASE_RE.test(claudePlugin.name ?? '')) {
      errors.push('.claude-plugin/plugin.json: name must be kebab-case');
    }
    for (const key of ['skills', 'commands', 'mcpServers']) {
      if (typeof claudePlugin[key] === 'string') {
        assertExists(claudePlugin[key], `.claude-plugin/plugin.json (${key})`, errors);
      }
    }
  }
  if (claudeMarket) {
    if (!Array.isArray(claudeMarket.plugins) || claudeMarket.plugins.length === 0) {
      errors.push('.claude-plugin/marketplace.json: plugins array must be non-empty');
    }
  }

  // Codex manifest & marketplace
  if (codexPlugin) {
    if (!codexPlugin.name || !codexPlugin.skills || !codexPlugin.mcpServers) {
      errors.push('.codex-plugin/plugin.json: requires name, skills, and mcpServers');
    }
    assertExists(codexPlugin.skills, '.codex-plugin/plugin.json (skills)', errors);
    assertExists(codexPlugin.mcpServers, '.codex-plugin/plugin.json (mcpServers)', errors);
  }
  if (codexMarket) {
    if (!Array.isArray(codexMarket.plugins) || codexMarket.plugins.length === 0) {
      errors.push('.agents/plugins/marketplace.json: plugins array must be non-empty');
    }
  }

  // Cursor manifest & strict marketplace schema
  if (cursorPlugin) {
    if (!KEBAB_CASE_RE.test(cursorPlugin.name ?? '')) {
      errors.push('.cursor-plugin/plugin.json: name must be kebab-case');
    }
    for (const key of ['skills', 'commands', 'rules', 'mcpServers']) {
      if (typeof cursorPlugin[key] === 'string') {
        assertExists(cursorPlugin[key], `.cursor-plugin/plugin.json (${key})`, errors);
      }
    }
  }
  if (cursorMarket) {
    for (const entry of cursorMarket.plugins ?? []) {
      for (const key of Object.keys(entry)) {
        if (!CURSOR_MARKETPLACE_PLUGIN_KEYS.has(key)) {
          errors.push(`.cursor-plugin/marketplace.json: disallowed plugin entry property "${key}"`);
        }
      }
      if (cursorPlugin && entry.name !== cursorPlugin.name) {
        errors.push(`.cursor-plugin/marketplace.json: plugin name "${entry.name}" !== "${cursorPlugin.name}"`);
      }
    }
  }

  // Antigravity strict plugin.json schema
  if (agyPlugin) {
    for (const key of Object.keys(agyPlugin)) {
      if (!ANTIGRAVITY_ALLOWED_KEYS.has(key)) {
        errors.push(`plugin.json: unknown Antigravity top-level field "${key}"`);
      }
    }
    if (!KEBAB_CASE_RE.test(agyPlugin.name ?? '')) {
      errors.push('plugin.json: name must be lowercase kebab-case');
    }
    if (agyPlugin.logo) {
      assertExists(agyPlugin.logo, 'plugin.json (logo)', errors);
    }
    if (Array.isArray(agyPlugin.suggestedPrompts) && agyPlugin.suggestedPrompts.length > 3) {
      errors.push('plugin.json: suggestedPrompts should have at most 3 entries');
    }
  }

  // Pi package.json fields
  if (pkg) {
    if (!Array.isArray(pkg.keywords) || !pkg.keywords.includes('pi-package')) {
      errors.push('package.json: keywords must include "pi-package" for Pi discovery');
    }
    if (!pkg.pi || !Array.isArray(pkg.pi.skills) || !Array.isArray(pkg.pi.prompts)) {
      errors.push('package.json: must define pi.skills and pi.prompts arrays');
    } else {
      for (const skillDir of pkg.pi.skills) {
        assertExists(skillDir, 'package.json (pi.skills)', errors);
      }
    }
  }

  // MCP configs
  if (mcpJson?.mcpServers?.assertum?.url !== EXPECTED_MCP_URL) {
    errors.push(`.mcp.json: expected assertum URL ${EXPECTED_MCP_URL}`);
  }
  if (agyMcp?.mcpServers?.['assertum-studio']?.serverUrl !== EXPECTED_MCP_URL) {
    errors.push(`mcp_config.json: expected assertum-studio serverUrl ${EXPECTED_MCP_URL}`);
  }
  if (opencodeJson?.mcp?.assertum?.url !== EXPECTED_MCP_URL) {
    errors.push(`opencode/opencode.json: expected assertum URL ${EXPECTED_MCP_URL}`);
  }

  // Skills validation
  const skillsDir = path.join(REPO_ROOT, 'skills');
  if (!fs.existsSync(skillsDir)) {
    errors.push('Missing skills/ directory');
  } else {
    const skillDirs = fs
      .readdirSync(skillsDir, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => e.name);
    if (skillDirs.length === 0) {
      errors.push('skills/ directory contains no skills');
    }
    for (const dir of skillDirs) {
      const skillFile = path.join(skillsDir, dir, 'SKILL.md');
      if (!fs.existsSync(skillFile)) {
        errors.push(`skills/${dir}: missing SKILL.md`);
        continue;
      }
      const parsed = parseFrontmatter(fs.readFileSync(skillFile, 'utf8'));
      if (!parsed || !parsed.fields.name || !parsed.fields.description) {
        errors.push(`skills/${dir}/SKILL.md: missing YAML frontmatter name or description`);
      }
    }
  }

  // Commands validation
  const commandsDir = path.join(REPO_ROOT, 'commands');
  if (!fs.existsSync(commandsDir)) {
    errors.push('Missing commands/ directory');
  } else {
    const cmdFiles = fs.readdirSync(commandsDir).filter((f) => f.endsWith('.md'));
    if (cmdFiles.length === 0) {
      errors.push('commands/ directory contains no markdown commands');
    }
    for (const file of cmdFiles) {
      const parsed = parseFrontmatter(fs.readFileSync(path.join(commandsDir, file), 'utf8'));
      if (!parsed || !parsed.fields.description || !parsed.body) {
        errors.push(`commands/${file}: must have YAML frontmatter with description and non-empty body`);
      }
    }
  }

  // Rules validation
  assertExists('rules/AGENTS.md', 'rules', errors);

  return errors;
}

if (process.argv[1] === __filename) {
  const errors = validateRepo();
  if (errors.length > 0) {
    console.error(`Validation failed with ${errors.length} error(s):`);
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }
  console.log('All plugin manifests, MCP configs, skills, commands, and rules are valid.');
}
