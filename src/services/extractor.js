/**
 * Bundle Extractor Module
 *
 * Provides ZIP download and extraction functionality.
 *
 * @module src/services/extractor
 */

import fs from 'fs-extra';
import path from 'path';
import AdmZip from 'adm-zip';
import { createHash, randomUUID } from 'node:crypto';
import { checkAssistantPath, isSessionPath, sameFile, workspaceChangeDetails, instructionFileChanges } from './cleanup.js';
import { fetchAsset } from './github.js';
import { CLIError } from '../core/errors.js';
import { confirmDestructiveAction, isInteractive } from '../ui/prompts.js';
import * as logger from '../ui/logger.js';

function digest(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

/** Download every selected bundle before any project files change. */
export async function downloadBundles(bundles) {
  const downloaded = [];
  for (const { assistant, asset } of bundles) {
    const buffer = await logger.progress(`Downloading ${assistant.bundle}`, () => fetchAsset(asset.browser_download_url));
    downloaded.push({ assistant, buffer });
  }
  return downloaded;
}

async function checkDestination(root, relativePath, directory = false, removedFiles, removedDirs) {
  let current = root;
  const destination = path.join(root, relativePath);
  for (const segment of relativePath.split(path.sep)) {
    current = path.join(current, segment);
    const info = await fs.lstat(current).catch(error => {
      if (error.code === 'ENOENT') return null;
      throw error;
    });
    if (!info) return;
    if (removedFiles?.has(current) && info.isFile()) return;
    const expectsDirectory = current !== destination || directory;
    if (expectsDirectory ? !info.isDirectory() : !info.isFile()) {
      if (current === destination && info.isDirectory() && await directoryWillBeRemoved(current, removedFiles, removedDirs)) return;
      throw new Error(`Unexpected file type at ${current}`);
    }
  }
}

async function directoryWillBeRemoved(directory, removedFiles, removedDirs) {
  if (!removedDirs?.has(directory)) return false;
  for (const entry of await fs.readdir(directory)) {
    const child = path.join(directory, entry);
    if (!removedFiles.has(child) && !(await directoryWillBeRemoved(child, removedFiles, removedDirs))) return false;
  }
  return true;
}

/** Route assistant instructions to the workspace and .apm/ entries to the selected directory. */
async function bundleFiles(buffer, workspace, { sessionParent = workspace, skipApm } = {}) {
  const files = [];
  for (const entry of new AdmZip(buffer).getEntries()) {
    if (entry.isDirectory) continue;
    const relative = path.relative(workspace, path.resolve(workspace, entry.entryName));
    const entryPath = relative.split(path.sep).join('/');
    if (!relative || path.isAbsolute(relative) || entryPath === '..' || entryPath.startsWith('../')) {
      logger.warn(`Blocked path traversal entry: ${entry.entryName}`);
      continue;
    }

    const [directory, child] = entryPath.split('/');
    // On volumes with case folding, resolve custom .APM spellings against the APM directory.
    if (!skipApm && directory !== '.apm' && directory.toLowerCase() === '.apm') {
      await checkDestination(sessionParent, '.apm', true);
      await fs.ensureDir(path.join(sessionParent, '.apm'));
    }
    const inApm = await isSessionPath(sessionParent, entryPath);
    if (skipApm && inApm) continue;
    if (inApm) {
      const segments = entryPath.toLowerCase().split('/');
      if (!child || child === 'metadata.json' || (segments[1] === 'metadata.json' && await sameFile(
        path.join(sessionParent, '.apm', 'metadata.json'), path.join(sessionParent, directory, child)
      ))) {
        throw new Error(`Reserved session path: ${entryPath}`);
      }
      if (child === 'archives') continue;
      if (segments[1] === 'archives') {
        const archiveDir = path.join(sessionParent, '.apm', 'archives');
        await checkDestination(sessionParent, path.join('.apm', 'archives'), true);
        await fs.ensureDir(archiveDir);
        if (await sameFile(archiveDir, path.join(sessionParent, directory, child))) continue;
      }
      if (segments.includes('.git')) {
        throw new Error(`Reserved session path: ${entryPath}`);
      }
    } else {
      checkAssistantPath(relative);
    }
    const root = inApm ? sessionParent : workspace;
    files.push({ root, relative, entryPath, inApm, data: entry.getData() });
  }
  return files;
}

/** Replace a single file atomically. Missing-only writes cannot clobber concurrent edits. */
async function writeEntry(file, { missingOnly = false } = {}) {
  const destination = path.join(file.root, file.relative);
  await checkDestination(file.root, file.relative);
  await fs.ensureDir(path.dirname(destination));
  const temp = path.join(path.dirname(destination), `.apm-install-${randomUUID()}`);
  const stat = await fs.stat(destination).catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return null;
  });
  try {
    await fs.writeFile(temp, file.data, { flag: 'wx', mode: stat?.mode });
    if (missingOnly) await fs.link(temp, destination);
    else await fs.rename(temp, destination);
  } finally {
    await fs.remove(temp);
  }
}

