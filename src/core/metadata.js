/**
 * Workspace Metadata Module
 *
 * Manages .apm/metadata.json for tracking installation state.
 *
 * @module src/core/metadata
 */

import fs from 'fs-extra';
import path from 'path';
import { randomBytes } from 'node:crypto';
import { CONFIG_DIR, METADATA_FILE } from './constants.js';
import { CLIError } from './errors.js';

const SESSION_ID_PATTERN = /^\d{4}-\d{2}-\d{2}-[0-9a-f]{6}$/;

/** Check a session name: one directory name, so it is also a valid archive folder name, and not blank. */
export function isSessionName(name) {
  return typeof name === 'string' && !!name.trim() && name !== '.' && name !== '..' && !/[\\/\0]/.test(name);
}

/** Throw unless a session name is valid. */
export function assertSessionName(name) {
  if (!isSessionName(name)) {
    throw CLIError.invalidName(`Session name must be a single directory name: not blank, not "." or "..", and without slashes, backslashes, or null bytes.`);
  }
  return name;
}

/** Generate a stateless session ID: UTC date plus 6 random hex digits. */
export function generateSessionId() {
  return `${new Date().toISOString().slice(0, 10)}-${randomBytes(3).toString('hex')}`;
}

/** Describe a session by ID and name, or return null for metadata without either. */
export function sessionLabel(metadata) {
  const { sessionId, sessionName } = metadata || {};
  if (sessionId && sessionName) return `${sessionId} (${sessionName})`;
  return sessionId || sessionName || null;
}

/** Describe the template source for display: official templates, a custom repository, or unknown. */
export function templateSource(metadata) {
  if (metadata?.source === 'official') return 'Official templates';
  if (typeof metadata?.repository === 'string' && metadata.repository) return metadata.repository;
  if (metadata?.source === 'custom') return 'Custom templates';
  return 'Unknown';
}

// The home directory or its settings directory may itself be a symlink.
async function realPathIfPresent(directory) {
  try {
    return await fs.realpath(directory);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return path.resolve(directory);
  }
}

/** Resolve --session-dir from the invocation directory without following symlinks in the selected path. */
export async function sessionPaths({ dir, sessionDir } = {}) {
  const workspaceRoot = process.cwd();
  if (workspaceRoot.split(path.sep).some(part => part.toLowerCase() === '.apm')) {
    throw new Error('Run APM from the workspace, not inside .apm/.');
  }
  const sessionParent = path.resolve(workspaceRoot, dir ?? sessionDir ?? '.');
  if (dir !== undefined && sessionDir !== undefined && sessionParent !== path.resolve(workspaceRoot, sessionDir)) {
    throw CLIError.invalidUsage('--session-dir and --dir must select the same directory.');
  }
  const home = await realPathIfPresent(path.dirname(CONFIG_DIR));
  const settings = await realPathIfPresent(CONFIG_DIR);
  const fromSettings = path.relative(settings, workspaceRoot);
  if (!fromSettings || (!path.isAbsolute(fromSettings) && fromSettings.split(path.sep)[0] !== '..')) {
    throw new Error('Run APM from a project workspace, not inside ~/.apm/.');
  }
  if (!path.relative(home, workspaceRoot) || !path.relative(home, sessionParent)
    || !path.relative(settings, path.join(sessionParent, '.apm'))) {
    throw new Error('The global APM directory is reserved for settings. Run APM in a project workspace.');
  }
  const relative = path.relative(workspaceRoot, sessionParent);
  const parts = relative.split(path.sep);
  if (path.isAbsolute(relative) || parts[0] === '..' || parts.some(part => ['.git', '.apm'].includes(part.toLowerCase()))) {
    throw new Error('Pass the parent of .apm/ with --session-dir. Use the workspace or a directory inside it, outside .apm/ and .git/.');
  }
  let current = workspaceRoot;
  for (const part of [...parts, '.apm']) {
    current = path.join(current, part);
    try {
      if (!(await fs.lstat(current)).isDirectory()) throw new Error(`Expected a directory at ${current}`);
    } catch (error) {
      if (error.code === 'ENOENT') break;
      throw error;
    }
  }
  return { workspaceRoot, sessionParent, sessionDir: path.join(sessionParent, '.apm') };
}

export function sessionCommand(action, { workspaceRoot, sessionParent }) {
  const relative = path.relative(workspaceRoot, sessionParent).split(path.sep).join('/');
  if (!relative) return `apm ${action}`;
  const argument = /^[a-zA-Z0-9_./-]+$/.test(relative) ? relative : `'${relative.replaceAll("'", "'\\''")}'`;
  return `apm ${action} --session-dir ${argument}`;
}

