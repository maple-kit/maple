import { describe, expect, it } from "vitest";

import { isTaggable, tagSource } from "../src/tagger/transform.js";

const ROOT = "/repo";
const OPTIONS = {
  root: ROOT,
  namedPaths: { designSystem: { packages: ["@acme/ui"] }, localUi: ["src/ui/**"] },
};
const COMPILED = `import { jsx } from "react/jsx-runtime"; export const A = () => jsx("button", {});`;

describe("which files are taggable", () => {
  const cases: ReadonlyArray<readonly [string, string, boolean]> = [
    ["a repo tsx", `${ROOT}/src/A.tsx`, true],
    ["a repo ts", `${ROOT}/src/a.ts`, false],
    ["a repo js", `${ROOT}/src/a.js`, false],
    ["a named package mjs", `${ROOT}/node_modules/@acme/ui/dist/a.mjs`, true],
    ["a named package js, with a query", `${ROOT}/node_modules/@acme/ui/dist/a.js?v=1`, true],
    ["a named package jsx", `${ROOT}/node_modules/@acme/ui/src/a.jsx`, true],
    ["a named package tsx", `${ROOT}/node_modules/@acme/ui/src/a.tsx`, false],
    ["a named package cjs", `${ROOT}/node_modules/@acme/ui/dist/a.cjs`, false],
    ["a named package css", `${ROOT}/node_modules/@acme/ui/dist/a.css`, false],
    ["an unnamed package", `${ROOT}/node_modules/lodash/a.js`, false],
    ["an unnamed package tsx", `${ROOT}/node_modules/lodash/a.tsx`, false],
    [
      "a pnpm realpath of a named package",
      `${ROOT}/node_modules/.pnpm/@acme+ui@1/node_modules/@acme/ui/dist/a.mjs`,
      true,
    ],
  ];

  it.each(cases)("%s", (_name, file, expected) => {
    expect(isTaggable(file, OPTIONS)).toBe(expected);
  });

  it("leaves every dependency alone when no group is configured", () => {
    expect(isTaggable(`${ROOT}/node_modules/@acme/ui/dist/a.mjs`)).toBe(false);
  });
});

describe("tagging a dependency", () => {
  it("writes the group into the compiled call", async () => {
    const result = await tagSource(COMPILED, `${ROOT}/node_modules/@acme/ui/dist/a.mjs`, OPTIONS);

    expect(result?.code).toContain(`"data-maple-path": "designSystem"`);
    expect(result?.code).not.toContain("data-maple-src");
  });

  it("parses commonjs without failing, and has nothing to write", async () => {
    const cjs = `"use strict"; module.exports = { a: 1 };`;
    const result = await tagSource(cjs, `${ROOT}/node_modules/@acme/ui/dist/a.js`, OPTIONS);

    expect(result?.code).not.toContain("data-maple-path");
  });

  it("returns nothing for a dependency no group names", async () => {
    expect(await tagSource(COMPILED, `${ROOT}/node_modules/lodash/a.mjs`, OPTIONS)).toBeUndefined();
  });

  it("still tags a repo file", async () => {
    const result = await tagSource(
      `export const A = () => <div />;`,
      `${ROOT}/src/ui/A.tsx`,
      OPTIONS,
    );

    expect(result?.code).toContain(`data-maple-path="localUi"`);
  });
});
