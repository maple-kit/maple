/**
 * The Next integration: one wrapper that owns both halves of tagging.
 *
 * Tagging a build takes two settings that have to agree — a loader that adds
 * the attributes and a dead-attribute pass that must not remove them on the
 * same build. Wired by hand they disagree silently: the page renders, nothing
 * warns, and every comment anchors to "this page" with no name and no file.
 * Both real ways to get that wrong are in `docs/tagger.md`; this is the fix
 * for both, because one flag now drives both settings.
 */

import { ATTRIBUTE_PATTERN } from "../tagger/attributes.js";
import { packageNames, validateNamedPaths } from "../tagger/named-paths.js";

import type { NamedPaths } from "../tagger/named-paths.js";

/** The loader specifier, which is also what a hand-written config would name. */
export const MAPLE_LOADER = "@maple-kit/core/loader";

/**
 * A filename glob, not a path one. Turbopack matches a rule key containing a
 * separator against the whole path, so `src/**` never matches and the tagger
 * silently does nothing — one of the two ways this used to go wrong.
 */
export const TAGGED_FILES = "*.tsx";

/** Where a named package's compiled files are; each rule is scoped by a path condition. */
export const PACKAGE_FILES = ["*.js", "*.mjs", "*.jsx"] as const;

/**
 * The parts of a Next config this touches, typed loosely on purpose: `next` is
 * not a dependency here, and a narrower shape would refuse the real
 * `NextConfig` under `exactOptionalPropertyTypes`.
 */
export interface NextConfigLike {
  readonly compiler?: unknown;
  readonly turbopack?: unknown;
  readonly webpack?: unknown;
}

type Bag = Record<string, unknown>;

/** How the build is set up. */
export interface WithMapleOptions {
  /**
   * Whether this build is a preview. True tags and keeps the attributes;
   * false strips them. It is the only switch, so the two halves cannot differ.
   */
  readonly preview: boolean;
  /** Directory emitted paths are relative to. Defaults to the build's own root. */
  readonly root?: string;
  /**
   * Groups of files whose components carry `data-maple-path`, as group name to
   * globs. Throws on an invalid name or glob list.
   */
  readonly namedPaths?: NamedPaths;
  /** Extra attribute patterns the application wants stripped from production. */
  readonly removeProperties?: readonly string[];
}

/** Raised when a config already sets something `withMaple` has to own. */
export class MapleConfigError extends Error {
  override readonly name = "MapleConfigError";
}

/**
 * Wraps a Next config so Maple tags a preview build and no other.
 *
 * ```ts
 * export default withMaple(config, { preview: process.env.VERCEL_ENV === "preview" });
 * ```
 *
 * Throws rather than merging when the config already sets
 * `compiler.reactRemoveProperties`: that field decides whether the tagger's
 * work survives, and two owners for it is the bug this exists to prevent.
 * Pass the patterns through `removeProperties` instead.
 */
export function withMaple<T extends NextConfigLike>(config: T, options: WithMapleOptions): T {
  if (options.namedPaths !== undefined) validateNamedPaths(options.namedPaths);
  const compiler = (config.compiler ?? {}) as Bag;
  if (compiler["reactRemoveProperties"] !== undefined) {
    throw new MapleConfigError(
      "withMaple owns compiler.reactRemoveProperties, because it decides whether the " +
        "tagger's attributes survive the build. Pass extra patterns as removeProperties.",
    );
  }

  const webpack = webpackWith(config.webpack, options);
  const turbopack = { ...(config.turbopack as Bag | undefined), rules: rulesFor(config, options) };

  return {
    ...config,
    compiler: {
      ...compiler,
      // False on a preview, so the attributes the loader just added survive.
      reactRemoveProperties: options.preview ? false : { properties: stripped(options) },
    },
    ...(options.preview ? { turbopack } : {}),
    ...(webpack === undefined ? {} : { webpack }),
  };
}

/** Maple's own pattern first, then whatever else the application strips. */
function stripped(options: WithMapleOptions): string[] {
  return [ATTRIBUTE_PATTERN, ...(options.removeProperties ?? [])];
}

function loaderRule(options: WithMapleOptions) {
  const { root, namedPaths } = options;
  return {
    loader: MAPLE_LOADER,
    options: {
      ...(root === undefined ? {} : { root }),
      ...(namedPaths === undefined ? {} : { namedPaths }),
    },
  };
}

/** The application's own rules, plus the ones that tag. Preview builds only. */
function rulesFor(config: NextConfigLike, options: WithMapleOptions): Bag {
  const existing = ((config.turbopack as Bag | undefined)?.["rules"] ?? {}) as Bag;
  const rules: Bag = { ...existing, [TAGGED_FILES]: { loaders: [loaderRule(options)] } };

  const packages = packageNames(options.namedPaths, options.root ?? process.cwd());
  if (packages.length === 0) return rules;
  for (const key of PACKAGE_FILES) rules[key] = withPackageRule(existing[key], packages, options);
  return rules;
}

/**
 * Compiled packages: one rule per package, scoped by a path condition, beside
 * any rule the application has for the key (Turbopack takes a list there).
 */
function withPackageRule(
  existing: unknown,
  packages: string[],
  options: WithMapleOptions,
): unknown {
  const ours = packages.map((name) => ({
    condition: { path: `**/node_modules/${name}/**` },
    loaders: [loaderRule(options)],
  }));
  if (existing === undefined) return ours;
  return [...(Array.isArray(existing) ? (existing as unknown[]) : [existing]), ...ours];
}

/** The part of a webpack config a rule is pushed onto. */
interface WebpackConfigLike {
  module?: { rules?: unknown[] };
}

type WebpackHook = (config: WebpackConfigLike, context: unknown) => WebpackConfigLike;

/**
 * `next dev --webpack` is a real escape hatch, and a build that quietly stops
 * tagging when it is taken is the same silence in a second place.
 */
function webpackWith(existing: unknown, options: WithMapleOptions): unknown {
  if (!options.preview) return existing;
  const before = existing as WebpackHook | undefined;

  return (config: WebpackConfigLike, context: unknown): WebpackConfigLike => {
    const built = before ? before(config, context) : config;
    const rules = built.module?.rules ?? [];
    rules.push({ test: /\.tsx$/, exclude: /node_modules/, use: [loaderRule(options)] });
    const packages = packageNames(options.namedPaths, options.root ?? process.cwd());
    if (packages.length > 0) {
      const include = packages.map((name) => packageDirectory(name));
      rules.push({ test: /\.(?:m?js|jsx)$/, include, use: [loaderRule(options)] });
    }
    return { ...built, module: { ...built.module, rules } };
  };
}

const SEPARATOR = "[\\\\/]";

/** Matches the package under any layout, since a pnpm realpath nests node_modules. */
function packageDirectory(name: string): RegExp {
  const parts = name.split("/").map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(`${SEPARATOR}node_modules${SEPARATOR}${parts.join(SEPARATOR)}${SEPARATOR}`);
}