export async function hasActiveDocuments(sessionDir) {
  try {
    return (await fs.readdir(sessionDir)).some(name => name !== 'archives');
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

export async function checkFreshSession({ sessionDir }) {
  if (await hasActiveDocuments(sessionDir)) {
    throw new Error(`APM session documents already exist in ${sessionDir} without metadata.json. Recover the metadata for an existing CLI session. To retry a failed fresh install, move the partial documents to a safe location before retrying.`);
  }
}

/**
 * Reads the workspace metadata file.
 *
 * @param {string} [cwd=process.cwd()] - Working directory.
 * @returns {Promise<Object|null>} Metadata object or null if not found.
 */
export async function readMetadata(cwd = process.cwd()) {
  const metadataPath = path.join(cwd, METADATA_FILE);

  try {
    if (!(await fs.lstat(path.dirname(metadataPath))).isDirectory()) {
      throw new Error('Expected .apm to be a directory in the workspace');
    }
    if (!(await fs.lstat(metadataPath)).isFile()) {
      throw new Error('Expected a regular metadata file');
    }
    const contents = await fs.readFile(metadataPath, 'utf8');
    const metadata = JSON.parse(contents.replace(/^\uFEFF/, ''));
    if (!Array.isArray(metadata?.assistants) || !metadata.assistants.every(id => typeof id === 'string')
      || !['source', 'repository', 'releaseVersion'].every(key => typeof metadata[key] === 'string' && metadata[key])) {
      throw new Error('Missing or invalid installation fields');
    }
    // Older installations may predate installedFiles.
    const files = metadata.installedFiles;
    if (files !== undefined && (!files || typeof files !== 'object' || Array.isArray(files)
      || !Object.values(files).every(list => Array.isArray(list) && list.every(file => typeof file === 'string')))) {
      throw new Error('Invalid installedFiles list');
    }
    const hashes = metadata.instructionHashes;
    if (hashes !== undefined) {
      const paths = new Set(metadata.assistants.flatMap(id => files?.[id] || []));
      if (!hashes || typeof hashes !== 'object' || Array.isArray(hashes)
        || Object.entries(hashes).some(([file, hash]) => !paths.has(file)
          || typeof hash !== 'string' || !/^[a-f0-9]{64}$/.test(hash))) {
        throw new Error('Invalid instructionHashes in session metadata');
      }
    }
    // Sessions created before CLI 1.0.5 have no identity fields.
    if (metadata.sessionId !== undefined && !(typeof metadata.sessionId === 'string' && SESSION_ID_PATTERN.test(metadata.sessionId))) {
      throw new Error('Invalid sessionId');
    }
    if (metadata.sessionName !== undefined && !isSessionName(metadata.sessionName)) {
      throw new Error('Invalid sessionName');
    }
    return metadata;
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw new Error(`Cannot read installation metadata at ${metadataPath}: ${err.message}`, { cause: err });
  }
}

/**
 * Writes the workspace metadata file.
 *
 * @param {Object} metadata - Metadata object to write.
 * @param {string} [cwd=process.cwd()] - Working directory.
 * @returns {Promise<void>}
 */
export async function writeMetadata(metadata, cwd = process.cwd()) {
  const metadataPath = path.join(cwd, METADATA_FILE);
  await fs.ensureDir(path.dirname(metadataPath));
  await fs.writeJson(metadataPath, metadata, { spaces: 2 });
}

/**
 * Gets the installed files map from metadata.
 *
 * @param {Object} metadata - Metadata object.
 * @returns {Object} Map of assistantId to file paths.
 */
export function getInstalledFiles(metadata) {
  return metadata?.installedFiles || {};
}

/**
 * Gets the assistant display names recorded in metadata.
 * Metadata written before CLI 1.0.3 has none; callers then fall back to known names.
 *
 * @param {Object} metadata - Metadata object.
 * @returns {Object} Map of assistantId to display name.
 */
export function getAssistantNames(metadata) {
  return metadata?.assistantNames || {};
}

/**
 * Creates initial metadata for a new installation.
 *
 * @param {Object} options - Installation options.
 * @param {string} options.source - 'official' or 'custom'.
 * @param {string} options.repository - Repository in owner/repo format.
 * @param {string} options.releaseVersion - Release tag.
 * @param {string[]} options.assistants - Array of assistant IDs.
 * @param {string} options.cliVersion - CLI version that performed the installation.
 * @param {Object} [options.installedFiles={}] - Map of assistantId to file paths.
 * @param {Object} [options.instructionHashes] - SHA-256 by workspace-relative instruction path.
 * @param {Object} [options.assistantNames={}] - Map of assistantId to display name.
 * @param {string} [options.sessionName] - Optional session name, written only when set.
 * @returns {Object} Metadata object with a fresh sessionId.
 */
export function createMetadata({ source, repository, releaseVersion, assistants, cliVersion, installedFiles = {}, instructionHashes, assistantNames = {}, sessionName }) {
  return {
    sessionId: generateSessionId(),
    ...(sessionName ? { sessionName: assertSessionName(sessionName) } : {}),
    source,
    repository,
    releaseVersion,
    cliVersion,
    assistants,
    assistantNames,
    installedFiles,
    instructionHashes,
    installedAt: new Date().toISOString()
  };
}

export default {
  readMetadata,
  writeMetadata,
  getInstalledFiles,
  getAssistantNames,
  createMetadata,
  generateSessionId,
  isSessionName,
  assertSessionName,
  sessionLabel,
  templateSource
};
