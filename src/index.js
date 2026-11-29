#!/usr/bin/env node

/**
 * APM CLI Entry Point
 *
 * Agentic Project Management CLI for installing and managing
 * AI assistant configurations.
 *
 * @module src/index
 */

import { Command } from 'commander';
import { initCommand } from './commands/init.js';
import { customCommand } from './commands/custom.js';
import { updateCommand } from './commands/update.js';
import { archiveCommand } from './commands/archive.js';
import { addCommand } from './commands/add.js';
import { removeCommand } from './commands/remove.js';
import { restoreCommand } from './commands/restore.js';
import { statusCommand } from './commands/status.js';
import { CLI_VERSION } from './core/constants.js';
import { CLIError } from './core/errors.js';
import logger from './ui/logger.js';

/**
 * Checks for stray positional arguments and suggests using -a.
 */
function checkStrayArgs(extras, commandName) {
  if (extras.length > 0) {
    logger.clearAndBanner();
    logger.error(`Unexpected arguments: ${extras.join(' ')}`);
    logger.info(`Did you mean: apm ${commandName} -a ${extras.join(' ')}`);
    process.exit(1);
  }
}

/**
 * Displays custom formatted help output.
 */
function displayHelp() {
  const chalk = logger.chalk;

  console.log(chalk.cyan.bold('Agentic Project Management'));
  console.log('');
  console.log(chalk.gray('Usage:') + ' ' + chalk.white('apm [command] [options]'));
  console.log('');
  console.log(chalk.cyan.bold('Commands:'));
  console.log(`  ${chalk.bold('init')}              Create a session from official templates`);
  console.log(`  ${chalk.bold('custom')}            Create a session from custom templates or manage saved repositories`);
  console.log(`  ${chalk.bold('update')}            Archive the selected session and install an update`);
  console.log(`  ${chalk.bold('archive')}           Archive the selected session or manage its archives`);
  console.log(`  ${chalk.bold('add')}               Add installation targets for the selected session`);
  console.log(`  ${chalk.bold('remove')}            Remove installation targets for the selected session`);
  console.log(`  ${chalk.bold('restore')}           Restore workspace instructions from the recorded release`);
  console.log(`  ${chalk.bold('status')}            Show session metadata and check for workspace instruction files`);
  console.log('');
  console.log(chalk.gray('Official installation targets: agents (AGENTS.md and .agents/skills/), claude (Claude Code).'));
  console.log('');
  console.log(chalk.cyan.bold('Shared Options:'));
  console.log(`  ${chalk.bold('-a, --assistant <id...>')}   Installation target(s) ${chalk.dim('(init, custom, add, remove)')}`);
  console.log(`  ${chalk.bold('-t, --tag <tag>')}           Specific release version ${chalk.dim('(init, custom)')}`);
  console.log(`  ${chalk.bold('-n, --name <name>')}         Name the new session ${chalk.dim('(init, custom)')}`);
  console.log(`                              Name the archive folder for the current session ${chalk.dim('(update, archive)')}`);
  console.log(`                              ${chalk.dim('Archives default to the session name, then the session ID')}`);
  console.log(`  ${chalk.bold('-f, --force')}               Skip destructive action confirmations`);
  console.log(`                              ${chalk.dim('(init, custom, add, restore, update, archive, remove)')}`);
  console.log('');
  console.log(chalk.cyan.bold('Custom Repository (apm custom):'));
  console.log(`  ${chalk.bold('-r, --repo <repo>')}         Repository in owner/repo format`);
  console.log(`  ${chalk.bold('--add-repo <repos...>')}     Save custom repository(ies)`);
  console.log(`  ${chalk.bold('--remove-repo <repos...>')}  Remove saved repository(ies)`);
  console.log(`  ${chalk.bold('--list')}                    List saved custom repositories`);
  console.log(`  ${chalk.bold('--clear')}                   Clear all saved custom repositories`);
  console.log('');
  console.log(chalk.cyan.bold('Archive (apm archive):'));
  console.log(`  ${chalk.bold('-l, --list')}                List archived sessions`);
  console.log(`  ${chalk.bold('--delete <name>')}           Delete a specific archive`);
  console.log(`  ${chalk.bold('--clear')}                   Delete all archives`);
  console.log('');
  console.log(chalk.cyan.bold('Global:'));
  console.log(`  ${chalk.bold('--session-dir <dir>')}       Use <dir>/.apm/ for session documents and metadata (default: ./.apm/)`);
  console.log('                              APM manages instruction files in the current directory.');
  console.log(`  ${chalk.bold('-v, -V, --version')}         Show version number`);
  console.log(`  ${chalk.bold('-h, --help')}                Show help`);
  console.log('');
  console.log(chalk.cyan.bold('Versioning:'));
  console.log(`  ${chalk.bold('agentic-pm CLI')} (v${CLI_VERSION}):`);
  console.log(`            - Follows SemVer: ${chalk.blue.underline('https://semver.org/')}`);
  console.log(`            - Update with: ${chalk.yellow('npm update -g agentic-pm')}`);
  console.log('');
  console.log(`  ${chalk.bold('Official APM Releases')} (v1.x.x):`);
  console.log(`            - Follows SemVer: ${chalk.blue.underline('https://semver.org/')}`);
  console.log(`            - Requires a v1.x.x CLI meeting the release’s minimum CLI version`);
  console.log(`            - Update via: ${chalk.yellow('apm update')}`);
  console.log('');
  console.log(chalk.gray('Learn more:') + ' ' + chalk.blue.underline('https://github.com/sdi2200262/agentic-project-management'));
  console.log(chalk.gray('New to APM? The apm-assist skill gives your AI assistant full knowledge of'));
  console.log(chalk.gray('the framework so it can answer questions and help with migration.'));
  console.log(chalk.gray('See:') + ' ' + chalk.blue.underline('https://github.com/sdi2200262/agentic-project-management/tree/main/skills/apm-assist'));
  console.log('');
}

