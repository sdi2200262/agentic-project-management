/**
 * Cleanup Service Module
 *
 * Removes installed files tracked in metadata.
 *
 * @module src/services/cleanup
 */

import fs from 'fs-extra';
import path from 'path';
import { sessionLabel } from '../core/metadata.js';

export async function sameFile(first, second) {
  try {
    const a = await fs.lstat(first, { bigint: true });
    const b = await fs.lstat(second, { bigint: true });
    return a.dev === b.dev && a.ino === b.ino;
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return false;
    throw error;
  }
}

/** A custom bundle may have a separate .APM directory on a case-sensitive volume. */
export async function isSessionPath(cwd, relativePath) {
  const [directory] = relativePath.split('/');
  if (directory === '.apm') return true;
  if (directory.toLowerCase() !== '.apm') return false;
  return sameFile(path.join(cwd, '.apm'), path.join(cwd, directory));
}

async function sharesRetainedEntry(cwd, file, candidates) {
  for (const other of candidates) {
    if (file === other) return true;
    if (!(await sameFile(path.join(cwd, file), path.join(cwd, other)))) continue;

    // Separate hard links can share an inode. Keep only the same directory entry.
    const parent = path.join(cwd, path.dirname(file));
    if (!(await sameFile(parent, path.join(cwd, path.dirname(other))))) continue;
    const name = path.basename(file);
    const otherName = path.basename(other);
    if (name === otherName) return true;
    const names = await fs.readdir(parent);
    if (!names.includes(name) || !names.includes(otherName)) return true;
  }
  return false;
}

function foldedPath(file) {
  return file.normalize('NFD').toUpperCase();
}

/** Keep workspace instruction paths out of Git internals and nested session directories. */
export function checkAssistantPath(relativePath) {
  const segments = relativePath.split(path.sep).map(foldedPath);
  if (segments.includes('.GIT')) {
    throw new Error(`Reserved installation path: ${relativePath}`);
  }
  if (segments.slice(1).includes('.APM')) {
    throw new Error(`Assistant file overlaps a nested APM session directory: ${relativePath}`);
  }
}

/** Check every file selected for removal before changing the installation. */
export async function validateInstalledFileRemoval(cwd, installedFiles, assistantIds = null) {
  const selected = new Set();
  const retained = new Map();
  for (const [id, files] of Object.entries(installedFiles || {})) {
    if (id === '_apm') continue; // Session files are preserved by the archive service.
    for (const file of files) {
      const relative = path.relative(cwd, path.resolve(cwd, file));
      if (!relative || path.isAbsolute(file) || path.isAbsolute(relative) || relative === '..'
        || relative.startsWith('..' + path.sep) || relative.split(path.sep)[0] === '.apm') {
        throw new Error(`Invalid installed file path: ${file}`);
      }
      checkAssistantPath(relative);
      // Older metadata could record a case alias of the session directory under a target.
      if (await isSessionPath(cwd, relative.split(path.sep).join('/'))) continue;
      if (!assistantIds || assistantIds.includes(id)) {
        selected.add(relative);
      } else {
        const key = foldedPath(relative);
        if (!retained.has(key)) retained.set(key, []);
        retained.get(key).push(relative);
      }
    }
  }
  for (const file of selected) {
    const candidates = retained.get(foldedPath(file));
    if (candidates && await sharesRetainedEntry(cwd, file, candidates)) {
      selected.delete(file);
      continue;
    }
    let current = cwd;
    const destination = path.join(cwd, file);
    for (const segment of file.split(path.sep)) {
      current = path.join(current, segment);
      try {
        const stat = await fs.lstat(current);
        if (current === destination ? !stat.isFile() : !stat.isDirectory()) {
          throw new Error(`Cannot remove installed file "${file}": unexpected file type at ${current}`);
        }
      } catch (error) {
        if (error.code === 'ENOENT') {
          selected.delete(file);
          break;
        }
        throw error;
      }
    }
  }
  return selected;
}

/**
 * Rechecks the selected files, removes them, and prunes empty parent directories.
 *
 * @param {string} cwd - Working directory.
 * @param {Set<string>} files - Validated paths to remove.
 */
export async function removeInstalledFiles(cwd, files) {
  const root = path.resolve(cwd);
  const currentFiles = await validateInstalledFileRemoval(root, { selected: files });
  const parents = new Set();

  for (const file of currentFiles) {
    const destination = path.join(root, file);
    try {
      await fs.unlink(destination);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    for (let parent = path.dirname(destination); parent !== root; parent = path.dirname(parent)) {
      parents.add(parent);
    }
  }

  for (const dir of [...parents].sort((a, b) => b.length - a.length)) {
    try {
      await fs.rmdir(dir);
    } catch {
      // Keep directories that still contain files or cannot be removed.
    }
  }
}

/** Session identity line for confirmations, when metadata records it. */
export function sessionDetails(metadata) {
  const label = sessionLabel(metadata);
  return label ? [`Session: ${label}`] : [];
}

export function workspaceChangeDetails(workspaceRoot, sessionDir, metadata) {
  return [
    `Workspace: ${workspaceRoot}`,
    `APM session directory: ${sessionDir}`,
    ...sessionDetails(metadata),
    'Other sessions started in this workspace may use these files.'
  ];
}

export function instructionFileChanges(action, files) {
  return `${action}:\n${Array.from(files, file => `  ${file}`).join('\n')}`;
}

export default { removeInstalledFiles };
