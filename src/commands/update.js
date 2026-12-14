/**
 * Update Command Module
 *
 * Handles 'apm update' command for updating installed assistants.
 * Archives the current session, cleans tracked files, re-extracts fresh.
 *
 * @module src/commands/update
 */

import { OFFICIAL_REPO, CLI_VERSION, CLI_MAJOR_VERSION } from '../core/constants.js';
import { CLIError } from '../core/errors.js';
import { getInstalledFiles, readMetadata, writeMetadata, createMetadata, getAssistantNames, sessionPaths, sessionCommand, sessionLabel, templateSource } from '../core/metadata.js';
import { assertCompatibleTargets, formatAssistantList, assistantNamesFromManifest, resolveUpdateTargets } from '../core/assistants.js';
import { fetchOfficialReleases, fetchCustomReleases, getLatestRelease, fetchReleaseManifest, getRequiredBundles, parseVersion, isStableRelease, assertSplitSupport } from '../services/releases.js';
import { downloadBundles, prepareBundleInstall, inspectBundleInstall, applyBundleInstall, assertInstructionChangesApproved } from '../services/extractor.js';
import { assertArchiveName, createArchive, chooseArchiveName } from '../services/archive.js';
import { removeInstalledFiles, validateInstalledFileRemoval, workspaceChangeDetails, instructionFileChanges } from '../services/cleanup.js';
import { back, confirmDestructiveAction, confirmAction, selectRelease, selectPrompt, confirmSecurityDisclaimer, isInteractive } from '../ui/prompts.js';
import { getRepoSettings, addCustomRepo, updateRepoSettings } from '../core/config.js';
import { installationNotes } from '../ui/installation.js';
import * as logger from '../ui/logger.js';
import path from 'path';

/**
 * Executes the update command.
 *
 * @param {Object} [options={}] - Command options.
 * @param {boolean} [options.force] - Skip confirmation prompt.
 * @param {string} [options.name] - Archive folder name for the outgoing session.
 * @returns {Promise<void>}
 */
