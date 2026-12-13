/** Shared terminal layout for commands and prompts. */
import chalk from 'chalk';

// Use the sites' Gruvbox palette where the terminal supports it.
const colour = chalk.level >= 2;
export const ink = colour ? chalk.hex('#EBDBB2') : chalk;
export const muted = colour ? chalk.hex('#BDAE93') : chalk.dim;
export const accent = colour ? chalk.hex('#1F7A74') : chalk.cyan;
export const selected = colour ? chalk.bgHex('#1F7A74').hex('#FBF1C7').bold : chalk.bold;
export const danger = colour ? chalk.hex('#FB4934') : chalk.red;
const caution = colour ? chalk.hex('#E2A52E') : chalk.yellow;
const done = colour ? chalk.hex('#B8BB26') : chalk.green;

export function banner() {
  const name = 'Agentic Project Management';
  const subtitle = 'A Spec-Driven Multi-Agent Framework for AI-Assisted Software Engineering';
  const width = Math.max(1, Math.min(process.stdout.columns || 80, 76) - 4);
  const lines = [''];
  for (const [text, style] of [[name, ink.bold], [subtitle, muted]]) {
    let line = '';
    for (const word of text.split(' ')) {
      if (line && line.length + word.length + 1 > width) {
        lines.push('  ' + style(line));
        line = '';
      }
      line = line ? line + ' ' + word : word;
    }
    lines.push('  ' + style(line));
  }
  lines.push('  ' + muted.dim('─'.repeat(width)), '');
  return lines.join('\n');
}

export function section(label, { leadingBlank = true } = {}) {
  console.log(`${leadingBlank ? "\n" : ""}  ${ink.bold(label)}`);
}

/** Return the rendered height so Esc can remove the previous answer. */
export function row(label, value, width = 15) {
  const columns = process.stdout.columns || 80;
  const narrow = columns < width + 24;
  const gap = narrow ? '\n    ' : ' '.repeat(Math.max(2, width - label.length));
  console.log(`  ${muted(label)}${gap}${ink(value)}`);
  const length = narrow ? 4 : 2 + label.length + gap.length;
  return Number(narrow) + Math.ceil((length + value.length) / columns);
}

export function info(message) {
  console.log('  ' + ink(message.replaceAll('\n', '\n  ')));
}

export function hint(message) {
  info(muted(message));
}

export function warn(message) {
  info(caution.bold('Warning.') + ' ' + message);
}

export function error(message) {
  console.error('  ' + danger.bold('Error.') + ' ' + ink(message));
  process.exitCode = 1;
}

export function success(message) {
  info(done.bold('Done.') + ' ' + message);
}

/** Show only slow operations. Leave the terminal ready for the next prompt on failure. */
export async function progress(message, run) {
  if (!process.stdout.isTTY) return run();
  let visible = false;
  const timer = setTimeout(() => {
    visible = true;
    process.stdout.write(muted(('  ' + message + '…').slice(0, process.stdout.columns - 1)));
  }, 300);
  try {
    return await run();
  } finally {
    clearTimeout(timer);
    if (visible) {
      process.stdout.clearLine(0);
      process.stdout.cursorTo(0);
    }
  }
}

export function debug(message) {
  if (process.env.DEBUG === 'true') console.error(message);
}

/**
 * Formats a count with a singular or plural noun (e.g. "1 assistant", "2 assistants").
 *
 * @param {number} count - Number of items.
 * @param {string} noun - Singular noun.
 * @returns {string} Formatted count.
 */
export function plural(count, noun) {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

/**
 * Joins names into a readable list (e.g. "A", "A and B", "A, B and C").
 *
 * @param {string[]} names - Names to join.
 * @returns {string} Joined list.
 */
export function list(names) {
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names.join('');
}
