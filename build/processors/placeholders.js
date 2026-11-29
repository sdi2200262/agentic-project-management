/**
 * Placeholder Replacement Module
 *
 * Resolves template placeholders with target-specific values.
 *
 * @module build/processors/placeholders
 */

import { skillPath, skillDirectory, guidePath, isSingleSkill } from './paths.js';

/**
 * Replaces template placeholders with target-specific values.
 *
 * Supported placeholders:
 * - {START_MANAGER}, {START_WORKER}, {CHECK_TASKS}, {CHECK_REPORTS}: User messages for the target
 * - {OTHER_SKILLS_DIR}: Skills directory for the other assistant
 * - {VERSION}: Template version
 * - {SKILL_PATH:name}: Source skill mapped to its output file
 * - {SKILL_DIR:name}: Directory containing the mapped source skill
 * - {GUIDE_PATH:name}: Guide file (<guides dir>/<name>.md)
 * - {CLAUDE_ONLY:text}: Text kept for Claude Code targets and removed for the others
 *
 * @param {string} content - Template content with placeholders.
 * @param {Object} context - Replacement context.
 * @param {string} context.version - Version string.
 * @param {Object} context.target - Target configuration object.
 * @returns {string} Content with placeholders replaced.
 */
export function replacePlaceholders(content, context) {
  const { version, target } = context;
  const assistant = target.assistant ?? target.id;
  const invoke = skill => assistant === 'claude' ? `/${skill}` : `Use the ${skill} skill`;
  const apm = request => assistant === 'claude' ? `/apm ${request}` : `Use the apm skill. ${request}`;
  const actions = isSingleSkill(target) ? {
    START_MANAGER: apm('Start as Manager'),
    START_WORKER: apm('Start as Worker <agent-id>'),
    CHECK_TASKS: apm('Check tasks'),
    CHECK_REPORTS: apm('Check reports')
  } : {
    START_MANAGER: invoke('apm-2-initiate-manager'),
    START_WORKER: assistant === 'claude'
      ? '/apm-3-initiate-worker <agent-id>'
      : `${invoke('apm-3-initiate-worker')} for Worker <agent-id>`,
    CHECK_TASKS: invoke('apm-4-check-tasks'),
    CHECK_REPORTS: invoke('apm-5-check-reports')
  };

  return content
    .replace(/{VERSION}/g, version)
    .replace(/{OTHER_SKILLS_DIR}/g, assistant === 'claude' ? '.agents/skills/' : '.claude/skills/')
    .replace(/{(START_MANAGER|START_WORKER|CHECK_TASKS|CHECK_REPORTS)}/g, (_match, action) => actions[action])
    .replace(/{CLAUDE_ONLY:([^}]*)}/g, (_match, text) => (assistant === 'claude' ? text : ''))
    .replace(/{SKILL_PATH:([^}]+)}/g, (_match, name) => skillPath(target, name))
    .replace(/{SKILL_DIR:([^}]+)}/g, (_match, name) => skillDirectory(target, name))
    .replace(/{GUIDE_PATH:([^}]+)}/g, (_match, name) => guidePath(target, name));
}
