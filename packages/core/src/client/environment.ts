/**
 * Whether this build is a development one, as the host application's bundler
 * says. Bundlers replace the literal `process.env.NODE_ENV` expression; where
 * nothing did, `process` does not exist in a browser and the answer is no.
 */

/** True when `NODE_ENV` is `development`. */
export function developmentBuild(): boolean {
  try {
    return process.env["NODE_ENV"] === "development";
  } catch {
    return false;
  }
}
