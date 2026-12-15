#!/usr/bin/env node
/**
 * Syncs canonical Assertum skills and shared assets from the Assertum workspace
 * into this standalone plugin repository.
 *
 * Usage:
 *   node scripts/sync-skills.mjs [--workspace <path>] [--check]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const MANIFEST_PATH = path.join(REPO_ROOT, 'sync-manifest.json');

const IGNORED_NAMES = new Set(['.DS_Store', 'Thumbs.db']);

function parseArgs(argv) {
  let check = false;
  let workspace = process.env.ASSERTUM_WORKSPACE
    ? path.resolve(process.env.ASSERTUM_WORKSPACE)
    : path.resolve(REPO_ROOT, '..');

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--check') {
      check = true;
    } else if (arg === '--workspace') {
      const value = argv[++i];
      if (!value) {
        throw new Error('--workspace requires a directory path');
      }
      workspace = path.resolve(value);
    } else if (arg === '--help' || arg === '-h') {
      console.log('Usage: node scripts/sync-skills.mjs [--workspace <path>] [--check]');
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return { check, workspace };
}

function listFilesRecursive(dir, baseDir = dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORED_NAMES.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listFilesRecursive(full, baseDir));
    } else if (entry.isFile()) {
      results.push(path.relative(baseDir, full));
    }
  }
  results.sort();
  return results;
}

function filesEqual(a, b) {
  if (!fs.existsSync(a) || !fs.existsSync(b)) return false;
  return fs.readFileSync(a).equals(fs.readFileSync(b));
}

function syncDirectory(sourceDir, targetDir, check) {
  if (!fs.existsSync(sourceDir)) {
    throw new Error(`Canonical source directory not found: ${sourceDir}`);
  }
  const sourceFiles = listFilesRecursive(sourceDir);
  const targetFiles = listFilesRecursive(targetDir);
  const sourceSet = new Set(sourceFiles);
  const drifts = [];

  for (const rel of sourceFiles) {
    const src = path.join(sourceDir, rel);
    const dst = path.join(targetDir, rel);
    if (!filesEqual(src, dst)) {
      drifts.push(`update ${path.relative(REPO_ROOT, dst)}`);
      if (!check) {
        fs.mkdirSync(path.dirname(dst), { recursive: true });
        fs.copyFileSync(src, dst);
      }
    }
  }

  for (const rel of targetFiles) {
    if (!sourceSet.has(rel)) {
      const dst = path.join(targetDir, rel);
      drifts.push(`remove ${path.relative(REPO_ROOT, dst)}`);
      if (!check) {
        fs.rmSync(dst, { force: true });
      }
    }
  }

  return drifts;
}

function syncFile(sourceFile, targetFile, check) {
  if (!fs.existsSync(sourceFile)) {
    throw new Error(`Canonical source file not found: ${sourceFile}`);
  }
  if (!filesEqual(sourceFile, targetFile)) {
    const label = `update ${path.relative(REPO_ROOT, targetFile)}`;
    if (!check) {
      fs.mkdirSync(path.dirname(targetFile), { recursive: true });
      fs.copyFileSync(sourceFile, targetFile);
    }
    return [label];
  }
  return [];
}

function main() {
  const { check, workspace } = parseArgs(process.argv.slice(2));
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const allDrifts = [];

  for (const entry of manifest.skills ?? []) {
    const sourceDir = path.join(workspace, entry.source);
    const targetDir = path.join(REPO_ROOT, 'skills', entry.name);
    allDrifts.push(...syncDirectory(sourceDir, targetDir, check));
  }

  for (const asset of manifest.assets ?? []) {
    const sourceFile = path.join(workspace, asset.source);
    const targetFile = path.join(REPO_ROOT, asset.target);
    allDrifts.push(...syncFile(sourceFile, targetFile, check));
  }

  if (check) {
    if (allDrifts.length > 0) {
      console.error('Drift detected between canonical workspace sources and assertum-plugins:');
      for (const drift of allDrifts) {
        console.error(`  - ${drift}`);
      }
      console.error('\nRun `npm run sync` to update bundled skills and assets.');
      process.exit(1);
    }
    console.log('All bundled skills and assets match canonical workspace sources.');
  } else {
    if (allDrifts.length === 0) {
      console.log('Already up to date.');
    } else {
      console.log(`Synced ${allDrifts.length} file(s):`);
      for (const drift of allDrifts) {
        console.log(`  - ${drift}`);
      }
    }
  }
}

main();
