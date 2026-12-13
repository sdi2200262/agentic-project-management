/** Inquirer prompts shared by interactive commands. */
import { input, select } from '@inquirer/prompts';
import { CLIError } from '../core/errors.js';
import { ink, muted, selected, danger, info, warn, row } from './logger.js';

export function isInteractive() {
  return !!(process.stdin.isTTY && process.stdout.isTTY);
}

function requireInteractive(message, hint) {
  if (!isInteractive()) throw CLIError.notInteractive(message, hint);
}

export const back = Symbol('back');

export async function ask(prompt, config, canGoBack = false) {
  const keys = (process.stdout.columns || 80) < 44 ? '↑↓ move   enter' : '↑↓ select   enter confirm';
  const navigation = canGoBack ? 'esc back' : 'ctrl+c cancel';
  const theme = {
    prefix: { idle: ' ', done: ' ' },
    icon: { cursor: '›' },
    style: {
      message: text => '\n  ' + ink.bold(text),
      highlight: text => selected(text + ' '),
      disabled: text => muted('  ' + text),
      description: text => '  ' + muted(text),
      error: text => danger.bold('  ' + text),
      keysHelpTip: () => muted(`  ${keys}   ${navigation}`)
    }
  };
  const controller = new AbortController();
  function onKey(_, key) {
    if (key?.name === 'escape') controller.abort();
  }
  process.stdin.on('keypress', onKey);
  try {
    return await prompt({ ...config, theme }, { clearPromptOnDone: true, signal: controller.signal });
  } catch (error) {
    if (error.name === 'AbortPromptError') return back;
    throw error;
  } finally {
    process.stdin.off('keypress', onKey);
  }
}

export function confirmChoice(message, canGoBack, defaultValue = false) {
  return ask(select, {
    message,
    choices: [{ name: 'Yes', value: true }, { name: 'No', value: false }],
    default: defaultValue
  }, canGoBack);
}

function answer(value) {
  if (value === back) throw new DOMException('Cancelled', 'AbortError');
  return value;
}

export async function selectPrompt({ message, choices, header, hint }) {
  requireInteractive(message, hint);
  if (header) info(header);
  return answer(await ask(select, { message, choices }));
}

export async function selectRelease(releases, { header, hint = 'Pass -t <tag> to choose the release.' } = {}) {
  const choices = releases.map(r => ({ name: r.name || r.tag_name, value: r.tag_name }));
  const tag = await selectPrompt({ message: 'Which template release should APM use?', choices, header, hint });
  row('Template release', tag, 18);
  return tag;
}

export function selectCustomRepo(repos, { header } = {}) {
  return selectPrompt({
    message: 'Which GitHub repository should APM use?',
    choices: [{ name: 'Enter a new repository', value: null }, ...repos.map(({ repo }) => ({ name: repo, value: repo }))],
    header,
    hint: 'Pass -r <owner/repo> to choose the repository.'
  });
}

export async function inputRepository() {
  const message = 'GitHub repository (owner/repo)';
  requireInteractive(message, 'Pass -r <owner/repo> to choose the repository.');
  return answer(await ask(input, {
    message,
    validate: value => /^[\w.-]+\/[\w.-]+$/.test(value) || 'Enter a GitHub owner and repository, separated by a slash.'
  }));
}

export async function inputArchiveName(defaultName, validate) {
  const message = 'What should APM call the archive?';
  requireInteractive(message, 'Pass -n <name> to choose the archive name.');
  return answer(await ask(input, { message, default: defaultName, prefill: 'editable', validate }));
}

export async function confirmAction(message, { defaultValue = false, header, hint } = {}) {
  requireInteractive(message, hint);
  if (header) info(header);
  return answer(await confirmChoice(message, false, defaultValue));
}

export function confirmSecurityDisclaimer() {
  warn('APM cannot verify custom repositories. Only install instructions you trust.');
  return confirmAction('Do you trust this repository?', {
    hint: 'Review the repository in an interactive terminal first.'
  });
}

export async function confirmDestructiveAction(actions, message = 'Proceed?', { hint = 'Pass -f to proceed without confirmation.', canGoBack = false } = {}) {
  requireInteractive(message, hint);
  if (actions.length) info(actions.join('\n'));
  const result = await confirmChoice(message, canGoBack);
  return canGoBack ? result : answer(result);
}