const program = new Command();

program
  .name('apm')
  .description('Agentic Project Management CLI')
  .option('--session-dir <dir>', 'Use <dir>/.apm/ for session documents and metadata (default: ./.apm/)')
  .version(CLI_VERSION, '-v, -V, --version')
  .allowUnknownOption(true)
  .configureHelp({
    formatHelp: () => {
      displayHelp();
      return '';
    }
  });

// Known command names for typo suggestions
const KNOWN_COMMANDS = ['init', 'custom', 'update', 'archive', 'add', 'remove', 'restore', 'status'];

// Default action (no command or unknown command)
program.action(() => {
  logger.clearAndBanner();
  const positionalArgs = program.args;
  if (positionalArgs.length > 0) {
    const unknown = positionalArgs[0];
    const suggestion = KNOWN_COMMANDS.find(c => c !== unknown && (unknown.startsWith(c) || c.startsWith(unknown)));
    logger.error(`Unknown command: ${unknown}`);
    if (suggestion) {
      logger.info(`Did you mean: apm ${suggestion}`);
    } else {
      logger.info('Run "apm --help" for available commands.');
    }
    process.exit(1);
  }
  logger.info('Use "apm --help" for available commands.');
});

program
  .command('init')
  .description('Create a session from official templates')
  .argument('[extras...]')
  .option('-t, --tag <tag>', 'Install specific release version')
  .option('-a, --assistant <ids...>', 'Installation target(s) to install')
  .option('-n, --name <name>', 'Name the new session')
  .option('-f, --force', 'Replace differing instructions without confirmation')
  .action(async (extras, options) => {
    checkStrayArgs(extras, 'init');
    try {
      await initCommand({ ...program.opts(), ...options });
    } catch (err) {
      handleError(err);
    }
  });

