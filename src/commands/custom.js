/**
 * Custom Command Module
 *
 * Handles 'apm custom' command for custom repository installation and repo management.
 *
 * @module src/commands/custom
 */

import { CLI_VERSION } from '../core/constants.js';
import { CLIError } from '../core/errors.js';
import { createMetadata, writeMetadata, readMetadata, sessionPaths, sessionCommand, checkFreshSession, assertSessionName, sessionLabel } from '../core/metadata.js';
import { getCustomRepos, addCustomRepo, removeCustomRepo, getRepoSettings, updateRepoSettings } from '../core/config.js';
import { fetchCustomReleases, findReleaseByTag, fetchReleaseManifest, getRequiredBundles, assertSplitSupport } from '../services/releases.js';
import { downloadBundles, installBundles } from '../services/extractor.js';
import { selectRelease, selectCustomRepo, inputRepository, confirmAction, confirmDestructiveAction, confirmSecurityDisclaimer, isInteractive } from '../ui/prompts.js';
import { assertCompatibleTargets, assistantNamesFromManifest } from '../core/assistants.js';
import { chooseInstallation, installationDetails, installationNotes } from '../ui/installation.js';
import * as logger from '../ui/logger.js';

/**
 * Validates repository format (owner/repo).
 */
function isValidRepoFormat(repo) {
  return /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(repo);
}

/**
 * Executes the custom command.
 *
 * @param {Object} [options={}] - Command options.
 * @param {string} [options.repo] - Repository in owner/repo format.
 * @param {string} [options.tag] - Specific release tag (requires --repo).
 * @param {string[]} [options.assistant] - Assistant ID(s) to install.
 * @param {string[]} [options.addRepo] - Add custom repository(ies).
 * @param {string[]} [options.removeRepo] - Remove custom repository(ies).
 * @param {boolean} [options.list] - List saved custom repositories.
 * @param {boolean} [options.clear] - Clear all saved custom repositories.
 * @param {boolean} [options.force] - Skip destructive action confirmations.
 * @param {string} [options.name] - Session name to record in metadata.
 * @returns {Promise<void>}
 */
export async function customCommand(options = {}) {
  const { repo: repoArg, tag, assistant: assistantArgs, addRepo, removeRepo, list, clear, force = false, name } = options;

  const modes = [addRepo && '--add-repo', removeRepo && '--remove-repo', list && '--list', clear && '--clear'].filter(Boolean);
  if (modes.length > 1) {
    throw CLIError.invalidUsage(`Choose one repository operation. You passed ${logger.list(modes)}.`);
  }
  if (modes.length && (repoArg !== undefined || tag !== undefined || assistantArgs !== undefined || name !== undefined || options.dir !== undefined || options.sessionDir !== undefined)) {
    throw CLIError.invalidUsage(`${modes[0]} manages saved repositories and cannot be combined with session or template options.`);
  }
  if (addRepo) return handleAddRepo(addRepo);
  if (removeRepo) return handleRemoveRepo(removeRepo, force);
  if (list) return handleListRepos();
  if (clear) return handleClearRepos(force);

  if (tag !== undefined && !repoArg) throw CLIError.invalidUsage('Pass --repo when using --tag.');
  if (name !== undefined) assertSessionName(name);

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

  if (!repoArg) logger.info('Choose the GitHub repository that publishes your APM templates.');

  // Determine repository
  let repoString;
  if (repoArg) {
    repoString = repoArg;
  } else {
    const savedRepos = await getCustomRepos();
    if (savedRepos.length > 0) {
      const selected = await selectCustomRepo(savedRepos, {
        header: `Saved repositories`
      });
      repoString = selected || await inputRepository();
    } else {
      repoString = await inputRepository();
    }
  }

  if (!isValidRepoFormat(repoString)) throw new Error('Use owner/repo for a GitHub repository.');
  logger.row('Repository', repoString);

  // Security disclaimer
  const repoSettings = await getRepoSettings(repoString);
  if (!repoSettings?.skipDisclaimer) {
    console.log();
    const accepted = await confirmSecurityDisclaimer();
    if (!accepted) {
      logger.info('Cancelled.');
      return;
    }
  }

  // Fetch releases
  const releases = await logger.progress(`Fetching releases from ${repoString}`, () => fetchCustomReleases(repoString));
  if (!releases.length) {
    throw CLIError.releaseNotFound(repoString);
  }

  // Find target release
  let release;
  if (tag) {
    release = releases.find(r => r.tag_name === tag) || await findReleaseByTag(repoString, tag);
    if (!release) {
      throw CLIError.releaseNotFound(`${repoString} (tag: ${tag})`);
    }
  } else {
    const selectedTag = await selectRelease(releases);
    release = releases.find(r => r.tag_name === selectedTag);
  }

  // Fetch manifest
  const manifest = await logger.progress('Fetching release manifest', () => fetchReleaseManifest(release));

  console.log();
  installationDetails(roots, release.tag_name, { source: repoString });
  const selection = await chooseInstallation(manifest, { name, force, ids: assistantArgs });
  if (!selection) return;
  const { assistantIds, sessionName } = selection;
  assertCompatibleTargets(manifest, assistantIds);
  assertSplitSupport(roots, { source: 'custom', releaseVersion: release.tag_name });
  const bundles = getRequiredBundles(release, manifest, assistantIds);

  const downloaded = await downloadBundles(bundles);
  const installation = await installBundles(downloaded, workspaceRoot, { sessionParent, force });
  if (!installation) return;

  // Write metadata
  const metadata = createMetadata({
    source: 'custom',
    repository: repoString,
    releaseVersion: release.tag_name,
    cliVersion: CLI_VERSION,
    assistants: assistantIds,
    assistantNames: assistantNamesFromManifest(manifest, assistantIds),
    ...installation,
    sessionName
  });
  await writeMetadata(metadata, sessionParent);

  // Offer to save repo (optional, so skipped without a terminal)
  let repoSaved = false;
  if (!repoSettings && isInteractive()) {
    const saveRepo = await confirmAction('Save this repository for future use?', {
      header: `Initialized from ${repoString} — repository is not in your saved list`
    });
    if (saveRepo) {
      await addCustomRepo(repoString);
      const skipDisclaimer = await confirmAction('Skip the trust prompt for this repository next time?');
      if (skipDisclaimer) {
        await updateRepoSettings(repoString, { skipDisclaimer: true });
      }
      repoSaved = true;
    }
  }

  if (sessionName) logger.row('Session name', sessionName, 18);
  logger.row('Session ID', metadata.sessionId, 18);
  console.log();
  logger.success(`Started a session with templates from ${repoString}.`);
  if (repoSaved) logger.info('Repository saved.');
  console.log();
  installationNotes(manifest, assistantIds, roots);
}

