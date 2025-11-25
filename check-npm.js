#!/usr/bin/env node

/**
 * Scan this repo's manifests and lockfiles for known-compromised npm packages.
 *
 * Usage (from repo root):
 *   node check-npm.js      # uses list.txt by default
 *   node check-npm.js path/to/list.txt
 *
 * The list file must contain one package name per line, without quotes.
 * Lines starting with `#` or blank lines are ignored.
 */

const fs = require('fs');
const path = require('path');

// Which files we scan. We only need manifests/lockfiles, not full node_modules.
const TARGET_BASENAMES = new Set([
  'package.json',
  'package-lock.json',
  'yarn.lock',
  'pnpm-lock.yaml',
  'pnpm-lock.yml',
  'npm-shrinkwrap.json',
]);

// Directories to skip entirely during traversal.
const IGNORE_DIRS = new Set(['node_modules', '.git', 'dist', '.nx', 'out']);

function readPackageList(listPath) {
  let content;
  try {
    content = fs.readFileSync(listPath, 'utf8');
  } catch (err) {
    console.error(`Failed to read package list file: ${listPath}`);
    console.error(err.message || err);
    process.exit(2);
  }

  const pkgs = content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'));

  if (pkgs.length === 0) {
    console.error(`Package list file is empty after filtering comments/blank lines: ${listPath}`);
    process.exit(2);
  }

  return pkgs;
}

function escapeForRegex(str) {
  // Escape characters with special meaning in regex
  return str.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');
}

function buildRegex(packages) {
  const pattern = packages.map(escapeForRegex).join('|');
  return new RegExp(pattern, 'g');
}

function collectTargetFiles(rootDir) {
  const results = [];

  function walk(dir) {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (e) {
      // Ignore directories we can't read
      return;
    }

    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!IGNORE_DIRS.has(entry.name)) {
          walk(fullPath);
        }
      } else if (TARGET_BASENAMES.has(entry.name)) {
        results.push(fullPath);
      }
    }
  }

  walk(rootDir);
  return results;
}

function main() {
  const root = process.cwd();

  // Default list path: list.txt (alongside this script)
  const defaultListPath = path.join(__dirname, 'list.txt');
  const listPath = process.argv[2]
    ? path.resolve(root, process.argv[2])
    : defaultListPath;

  const compromisedPackages = readPackageList(listPath);

  const files = collectTargetFiles(root);

  if (files.length === 0) {
    console.log('No manifest/lock files found (package.json, yarn.lock, etc.).');
    process.exit(0);
  }

  const regex = buildRegex(compromisedPackages);
  const hitsByFile = new Map(); // file -> Set of package names

  for (const file of files) {
    let content;
    try {
      content = fs.readFileSync(file, 'utf8');
    } catch (e) {
      // Skip unreadable files
      continue;
    }

    regex.lastIndex = 0; // reset between files
    let match;
    while ((match = regex.exec(content)) !== null) {
      const pkg = match[0];
      if (!hitsByFile.has(file)) {
        hitsByFile.set(file, new Set());
      }
      hitsByFile.get(file).add(pkg);
    }
  }

  if (hitsByFile.size === 0) {
    console.log('✅ No known compromised npm package names detected in manifests or lockfiles.');
    process.exit(0);
  }

  console.error('❌ Detected references to known compromised npm package names.');
  for (const [file, pkgs] of hitsByFile.entries()) {
    console.error(`\nFile: ${path.relative(root, file)}`);
    for (const pkg of pkgs) {
      console.error(`  - ${pkg}`);
    }
  }

  console.error('\nReview and remove/replace these dependencies, then regenerate lockfiles and reinstall from a clean state.');
  process.exit(1);
}

main();
