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
import { assertCompatibleTargets, formatAssistant, formatAssistantList, assistantNamesFromManifest } from '../core/assistants.js';
import { getRepoSettings } from '../core/config.js';
import { fetchReleaseByTag, fetchReleaseManifest, getRequiredBundles, assertSplitSupport } from '../services/releases.js';
import { downloadBundles, installBundles } from '../services/extractor.js';
import { selectAssistant, confirmSecurityDisclaimer } from '../ui/prompts.js';
import logger from '../ui/logger.js';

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

  logger.clearAndBanner();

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
        logger.info('Aborted.');
        return;
      }
    }
  }

  // Fetch the same release
  const stop = logger.progress('Fetching release manifest');
  const release = await fetchReleaseByTag(metadata.repository, metadata.releaseVersion);
  const manifest = await fetchReleaseManifest(release);
  stop();

  // Only add targets that the session does not already record.
  const newTargets = manifest.assistants.filter(target => !metadata.assistants.includes(target.id));

  if (!newTargets.length) {
    logger.info('The session already records every available installation target.');
    logger.info(`Run ${sessionCommand('restore', roots)} to reinstall the recorded targets in this workspace.`);
    return;
  }

  // Determine which assistants to add
  const names = { ...getAssistantNames(metadata), ...assistantNamesFromManifest(manifest) };
  const warnings = [];
  let assistantIds;
  if (assistantArgs && assistantArgs.length > 0) {
    assistantIds = [];
    for (const arg of new Set(assistantArgs)) {
      if (metadata.assistants.includes(arg)) {
        warnings.push({ level: 'warn', msg: `${formatAssistant(arg, names[arg])} is already recorded for this session.` });
        continue;
      }
      const found = newTargets.find(target => target.id === arg);
      if (!found) {
        const available = formatAssistantList(newTargets.map(target => target.id), names);
        warnings.push({ level: 'error', msg: `Installation target '${arg}' not found. Available: ${available}` });
        continue;
      }
      assistantIds.push(arg);
    }
    if (!assistantIds.length) {
      logger.clearAndBanner();
      for (const w of warnings) logger[w.level](w.msg);
      if (assistantArgs.some(id => metadata.assistants.includes(id))) {
        logger.info(`Run ${sessionCommand('restore', roots)} to reinstall the recorded targets in this workspace.`);
      }
      return;
    }
  } else {
    const header = `Targets available to add from ${metadata.releaseVersion}`;
    const selected = await selectAssistant(newTargets, { header });
    assistantIds = [selected];
  }

  assertCompatibleTargets(manifest, [...metadata.assistants, ...assistantIds], {
    installedIds: metadata.assistants,
    removeCommand: sessionCommand('remove', roots)
  });
  assertSplitSupport(roots, metadata);

  const bundles = getRequiredBundles(release, manifest, assistantIds);
  const downloaded = await downloadBundles(bundles);
  const addedFiles = await installBundles(downloaded, workspaceRoot, { sessionParent, skipApm: true, force, metadata });
  if (!addedFiles) return;

  metadata.assistants = [...metadata.assistants, ...assistantIds];
  metadata.assistantNames = { ...getAssistantNames(metadata), ...assistantNamesFromManifest(manifest, assistantIds) };
  metadata.installedFiles = { ...getInstalledFiles(metadata), ...addedFiles };
  metadata.cliVersion = CLI_VERSION;
  await writeMetadata(metadata, sessionParent);

  for (const w of warnings) logger[w.level](w.msg);
  logger.success(`Added ${formatAssistantList(assistantIds, names)} to the selected session.`);
  logger.showInstallationNotes(manifest, assistantIds, roots);
}

export default addCommand;
