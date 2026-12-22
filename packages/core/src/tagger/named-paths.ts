/**
 * Named groups of source files, and the question "which group is this file in".
 *
 * A group lists repository globs (`files`) and exact npm package names
 * (`packages`). A file under node_modules belongs to a package, named by the
 * path after its last `node_modules/`; a `files` glob never matches it.
 */

import { posix, relative, sep } from "node:path";

/** A group: repository globs, or globs and package names. At least one is non-empty. */
export type NamedPathGroup =
  readonly string[] | { readonly files?: readonly string[]; readonly packages?: readonly string[] };

/** Group name to group. Object key order is precedence: the first match wins. */
export type NamedPaths = Readonly<Record<string, NamedPathGroup>>;

/** Raised when `namedPaths` is not a record of valid names and groups. */
export class NamedPathsError extends Error {
  override readonly name = "NamedPathsError";
}

const GROUP_NAME = /^[A-Za-z][\w-]*$/;
const GLOB_CHARACTER = /[*?[\]{}()!]/;
const PACKAGE_NAME = /^(?:@[a-z0-9~._-]+\/)?[a-z0-9~._-]+$/;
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
    throw new NamedPathsError("namedPaths must be an object of group name to a group.");
  }
  for (const [name, group] of Object.entries(namedPaths)) {
    if (!GROUP_NAME.test(name)) {
      throw new NamedPathsError(
        `namedPaths group "${name}" is not a valid name: use letters, digits, "_" or "-", starting with a letter.`,
      );
    }
    validateGroup(name, group);
  }
}

function validateGroup(name: string, group: unknown): void {
  const shape = `namedPaths group "${name}" must be a list of globs or an object with "files" and "packages" lists`;
  const isList = Array.isArray(group);
  if (!isList && (typeof group !== "object" || group === null)) {
    throw new NamedPathsError(`${shape}.`);
  }

  const { files, packages, ...rest } = isList
    ? { files: group as unknown, packages: undefined }
    : (group as Record<string, unknown>);
  if (Object.keys(rest).length > 0) {
    throw new NamedPathsError(`${shape}, not "${Object.keys(rest).join('", "')}".`);
  }
  if (files !== undefined) validateFiles(name, files);
  if (packages !== undefined) validatePackages(name, packages);
  if (listOf(files).length + listOf(packages).length === 0) {
    throw new NamedPathsError(`namedPaths group "${name}" must name at least one glob or package.`);
  }
}

function listOf(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : [];
}

function validateFiles(name: string, files: unknown): void {
  if (!Array.isArray(files) || files.some((glob) => typeof glob !== "string" || glob === "")) {
    throw new NamedPathsError(`namedPaths group "${name}" must list non-empty globs in "files".`);
  }
}

function validatePackages(name: string, packages: unknown): void {
  if (!Array.isArray(packages)) {
    throw new NamedPathsError(`namedPaths group "${name}" must list package names in "packages".`);
  }
  for (const entry of packages) {
    if (typeof entry === "string" && GLOB_CHARACTER.test(entry)) {
      throw new NamedPathsError(
        `namedPaths group "${name}": "${entry}" is a glob; "packages" takes exact package names like "@acme/ui".`,
      );
    }
    if (typeof entry !== "string" || !PACKAGE_NAME.test(entry)) {
      throw new NamedPathsError(
        `namedPaths group "${name}": ${JSON.stringify(entry)} is not a package name ("name" or "@scope/name").`,
      );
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

/** Repository globs of a group. */
function filesOf(group: NamedPathGroup): readonly string[] {
  return Array.isArray(group) ? group : ((group as { files?: readonly string[] }).files ?? []);
}

/** Package names of a group. */
function packagesOf(group: NamedPathGroup): readonly string[] {
  return Array.isArray(group) ? [] : ((group as { packages?: readonly string[] }).packages ?? []);
}

/**
 * The first group the file is in, or undefined. A repository file outside
 * `root` matches nothing, and neither does a test or story file, even when a
 * glob covers it.
 */
export function groupFor(
  namedPaths: NamedPaths | undefined,
  filename: string,
  root: string,
): string | undefined {
  if (namedPaths === undefined) return undefined;
  const inModules = afterLastNodeModules(toPosix(filename));
  const subject = inModules ?? repositoryPath(filename, root);
  if (subject === undefined || isTestOrStory(subject)) return undefined;

  const owner = inModules === undefined ? undefined : packageOf(inModules);
  for (const [name, group] of Object.entries(namedPaths)) {
    const hit =
      owner === undefined
        ? filesOf(group).some((glob) => posix.matchesGlob(subject, glob))
        : packagesOf(group).includes(owner);
    if (hit) return name;
  }
  return undefined;
}

/** The package a path inside node_modules belongs to: one segment, or two for a scope. */
function packageOf(inModules: string): string | undefined {
  const [first, second] = inModules.split("/");
  if (first === undefined || first === "") return undefined;
  if (!first.startsWith("@")) return first;
  return second === undefined ? undefined : `${first}/${second}`;
}

function repositoryPath(filename: string, root: string): string | undefined {
  const relativePath = toPosix(relative(root, filename));
  return relativePath === "" || relativePath.startsWith("..") ? undefined : relativePath;
}

function toPosix(path: string): string {
  return path.split(sep).join("/");
}

/** Every package any group names, once each, in key order. */
export function packageNames(namedPaths: NamedPaths | undefined): string[] {
  const names = new Set<string>();
  for (const group of Object.values(namedPaths ?? {})) {
    for (const name of packagesOf(group)) names.add(name);
  }
  return [...names];
}