/** Decode the selected ZIPs and validate their combined layout. */
export async function prepareBundleInstall(bundles, cwd, { skipApm = false, sessionParent = cwd } = {}) {
  const installedFiles = Object.create(null);
  const destinations = new Map();
  try {
    for (const { assistant, buffer } of bundles) {
      const entries = await bundleFiles(buffer, cwd, { skipApm, sessionParent });
      installedFiles[assistant.id] = [];
      if (!skipApm) installedFiles._apm = [];
      for (const file of entries) {
        const owner = file.inApm ? '_apm' : assistant.id;
        installedFiles[owner].push(file.entryPath);
        const destination = path.join(file.root, file.relative);
        const previous = destinations.get(destination);
        if (previous && !previous.data.equals(file.data)) {
          throw new Error(`Selected targets provide different contents for ${file.entryPath}. Choose compatible targets.`);
        }
        destinations.set(destination, file);
      }
      skipApm = true;
    }
    for (const destination of destinations.keys()) {
      let parent = path.dirname(destination);
      while (parent !== path.dirname(parent)) {
        if (destinations.has(parent)) throw new Error(`Bundle paths require both a file and directory at ${parent}`);
        parent = path.dirname(parent);
      }
    }
  } catch (error) {
    throw CLIError.extractionFailed('bundle', error.message);
  }
  const files = [...destinations.values()];
  const instructionHashes = Object.fromEntries(files.filter(file => !file.inApm)
    .map(file => [file.entryPath, digest(file.data)]));
  return { files, installedFiles, instructionHashes, workspaceRoot: cwd, sessionDir: path.join(sessionParent, '.apm') };
}

/** Validate destinations and identify changed instructions before writing. */
export async function inspectBundleInstall(plan, { archiveSession = false, obsoleteFiles = [] } = {}) {
  const removedFiles = new Set(Array.from(obsoleteFiles, file => path.join(plan.workspaceRoot, file)));
  const removedDirs = new Set();
  for (const file of removedFiles) {
    for (let parent = path.dirname(file); parent !== plan.workspaceRoot; parent = path.dirname(parent)) {
      removedDirs.add(parent);
    }
  }

  const replacing = new Set();
  for (const file of plan.files) {
    if (archiveSession && file.inApm) continue;
    await checkDestination(file.root, file.relative, false, removedFiles, removedDirs);
    if (file.inApm) continue;
    const existing = await fs.readFile(path.join(file.root, file.relative)).catch(error => {
      if (['ENOENT', 'ENOTDIR', 'EISDIR'].includes(error.code)) return null;
      throw error;
    });
    if (existing && !existing.equals(file.data)) replacing.add(file.relative);
  }
  return replacing;
}

export async function applyBundleInstall({ files, installedFiles, instructionHashes }) {
  try {
    for (const file of files) {
      if (!file.inApm && (await readInstructionDestination(file))?.equals(file.data)) continue;
      await writeEntry(file);
    }
  } catch (error) {
    throw CLIError.extractionFailed('bundle', error.message);
  }
  return { installedFiles, instructionHashes };
}

export async function confirmInstructionReplacement({ workspaceRoot, sessionDir, metadata }, paths, { force, missingCount = 0 } = {}) {
  const actions = workspaceChangeDetails(workspaceRoot, sessionDir, metadata);
  const differing = [...paths];
  if (missingCount) actions.push(`Restore ${logger.plural(missingCount, 'missing instruction file')}`);
  actions.push(instructionFileChanges(`Replace ${logger.plural(differing.length, 'differing instruction file')}`, differing));
  if (force || !isInteractive()) logger.warn(actions.join('\n'));
  return force || await confirmDestructiveAction(actions, 'Replace existing APM instruction files?');
}

