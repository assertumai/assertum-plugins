#!/usr/bin/env node
/**
 * Local installer helper for harnesses that do not install directly from a
 * plugin marketplace (e.g. OpenCode, Antigravity, or shared .agents/skills).
 *
 * Usage:
 *   node scripts/install.mjs --target <opencode|antigravity|agents> [--scope <user|project>] [--project <dir>]
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

function parseArgs(argv) {
  let target = null;
  let scope = 'user';
  let projectDir = process.cwd();

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--target' || arg === '-t') {
      target = argv[++i];
    } else if (arg === '--scope' || arg === '-s') {
      scope = argv[++i];
    } else if (arg === '--project' || arg === '-p') {
      projectDir = path.resolve(argv[++i]);
    } else if (arg === '--help' || arg === '-h') {
      printHelp();
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (!target || !['opencode', 'antigravity', 'agents'].includes(target)) {
    printHelp();
    throw new Error('--target must be one of: opencode, antigravity, agents');
  }
  if (!['user', 'project'].includes(scope)) {
    throw new Error('--scope must be either "user" or "project"');
  }
  return { target, scope, projectDir };
}

function printHelp() {
  console.log(`Usage: assertum-plugins --target <opencode|antigravity|agents> [--scope <user|project>] [--project <dir>]

Targets:
  opencode     Copies skills and commands into ~/.config/opencode (or <project>/.opencode)
  antigravity  Installs the full plugin bundle into ~/.gemini/config/plugins/assertum (or <project>/.agents/plugins/assertum)
  agents       Copies skills into ~/.agents/skills (or <project>/.agents/skills)
`);
}

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (entry.name === '.DS_Store') continue;
    const from = path.join(src, entry.name);
    const to = path.join(dst, entry.name);
    if (entry.isDirectory()) {
      copyDir(from, to);
    } else if (entry.isFile()) {
      fs.copyFileSync(from, to);
    }
  }
}

function installOpencode(scope, projectDir) {
  const base =
    scope === 'user'
      ? path.join(
          process.env.OPENCODE_CONFIG_DIR ||
            path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'opencode')
        )
      : path.join(projectDir, '.opencode');

  copyDir(path.join(REPO_ROOT, 'skills'), path.join(base, 'skills'));
  copyDir(path.join(REPO_ROOT, 'commands'), path.join(base, 'commands'));
  console.log(`Installed Assertum skills and commands for OpenCode in ${base}`);
  console.log('To register the Assertum Studio MCP endpoint, run:');
  console.log('  opencode mcp add assertum --url http://127.0.0.1:7171/mcp');
}

function installAntigravity(scope, projectDir) {
  const base =
    scope === 'user'
      ? path.join(os.homedir(), '.gemini', 'config', 'plugins', 'assertum')
      : path.join(projectDir, '.agents', 'plugins', 'assertum');

  fs.mkdirSync(base, { recursive: true });
  for (const file of ['plugin.json', 'mcp_config.json', 'README.md']) {
    fs.copyFileSync(path.join(REPO_ROOT, file), path.join(base, file));
  }
  for (const dir of ['skills', 'rules', 'assets']) {
    copyDir(path.join(REPO_ROOT, dir), path.join(base, dir));
  }
  console.log(`Installed Assertum plugin for Antigravity in ${base}`);
}

function installAgents(scope, projectDir) {
  const base =
    scope === 'user'
      ? path.join(os.homedir(), '.agents', 'skills')
      : path.join(projectDir, '.agents', 'skills');

  copyDir(path.join(REPO_ROOT, 'skills'), base);
  console.log(`Installed Assertum skills in ${base}`);
}

function main() {
  const { target, scope, projectDir } = parseArgs(process.argv.slice(2));
  if (target === 'opencode') installOpencode(scope, projectDir);
  else if (target === 'antigravity') installAntigravity(scope, projectDir);
  else if (target === 'agents') installAgents(scope, projectDir);
}

main();
