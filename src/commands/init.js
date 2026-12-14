/**
 * Init Command Module
 *
 * Handles 'apm init' command for official installation.
 * Fresh installs only — shows info and exits for existing installations.
 *
 * @module src/commands/init
 */

import { OFFICIAL_REPO, CLI_VERSION, CLI_MAJOR_VERSION } from '../core/constants.js';
import { CLIError } from '../core/errors.js';
import { createMetadata, writeMetadata, readMetadata, sessionPaths, sessionCommand, checkFreshSession, assertSessionName, sessionLabel } from '../core/metadata.js';
import { fetchOfficialReleases, findReleaseByTag, getLatestRelease, fetchReleaseManifest, getRequiredBundles, parseVersion, assertSplitSupport } from '../services/releases.js';
import { downloadBundles, installBundles } from '../services/extractor.js';
import { assertCompatibleTargets, assistantNamesFromManifest } from '../core/assistants.js';
import * as logger from '../ui/logger.js';
import { chooseInstallation, installationDetails, installationNotes } from '../ui/installation.js';

/**
 * Executes the init command.
 *
 * @param {Object} [options={}] - Command options.
 * @param {string} [options.tag] - Specific release tag to install.
 * @param {string[]} [options.assistant] - Assistant ID(s) to install.
 * @param {boolean} [options.force] - Replace differing instructions without confirmation.
 * @param {string} [options.name] - Session name to record in metadata.
 * @returns {Promise<void>}
 */
export async function initCommand(options = {}) {
  const { tag, assistant: assistantArgs, force = false, name } = options;

  if (name !== undefined) assertSessionName(name);
  if (tag && parseVersion(tag)?.major !== CLI_MAJOR_VERSION) {
    throw CLIError.invalidUsage(`Choose a v${CLI_MAJOR_VERSION}.x template release with --tag.`);
  }


  // Fresh only — show info for existing installations
  const roots = await sessionPaths(options);
  const { workspaceRoot, sessionParent } = roots;
  const command = action => sessionCommand(action, roots);
  const existing = await readMetadata(sessionParent);
  if (existing) {
    const label = sessionLabel(existing);
    const source = existing.source === 'official' ? 'official' : existing.repository;
    logger.warn(`This session is already initialized (${label ? `session ${label}, ` : ''}${source} ${existing.releaseVersion}, ${logger.plural(existing.assistants.length, 'installation target')}).`);
    console.log();
    logger.info(`Run ${command('add')} to add targets, ${command('update')} to update, or ${command('archive')} to archive the session.`);
    return;
  }
  await checkFreshSession(roots);

  // Fetch and filter releases
  const releases = await logger.progress('Fetching releases', fetchOfficialReleases);
  if (!releases.length) {
    throw CLIError.releaseNotFound(`${OFFICIAL_REPO.owner}/${OFFICIAL_REPO.repo}`);
  }

  // Find target release
  let release;
  if (tag) {
    release = releases.find(r => r.tag_name === tag)
      || await findReleaseByTag(`${OFFICIAL_REPO.owner}/${OFFICIAL_REPO.repo}`, tag);
    if (!release) {
      throw CLIError.releaseNotFound(`${OFFICIAL_REPO.owner}/${OFFICIAL_REPO.repo} (tag: ${tag})`);
    }
  } else {
    release = getLatestRelease(releases);
    if (!release) {
      logger.error(`No stable releases found for CLI v${CLI_MAJOR_VERSION}.x`);
      console.log();
      logger.info('Available pre-release versions:');
      for (const r of releases) {
        logger.info(`  ${r.tag_name}`);
      }
      console.log();
      logger.info(`To install a pre-release, run ${command('init')} --tag <tag>.`);
      return;
    }
  }

  // Fetch and validate manifest
  assertSplitSupport(roots, { source: 'official', releaseVersion: release.tag_name });
  const manifest = await logger.progress('Fetching release manifest', () => fetchReleaseManifest(release));
  installationDetails(roots, release.tag_name, { source: 'Official templates' });

  const selection = await chooseInstallation(manifest, { name, force, ids: assistantArgs });
  if (!selection) return;
  const { assistantIds, sessionName } = selection;
  assertCompatibleTargets(manifest, assistantIds);
  const bundles = getRequiredBundles(release, manifest, assistantIds);

  const downloaded = await downloadBundles(bundles);
  const installation = await installBundles(downloaded, workspaceRoot, { sessionParent, force });
  if (!installation) return;

  // Write metadata
  const metadata = createMetadata({
    source: 'official',
    repository: `${OFFICIAL_REPO.owner}/${OFFICIAL_REPO.repo}`,
    releaseVersion: release.tag_name,
    cliVersion: CLI_VERSION,
    assistants: assistantIds,
    assistantNames: assistantNamesFromManifest(manifest, assistantIds),
    ...installation,
    sessionName
  });
  await writeMetadata(metadata, sessionParent);

  if (sessionName) logger.row('Session name', sessionName, 18);
  logger.row('Session ID', metadata.sessionId, 18);
  console.log();
  logger.success('Started a session with official templates.');
  console.log();
  installationNotes(manifest, assistantIds, roots);
}

export default initCommand;
