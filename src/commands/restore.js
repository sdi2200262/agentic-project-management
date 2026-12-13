/** Restore workspace instructions from the release recorded in APM session metadata. */
import { assertCompatibleTargets } from '../core/assistants.js';
import { OFFICIAL_REPO } from '../core/constants.js';
import { CLIError } from '../core/errors.js';
import { getRepoSettings } from '../core/config.js';
import { hasActiveDocuments, readMetadata, sessionPaths, sessionCommand } from '../core/metadata.js';
import { fetchReleaseByTag, fetchReleaseManifest, getRequiredBundles, assertSplitSupport } from '../services/releases.js';
import { applyRestore, confirmInstructionReplacement, downloadBundles, inspectRestore } from '../services/extractor.js';
import { confirmSecurityDisclaimer } from '../ui/prompts.js';
import * as logger from '../ui/logger.js';

async function releaseBundles(metadata) {
  const officialRepo = `${OFFICIAL_REPO.owner}/${OFFICIAL_REPO.repo}`;
  if (metadata.source !== 'official' || metadata.repository !== officialRepo) {
    const settings = await getRepoSettings(metadata.repository);
    if (!settings?.skipDisclaimer && !await confirmSecurityDisclaimer()) {
      logger.info('Cancelled.');
      return null;
    }
  }
  const release = await fetchReleaseByTag(metadata.repository, metadata.releaseVersion);
  const manifest = await fetchReleaseManifest(release);
  assertCompatibleTargets(manifest, metadata.assistants);
  const bundles = getRequiredBundles(release, manifest, metadata.assistants);
  return downloadBundles(bundles);
}

export async function restoreCommand(options = {}) {
  const roots = await sessionPaths(options);
  const metadata = await readMetadata(roots.sessionParent);
  if (!metadata) {
    if (await hasActiveDocuments(roots.sessionDir)) {
      throw new Error('Restore needs session metadata.json to identify the release and targets. Recover it for an existing CLI session. For a manual ZIP session, restore the instructions from the original bundle.');
    }
    throw CLIError.notInitialized(sessionCommand('init', roots));
  }
  if (!metadata.assistants.length) {
    logger.info(`This session has no recorded installation targets. Run ${sessionCommand('add', roots)} to add one.`);
    return;
  }
  assertSplitSupport(roots, metadata);
  logger.info(`Checking workspace instructions against ${metadata.repository} ${metadata.releaseVersion}.`);
  const bundles = await releaseBundles(metadata);
  if (!bundles) return;
  const plan = await inspectRestore(bundles, roots.workspaceRoot, roots.sessionParent, metadata.installedFiles, metadata.instructionHashes);
  if (plan.different.length) {
    const paths = plan.different.map(file => file.entryPath);
    if (!await confirmInstructionReplacement({ ...roots, metadata }, paths, { force: options.force, missingCount: plan.missing.length })) {
      logger.info('Cancelled.');
      return;
    }
  }
  await applyRestore(plan);
  const count = plan.missing.length + plan.different.length;
  if (count) logger.success(`Restored ${logger.plural(count, 'instruction file')} in ${roots.workspaceRoot}.`);
  else logger.info('Workspace instructions already match the recorded release.');
}

export default restoreCommand;
