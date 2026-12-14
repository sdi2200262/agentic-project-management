/**
 * Remove Command Module
 *
 * Handles 'apm remove' command for removing installation targets.
 *
 * @module src/commands/remove
 */

import { CLI_VERSION } from '../core/constants.js';
import { CLIError } from '../core/errors.js';
import { getInstalledFiles, readMetadata, writeMetadata, getAssistantNames, sessionPaths, sessionCommand } from '../core/metadata.js';
import { formatAssistant, formatAssistantList } from '../core/assistants.js';
import { removeInstalledFiles, validateInstalledFileRemoval, instructionFileChanges } from '../services/cleanup.js';
import { installationDetails } from '../ui/installation.js';
import { back, selectPrompt, confirmDestructiveAction } from '../ui/prompts.js';
import * as logger from '../ui/logger.js';

/**
 * Executes the remove command.
 *
 * @param {Object} [options={}] - Command options.
 * @param {string[]} [options.assistant] - Assistant ID(s) to remove.
 * @returns {Promise<void>}
 */
export async function removeCommand(options = {}) {
  const { assistant: assistantArgs, force = false } = options;

  // Must be initialized
  const roots = await sessionPaths(options);
  const { workspaceRoot, sessionParent } = roots;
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

  installationDetails(roots, metadata.releaseVersion, { metadata, message: 'APM will remove the selected targets’ instructions and keep the session documents.' });

  let assistantIds;
  if (assistantArgs?.length) {
    assistantIds = [...new Set(assistantArgs)];
    for (const id of assistantIds) {
      if (!metadata.assistants.includes(id)) {
        throw new Error(`Unknown target "${id}". Recorded targets: ${metadata.assistants.join(', ')}.`);
      }
    }
  } else {
    const choices = metadata.assistants.map(id => ({ name: label(id), value: id }));
    const selected = await selectPrompt({
      message: 'Which target should APM remove?',
      choices,
      hint: 'Pass -a <id> to choose the target and -f to remove it without confirmation.'
    });
    assistantIds = [selected];
  }

  const files = await validateInstalledFileRemoval(workspaceRoot, getInstalledFiles(metadata), assistantIds);
  logger.row('Remove', assistantIds.join(', '));
  console.log();
  if (files.size) {
    logger.warn('Other sessions in this workspace may use these files.');
    logger.info(instructionFileChanges(`Delete ${logger.plural(files.size, 'instruction file')}`, files));
  } else {
    logger.info('No instruction files will be deleted.');
  }
  if (!force) {
    const question = assistantIds.length === 1 ? 'Remove this target?' : 'Remove these targets?';
    const proceed = await confirmDestructiveAction([], question, { hint: 'Pass -f to remove without confirmation.', canGoBack: !assistantArgs });
    if (proceed === back) return removeCommand(options);
    if (!proceed) return logger.info('Cancelled.');
  }
  console.log();
  await removeInstalledFiles(workspaceRoot, files);

  // Update metadata
  const remaining = metadata.assistants.filter(id => !assistantIds.includes(id));
  const remainingFiles = { ...metadata.installedFiles };
  for (const id of assistantIds) {
    delete remainingFiles[id];
  }

  metadata.assistants = remaining;
  metadata.installedFiles = remainingFiles;
  if (metadata.instructionHashes) {
    const retained = new Set(remaining.flatMap(id => remainingFiles[id] || []));
    for (const file of Object.keys(metadata.instructionHashes)) {
      if (!retained.has(file)) delete metadata.instructionHashes[file];
    }
  }
  if (metadata.assistantNames) {
    for (const id of assistantIds) delete metadata.assistantNames[id];
  }
  metadata.cliVersion = CLI_VERSION;
  await writeMetadata(metadata, sessionParent);

  if (remaining.length === 0) {
    logger.success('Removed all targets from this session.');
    console.log();
    logger.info(`Run ${sessionCommand('archive', roots)} to archive the session, or ${sessionCommand('add', roots)} to add targets.`);
  } else {
    logger.success(`Removed ${formatAssistantList(assistantIds, names)} from this session. ${logger.plural(remaining.length, 'installation target')} remaining.`);
  }
}

export default removeCommand;
