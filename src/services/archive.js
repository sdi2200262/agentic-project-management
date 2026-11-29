/**
 * Archive Service Module
 *
 * Core archival logic for session continuation.
 *
 * @module src/services/archive
 */

import fs from 'fs-extra';
import path from 'path';
import { isDeepStrictEqual } from 'node:util';
import { ARCHIVES_DIR } from '../core/constants.js';
import { CLIError } from '../core/errors.js';
import { readMetadata } from '../core/metadata.js';
import { isInteractive, inputArchiveName } from '../ui/prompts.js';
import { inspectWorktrees, moveWorktree, verifyMovedWorktree, restoreWorktree, removeWorktrees } from './worktrees.js';

/**
 * Generates the next archive directory name for today.
 * Format: session-YYYY-MM-DD-NNN (zero-padded daily counter).
 *
 * @param {string} archivesDir - Absolute path to archives directory.
 * @returns {Promise<string>} Archive directory name.
 */
export async function generateArchiveName(archivesDir) {
  const today = new Date().toISOString().slice(0, 10);
  const prefix = `session-${today}-`;

  let maxCounter = 0;
  if (await fs.pathExists(archivesDir)) {
    const entries = await fs.readdir(archivesDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith(prefix)) {
        const suffix = entry.name.slice(prefix.length);
        const num = /^\d+$/.test(suffix) ? Number(suffix) : NaN;
        if (!isNaN(num) && num > maxCounter) {
          maxCounter = num;
        }
      }
    }
  }

  const counter = String(maxCounter + 1).padStart(3, '0');
  return `${prefix}${counter}`;
}

/**
 * Lists archives with their metadata.
 *
 * @param {string} cwd - Working directory.
 * @returns {Promise<Array<{name: string, metadata: Object}>>} Archives with metadata.
 */
export async function listArchivesWithInfo(cwd) {
  const archivesDir = path.join(cwd, ARCHIVES_DIR);

  if (!await fs.pathExists(archivesDir)) {
    return [];
  }

  const entries = await fs.readdir(archivesDir, { withFileTypes: true });
  const archives = [];

  for (const entry of entries) {
    if (entry.isDirectory()) {
      const metadataPath = path.join(archivesDir, entry.name, 'metadata.json');
      if (await fs.pathExists(metadataPath)) {
        try {
          const metadata = await fs.readJson(metadataPath);
          if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) continue;
          if (metadata.archivedAt !== undefined && typeof metadata.archivedAt !== 'string') continue;
          if (metadata.assistants !== undefined && !Array.isArray(metadata.assistants)) continue;
          archives.push({ name: entry.name, metadata });
        } catch {
          // Skip archives with unreadable metadata
        }
      }
    }
  }

  return archives.sort((a, b) => {
    const dateA = a.metadata.archivedAt || '';
    const dateB = b.metadata.archivedAt || '';
    return dateA.localeCompare(dateB);
  });
}

/**
 * Counts valid archives.
 *
 * @param {string} cwd - Working directory.
 * @returns {Promise<number>} Number of valid archives.
 */
export async function countArchives(cwd) {
  const archives = await listArchivesWithInfo(cwd);
  return archives.length;
}

/** Validate a single archive directory name for creation and deletion. */
export function archivePathFor(cwd, name) {
  if (typeof name !== 'string' || !name || name === '.' || name === '..' || /[\\/\0]/.test(name)) {
    throw new Error('Archive name must be a single directory name.');
  }
  return path.join(cwd, ARCHIVES_DIR, name);
}

/** Default archive folder: sessionName, then sessionId, then the legacy daily counter for older metadata. */
export async function defaultArchiveName(cwd, metadata) {
  return metadata.sessionName || metadata.sessionId || generateArchiveName(path.join(cwd, ARCHIVES_DIR));
}

/** Return why an archive name cannot be used, or null when it is free. */
async function archiveNameProblem(cwd, name) {
  try {
    if (await fs.pathExists(archivePathFor(cwd, name))) return `Archive "${name}" already exists. Pass --name to choose another name.`;
  } catch (error) {
    return error.message;
  }
  return null;
}

/**
 * Chooses the outgoing archive name and refuses an existing folder before any confirmation.
 * Interactive runs without --name or --force can edit the default in a prompt.
 *
 * @returns {Promise<{name: string, archivePath: string}>} Checked archive name and path.
 */
export async function chooseArchiveName(cwd, metadata, { name, force = false } = {}) {
  name ??= !force && isInteractive()
    ? await inputArchiveName(await defaultArchiveName(cwd, metadata), async value => await archiveNameProblem(cwd, value) || true)
    : await defaultArchiveName(cwd, metadata);
  const problem = await archiveNameProblem(cwd, name);
  if (problem) throw CLIError.invalidName(problem);
  return { name, archivePath: archivePathFor(cwd, name) };
}

async function reserveArchive(cwd, requestedName) {
  const archivesDir = path.join(cwd, ARCHIVES_DIR);
  await fs.ensureDir(archivesDir);
  if ((await fs.lstat(archivesDir)).isSymbolicLink()) throw new Error(`Archive directory is a symbolic link: ${archivesDir}`);
  while (true) {
    const name = requestedName || await generateArchiveName(archivesDir);
    const archivePath = archivePathFor(cwd, name);
    try {
      await fs.mkdir(archivePath);
      return archivePath;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      if (requestedName) throw new Error(`Archive "${name}" already exists. Run the command again or choose another name.`);
    }
  }
}