export function assertInstructionChangesApproved(approved, current) {
  if ([...current].some(file => !approved.has(file))) {
    throw new Error('Additional instruction files would now change. Run the command again to review them.');
  }
}

/** Returns null when the user declines replacements. */
export async function installBundles(bundles, cwd, { force = false, metadata, ...options } = {}) {
  const plan = await prepareBundleInstall(bundles, cwd, options);
  for (const [file, hash] of Object.entries(plan.instructionHashes)) {
    if (metadata?.instructionHashes?.[file] && metadata.instructionHashes[file] !== hash) {
      throw new Error(`The new target requires a different version of ${file}. Choose compatible targets.`);
    }
  }
  const replacing = await inspectBundleInstall(plan);
  if (replacing.size) {
    if (!await confirmInstructionReplacement({ ...plan, metadata }, replacing, { force })) {
      logger.info('Cancelled.');
      return null;
    }
    if (!force) {
      assertInstructionChangesApproved(replacing, await inspectBundleInstall(plan));
    }
  }
  return applyBundleInstall(plan);
}

async function readInstructionDestination(file) {
  await checkDestination(file.root, file.relative);
  return fs.readFile(path.join(file.root, file.relative)).catch(error => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
}

/** Compare assistant files against the pinned bundles. Later targets own overlapping content. */
export async function inspectRestore(bundles, workspaceRoot, sessionParent, installedFiles, instructionHashes = {}) {
  const expected = new Map();
  for (const { assistant, buffer } of bundles) {
    const recorded = installedFiles?.[assistant.id];
    const paths = recorded && new Set(recorded);
    const files = await bundleFiles(buffer, workspaceRoot, { sessionParent, skipApm: true });
    for (const file of files) {
      if (paths && !paths.delete(file.entryPath)) continue;
      expected.set(file.entryPath, file);
    }
    if (paths?.size) {
      throw new Error(`Recorded paths missing from ${assistant.bundle}: ${[...paths].join(', ')}`);
    }
  }

  for (const [file, hash] of Object.entries(instructionHashes)) {
    if (!expected.has(file) || digest(expected.get(file).data) !== hash) {
      throw new Error(`The downloaded release no longer matches the recorded instructions for ${file}. Check the release source. No files were restored.`);
    }
  }
  const missing = [];
  const different = [];
  const matching = [];
  for (const file of expected.values()) {
    const existing = await readInstructionDestination(file);
    if (existing === null) missing.push(file);
    else if (existing.equals(file.data)) matching.push({ ...file, existing });
    else different.push({ ...file, existing });
  }
  return { missing, different, matching };
}

async function checkRestoreDestination(file) {
  const current = await readInstructionDestination(file);
  const unchanged = file.existing ? current?.equals(file.existing) : current === null;
  if (!unchanged) throw new Error(`Changed during restore: ${file.entryPath}. Run restore again.`);
}

export async function applyRestore({ missing, different, matching }) {
  for (const file of [...missing, ...different, ...matching]) await checkRestoreDestination(file);
  for (const file of missing) await writeEntry(file, { missingOnly: true });
  for (const file of different) {
    await checkRestoreDestination(file);
    await writeEntry(file);
  }
}

/** Verify recorded instruction paths locally. Never follow links outside the workspace. */
export async function verifyInstructions(root, metadata) {
  const results = { matching: [], different: [], missing: [], unverified: [], unknownTargets: [] };
  const paths = new Set();
  for (const id of metadata.assistants) {
    const files = metadata.installedFiles?.[id];
    if (!Array.isArray(files)) results.unknownTargets.push(id);
    else for (const file of files) paths.add(file);
  }
  for (const file of [...paths].sort()) {
    const relative = path.normalize(file);
    if (!file || path.isAbsolute(file) || relative === '.' || relative.split(path.sep).includes('..')
      || relative.split(path.sep)[0] === '.apm') {
      throw new Error(`Invalid instruction path in session metadata: ${file}`);
    }
    checkAssistantPath(relative);
    // Older metadata may record a case alias for an APM session file.
    if (await isSessionPath(root, relative.split(path.sep).join('/'))) continue;
    const bytes = await readInstructionDestination({ root, relative });
    const hash = metadata.instructionHashes?.[file];
    if (bytes === null) results.missing.push(file);
    else if (!hash) results.unverified.push(file);
    else if (digest(bytes) === hash) results.matching.push(file);
    else results.different.push(file);
  }
  return results;
}
