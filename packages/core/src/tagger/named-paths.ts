/**
 * Named groups of source files, and the question "which group is this file in".
 *
 * A group is a name and a list of globs. A repository file is matched by its
 * root-relative POSIX path; a file under node_modules by the part after its
 * last `node_modules/`, so `@acme/ui/**` names a package under any layout.
 */

import { existsSync } from "node:fs";
import { dirname, join, posix, relative, resolve, sep } from "node:path";

/** Group name to globs. Object key order is precedence: the first match wins. */
export type NamedPaths = Readonly<Record<string, readonly string[]>>;

/** Raised when `namedPaths` is not a record of valid names and glob lists. */
export class NamedPathsError extends Error {
  override readonly name = "NamedPathsError";
}

const GROUP_NAME = /^[A-Za-z][\w-]*$/;
const GLOB_CHARACTER = /[*?[\]{}()!]/;
const MODULES = "node_modules/";
const TEST_MARKS = new Set(["stories", "story", "test", "spec"]);
const TEST_DIRECTORIES = new Set(["__tests__", "__mocks__"]);

/** `x.test.tsx`, `x.stories.js`, or anything under `__tests__/` or `__mocks__/`. */
function isTestOrStory(subject: string): boolean {
  const segments = subject.split("/");
  const parts = (segments.at(-1) ?? "").split(".").slice(1, -1);
  return (
    parts.some((part) => TEST_MARKS.has(part)) ||
    segments.slice(0, -1).some((segment) => TEST_DIRECTORIES.has(segment))
  );
}

/** Throws a NamedPathsError naming the first thing wrong with the option. */
export function validateNamedPaths(namedPaths: unknown): asserts namedPaths is NamedPaths {
  if (typeof namedPaths !== "object" || namedPaths === null || Array.isArray(namedPaths)) {
    throw new NamedPathsError("namedPaths must be an object of group name to a list of globs.");
  }
  for (const [name, globs] of Object.entries(namedPaths)) {
    if (!GROUP_NAME.test(name)) {
      throw new NamedPathsError(
        `namedPaths group "${name}" is not a valid name: use letters, digits, "_" or "-", starting with a letter.`,
      );
    }
    if (!Array.isArray(globs) || globs.some((glob) => typeof glob !== "string" || glob === "")) {
      throw new NamedPathsError(`namedPaths group "${name}" must be a list of non-empty globs.`);
    }
  }
}

/** The part of a path after its last `node_modules/` segment, if it has one. */
export function afterLastNodeModules(posixPath: string): string | undefined {
  const inner = posixPath.lastIndexOf(`/${MODULES}`);
  if (inner !== -1) return posixPath.slice(inner + 1 + MODULES.length);
  return posixPath.startsWith(MODULES) ? posixPath.slice(MODULES.length) : undefined;
}

/** True when the path has a `node_modules` directory anywhere in it. */
export function isInNodeModules(filename: string): boolean {
  return afterLastNodeModules(toPosix(filename)) !== undefined;
}

/**
 * The first group whose globs match the file, or undefined. A repository file
 * outside `root` matches nothing, and neither does a test or story file, even
 * when a glob covers it.
 */
export function groupFor(
  namedPaths: NamedPaths | undefined,
  filename: string,
  root: string,
): string | undefined {
  if (namedPaths === undefined) return undefined;
  const subject = subjectOf(filename, root);
  if (subject === undefined || isTestOrStory(subject)) return undefined;

  for (const [name, globs] of Object.entries(namedPaths)) {
    if (globs.some((glob) => posix.matchesGlob(subject, glob))) return name;
  }
  return undefined;
}

function subjectOf(filename: string, root: string): string | undefined {
  const absolute = toPosix(filename);
  const inModules = afterLastNodeModules(absolute);
  if (inModules !== undefined) return inModules;

  const relativePath = toPosix(relative(root, filename));
  return relativePath === "" || relativePath.startsWith("..") ? undefined : relativePath;
}

function toPosix(path: string): string {
  return path.split(sep).join("/");
}

/**
 * Packages the globs name: the literal leading segments (one for `name/**`, two
 * for `@scope/name/**`), kept only when that directory exists in a node_modules
 * reachable from `root`, the way Node resolves. `src/ui/**` yields nothing.
 */
export function packageNames(namedPaths: NamedPaths | undefined, root: string): string[] {
  const names = new Set<string>();
  for (const globs of Object.values(namedPaths ?? {})) {
    for (const glob of globs) {
      const name = leadingPackage(glob);
      if (name !== undefined && isInstalled(name, root)) names.add(name);
    }
  }
  return [...names];
}

function isInstalled(name: string, root: string): boolean {
  let directory = resolve(root);
  for (;;) {
    if (existsSync(join(directory, "node_modules", name))) return true;
    const parent = dirname(directory);
    if (parent === directory) return false;
    directory = parent;
  }
}

function leadingPackage(glob: string): string | undefined {
  const [first, second] = glob.split("/");
  if (first === undefined || first === "" || GLOB_CHARACTER.test(first)) return undefined;
  if (!first.startsWith("@")) return first;
  return second === undefined || GLOB_CHARACTER.test(second) ? undefined : `${first}/${second}`;
}
