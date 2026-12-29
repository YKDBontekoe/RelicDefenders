import { relative, sep } from 'node:path';
import budgets from './budgets.json' with { type: 'json' };

export const limits = {
  complexity: ['error', 25],
  'max-lines-per-function': ['error', { max: 120, skipComments: true, skipBlankLines: true }],
};

// ESLint's built-in rules identify functions by name, including methods and arrows.
// Keep exceptional functions separate so one long method cannot excuse a new one.
export function measure(message) {
  const pattern = {
    complexity: /^(.+) has a complexity of (\d+)\./,
    'max-lines-per-function': /^(.+) has too many lines \((\d+)\)\./,
  }[message.ruleId];
  const match = pattern?.exec(message.message);
  if (match) return { key: message.ruleId + ': ' + match[1], value: Number(match[2]) };
}

export function remaining(messages, budget) {
  const available = structuredClone(budget);
  return messages.filter((message) => {
    const score = measure(message);
    if (!score) return true;
    const entries = available[score.key];
    const index = entries?.findIndex((value) => value >= score.value) ?? -1;
    if (index < 0) return true;
    entries.splice(index, 1);
    return false;
  });
}

export const processor = {
  supportsAutofix: true,
  preprocess: (text) => [text],
  postprocess: ([messages], filename) =>
    remaining(messages, budgets[relative(process.cwd(), filename).split(sep).join('/')] ?? {}),
};