program
  .command('custom')
  .description('Create a session from custom templates or manage saved repositories')
  .argument('[extras...]')
  .option('-r, --repo <repo>', 'Repository in owner/repo format')
  .option('-t, --tag <tag>', 'Install specific release version (requires --repo)')
  .option('-a, --assistant <ids...>', 'Installation target(s) to install')
  .option('-n, --name <name>', 'Name the new session')
  .option('--add-repo <repos...>', 'Save custom repository(ies)')
  .option('--remove-repo <repos...>', 'Remove saved repository(ies)')
  .option('--list', 'List saved custom repositories')
  .option('--clear', 'Clear all saved custom repositories')
  .option('-f, --force', 'Skip destructive action confirmations')
  .action(async (extras, options) => {
    checkStrayArgs(extras, 'custom');
    try {
      await customCommand({ ...program.opts(), ...options });
    } catch (err) {
      handleError(err);
    }
  });

program
  .command('update')
  .description('Archive the selected session and install an update')
  .allowExcessArguments(false)
  .option('-f, --force', 'Skip destructive action confirmations')
  .option('-n, --name <name>', 'Archive folder name for the current session')
  .action(async (options) => {
    try {
      await updateCommand({ ...program.opts(), ...options });
    } catch (err) {
      handleError(err);
    }
  });

program
  .command('archive')
  .description('Archive the selected session or manage its archives')
  .allowExcessArguments(false)
  .option('-l, --list', 'List archived sessions')
  .option('-f, --force', 'Skip destructive action confirmations')
  .option('-n, --name <name>', 'Archive folder name for the current session')
  .option('--delete <name>', 'Delete a specific archive')
  .option('--clear', 'Delete all archives')
  .action(async (options) => {
    try {
      await archiveCommand({ ...program.opts(), ...options });
    } catch (err) {
      handleError(err);
    }
  });

program
  .command('add')
  .description('Add installation targets for the selected session')
  .argument('[extras...]')
  .option('-a, --assistant <ids...>', 'Installation target(s) to add')
  .option('-f, --force', 'Replace differing instructions without confirmation')
  .action(async (extras, options) => {
    checkStrayArgs(extras, 'add');
    try {
      await addCommand({ ...program.opts(), ...options });
    } catch (err) {
      handleError(err);
    }
  });

program
  .command('remove')
  .description('Remove installation targets for the selected session')
  .argument('[extras...]')
  .option('-a, --assistant <ids...>', 'Installation target(s) to remove')
  .option('-f, --force', 'Skip destructive action confirmations')
  .action(async (extras, options) => {
    checkStrayArgs(extras, 'remove');
    try {
      await removeCommand({ ...program.opts(), ...options });
    } catch (err) {
      handleError(err);
    }
  });

program
  .command('restore')
  .description('Restore workspace instructions from the recorded release')
  .allowExcessArguments(false)
  .option('-f, --force', 'Replace differing instructions without confirmation')
  .action(async (options) => {
    try {
      await restoreCommand({ ...program.opts(), ...options });
    } catch (err) {
      handleError(err);
    }
  });

program
  .command('status')
  .description('Show session metadata and check for workspace instruction files')
  .allowExcessArguments(false)
  .action(async () => {
    try {
      await statusCommand(program.opts());
    } catch (err) {
      handleError(err);
    }
  });

/**
 * Handles CLI errors and exits the process.
 *
 * @param {Error} err - Error to handle.
 */
function handleError(err) {
  // Handle Ctrl+C during prompts
  if (err?.name === 'ExitPromptError') {
    process.exit(0);
  }

  if (err instanceof CLIError) {
    logger.error(err.message);
    process.exit(1);
  }

  logger.error(`Unexpected error: ${err.message}`);
  if (process.env.DEBUG === 'true') {
    console.error(err.stack);
  }
  process.exit(1);
}

// Handle --version before Commander (allowUnknownOption prevents automatic interception)
if (process.argv.includes('--version') || process.argv.includes('-v') || process.argv.includes('-V')) {
  console.log(CLI_VERSION);
  process.exit(0);
}

program.parse();
