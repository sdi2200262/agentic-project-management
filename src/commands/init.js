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
import { selectAssistant, inputSessionName, isInteractive } from '../ui/prompts.js';
import { assertCompatibleTargets, formatAssistant, formatAssistantList, assistantNamesFromManifest } from '../core/assistants.js';
import logger from '../ui/logger.js';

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

  logger.clearAndBanner();
  if (name !== undefined) assertSessionName(name);

  // Fresh only — show info for existing installations
  const roots = await sessionPaths(options);
  const { workspaceRoot, sessionParent } = roots;
  const command = action => sessionCommand(action, roots);
  const existing = await readMetadata(sessionParent);
  if (existing) {
    const label = sessionLabel(existing);
    logger.warn(`This session is already initialized (${label ? `session ${label}, ` : ''}${existing.source} ${existing.releaseVersion}, ${logger.plural(existing.assistants.length, 'installation target')}).`);
    logger.blank();
    logger.info(`Run ${command('add')} to add targets, ${command('update')} to update, or ${command('archive')} to archive the session.`);
    return;
  }
  await checkFreshSession(roots);
  const sessionName = name ?? (!force && isInteractive() ? await inputSessionName() : null);

  // Fetch and filter releases
  let stop = logger.progress('Fetching releases');
  const releases = await fetchOfficialReleases();
  stop();
  if (!releases.length) {
    throw CLIError.releaseNotFound(`${OFFICIAL_REPO.owner}/${OFFICIAL_REPO.repo}`);
  }

  // Find target release
  let release;
  if (tag) {
    // Look the tag up directly so it works beyond the fetched list; keep to this CLI's major version
    if (parseVersion(tag)?.major !== CLI_MAJOR_VERSION) {
      throw CLIError.releaseNotFound(`${OFFICIAL_REPO.owner}/${OFFICIAL_REPO.repo} (tag: ${tag}; this CLI installs v${CLI_MAJOR_VERSION}.x releases)`);
    }
    release = releases.find(r => r.tag_name === tag)
      || await findReleaseByTag(`${OFFICIAL_REPO.owner}/${OFFICIAL_REPO.repo}`, tag);
    if (!release) {
      throw CLIError.releaseNotFound(`${OFFICIAL_REPO.owner}/${OFFICIAL_REPO.repo} (tag: ${tag})`);
    }
  } else {
    release = getLatestRelease(releases);
    if (!release) {
      logger.error(`No stable releases found for CLI v${CLI_MAJOR_VERSION}.x`);
      logger.blank();
      logger.info('Available pre-release versions:');
      for (const r of releases) {
        logger.info(`  ${r.tag_name}`, { indent: true });
      }
      logger.blank();
      logger.info(`To install a pre-release, run ${command('init')} --tag <tag>.`);
      return;
    }
  }

  // Fetch and validate manifest
  stop = logger.progress('Fetching release manifest');
  assertSplitSupport(roots, { source: 'official', releaseVersion: release.tag_name });
  const manifest = await fetchReleaseManifest(release);
  stop();

  // Determine assistants to install
  const assistantList = assistantArgs && assistantArgs.length > 0 ? assistantArgs : null;
  let assistantIds;

  const warnings = [];

  if (assistantList) {
    // Validate all requested assistants
    assistantIds = [];
    for (const arg of new Set(assistantList)) {
      const found = manifest.assistants.find(a => a.id === arg);
      if (!found) {
        const available = formatAssistantList(manifest.assistants.map(a => a.id), assistantNamesFromManifest(manifest));
        warnings.push({ level: 'error', msg: `Installation target '${arg}' not found. Available: ${available}` });
        continue;
      }
      assistantIds.push(arg);
    }
    if (!assistantIds.length) {
      logger.clearAndBanner();
      for (const w of warnings) logger[w.level](w.msg);
      return;
    }
  } else {
    const header = `Found ${logger.plural(manifest.assistants.length, 'installation target')} available in ${release.tag_name}`;
    const selected = await selectAssistant(manifest.assistants, { header });
    assistantIds = [selected];
  }

  assertCompatibleTargets(manifest, assistantIds);
  const bundles = getRequiredBundles(release, manifest, assistantIds);

  const downloaded = await downloadBundles(bundles);
  const installedFiles = await installBundles(downloaded, workspaceRoot, { sessionParent, force });
  if (!installedFiles) return;

  // Write metadata
  const metadata = createMetadata({
    source: 'official',
    repository: `${OFFICIAL_REPO.owner}/${OFFICIAL_REPO.repo}`,
    releaseVersion: release.tag_name,
    cliVersion: CLI_VERSION,
    assistants: assistantIds,
    assistantNames: assistantNamesFromManifest(manifest, assistantIds),
    installedFiles,
    sessionName
  });
  await writeMetadata(metadata, sessionParent);

  for (const w of warnings) logger[w.level](w.msg);
  for (const id of assistantIds) {
    const assistant = manifest.assistants.find(a => a.id === id);
    if (installedFiles[id]) logger.success(`Installed ${formatAssistant(id, assistant.name)}`);
  }
  logger.success('APM initialized!');
  logger.info(`Session ID: ${metadata.sessionId}`);
  if (sessionName) logger.info(`Session name: ${sessionName}`);
  logger.showInstallationNotes(manifest, assistantIds, roots);
  console.log('');
  logger.info('New to APM? The apm-assist skill lets your assistant explain how APM works: https://github.com/sdi2200262/agentic-project-management/tree/main/skills/apm-assist');
}

export default initCommand;
