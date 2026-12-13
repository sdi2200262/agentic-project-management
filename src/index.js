#!/usr/bin/env node

/**
 * APM CLI Entry Point
 *
 * Agentic Project Management CLI for installing and managing
 * AI assistant configurations.
 *
 * @module src/index
 */

import { Command, InvalidArgumentError } from 'commander';
import { initCommand } from './commands/init.js';
import { customCommand } from './commands/custom.js';
import { updateCommand } from './commands/update.js';
import { archiveCommand } from './commands/archive.js';
import { addCommand } from './commands/add.js';
import { removeCommand } from './commands/remove.js';
import { restoreCommand } from './commands/restore.js';
import { statusCommand } from './commands/status.js';
import { CLI_VERSION } from './core/constants.js';
import { CLIError, CLIErrorCode } from './core/errors.js';
import { displayHelp } from './ui/help.js';
import * as logger from './ui/logger.js';

/**
 * Checks for stray positional arguments and suggests using -a.
 */
function checkStrayArgs(extras, commandName) {
  if (extras.length > 0) {
    logger.error(`Unexpected arguments: ${extras.join(' ')}`);
    if (commandName === 'custom' && extras.length === 1 && /^[\w.-]+\/[\w.-]+$/.test(extras[0])) {
      console.error(`  To choose a repository, run apm custom --repo ${extras[0]}.`);
    } else {
      console.error('  Pass target IDs with -a.');
      showHelpHint(activeCommand);
    }
    process.exit(1);
  }
}

const program = new Command();
let activeCommand = program;

function showHelpHint(command) {
  const invocation = command.parent ? `apm ${command.name()}` : 'apm';
  console.error(`  Run ${invocation} --help for usage.`);
}

program
  .name('apm')
  .description('Agentic Project Management CLI')
  .configureHelp({
    formatHelp(command) {
      displayHelp(command);
      return '';
    }
  })
  .option('--session-dir <dir>', 'Pass the parent of .apm/.')
  .option('--dir <dir>', 'Alias for --session-dir')
  .version(CLI_VERSION, '-V, --version', 'Print the CLI version')
  .version(CLI_VERSION, '-v', 'Print the CLI version');

// Default action (no command or unknown command)
program.action(() => {
  const positionalArgs = program.args;
  if (positionalArgs.length > 0) {
    const unknown = positionalArgs[0];
    const suggestion = program.commands.find(command => unknown.startsWith(command.name()) || command.name().startsWith(unknown));
    logger.error(`Unknown command: ${unknown}`);
    if (suggestion) {
      console.error(`  Did you mean apm ${suggestion.name()}?`);
    } else {
      showHelpHint(program);
    }
    process.exit(1);
  }
  const { dir, sessionDir } = program.opts();
  if (dir !== undefined || sessionDir !== undefined) {
    logger.error('No command given.');
    showHelpHint(program);
    process.exit(1);
  }
  displayHelp(program);
});

program
  .command('init')
  .description('Start a session with official templates')
  .argument('[extras...]')
  .option('-t, --tag <tag>', 'Choose a template release')
  .option('-a, --assistant <id...>', 'Choose targets to install')
  .option('-n, --name <name>', 'Name the session')
  .option('-f, --force', 'Skip confirmation before replacing instructions')
  .action((extras, options) => {
    checkStrayArgs(extras, 'init');
    return initCommand({ ...program.opts(), ...options });
  });

program
  .command('custom')
  .description('Use custom templates or manage saved repositories')
  .argument('[extras...]')
  .option('-r, --repo <repo>', 'Choose a repository by owner/repo')
  .option('-t, --tag <tag>', 'Choose a template release. Requires --repo.')
  .option('-a, --assistant <id...>', 'Choose targets to install')
  .option('-n, --name <name>', 'Name the session')
  .option('--add-repo <repo...>', 'Save custom repositories')
  .option('--remove-repo <repo...>', 'Remove saved repositories')
  .option('--list', 'List saved repositories')
  .option('--clear', 'Remove all saved repositories')
  .option('-f, --force', 'Skip confirmation for destructive changes')
  .action((extras, options) => {
    checkStrayArgs(extras, 'custom');
    return customCommand({ ...program.opts(), ...options });
  });