export async function updateCommand(options = {}) {
  const { force = false, name: archiveName } = options;
  if (archiveName !== undefined) assertArchiveName(archiveName);

  const roots = await sessionPaths(options);
  const { workspaceRoot, sessionParent, sessionDir } = roots;
  const command = action => sessionCommand(action, roots);
  const metadata = await readMetadata(sessionParent);

  if (!metadata) {
    throw CLIError.notInitialized(command('init'));
  }
  if (archiveName !== undefined) await chooseArchiveName(sessionParent, metadata, { name: archiveName });

  logger.row('Current release', metadata.releaseVersion, 17);
  logger.row('Source', templateSource(metadata), 17);
  let release;

  if (metadata.source === 'official') {
    release = await findOfficialUpdate(metadata, command('update'));
  } else {
    release = await findCustomUpdate(metadata, command('update'));
  }

  if (!release) return;
  assertSplitSupport(roots, { source: metadata.source, releaseVersion: release.tag_name });

  // Fetch manifest early to validate assistants before confirmation
  const manifest = await logger.progress('Fetching release manifest', () => fetchReleaseManifest(release));

  // Names from the target release, falling back to those recorded at install
  const names = { ...getAssistantNames(metadata), ...assistantNamesFromManifest(manifest) };

  // Check if any current assistants exist in the target release
  const { ids: survivingAssistants, dropped: droppedAssistants, migrations, sources } = resolveUpdateTargets(metadata.assistants, manifest);
  if (!survivingAssistants.length) {
    const available = formatAssistantList(manifest.assistants.map(a => a.id), names);
    const install = metadata.source === 'official' ? 'init' : 'custom';
    logger.error(`None of your installation targets (${formatAssistantList(metadata.assistants, names)}) are available in ${release.tag_name}.`);
    logger.info(`Available in ${release.tag_name}: ${available}`);
    logger.info(`Archiving keeps workspace instructions. If you want to remove old targets, run ${command('remove')} before archiving. Other sessions may use those files.`);
    logger.info(`Run ${command('archive')} and then ${command(install)} to install different targets.`);
    if (install === 'custom') logger.info(`Use the recorded custom repository (${metadata.repository}) for the new install.`);
    return;
  }

  assertCompatibleTargets(manifest, survivingAssistants, { sources, removeCommand: command('remove') });
  const bundles = getRequiredBundles(release, manifest, survivingAssistants);

  logger.row('New release', release.tag_name, 17);
  console.log();
  logger.info('APM will archive this session and start a new one with the updated templates.');
  let archive = await chooseArchiveName(sessionParent, metadata, { name: archiveName, force });
  const session = sessionLabel(metadata);

  const readyBundles = await downloadBundles(bundles);
  const installPlan = await prepareBundleInstall(readyBundles, workspaceRoot, { sessionParent });
  const inventory = {
    previous: Object.entries(getInstalledFiles(metadata)).flatMap(([id, files]) => id === '_apm' ? [] : files),
    incoming: installPlan.files.filter(file => !file.inApm).map(file => file.entryPath)
  };
  const inspectChanges = async () => {
    const obsoleteFiles = await validateInstalledFileRemoval(workspaceRoot, inventory, ['previous']);
    const replacing = await inspectBundleInstall(installPlan, { archiveSession: true, obsoleteFiles });
    return { obsoleteFiles, replacing };
  };
  const { obsoleteFiles, replacing } = await inspectChanges();
  const workspaceActions = replacing.size || obsoleteFiles.size ? workspaceChangeDetails(workspaceRoot, sessionDir, metadata) : [];
  if (replacing.size) workspaceActions.push(instructionFileChanges('Replace instruction files', replacing));
  if (obsoleteFiles.size) workspaceActions.push(instructionFileChanges('Delete obsolete instruction files', obsoleteFiles));

  // Confirm destructive action
  if (!force) {
    const survivingList = formatAssistantList(survivingAssistants, names);

    while (true) {
      const bullets = [
        `Archive ${session ? `session ${session}` : 'APM session documents'} in ${archive.archivePath} and move any linked Git worktrees there`,
        'Clear the active session after archival. Agents must stop writing first.',
        `Install ${release.tag_name} for ${survivingList}`,
        ...workspaceActions
      ];
      if (migrations.length) {
        bullets.push(`Consolidate ${formatAssistantList(migrations.map(m => m.from), names)} into ${formatAssistantList([...new Set(migrations.map(m => m.to))], names)}`);
      }
      if (droppedAssistants.length > 0) {
        bullets.push(`Drop unsupported ${droppedAssistants.length === 1 ? 'installation target' : 'installation targets'}: ${formatAssistantList(droppedAssistants, names)}`);
      }

      const proceed = await confirmDestructiveAction(
        bullets,
        `Update to ${release.tag_name}?`,
        { hint: 'Pass -f to update without confirmation.', canGoBack: archiveName === undefined }
      );
      if (proceed === back) {
        archive = await chooseArchiveName(sessionParent, metadata);
        continue;
      }
      if (!proceed) {
        logger.info('Cancelled.');
        return;
      }
      break;
    }
    const current = await inspectChanges();
    assertInstructionChangesApproved(obsoleteFiles, current.obsoleteFiles);
    assertInstructionChangesApproved(replacing, current.replacing);
  } else if (workspaceActions.length) {
    logger.warn(workspaceActions.join('\n'));
  }

  const archived = await logger.progress('Archiving current session', () => createArchive(sessionParent, { reason: 'update', name: archive.name, expectedMetadata: metadata }));

  let newMetadata;
  try {
    await removeInstalledFiles(workspaceRoot, obsoleteFiles);

    // Extract new bundles for all assistants
    const installation = await applyBundleInstall(installPlan);

    // Write fresh metadata
    newMetadata = createMetadata({
      source: metadata.source,
      repository: metadata.repository,
      releaseVersion: release.tag_name,
      cliVersion: CLI_VERSION,
      assistants: survivingAssistants,
      assistantNames: assistantNamesFromManifest(manifest, survivingAssistants),
      ...installation
    });
    await writeMetadata(newMetadata, sessionParent);
  } catch (error) {
    const worktreePaths = archived.worktrees.map(worktree => worktree.to).join(', ');
    const worktreeDetails = worktreePaths ? ` Linked worktrees are at ${worktreePaths}.` : '';
    const setup = command(metadata.source === 'official' ? 'init' : 'custom');
    const repoHint = metadata.source === 'custom' ? ` Set --repo to ${metadata.repository}.` : '';
    throw new Error(`Previous session preserved at ${archived.archivePath}.${worktreeDetails} The new installation failed: ${error.message}. Workspace instructions may be partially updated. Move any incomplete active session files aside, keep the archives, then run ${setup}. Set --tag to ${release.tag_name}.${repoHint}`);
  }

  // Offer to save custom repo if not already saved (optional, so skipped without a terminal)
  if (metadata.source === 'custom' && isInteractive()) {
    const repoSettings = await getRepoSettings(metadata.repository);
    if (!repoSettings) {
      const saveRepo = await confirmAction('Save this repository for future use?', {
        header: `Updated to ${release.tag_name} — repository ${metadata.repository} is not in your saved list`
      });
      if (saveRepo) {
        await addCustomRepo(metadata.repository);
        const skipDisclaimer = await confirmAction('Skip the trust prompt for this repository next time?');
        if (skipDisclaimer) {
          await updateRepoSettings(metadata.repository, { skipDisclaimer: true });
        }
      }
    }
  }

  if (migrations.length) {
    logger.info(`Consolidated ${formatAssistantList(migrations.map(m => m.from), names)} into ${formatAssistantList([...new Set(migrations.map(m => m.to))], names)}.`);
  }
  if (droppedAssistants.length > 0) {
    logger.warn(`Dropped ${logger.plural(droppedAssistants.length, 'installation target')} not in ${release.tag_name}: ${formatAssistantList(droppedAssistants, names)}`);
  }
  logger.success(`Started a session with ${release.tag_name} for ${formatAssistantList(survivingAssistants, names)}.`);
  console.log();
  if (archived.worktrees.length) {
    logger.info(`Preserved ${logger.plural(archived.worktrees.length, 'linked worktree')}:`);
    for (const worktree of archived.worktrees) {
      logger.info(`  ${path.relative(workspaceRoot, worktree.from)} → ${path.relative(workspaceRoot, worktree.to)}${worktree.unfinished ? ' (unfinished work)' : ''}`);
    }
  }
  logger.info(`Your previous session is in ${path.relative(workspaceRoot, archived.archivePath)}.`);
  logger.row('Session ID', newMetadata.sessionId);
  console.log();
  installationNotes(manifest, survivingAssistants, roots);
}

