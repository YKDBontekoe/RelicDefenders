declare const __SOUNDS__: Record<string, string>;

/** Empty in development and tests, where sounds keep their plain names. */
const hashes = typeof __SOUNDS__ === 'undefined' ? {} : __SOUNDS__;

export const hashedSound = (path: string, hash: string) =>
  'assets/' + path.replace(/\.(\w+)$/, `.${hash}.$1`);

/** The address of a file under `public/audio` or `public/voices`. Fetch every sound through this, because
 * the built game serves it under a name that changes with its contents. */
export function soundFile(path: string, known: Record<string, string> = hashes) {
  const hash = known[path];
  return '/' + (hash ? hashedSound(path, hash) : path);
}