program
  .command('status')
  .description('Inspect an APM directory and check workspace instructions')
  .allowExcessArguments(false)
  .option('--json', 'Print the status as JSON')
  .option('--verbose', 'Show affected files, template repository, start time and recorded CLI version')
  .action(options => statusCommand({ ...program.opts(), ...options }));

program
  .command('archive')
  .description('Archive a session or manage archived sessions')
  .allowExcessArguments(false)
  .option('--dry-run', 'Preview archiving a session')
  .option('-l, --list', 'List archived sessions')
  .option('-n, --name <name>', 'Name the archive folder')
  .option('--delete <name>', 'Delete an archive by name')
  .option('--clear', 'Delete all archives')
  .option('-f, --force', 'Skip confirmation for destructive changes')
  .action(options => archiveCommand({ ...program.opts(), ...options }));

program
  .command('update')
  .description('Archive a session and install a template update')
  .allowExcessArguments(false)
  .option('-n, --name <name>', 'Name the archive folder')
  .option('-f, --force', 'Skip confirmation for destructive changes')
  .action(options => updateCommand({ ...program.opts(), ...options }));

program
  .command('add')
  .description('Install instructions for another target')
  .argument('[extras...]')
  .option('-a, --assistant <id...>', 'Choose targets to add')
  .option('-f, --force', 'Skip confirmation before replacing instructions')
  .action((extras, options) => {
    checkStrayArgs(extras, 'add');
    return addCommand({ ...program.opts(), ...options });
  });

program
  .command('remove')
  .description('Remove instructions for a target')
  .argument('[extras...]')
  .option('-a, --assistant <id...>', 'Choose targets to remove')
  .option('-f, --force', 'Skip confirmation for destructive changes')
  .action((extras, options) => {
    checkStrayArgs(extras, 'remove');
    return removeCommand({ ...program.opts(), ...options });
  });

program
  .command('restore')
  .description('Restore workspace instructions from the recorded template release')
  .allowExcessArguments(false)
  .option('-f, --force', 'Skip confirmation before replacing instructions')
  .action(options => restoreCommand({ ...program.opts(), ...options }));

/**
 * Handles CLI errors and exits the process.
 *
 * @param {Error} err - Error to handle.
 */
function handleError(err) {
  // Handle Ctrl+C during prompts
  if (err?.name === 'ExitPromptError' || err?.name === 'AbortError' && err.message === 'Cancelled') {
    process.exit(0);
  }

  logger.error(err.message);
  if (err.code === CLIErrorCode.INVALID_USAGE) showHelpHint(activeCommand);
  if (!(err instanceof CLIError) && process.env.DEBUG === 'true') {
    console.error(err.stack);
  }
  process.exit(1);
}

for (const command of program.commands) {
  command.hook('preAction', () => {
    if (!command.opts().json) console.log(logger.banner());
  });
  command.hook('postAction', () => {
    if (!command.opts().json && process.stdout.isTTY) console.log();
  });
}

program.hook('preSubcommand', (_, command) => {
  activeCommand = command;
});
program.configureOutput({
  writeErr(message) {
    const [summary, ...details] = message.trim().replace(/^error: /, '').split('\n');
    logger.error(summary.replace(/^./, first => first.toUpperCase()));
    for (const detail of details) console.error(`  ${detail.trim()}`);
    showHelpHint(activeCommand);
  }
});

const valueOptions = new Map();
for (const command of [program, ...program.commands]) {
  for (const option of command.options.filter(option => option.required)) {
    valueOptions.set(option.long, option.long);
    if (option.short) valueOptions.set(option.short, option.long);
    option.argParser((value, previous) => {
      if (!value) throw new InvalidArgumentError('Pass a value for this option.');
      return option.variadic ? [...(previous ?? []), value] : value;
    });
  }
}

// Commander accepts the next flag as a required value. Keep explicit flag=value arguments literal.
const args = process.argv.slice(2);
const separator = args.indexOf('--');
const optionArgs = args.slice(0, separator < 0 ? args.length : separator);
const normalizedArgs = optionArgs.map((argument, index) => {
  const [flag] = argument.split('=', 1);
  const option = valueOptions.get(flag);
  if (!option) return argument;
  if (flag !== argument) return option + argument.slice(flag.length);
  if (/^--?$|^--?[a-z]/i.test(args[index + 1] ?? '')) return `${option}=`;
  return argument;
});
program.parseAsync([...normalizedArgs, ...args.slice(optionArgs.length)], { from: 'user' }).catch(handleError);
