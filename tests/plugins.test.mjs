import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { validateRepo } from '../scripts/validate.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

test('all plugin manifests, MCP configs, skills, and commands pass validation', () => {
  const errors = validateRepo();
  assert.deepEqual(errors, []);
});

test('sync-skills.mjs --check confirms zero drift against workspace sources', () => {
  const parentWorkspace = path.resolve(REPO_ROOT, '..');
  if (!fs.existsSync(path.join(parentWorkspace, 'genatest-studio'))) {
    // Skip when running in a standalone clone outside the multi-repo workspace.
    return;
  }
  const output = execFileSync(
    process.execPath,
    [path.join(REPO_ROOT, 'scripts/sync-skills.mjs'), '--check'],
    { cwd: REPO_ROOT, encoding: 'utf8' }
  );
  assert.match(output, /match canonical workspace sources/i);
});

test('install.mjs installs project-scoped bundles for opencode, antigravity, and agents', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'assertum-plugins-test-'));
  try {
    execFileSync(
      process.execPath,
      [path.join(REPO_ROOT, 'scripts/install.mjs'), '--target', 'opencode', '--scope', 'project', '--project', tmpDir],
      { cwd: REPO_ROOT }
    );
    assert.ok(fs.existsSync(path.join(tmpDir, '.opencode/skills/assertum-cli/SKILL.md')));
    assert.ok(fs.existsSync(path.join(tmpDir, '.opencode/commands/assertum-record.md')));

    execFileSync(
      process.execPath,
      [path.join(REPO_ROOT, 'scripts/install.mjs'), '--target', 'antigravity', '--scope', 'project', '--project', tmpDir],
      { cwd: REPO_ROOT }
    );
    assert.ok(fs.existsSync(path.join(tmpDir, '.agents/plugins/assertum/plugin.json')));
    assert.ok(fs.existsSync(path.join(tmpDir, '.agents/plugins/assertum/mcp_config.json')));
    assert.ok(fs.existsSync(path.join(tmpDir, '.agents/plugins/assertum/skills/assertum-ui-tests/SKILL.md')));
    assert.ok(fs.existsSync(path.join(tmpDir, '.agents/plugins/assertum/assets/logo.svg')));

    execFileSync(
      process.execPath,
      [path.join(REPO_ROOT, 'scripts/install.mjs'), '--target', 'agents', '--scope', 'project', '--project', tmpDir],
      { cwd: REPO_ROOT }
    );
    assert.ok(fs.existsSync(path.join(tmpDir, '.agents/skills/assertum-adding-test-tags/SKILL.md')));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