/**
 * Finds an available official update.
 * Prefers stable over pre-release, but checks for newer pre-release
 * if currently on one and no stable update exists.
 */
async function findOfficialUpdate(metadata, updateCommand) {
  const releases = await logger.progress('Fetching releases', () => fetchOfficialReleases());

  if (!releases.length) {
    throw CLIError.releaseNotFound(`${OFFICIAL_REPO.owner}/${OFFICIAL_REPO.repo}`);
  }

  const currentRelease = releases.find(r => r.tag_name === metadata.releaseVersion);
  const currentDate = currentRelease?.published_at || currentRelease?.created_at || '';
  const currentVersion = parseVersion(metadata.releaseVersion);
  const latest = getLatestRelease(releases);

  const onPrerelease = !!currentVersion?.prereleaseLabel;

  // Check for stable update
  const newerStable = (latest && latest.tag_name !== metadata.releaseVersion &&
    (latest.published_at || latest.created_at || '') > currentDate) ? latest : null;

  // If on a pre-release, prompt before switching to anything
  if (onPrerelease) {
    const newerPrereleases = releases
      .filter(r => !isStableRelease(r) && r.tag_name !== metadata.releaseVersion)
      .filter(r => (r.published_at || r.created_at || '') > currentDate);

    const newestPrerelease = newerPrereleases.length
      ? newerPrereleases.reduce((a, b) =>
          (b.published_at || b.created_at || '') > (a.published_at || a.created_at || '') ? b : a
        )
      : null;

    console.log();
    // Nothing available
    if (!newerStable && !newestPrerelease) {
      logger.info(`Already on the latest pre-release (${metadata.releaseVersion}).`);
      if (!latest) {
        logger.info(`No stable release available yet for v${CLI_MAJOR_VERSION}.x.`);
      }
      return null;
    }

    const currentHeader = `Currently on ${metadata.releaseVersion} (pre-release)`;
    const hint = `Run ${updateCommand} in an interactive terminal to choose whether to leave the pre-release.`;

    // Only one option — use a simple confirm
    if (newerStable && !newestPrerelease) {
      const proceed = await confirmAction(`Update to stable release ${newerStable.tag_name}?`, {
        header: currentHeader,
        hint
      });
      return proceed ? newerStable : null;
    }
    if (!newerStable && newestPrerelease) {
      const proceed = await confirmAction(`Update to pre-release ${newestPrerelease.tag_name}?`, {
        header: currentHeader,
        hint
      });
      return proceed ? newestPrerelease : null;
    }

    // Both available — let user pick
    const stableDate = newerStable.published_at || newerStable.created_at || '';
    const prereleaseDate = newestPrerelease.published_at || newestPrerelease.created_at || '';
    const stableIsNewer = stableDate >= prereleaseDate;

    const choices = [
      {
        name: `${newerStable.tag_name} (stable)${stableIsNewer ? ' — newest' : ''}`,
        value: newerStable.tag_name
      },
      {
        name: `${newestPrerelease.tag_name} (pre-release)${!stableIsNewer ? ' — newest' : ''}`,
        value: newestPrerelease.tag_name
      },
      {
        name: 'Cancel',
        value: null
      }
    ];

    const selected = await selectPrompt({
      message: 'Which template release should APM use?',
      choices,
      header: currentHeader,
      hint
    });
    if (!selected) return null;
    return selected === newerStable.tag_name ? newerStable : newestPrerelease;
  }

  // On stable
  if (newerStable) {
    return newerStable;
  }

  console.log();
  if (latest) {
    logger.info(`Already on the latest version (${metadata.releaseVersion}).`);
  } else {
    logger.info(`No stable releases found for v${CLI_MAJOR_VERSION}.x.`);
  }

  return null;
}

