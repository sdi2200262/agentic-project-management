/**
 * Remove Command Module
 *
 * Handles 'apm remove' command for removing assistants from installation.
 *
 * @module src/commands/remove
 */

import { CLI_VERSION } from '../core/constants.js';
import { CLIError } from '../core/errors.js';
import { getInstalledFiles, readMetadata, writeMetadata, getAssistantNames, sessionPaths, sessionCommand } from '../core/metadata.js';
import { formatAssistant, formatAssistantList } from '../core/assistants.js';
import { removeInstalledFiles, validateInstalledFileRemoval, workspaceChangeDetails, sessionDetails, instructionFileChanges } from '../services/cleanup.js';
import { selectPrompt, confirmDestructiveAction } from '../ui/prompts.js';
import logger from '../ui/logger.js';

/**
 * Executes the remove command.
 *
 * @param {Object} [options={}] - Command options.
 * @param {string[]} [options.assistant] - Assistant ID(s) to remove.
 * @returns {Promise<void>}
 */
export async function removeCommand(options = {}) {
  const { assistant: assistantArgs, force = false } = options;

  logger.clearAndBanner();

  // Must be initialized
  const roots = await sessionPaths(options);
  const { workspaceRoot, sessionParent, sessionDir } = roots;
  const metadata = await readMetadata(sessionParent);
  if (!metadata) {
    throw CLIError.notInitialized(sessionCommand('init', roots));
  }

  if (!metadata.assistants.length) {
    logger.info('This session has no recorded installation targets.');
    return;
  }

  const names = getAssistantNames(metadata);
  const label = id => formatAssistant(id, names[id]);

  // Determine which assistants to remove
  let assistantIds;
  let skipped = [];
  if (assistantArgs && assistantArgs.length > 0) {
    assistantIds = [];
    for (const arg of new Set(assistantArgs)) {
      if (!metadata.assistants.includes(arg)) {
        skipped.push(arg);
        continue;
      }
      assistantIds.push(arg);
    }
    if (!assistantIds.length) {
      logger.error(`None of the specified targets are recorded for this session. Recorded targets: ${formatAssistantList(metadata.assistants, names)}`);
      return;
    }
  } else {
    const choices = metadata.assistants.map(id => ({ name: label(id), value: id }));
    const header = `Recorded targets for ${metadata.releaseVersion}`;
    const selected = await selectPrompt({
      message: 'Select an installation target to remove:',
      choices,
      header,
      hint: 'Pass -a <id> to choose the target and -f to remove it without confirmation.'
    });
    assistantIds = [selected];
  }

  const files = await validateInstalledFileRemoval(workspaceRoot, getInstalledFiles(metadata), assistantIds);
  const actions = files.size
    ? workspaceChangeDetails(workspaceRoot, sessionDir, metadata)
    : [`APM session directory: ${sessionDir}`, ...sessionDetails(metadata)];
  actions.push(`Remove targets from session metadata: ${formatAssistantList(assistantIds, names)}`);
  if (files.size) actions.push(instructionFileChanges('Delete instruction files', files));
  if (!force) {
    if (skipped?.length) {
      actions.push(`Skip targets absent from this session: ${skipped.join(', ')}`);
    }
    if (assistantIds.length === metadata.assistants.length) {
      actions.push('Keep the APM session documents');
    }
    const proceed = await confirmDestructiveAction(actions, 'Remove these targets?', { hint: 'Pass -f to remove without confirmation.' });
    if (!proceed) {
      logger.info('Aborted.');
      return;
    }
  } else if (files.size) {
    logger.warn(actions.join('\n'));
  }
  await removeInstalledFiles(workspaceRoot, files);

  // Update metadata
  const remaining = metadata.assistants.filter(id => !assistantIds.includes(id));
  const remainingFiles = { ...metadata.installedFiles };
  for (const id of assistantIds) {
    delete remainingFiles[id];
  }

  metadata.assistants = remaining;
  metadata.installedFiles = remainingFiles;
  if (metadata.assistantNames) {
    for (const id of assistantIds) delete metadata.assistantNames[id];
  }
  metadata.cliVersion = CLI_VERSION;
  await writeMetadata(metadata, sessionParent);

  for (const id of skipped) {
    logger.error(`Skipped '${id}'. This session does not record that target.`);
  }
  if (remaining.length === 0) {
    logger.success('Removed all installation targets from the selected session.');
    logger.info(`Run ${sessionCommand('archive', roots)} to archive the session, or ${sessionCommand('add', roots)} to add targets.`);
  } else {
    logger.success(`Removed ${formatAssistantList(assistantIds, names)} from the selected session. ${logger.plural(remaining.length, 'installation target')} remaining.`);
  }
}

export default removeCommand;
