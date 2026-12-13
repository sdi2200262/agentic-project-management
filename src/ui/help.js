import { banner, section, row, info, hint } from './logger.js';

function globalOptions(program) {
  section('Global options');
  for (const option of program.options) {
    if (option.long === '--version') row('-v, -V, --version', option.description, 26);
    else if (option.long !== '--dir' && option.short !== '-v') row(option.flags, option.description, 26);
  }
  row('-h, --help', 'Show help. For a command, run apm <command> --help.', 26);
  console.log();
  hint('The default APM directory is ./.apm/.');
  hint('APM still installs instructions in the current workspace.');
  hint('--dir is an alias for --session-dir.');
}

export function displayHelp(command) {
  console.log(banner());
  if (command.parent) {
    info(`apm ${command.name()} [options]`);
    console.log();
    info(command.description());
    section('Command options');
    for (const option of command.options) row(option.flags, option.description, 26);
    globalOptions(command.parent);
    console.log();
    return;
  }

  info('apm <command> [options]');
  console.log();
  for (const cmd of command.commands) row(cmd.name(), cmd.description());

  globalOptions(command);
  section('Shared options');
  row('-a, --assistant <id...>', 'Choose targets for init, custom, add or remove', 26);
  row('-t, --tag <tag>', 'Choose a template release for init or custom', 26);
  row('-n, --name <name>', 'Name a session for init or custom', 26);
  row('', 'Name the archive folder for archive or update', 26);
  row('-f, --force', 'Skip confirmation', 26);

  section('Examples');
  row('apm init -a claude', 'Start a session in ./.apm/ with Claude Code', 38);
  row('apm status --session-dir my-apm-dir', 'Inspect my-apm-dir/.apm/', 38);
  row('apm archive -n horse-tinder', 'Archive a session as horse-tinder', 38);

  console.log();
  row('Docs', 'https://agentic-project-management.dev');
  row('Source', 'https://github.com/sdi2200262/agentic-project-management');
  console.log();
}
