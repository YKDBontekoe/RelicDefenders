import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const notePath = /^patch-notes\/[a-z0-9]+(?:-[a-z0-9]+)*\.md$/;
const limit = 24;

export function collectNotes(
  files: string[],
  read: (file: string) => string,
  previous?: (file: string) => string | undefined,
) {
  if (files.length > limit) throw Error('Expected at most 24 patch notes per change.');
  const items = new Set<string>();
  for (const file of files.sort()) {
    if (!notePath.test(file)) throw Error('Invalid patch note filename: ' + file);
    const line = read(file).trim();
    if (!line || line.length > 180 || /[\r\n]|^[-*#>]\s|https?:\/\/|[<>]/i.test(line))
      throw Error(file + ' needs one plain-text player note of at most 180 characters.');
    if (line !== previous?.(file)?.trim()) items.add(line);
  }
  return [...items];
}

/** Unstamped builds preview a bounded selection without requiring a Git checkout. */
export function localNotes(
  cwd = process.cwd(),
  files?: string[],
  previous?: (file: string) => string | undefined,
) {
  const dir = join(cwd, 'patch-notes');
  const folder = lstatSync(dir, { throwIfNoEntry: false });
  if (!folder && !files?.length) return [];
  if (!folder?.isDirectory()) throw Error('Expected a regular patch-notes directory.');
  const paths =
    files ??
    readdirSync(dir)
      .map((name) => 'patch-notes/' + name)
      .sort()
      .slice(0, limit);
  return collectNotes(
    paths,
    (file) => {
      const path = join(cwd, file);
      if (!lstatSync(path).isFile()) throw Error('Expected a regular file for ' + file);
      return readFileSync(path, 'utf8');
    },
    previous,
  );
}
