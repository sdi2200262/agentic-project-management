/** Inspect one APM directory and verify its instructions without a network request. */
import fs from 'fs-extra';
import path from 'node:path';
import { readMetadata, sessionPaths, sessionCommand, templateSource } from '../core/metadata.js';
import { countArchives } from '../services/archive.js';
import { verifyInstructions } from '../services/extractor.js';
import { row, section, info, hint, warn, list, plural } from '../ui/logger.js';

async function inspectDirectory(roots) {
  const { workspaceRoot, sessionDir, sessionParent } = roots;
  let exists = true;
  const entries = await fs.readdir(sessionDir, { withFileTypes: true }).catch(error => {
    if (error.code === 'ENOENT') {
      exists = false;
      return [];
    }
    throw error;
  });
  if (!exists) {
    return {
      workspace: workspaceRoot,
      directory: sessionDir,
      exists: false,
      contents: [],
      archives: 0,
      session: null,
      instructions: null
    };
  }
  const metadata = await readMetadata(sessionParent);
  const contents = entries.map(entry => entry.name + (entry.isDirectory() ? '/' : '')).sort();
  const archives = await countArchives(sessionParent);
  const status = { workspace: workspaceRoot, directory: sessionDir, exists: true, contents, archives };
  if (!metadata) return { ...status, session: null, instructions: null };

  const { sessionName, sessionId, source, repository, releaseVersion, assistants, cliVersion, installedAt } = metadata;
  const session = { sessionName, sessionId, source, repository, releaseVersion, assistants, cliVersion, installedAt };
  return { ...status, session, instructions: await verifyInstructions(workspaceRoot, metadata) };
}

function describeInstructions({ matching, different, missing, unverified, unknownTargets }) {
  const counts = [];
  function count(files, singular, multiple) {
    if (!files.length) return;
    const subject = counts.length ? files.length : plural(files.length, 'instruction file');
    counts.push(`${subject} ${files.length === 1 ? singular : multiple}`);
  }
  count(matching, 'matches', 'match');
  count(different, 'differs', 'differ');
  count(missing, 'is missing', 'are missing');
  if (counts.length) {
    const summary = list(counts) + '.';
    if (different.length || missing.length) warn(summary);
    else info(summary);
  } else if (!unknownTargets.length && !unverified.length) {
    info('The session has no recorded instruction files.');
  }
  if (unverified.length) {
    info(`Cannot verify ${plural(unverified.length, 'instruction file')} without recorded hashes.`);
  }
  if (unknownTargets.length) info(`No file list was recorded for ${list(unknownTargets)}.`);
}

export async function statusCommand(options = {}) {
  const roots = await sessionPaths(options);
  const status = await inspectDirectory(roots);
  if (options.json) return console.log(JSON.stringify(status, null, 2));

  const { exists, session, workspace, directory, archives, contents, instructions } = status;
  const command = action => sessionCommand(action, roots);
  const relativeDir = path.relative(workspace, directory) + path.sep;
  if (!exists) {
    warn(`No APM directory found at ${relativeDir} in ${workspace}.`);
    hint(`Run ${command('init')} or ${command('custom')} to start a session.`);
    return;
  }
  section('APM directory status', { leadingBlank: false });
  row('Workspace', workspace);
  row('APM directory', relativeDir);
  row('Archives', String(archives));
  if (session?.sessionName) row('Session name', session.sessionName);
  if (session?.sessionId) row('Session ID', session.sessionId);
  if (session) {
    if (options.verbose) {
      row('Repository', session.repository);
      if (session.installedAt) row('Started', session.installedAt);
      if (session.cliVersion) row('Recorded CLI', session.cliVersion);
    }
  }
  if (contents.length) {
    section('Contents');
    info(contents.join('   '));
  }
  if (!session) {
    console.log();
    if (contents.some(name => name !== 'archives/')) {
      warn('APM found session files but no metadata.json. If you installed from a ZIP, you can use the files directly.');
      hint(`If you started this session with the CLI, recover metadata.json before running ${command('restore')}.`);
    } else {
      info(`No active session. Run ${command('init')} or ${command('custom')} to start one.`);
    }
    if (archives) hint(`Run ${command('archive --list')} to list archived sessions.`);
    return;
  }
  section('Workspace instructions');
  row('Template release', session.releaseVersion, 18);
  row('Source', templateSource(session), 18);
  if (session.assistants.length) row('Targets', session.assistants.join(', '), 18);
  console.log();
  if (!session.assistants.length) return info(`This session has no recorded targets. Run ${command('add')} to add one.`);
  describeInstructions(instructions);
  if (options.verbose) {
    for (const [label, files] of [['Differs', instructions.different], ['Missing', instructions.missing], ['Unverified', instructions.unverified]]) {
      for (const file of files) row(label, file);
    }
  }
  if (instructions.missing.length || instructions.different.length) {
    console.log();
    if (options.verbose) hint(`Run ${command('restore')} to restore the expected instructions.`);
    else hint(`Run ${command('status --verbose')} to see the affected files.`);
  }
}
