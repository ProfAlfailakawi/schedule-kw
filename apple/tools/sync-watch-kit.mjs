#!/usr/bin/env node
// Copies apple/WatchKit from this repository (schedule-kw, the source of truth) byte for byte into other repositories.
//   node apple/tools/sync-watch-kit.mjs <repo-root>...           copy, then verify each copy
//   node apple/tools/sync-watch-kit.mjs --check <repo-root>...   change nothing; exit 1 if a copy differs
// It refuses a destination on main/master, with uncommitted changes in the kit folder, or with a symbolic link on the way,
// unless --force (which skips only the branch and uncommitted checks, never the symbolic-link ones).
// Each <repo-root> is a checkout (or a worktree) of another app's repository. Run it in a worktree on a branch, never in an
// owner clone. Extra files in the destination's kit folder are removed; `.build` is never copied.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, rmdirSync, unlinkSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { manifestOf } from '../WatchKit/verify.mjs';

const here = dirname(fileURLToPath(import.meta.url));
export const SOURCE = resolve(here, '../WatchKit');
const KIT = 'apple/WatchKit';
// Not in the manifest, but part of the folder.
const EXTRA = ['MANIFEST.sha256', '.gitignore'];

export function kitFiles(root) {
  return [...manifestOf(root).trim().split('\n').map((line) => line.split('  ')[1]), ...EXTRA.filter((f) => existsSync(join(root, f)))].sort();
}

const isLink = (path) => {
  try {
    return lstatSync(path).isSymbolicLink();
  } catch {
    return false;
  }
};

/** Everything in the kit folder that is not wanted. A symbolic link is a leaf: it is listed, never followed. */
function leftovers(dest, keep) {
  const out = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === '.build' || entry.name === 'Package.resolved') continue;
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.isSymbolicLink() || !keep.has(relative(dest, path).split('\\').join('/'))) out.push(path);
    }
  };
  if (existsSync(dest) && !isLink(dest)) walk(dest);
  return out;
}

/** Returns the list of problems (empty when `dest` is byte-identical to `source`). */
export function compare(source, dest) {
  const problems = [];
  if (existsSync(dest) && isLink(dest)) return ['the kit folder is a symbolic link'];
  const files = kitFiles(source);
  for (const f of files) {
    const path = join(dest, f);
    if (!existsSync(path) || isLink(path)) problems.push(`missing ${f}`);
    else if (!readFileSync(path).equals(readFileSync(join(source, f)))) problems.push(`differs ${f}`);
  }
  for (const extra of leftovers(dest, new Set(files))) problems.push(`extra ${relative(dest, extra)}`);
  return problems;
}

function git(repo, ...args) {
  try {
    return execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  } catch {
    throw new Error(`cannot read the git state of ${repo}`);
  }
}

function removeEmptyDirs(dir, root) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) removeEmptyDirs(join(dir, entry.name), root);
  }
  if (dir !== root && readdirSync(dir).length === 0) rmdirSync(dir);
}

export function sync(source, destRepo, { force = false } = {}) {
  const dest = join(destRepo, KIT);
  if (resolve(dest) === resolve(source)) throw new Error('the destination is the source');
  if (!existsSync(join(destRepo, '.git'))) throw new Error(`${destRepo} is not a git checkout`);
  const repoReal = realpathSync(destRepo);
  const inside = (p) => p === repoReal || p.startsWith(repoReal + sep);
  // The kit folder and its parent must be real folders inside the repository.
  for (const part of [join(destRepo, 'apple'), dest]) {
    if (existsSync(part) && isLink(part)) throw new Error(`${relative(destRepo, part)} is a symbolic link`);
  }
  if (existsSync(dest) && !inside(realpathSync(dest))) throw new Error('the kit folder resolves outside the repository');
  if (!force) {
    const branch = git(destRepo, 'rev-parse', '--abbrev-ref', 'HEAD');
    if (branch === 'main' || branch === 'master') throw new Error(`${destRepo} is on ${branch}: use a branch (or --force)`);
    if (git(destRepo, 'status', '--porcelain', '--', KIT)) throw new Error(`${KIT} has uncommitted changes in ${destRepo} (or --force)`);
  }
  const files = kitFiles(source);
  const destReal = existsSync(dest) ? realpathSync(dest) : null;
  mkdirSync(dest, { recursive: true });
  const kitReal = realpathSync(dest);
  if (!inside(kitReal) || (destReal && destReal !== kitReal)) throw new Error('the kit folder resolves outside the repository');
  for (const f of files) {
    // A stray link on the way (a folder or the file itself) is removed, never written through.
    const parts = f.split('/');
    let at = dest;
    for (const [i, part] of parts.entries()) {
      at = join(at, part);
      if (isLink(at)) unlinkSync(at);
      if (i < parts.length - 1) mkdirSync(at, { recursive: true });
    }
    const target = join(dest, f);
    if (!realpathSync(dirname(target)).startsWith(kitReal)) throw new Error(`${f} would be written outside the kit folder`);
    copyFileSync(join(source, f), target);
  }
  for (const extra of leftovers(dest, new Set(files))) rmSync(extra, { force: true });
  removeEmptyDirs(dest, dest);
  return compare(source, dest);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const check = args.includes('--check');
  const force = args.includes('--force');
  const roots = args.filter((a) => !a.startsWith('--')).map((a) => resolve(a));
  if (roots.length === 0) {
    console.error('usage: node apple/tools/sync-watch-kit.mjs [--check] [--force] <repo-root>...');
    process.exit(2);
  }
  if (manifestOf(SOURCE) !== readFileSync(join(SOURCE, 'MANIFEST.sha256'), 'utf8')) {
    console.error('The source kit does not match its MANIFEST.sha256: run `node apple/WatchKit/verify.mjs --write` first.');
    process.exit(1);
  }
  let bad = 0;
  for (const root of roots) {
    let problems;
    try {
      problems = check ? compare(SOURCE, join(root, KIT)) : sync(SOURCE, root, { force });
    } catch (e) {
      problems = [String(e.message ?? e)];
    }
    console.log(`${problems.length ? 'FAIL' : 'ok  '} ${root}${problems.length ? '\n  ' + problems.join('\n  ') : ''}`);
    bad += problems.length ? 1 : 0;
  }
  process.exit(bad ? 1 : 0);
}