// --- Repo management handlers ---

async function handleAddRepo(repos) {
  const invalidRepo = repos.find(repo => !isValidRepoFormat(repo));
  if (invalidRepo !== undefined) {
    throw new Error(`Invalid GitHub repository "${invalidRepo}". Use owner/repo.`);
  }
  for (const repo of repos) {
    const existing = await getCustomRepos();
    if (existing.find(r => r.repo === repo)) {
      logger.warn(`Repository ${repo} is already saved.`);
      continue;
    }
    await addCustomRepo(repo);
    logger.success(`Saved ${repo}.`);
  }
}

async function handleRemoveRepo(repos, force) {
  const existing = await getCustomRepos();
  const missingRepo = repos.find(repo => !existing.some(saved => saved.repo === repo));
  if (missingRepo !== undefined) throw new Error(`Repository "${missingRepo}" is not saved.`);

  if (!force) {
    const actions = repos.map(r => `Remove saved repository: ${r}`);
    const proceed = await confirmDestructiveAction(actions, `Remove these saved repositories?`);
    if (!proceed) {
      logger.info('Cancelled.');
      return;
    }
  }

  for (const repo of new Set(repos)) {
    await removeCustomRepo(repo);
    logger.success(`Removed ${repo} from saved repositories.`);
  }
}

async function handleListRepos() {
  const repos = await getCustomRepos();
  if (!repos.length) {
    logger.info('No saved custom repositories.');
    return;
  }
  logger.info(`Saved custom repositories (${repos.length}):`);
  console.log();
  for (const repo of repos) {
    const skipNote = repo.skipDisclaimer ? ' (disclaimer skipped)' : '';
    logger.info(`  ${repo.repo}${skipNote}`);
  }
}

async function handleClearRepos(force) {
  const repos = await getCustomRepos();
  if (!repos.length) {
    logger.info('No saved custom repositories to clear.');
    return;
  }

  if (!force) {
    const actions = repos.map(r => `Remove saved repository: ${r.repo}`);
    const proceed = await confirmDestructiveAction(actions, `Remove all ${repos.length} repositories?`);
    if (!proceed) {
      logger.info('Cancelled.');
      return;
    }
  }

  for (const repo of repos) {
    await removeCustomRepo(repo.repo);
  }
  logger.success('All custom repositories removed.');
}

export default customCommand;
