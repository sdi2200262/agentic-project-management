/**
 * Add Command Module
 *
 * Handles 'apm add' command for adding assistants to existing installation.
 *
 * @module src/commands/add
 */

import { CLI_VERSION } from '../core/constants.js';
import { CLIError } from '../core/errors.js';
import { readMetadata, writeMetadata, getInstalledFiles, getAssistantNames, sessionPaths, sessionCommand } from '../core/metadata.js';
import { assertCompatibleTargets, formatAssistantList, assistantNamesFromManifest } from '../core/assistants.js';
import { getRepoSettings } from '../core/config.js';
import { fetchReleaseByTag, fetchReleaseManifest, getRequiredBundles, assertSplitSupport } from '../services/releases.js';
import { downloadBundles, installBundles } from '../services/extractor.js';
import { confirmSecurityDisclaimer } from '../ui/prompts.js';
import * as logger from '../ui/logger.js';
import { chooseInstallation, installationDetails, installationNotes } from '../ui/installation.js';

/**
 * Executes the add command.
 *
 * @param {Object} [options={}] - Command options.
 * @param {string[]} [options.assistant] - Assistant ID(s) to add.
 * @param {boolean} [options.force] - Replace differing instructions without confirmation.
 * @returns {Promise<void>}
 */
export async function addCommand(options = {}) {
  const { assistant: assistantArgs, force = false } = options;

  // Must be initialized
  const roots = await sessionPaths(options);
  const { workspaceRoot, sessionParent } = roots;
  const metadata = await readMetadata(sessionParent);
  if (!metadata) {
    throw CLIError.notInitialized(sessionCommand('init', roots));
  }

  // Security disclaimer for custom installations
  if (metadata.source === 'custom') {
    const repoSettings = await getRepoSettings(metadata.repository);
    if (!repoSettings?.skipDisclaimer) {
      const accepted = await confirmSecurityDisclaimer();
      if (!accepted) {
        logger.info('Cancelled.');
        return;
      }
    }
  }

  // Fetch the same release
  installationDetails(roots, metadata.releaseVersion, { metadata, message: 'APM will install instructions for another target using this session’s template release.' });
  const release = await logger.progress('Fetching release', () => fetchReleaseByTag(metadata.repository, metadata.releaseVersion));
  const manifest = await logger.progress('Fetching release manifest', () => fetchReleaseManifest(release));

  // Only add targets that the session does not already record.
  if (!assistantArgs && manifest.assistants.every(target => metadata.assistants.includes(target.id))) {
    console.log();
    logger.info('This session already records every available target.');
    logger.info(`Run ${sessionCommand('restore', roots)} to restore workspace instructions.`);
    return;
  }

  const names = { ...getAssistantNames(metadata), ...assistantNamesFromManifest(manifest) };
  const selection = await chooseInstallation(manifest, { metadata, ids: assistantArgs });
  if (!selection) {
    if (assistantArgs?.some(id => metadata.assistants.includes(id))) {
      logger.info(`Run ${sessionCommand('restore', roots)} to restore workspace instructions.`);
    }
    return;
  }
  const { assistantIds } = selection;
  assertCompatibleTargets(manifest, [...metadata.assistants, ...assistantIds], {
    installedIds: metadata.assistants,
    removeCommand: sessionCommand('remove', roots)
  });
  assertSplitSupport(roots, metadata);

  const bundles = getRequiredBundles(release, manifest, assistantIds);
  const downloaded = await downloadBundles(bundles);
  const installation = await installBundles(downloaded, workspaceRoot, { sessionParent, skipApm: true, force, metadata });
  if (!installation) return;

  metadata.assistants = [...metadata.assistants, ...assistantIds];
  metadata.assistantNames = { ...getAssistantNames(metadata), ...assistantNamesFromManifest(manifest, assistantIds) };
  metadata.installedFiles = { ...getInstalledFiles(metadata), ...installation.installedFiles };
  metadata.instructionHashes = { ...metadata.instructionHashes, ...installation.instructionHashes };
  metadata.cliVersion = CLI_VERSION;
  await writeMetadata(metadata, sessionParent);

  logger.success(`Installed workspace instructions for ${formatAssistantList(assistantIds, names)}.`);
  console.log();
  installationNotes(manifest, assistantIds, roots);
}

export default addCommand;
