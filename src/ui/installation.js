/** Interactive installation choices. Arguments supplied on the command line stay fixed. */
import path from 'node:path';
import { input, select } from '@inquirer/prompts';
import { CLIError } from '../core/errors.js';
import { isSessionName, sessionLabel, templateSource } from '../core/metadata.js';
import { findTargetConflicts } from '../core/assistants.js';
import { isInteractive, ask, back, confirmChoice } from './prompts.js';
import { accent, muted, row, info, warn } from './logger.js';

function targetChoices(manifest, installed) {
  return manifest.assistants.filter(a => !installed.includes(a.id)).map(target => {
    const conflict = findTargetConflicts(manifest, [...installed, target.id])[0];
    const other = conflict?.find(id => id !== target.id);
    return {
      name: target.id,
      value: target.id,
      disabled: other && `(conflicts with ${other})`,
      description: [target.name, target.description].filter(Boolean).join(' · ')
    };
  });
}

export function installationDetails(roots, release, { metadata, source, message } = {}) {
  info(message || 'APM will install the agent instructions in this workspace and create the session documents in your APM directory.');
  console.log();
  row('Workspace', roots.workspaceRoot, 18);
  row('APM directory', roots.sessionDir + path.sep, 18);
  row('Template release', release, 18);
  row('Source', source || templateSource(metadata), 18);
  if (metadata) {
    row('Session', sessionLabel(metadata) || 'Unnamed', 18);
    row('Targets', metadata.assistants.join(', ') || 'None', 18);
  }
}

/** Esc discards the previous answer. Command-line values never become prompts. */
export async function chooseInstallation(manifest, { name, force, ids, metadata }) {
  if (ids) {
    const available = manifest.assistants.map(target => target.id);
    ids = [...new Set(ids)];
    for (const id of ids) {
      if (!available.includes(id)) {
        throw new Error(`Unknown target "${id}". Available targets: ${available.join(', ')}.`);
      }
    }
    ids = ids.filter(id => {
      if (!metadata?.assistants.includes(id)) return true;
      warn(`${id} is already recorded for this session.`);
      return false;
    });
    if (!ids.length) return null;
  }
  const askName = !metadata && name === undefined && !force && isInteractive();
  const askTarget = !ids;
  if (ids) row(metadata ? 'Add' : ids.length === 1 ? 'Target' : 'Targets', ids.join(', '), 18);
  if (!askName && !askTarget) {
    console.log();
    return { sessionName: name, assistantIds: ids };
  }
  if (!isInteractive()) throw CLIError.notInteractive('Choose a target.', 'Pass -a <id> to choose the target.');

  const steps = [];
  if (askTarget) {
    const choices = targetChoices(manifest, metadata?.assistants || []);
    if (!choices.some(choice => !choice.disabled)) {
      console.log();
      info('No compatible targets remain. Remove a conflicting target first.');
      return null;
    }
    steps.push({
      label: metadata ? 'Add' : 'Target',
      prompt: () => ask(select, { message: metadata ? 'Which target should APM add?' : 'Which target should APM install?', choices })
    });
  }
  if (askName) {
    steps.push({
      prompt: () => ask(input, {
        message: `What would you like to call this session?\n  ${muted('Press Enter to skip.')}\n  ${accent('›')}`,
        validate: value => !value || isSessionName(value) || 'Use a single folder name without slashes.'
      }, askTarget)
    });
  }

  const answers = [];
  while (true) {
    const step = steps[answers.length];
    const value = step ? await step.prompt() : await confirmChoice(
      metadata ? 'Install these instructions in the workspace?' : 'Start this session and install workspace instructions?', true, true
    );
    if (value === back) {
      if (!answers.length) return null;
      const { lines } = answers.pop();
      for (let i = 0; i < lines; i++) {
        process.stdout.moveCursor(0, -1);
        process.stdout.clearLine(0);
      }
    } else if (step) {
      const lines = step.label ? row(step.label, value, 18) : 0;
      answers.push({ value, lines });
    } else {
      console.log();
      if (!value) {
        info('Cancelled.');
        return null;
      }
      return {
        sessionName: askName ? answers.at(-1).value || null : name,
        assistantIds: ids || [answers[0].value]
      };
    }
  }
}

export function installationNotes(manifest, ids, roots) {
  const notes = ids.map(id => {
    const target = manifest.assistants.find(a => a.id === id);
    const note = target.postInstallNote?.trim() || "Follow this release's setup documentation.";
    return ids.length > 1 ? `${id}  ${note}` : note;
  });
  const directoryNote = roots.workspaceRoot === roots.sessionParent
    ? ''
    : `Tell your agent to use ${roots.sessionDir + path.sep} as the APM directory.`;
  if (ids.length === 1) info([notes[0], directoryNote].filter(Boolean).join(' '));
  else info([...notes, directoryNote].filter(Boolean).join('\n'));
}
