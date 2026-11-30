/**
 * Archive Command Module
 *
 * Handles 'apm archive' command for session archival, listing, and management.
 *
 * @module src/commands/archive
 */

import path from 'path';
import { CLIError } from '../core/errors.js';
import { readMetadata, getAssistantNames, sessionPaths, sessionCommand, sessionLabel } from '../core/metadata.js';
import { formatAssistantList } from '../core/assistants.js';
import { createArchive, listArchivesWithInfo, inspectArchiveDeletion, inspectArchiveDeletions, removeArchives, chooseArchiveName } from '../services/archive.js';
import { confirmDestructiveAction } from '../ui/prompts.js';
import logger from '../ui/logger.js';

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
  const { list, force = false, name, delete: deleteArchive, clear } = options;

  logger.clearAndBanner();

  const roots = await sessionPaths(options);
  if (list) return listMode(roots.sessionParent);
  if (deleteArchive) return deleteMode(roots.sessionParent, deleteArchive, force);
  if (clear) return clearMode(roots.sessionParent, force);

  return createMode(roots, force, name);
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

  logger.info(`Archives (${archives.length}), oldest first:`);
  logger.blank();

  const chalk = logger.chalk;

  for (const { name, metadata } of archives) {
    console.log(chalk.bold(name));
    if (metadata.sessionId) console.log(`  Session ID:   ${metadata.sessionId}`);
    if (metadata.sessionName) console.log(`  Session name: ${metadata.sessionName}`);
    console.log(`  Version:      ${metadata.releaseVersion || 'unknown'}`);
    console.log(`  Targets:      ${formatAssistantList(metadata.assistants || [], getAssistantNames(metadata)) || 'unknown'}`);
    console.log(`  Archived:     ${metadata.archivedAt || 'unknown'}`);
    if (metadata.archivedWorktrees?.length) console.log(`  Worktrees:    ${metadata.archivedWorktrees.length} (recorded at archival)`);
    if (metadata.reason) {
      console.log(`  Reason:       ${metadata.reason}`);
    }
    console.log('');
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
      logger.info('Aborted.');
      return;
    }
  }

  await removeArchives(sessionParent, [archive]);
  logger.clearAndBanner();
  logger.success(`Deleted archive: ${name}`);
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
      logger.info('Aborted.');
      return;
    }
  }

  const count = await removeArchives(sessionParent, archives);
  logger.clearAndBanner();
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
async function createMode(roots, force, archiveName) {
  const { workspaceRoot, sessionParent } = roots;
  const metadata = await readMetadata(sessionParent);
  if (!metadata) {
    throw CLIError.notInitialized(sessionCommand('init', roots));
  }

  // Choose and check the archive name before confirmation
  const { name: resolvedName, archivePath: plannedPath } = await chooseArchiveName(sessionParent, metadata, { name: archiveName, force });
  const session = sessionLabel(metadata);

  // Confirm destructive action
  if (!force) {
    const proceed = await confirmDestructiveAction(
      [
        `Archive ${session ? `session ${session}` : 'session records'} in ${plannedPath} and move any linked Git worktrees there`,
        'Clear the active session after archival. Agents must stop writing first.',
        'Keep workspace instructions in place'
      ],
      'Archive this session?'
    );
    if (!proceed) {
      logger.info('Aborted.');
      return;
    }
  }
  const { archivePath, worktrees } = await createArchive(sessionParent, { reason: 'archive', name: resolvedName, expectedMetadata: metadata });

  // Clear content for final output
  logger.clearAndBanner();
  logger.success(`Archived to ${path.relative(workspaceRoot, archivePath)}`);
  if (worktrees.length) {
    logger.info(`Preserved ${logger.plural(worktrees.length, 'worktree')}; they remain attached to their source repositories.`);
    for (const worktree of worktrees) logger.info(`${worktree.from} -> ${worktree.to}${worktree.unfinished ? ' (unfinished work)' : ''}`);
  }
  logger.info(`To start a new session here, run ${sessionCommand('init', roots)} or ${sessionCommand('custom', roots)}.`);
}

export default archiveCommand;
