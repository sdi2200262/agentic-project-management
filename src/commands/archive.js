/**
 * Archive Command Module
 *
 * Handles 'apm archive' command for session archival, listing, and management.
 *
 * @module src/commands/archive
 */

import path from 'path';
import { CLIError } from '../core/errors.js';
import { readMetadata, getAssistantNames, sessionPaths, sessionCommand, sessionLabel, templateSource } from '../core/metadata.js';
import { formatAssistantList } from '../core/assistants.js';
import { assertArchiveName, createArchive, planArchive, listArchivesWithInfo, inspectArchiveDeletion, inspectArchiveDeletions, removeArchives } from '../services/archive.js';
import { back, confirmDestructiveAction } from '../ui/prompts.js';
import * as logger from '../ui/logger.js';

/**
 * Executes the archive command.
 *
 * @param {Object} [options={}] - Command options.
 * @param {boolean} [options.list] - List archives instead of creating one.
 * @param {boolean} [options.force] - Skip confirmation prompt.
 * @param {string} [options.name] - Archive folder name for the current session.
 * @param {string} [options.remove] - Archive name to remove.
 * @param {boolean} [options.clear] - Clear all archives.
 * @returns {Promise<void>}
 */
export async function archiveCommand(options = {}) {
  const { list, force = false, name, delete: deleteArchive, clear, dryRun } = options;

  const modes = [
    list && '--list',
    deleteArchive !== undefined && '--delete',
    clear && '--clear',
    dryRun && '--dry-run'
  ].filter(Boolean);
  if (modes.length > 1) {
    throw CLIError.invalidUsage(`Choose one archive operation. You passed ${logger.list(modes)}.`);
  }
  if (name !== undefined && (list || deleteArchive !== undefined || clear)) {
    throw CLIError.invalidUsage('--name applies only when creating or previewing an archive.');
  }
  if (name !== undefined) assertArchiveName(name);
  if (deleteArchive !== undefined) assertArchiveName(deleteArchive);
  const roots = await sessionPaths(options);
  if (list) return listMode(roots.sessionParent);
  if (deleteArchive) return deleteMode(roots.sessionParent, deleteArchive, force);
  if (clear) return clearMode(roots.sessionParent, force);

  return createMode(roots, force, name, dryRun);
}

/**
 * Lists archives with metadata.
 */
async function listMode(sessionParent) {
  const archives = await listArchivesWithInfo(sessionParent);

  if (!archives.length) {
    logger.info('No archives found.');
    return;
  }

  logger.info(`Archives (oldest first)`);
  for (const { name, metadata } of archives) {
    logger.section(name);
    const width = 18;
    if (metadata.sessionId) logger.row('Session ID', metadata.sessionId, width);
    if (metadata.sessionName) logger.row('Session name', metadata.sessionName, width);
    logger.row('Template release', metadata.releaseVersion || 'Unknown', width);
    logger.row('Source', templateSource(metadata), width);
    logger.row('Targets', formatAssistantList(metadata.assistants || [], getAssistantNames(metadata)) || 'Unknown', width);
    logger.row('Archived', metadata.archivedAt || 'Unknown', width);
    if (metadata.archivedWorktrees?.length) logger.row('Worktrees', String(metadata.archivedWorktrees.length), width);
    if (metadata.reason) logger.row('Reason', metadata.reason, width);
  }
}

/**
 * Removes a single archive.
 */
async function deleteMode(sessionParent, name, force) {
  const archive = await inspectArchiveDeletion(sessionParent, name);
  if (!archive) {
    logger.error(`Archive "${name}" not found.`);
    return;
  }

  if (!force) {
    const proceed = await confirmDestructiveAction(
      [`Permanently delete ${archive.archivePath} and all its files`, ...worktreeWarnings(archive.worktrees)],
      'Delete?'
    );
    if (!proceed) {
      logger.info('Cancelled.');
      return;
    }
  }

  await removeArchives(sessionParent, [archive]);
  logger.success(`Deleted archive "${name}".`);
}

/**
 * Clears all archives.
 */
async function clearMode(sessionParent, force) {
  const archives = await inspectArchiveDeletions(sessionParent);

  if (!archives.length) {
    logger.info('No archives to clear.');
    return;
  }

  if (!force) {
    const actions = archives.map(a => `Permanently delete ${a.archivePath} and all its files`);
    actions.push(...worktreeWarnings(archives.flatMap(a => a.worktrees)));
    const proceed = await confirmDestructiveAction(actions, `Delete all ${archives.length} archives?`);
    if (!proceed) {
      logger.info('Cancelled.');
      return;
    }
  }

  const count = await removeArchives(sessionParent, archives);
  logger.success(`Deleted ${logger.plural(count, 'archive')}.`);
}

function worktreeWarnings(worktrees) {
  if (!worktrees.length) return [];
  const warnings = [`Delete ${logger.plural(worktrees.length, 'worktree')} that may not be merged`];
  if (worktrees.some(worktree => worktree.state.status)) {
    warnings.push('Uncommitted changes and untracked or ignored files in these worktrees will also be deleted');
  }
  return warnings;
}

/**
 * Creates an archive and clears the active session metadata.
 */
async function createMode(roots, force, archiveName, dryRun) {
  const { workspaceRoot, sessionParent } = roots;
  const metadata = await readMetadata(sessionParent);
  if (!metadata) {
    throw CLIError.notInitialized(sessionCommand('init', roots));
  }

  const plan = await planArchive(sessionParent, { name: archiveName, force: dryRun || force, expectedMetadata: metadata });
  logger.info(dryRun ? 'Archive preview. No files have changed.' : 'APM will move the active session to the archive path below.');
  console.log();
  logger.row('Session', sessionLabel(metadata) || 'Unnamed', 23);
  logger.row('Archive path', path.relative(workspaceRoot, plan.archivePath) + path.sep, 23);
  const otherFiles = plan.entries.filter(name => name === 'metadata.json' || name === '.gitignore');
  const documents = plan.entries.filter(name => name !== 'worktrees' && !otherFiles.includes(name));
  if (documents.length) logger.row('APM session documents', documents.join(', '), 23);
  if (otherFiles.length) logger.row('Other session files', otherFiles.join(', '), 23);
  for (const { worktree, destination } of plan.moves) {
    logger.row('Worktree move', `${path.relative(workspaceRoot, worktree.from)} → ${path.relative(workspaceRoot, destination)}${worktree.state.status ? ' (unfinished work)' : ''}`, 23);
  }
  console.log();
  logger.info('Workspace instructions and earlier archives stay in place.');
  if (dryRun) return;

  if (!force) {
    logger.warn('Stop all agents working on this session before continuing.');
    const proceed = await confirmDestructiveAction(
      [],
      'Archive this session?', { canGoBack: archiveName === undefined }
    );
    if (proceed === back) return createMode(roots, force, archiveName, dryRun);
    if (!proceed) return logger.info('Cancelled.');
  }
  const { archivePath, worktrees } = await createArchive(sessionParent, { reason: 'archive', name: plan.name, expectedMetadata: metadata });

  console.log();
  logger.success(`Archived the session in ${path.relative(workspaceRoot, archivePath)}.`);
  console.log();
  if (worktrees.length) {
    logger.info(`Preserved ${logger.plural(worktrees.length, 'linked worktree')}.`);
  }
  logger.info(`Start a new session with ${sessionCommand('init', roots)} or ${sessionCommand('custom', roots)}.`);
}

export default archiveCommand;