/** Snapshot session records, relocate linked worktrees, then clear active records. */
export async function createArchive(cwd, options = {}) {
  const apmDir = path.join(cwd, '.apm');
  const metadata = await readMetadata(cwd);
  if (!metadata) throw new Error(`Session metadata is missing in ${apmDir}.`);
  if (options.expectedMetadata && !isDeepStrictEqual(metadata, options.expectedMetadata)) {
    throw new Error('Session metadata changed before archival. Run the command again to review the current session.');
  }
  const entries = (await fs.readdir(apmDir)).filter(entry => entry !== 'archives');
  if (entries.some(entry => entry.toLowerCase() === '.git')) {
    throw new Error('The APM session directory contains Git metadata. Keep .apm/ inside the tracking repository before archiving.');
  }
  const worktreesDir = path.join(apmDir, 'worktrees');
  const worktrees = await inspectWorktrees(worktreesDir, { repositoryHint: cwd });
  const archivePath = await reserveArchive(cwd, options.name);
  const moved = [];
  try {
    for (const entry of entries) {
      if (entry !== 'worktrees' && entry !== 'metadata.json') {
        await fs.copy(path.join(apmDir, entry), path.join(archivePath, entry), { overwrite: false, errorOnExist: true });
      }
    }
    for (const worktree of worktrees) {
      const destination = path.join(archivePath, 'worktrees', path.relative(worktreesDir, worktree.from));
      moved.push({ worktree, destination });
      await moveWorktree(worktree, destination);
      await verifyMovedWorktree(worktree, destination);
    }
    const relocations = moved.map(({ worktree, destination }) => ({
      from: worktree.from, to: destination, repository: worktree.repository,
      branch: worktree.branch, unfinished: !!worktree.state.status
    }));
    await fs.writeJson(path.join(archivePath, 'metadata.json'), {
      ...metadata, archivedAt: new Date().toISOString(),
      ...(options.reason ? { reason: options.reason } : {}), archivedWorktrees: relocations
    }, { spaces: 2, flag: 'wx' });
  } catch (error) {
    const failures = [];
    for (const { worktree, destination } of [...moved].reverse()) {
      try {
        const sourceExists = await fs.pathExists(worktree.from);
        const destinationExists = await fs.pathExists(destination);
        if (destinationExists && !sourceExists) await restoreWorktree(worktree, destination);
        else if (destinationExists || !sourceExists) {
          throw new Error('Worktree locations need inspection; automatic rollback would risk overwriting files.');
        }
      } catch (rollbackError) { failures.push(`${worktree.from} -> ${destination}: ${rollbackError.message}`); }
    }
    if (!failures.length) {
      await fs.remove(archivePath);
      throw new Error(`Archive stopped; active session files were kept. ${error.message}`);
    }
    throw new Error(`Archive stopped; active session records were kept and the partial archive remains at ${archivePath}. Inspect and repair these worktree locations: ${failures.join('; ')}. Original error: ${error.message}`);
  }

  // Preservation has succeeded. Keep the archive if clearing active files fails.
  try {
    for (const entry of entries) {
      if (entry !== 'metadata.json') await fs.remove(path.join(apmDir, entry));
    }
    await fs.unlink(path.join(apmDir, 'metadata.json'));
  } catch (error) {
    const worktreePaths = moved.map(({ destination }) => destination).join(', ');
    const worktreeDetails = worktreePaths ? ` Linked worktrees are at ${worktreePaths}.` : '';
    throw new Error(`Session preserved at ${archivePath}.${worktreeDetails} Active session cleanup failed: ${error.message}. Check both session locations before continuing.`);
  }
  return { archivePath, worktrees: moved.map(({ worktree, destination }) => ({ from: worktree.from, to: destination, unfinished: !!worktree.state.status })) };
}

async function inspectDirectory(directory) {
  const stat = await fs.lstat(directory, { bigint: true }).catch(error => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  if (stat && !stat.isDirectory()) throw new Error(`Expected an archive directory at ${directory}`);
  return stat;
}

export async function inspectArchiveDeletion(cwd, name) {
  const archivePath = archivePathFor(cwd, name);
  if (!await inspectDirectory(path.dirname(archivePath))) return null;
  const stat = await inspectDirectory(archivePath);
  if (!stat) return null;
  const worktrees = await inspectWorktrees(path.join(archivePath, 'worktrees'), { allowOtherFiles: true });
  return { name, archivePath, worktrees, device: stat.dev, inode: stat.ino };
}

/** Inspect every archive before confirmation or deletion. */
export async function inspectArchiveDeletions(cwd) {
  const archivesDir = path.join(cwd, ARCHIVES_DIR);
  if (!await inspectDirectory(archivesDir)) return [];
  const entries = await fs.readdir(archivesDir, { withFileTypes: true });
  const plans = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const plan = await inspectArchiveDeletion(cwd, entry.name);
    if (plan) plans.push(plan);
  }
  return plans;
}

/** Recheck the approved archives before removing any of them. */
export async function removeArchives(cwd, plans) {
  for (const plan of plans) {
    const current = await inspectArchiveDeletion(cwd, plan.name);
    if (!current || current.device !== plan.device || current.inode !== plan.inode
      || !isDeepStrictEqual(current.worktrees, plan.worktrees)) {
      throw new Error(`Archive changed during confirmation: ${plan.archivePath}. Run the command again to review it.`);
    }
  }
  try {
    for (const plan of plans) {
      await removeWorktrees(plan.worktrees);
      await fs.remove(plan.archivePath);
    }
  } catch (error) {
    throw new Error(`Archive deletion stopped: ${error.message}. Check the remaining archives in ${path.join(cwd, ARCHIVES_DIR)} and their linked worktrees before retrying.`, { cause: error });
  }
  return plans.length;
}

export default {
  generateArchiveName,
  listArchivesWithInfo,
  countArchives,
  defaultArchiveName,
  chooseArchiveName,
  createArchive,
  inspectArchiveDeletion,
  inspectArchiveDeletions,
  removeArchives
};
