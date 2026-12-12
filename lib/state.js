'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { naturalCompare } = require('./util');

const EXERCISES_DIR = 'exercises';
const STATE_FILE = '.rustlings-state.txt';
const SKIP_DIRS = new Set(['node_modules', 'target', '.git', 'vendor', 'dist', 'build']);

function isDirectory(target) {
  try {
    return fs.statSync(target).isDirectory();
  } catch {
    return false;
  }
}

/** A rustlings workspace always has `exercises/` next to its `Cargo.toml`. */
function looksLikeRustlingsRoot(dir) {
  if (!dir) return false;
  try {
    return isDirectory(path.join(dir, EXERCISES_DIR)) && fs.existsSync(path.join(dir, 'Cargo.toml'));
  } catch {
    return false;
  }
}

/** Reads `exercises/<section>/<name>.rs` into sections, exercises and lookup maps. */
function scanWorkspace(root) {
  const empty = { root, sections: [], exercises: [], byName: new Map(), byFile: new Map() };
  if (!root) return empty;

  const exercisesRoot = path.join(root, EXERCISES_DIR);
  let entries = [];
  try {
    entries = fs.readdirSync(exercisesRoot, { withFileTypes: true });
  } catch {
    return empty;
  }

  const sections = [];
  const exercises = [];
  const byName = new Map();
  const byFile = new Map();

  const sectionDirs = entries
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort(naturalCompare);

  for (const sectionName of sectionDirs) {
    const dir = path.join(exercisesRoot, sectionName);
    let files = [];
    try {
      files = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    const list = files
      .filter((file) => file.isFile() && file.name.endsWith('.rs'))
      .map((file) => {
        const filePath = path.join(dir, file.name);
        return {
          name: path.basename(file.name, '.rs'),
          section: sectionName,
          file: filePath,
          relFile: path.join(EXERCISES_DIR, sectionName, file.name),
        };
      })
      .sort((a, b) => naturalCompare(a.name, b.name));

    if (!list.length) continue;
    for (const exercise of list) {
      if (byName.has(exercise.name)) continue;
      byName.set(exercise.name, exercise);
      byFile.set(path.resolve(exercise.file), exercise.name);
      exercises.push(exercise);
    }
    sections.push({ key: sectionName, label: sectionName, exercises: list.filter((ex) => byName.get(ex.name) === ex) });
  }

  return { root, sections, exercises, byName, byFile };
}

/**
 * Parses `.rustlings-state.txt` (rustlings >= 6 writes it, no JSON available):
 *
 *   DON'T EDIT THIS FILE!
 *   <blank>
 *   <pointer: the exercise rustlings would run next>
 *   <blank>
 *   <solved exercise>
 *   <solved exercise>
 *
 * So: first meaningful line is the pointer, every following line is solved.
 */
function parseStateText(text) {
  const entries = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (/^DON'?T\s+EDIT/i.test(line)) continue;
    if (line.startsWith('#')) continue;
    entries.push(line);
  }
  const pointer = entries.length ? entries[0] : null;
  const done = new Set(entries.slice(1));
  return { pointer, done, entries };
}

function readState(root) {
  if (!root) return { pointer: null, done: new Set(), entries: [] };
  try {
    return parseStateText(fs.readFileSync(path.join(root, STATE_FILE), 'utf8'));
  } catch {
    return { pointer: null, done: new Set(), entries: [] };
  }
}

function stateFile(root) {
  return path.join(root || '', STATE_FILE);
}

/** Candidate rustlings folders, cheapest first. Used for the first-run picker. */
function discoverCandidates(extraRoots = []) {
  const home = os.homedir();
  const found = [];
  const seen = new Set();

  const add = (candidate) => {
    if (!candidate) return;
    let resolved;
    try {
      resolved = path.resolve(candidate);
    } catch {
      return;
    }
    if (seen.has(resolved)) return;
    if (!looksLikeRustlingsRoot(resolved)) return;
    seen.add(resolved);
    found.push(resolved);
  };

  for (const root of extraRoots) add(root);
  add(path.join(home, '.rustlings'));
  add(path.join(home, '.rustlings-exercises'));
  add(path.join(home, 'rustlings'));

  const parents = [
    { dir: path.join(home, 'Projects'), deep: true },
    { dir: path.join(home, 'projects'), deep: true },
    { dir: path.join(home, 'code'), deep: true },
    { dir: path.join(home, 'src'), deep: true },
    { dir: path.join(home, 'Documents'), deep: true },
    { dir: home, deep: false },
  ];

  for (const parent of parents) {
    let children = [];
    try {
      children = fs.readdirSync(parent.dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const child of children) {
      if (!child.isDirectory()) continue;
      if (child.name.startsWith('.') || SKIP_DIRS.has(child.name)) continue;
      const childPath = path.join(parent.dir, child.name);
      if (looksLikeRustlingsRoot(childPath)) {
        add(childPath);
        continue;
      }
      if (!parent.deep) continue;
      let grandChildren = [];
      try {
        grandChildren = fs.readdirSync(childPath, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const grandChild of grandChildren) {
        if (!grandChild.isDirectory()) continue;
        if (grandChild.name.startsWith('.') || SKIP_DIRS.has(grandChild.name)) continue;
        add(path.join(childPath, grandChild.name));
      }
    }
  }

  return found;
}

module.exports = {
  EXERCISES_DIR,
  STATE_FILE,
  looksLikeRustlingsRoot,
  scanWorkspace,
  parseStateText,
  readState,
  stateFile,
  discoverCandidates,
  isDirectory,
};
