/**
 * Running the tagger over one file.
 *
 * Both emitters call this, so the Vite plugin and the Next loader cannot drift
 * into different behaviour. Babel is imported dynamically, so a build that
 * never tags never loads it.
 */

import { mapleTagger } from "./babel.js";
import { groupFor, isInNodeModules } from "./named-paths.js";

import type { TaggerOptions } from "./babel.js";

/** A transformed file, or nothing when the file was left alone. */
export interface Transformed {
  readonly code: string;
  readonly map?: unknown;
}

const TAGGABLE = /\.[jt]sx$/;
const DEPENDENCY = /\.(?:m?js|jsx)$/;

/**
 * True when the tagger has anything to do with this file: application JSX, or a
 * compiled file under node_modules that a named-path glob claims.
 */
export function isTaggable(filename: string, options: TaggerOptions = {}): boolean {
  const file = filename.split("?")[0] ?? filename;
  if (!isInNodeModules(file)) return TAGGABLE.test(file);
  return (
    DEPENDENCY.test(file) &&
    groupFor(options.namedPaths, file, options.root ?? process.cwd()) !== undefined
  );
}

/**
 * Tags one file, or returns undefined when it is not JSX, is a dependency no
 * named path claims, or Babel produced nothing.
 */
export async function tagSource(
  code: string,
  filename: string,
  options: TaggerOptions = {},
): Promise<Transformed | undefined> {
  if (!isTaggable(filename, options)) return undefined;

  const { transformAsync } = await import("@babel/core");
  const result = await transformAsync(code, {
    filename,
    babelrc: false,
    configFile: false,
    sourceMaps: true,
    ...(isInNodeModules(filename)
      ? { sourceType: "unambiguous" as const, parserOpts: { plugins: ["jsx" as const] } }
      : { parserOpts: { plugins: ["jsx" as const, "typescript" as const] } }),
    plugins: [[mapleTagger, options]],
  });

  if (!result?.code) return undefined;
  return { code: result.code, ...(result.map ? { map: result.map } : {}) };
}
