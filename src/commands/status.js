/**
 * Status Command Module
 *
 * Handles 'apm status' command for displaying installation state.
 *
 * @module src/commands/status
 */

import fs from 'fs-extra';
import path from 'path';
import { readMetadata, getInstalledFiles, getAssistantNames, sessionPaths, sessionCommand, hasActiveDocuments } from '../core/metadata.js';
import { formatAssistant } from '../core/assistants.js';
import { countArchives } from '../services/archive.js';
import logger from '../ui/logger.js';

/**
 * Most missing files listed per assistant before the rest are summarized.
 */
const MAX_MISSING_SHOWN = 10;

/**
 * Executes the status command.
 *
 * @returns {Promise<void>}
 */
export async function statusCommand(options = {}) {
  logger.clearAndBanner();

  const roots = await sessionPaths(options);
  const { workspaceRoot, sessionParent, sessionDir } = roots;
  const command = action => sessionCommand(action, roots);
  logger.info(`APM session directory: ${sessionDir}`);
  logger.info(`Workspace: ${workspaceRoot}`);
  const metadata = await readMetadata(sessionParent);

  if (!metadata) {
    logger.info('No CLI metadata for this session.');
    const archiveCount = await countArchives(sessionParent);
    if (archiveCount > 0) {
      logger.info(`${logger.plural(archiveCount, 'archived session')} found. Run ${command('archive -l')} to list them.`);
    }
    if (await hasActiveDocuments(sessionDir)) {
      logger.info('Session documents are present. Manual ZIP sessions can use them directly. For an existing CLI session, recover metadata.json before running restore.');
    } else {
      logger.info(`Run ${command('init')} to start a new session.`);
    }
    return;
  }

  const chalk = logger.chalk;

  console.log(chalk.cyan.bold('Session metadata'));
  if (metadata.sessionId) console.log(`  Session ID: ${metadata.sessionId}`);
  if (metadata.sessionName) console.log(`  Session name: ${metadata.sessionName}`);
  console.log(`  Source: ${metadata.source}`);
  console.log(`  Template repository: ${metadata.repository}`);
  console.log(`  Expected release: ${metadata.releaseVersion}`);
  if (metadata.cliVersion) console.log(`  Recorded CLI version: ${metadata.cliVersion}`);
  if (metadata.installedAt) console.log(`  Session initialized: ${metadata.installedAt}`);
  console.log('');

  console.log(chalk.cyan.bold('Recorded installation targets'));
  const installedFiles = getInstalledFiles(metadata);
  if (!metadata.assistants.length) {
    console.log(`  none (run ${command('add')} to add one)`);
  }
  const names = getAssistantNames(metadata);
  let missingFiles = false;
  for (const id of metadata.assistants) {
    const label = formatAssistant(id, names[id]);
    const files = installedFiles[id];
    if (!Array.isArray(files)) {
      console.log(`  ${label}: no file list recorded`);
      continue;
    }
    const missing = [];
    for (const file of files) {
      if (!(await fs.pathExists(path.join(workspaceRoot, file)))) missing.push(file);
    }
    if (missing.length) {
      missingFiles = true;
      console.log(`  ${label}: ${logger.plural(files.length, 'recorded path')}, ${chalk.yellow(`${missing.length} missing`)}`);
      for (const file of missing.slice(0, MAX_MISSING_SHOWN)) {
        console.log(chalk.yellow(`    - ${file}`));
      }
      if (missing.length > MAX_MISSING_SHOWN) {
        console.log(chalk.yellow(`    ... and ${missing.length - MAX_MISSING_SHOWN} more`));
      }
    } else {
      console.log(`  ${label}: ${logger.plural(files.length, 'recorded path')} present`);
    }
  }
  if (metadata.assistants.length) console.log('  Contents haven’t been verified.');
  console.log('');

  if (missingFiles) {
    logger.warn(`Run ${command('restore')} to repair the missing workspace instructions.`);
    console.log('');
  }

  const archiveCount = await countArchives(sessionParent);
  if (archiveCount > 0) {
    console.log(chalk.cyan.bold('Archives'));
    console.log(`  ${logger.plural(archiveCount, 'archived session')}. Run ${command('archive -l')} to list them.`);
    console.log('');
  }
}

export default statusCommand;