/**
 * Finds an available custom update.
 * Lets user select from available releases.
 */
async function findCustomUpdate(metadata, updateCommand) {
  console.log();
  const repoSettings = await getRepoSettings(metadata.repository);
  if (!repoSettings?.skipDisclaimer) {
    const accepted = await confirmSecurityDisclaimer();
    if (!accepted) {
      logger.info('Cancelled.');
      return null;
    }
  }

  const allReleases = await logger.progress(`Fetching releases from ${metadata.repository}`, () => fetchCustomReleases(metadata.repository));

  if (!allReleases.length) {
    throw CLIError.releaseNotFound(metadata.repository);
  }

  // Filter to only releases published after the current one
  const currentRelease = allReleases.find(r => r.tag_name === metadata.releaseVersion);
  const currentDate = currentRelease?.published_at || currentRelease?.created_at || '';
  const newerReleases = currentDate
    ? allReleases.filter(r => {
        const releaseDate = r.published_at || r.created_at || '';
        return releaseDate > currentDate;
      })
    : allReleases.filter(r => r.tag_name !== metadata.releaseVersion);

  if (!newerReleases.length) {
    logger.info(`Already on the latest version (${metadata.releaseVersion}).`);
    return null;
  }

  const header = `Found ${logger.plural(newerReleases.length, 'release')} from ${metadata.repository} newer than ${metadata.releaseVersion}`;
  const selectedTag = await selectRelease(newerReleases, {
    header,
    hint: `Run ${updateCommand} in an interactive terminal to choose the release.`
  });
  return newerReleases.find(r => r.tag_name === selectedTag);
}

export default updateCommand;
