import { describe, expect, it } from "vitest";

import {
  groupFor,
  NamedPathsError,
  packageNames,
  validateNamedPaths,
} from "../src/tagger/named-paths.js";

const ROOT = "/repo/app";

const GROUPS = {
  designSystem: ["@acme/ui/**"],
  localUi: ["src/components/ui/**", "src/widgets/*.tsx"],
  everything: ["src/**"],
};

describe("which group a file is in", () => {
  const cases: ReadonlyArray<readonly [string, string, string | undefined]> = [
    ["a repo file under a glob", `${ROOT}/src/components/ui/Button.tsx`, "localUi"],
    ["a repo file nested deeper", `${ROOT}/src/components/ui/forms/Field.tsx`, "localUi"],
    ["a single-star glob", `${ROOT}/src/widgets/Clock.tsx`, "localUi"],
    ["a single star does not cross a directory", `${ROOT}/src/widgets/a/Clock.tsx`, "everything"],
    ["a repo file that only the broad group matches", `${ROOT}/src/App.tsx`, "everything"],
    ["a repo file no group matches", `${ROOT}/lib/util.tsx`, undefined],
    ["a file outside the root", "/elsewhere/src/components/ui/A.tsx", undefined],
    ["a package file", `${ROOT}/node_modules/@acme/ui/dist/index.mjs`, "designSystem"],
    [
      "a pnpm realpath, by the part after the last node_modules",
      `${ROOT}/node_modules/.pnpm/@acme+ui@1.0.0/node_modules/@acme/ui/dist/index.mjs`,
      "designSystem",
    ],
    ["another package", `${ROOT}/node_modules/lodash/index.js`, undefined],
    [
      "a package whose name only starts the same",
      `${ROOT}/node_modules/@acme/ui-kit/a.js`,
      undefined,
    ],
  ];

  it.each(cases)("%s", (_name, file, expected) => {
    expect(groupFor(GROUPS, file, ROOT)).toBe(expected);
  });

  it("lets the first group in key order win when two match", () => {
    const file = `${ROOT}/src/components/ui/Button.tsx`;

    expect(groupFor({ broad: ["src/**"], narrow: ["src/components/ui/**"] }, file, ROOT)).toBe(
      "broad",
    );
    expect(groupFor({ narrow: ["src/components/ui/**"], broad: ["src/**"] }, file, ROOT)).toBe(
      "narrow",
    );
  });

  it("names nothing when there are no groups", () => {
    expect(groupFor(undefined, `${ROOT}/src/a.tsx`, ROOT)).toBeUndefined();
  });
});

describe("validating the option", () => {
  const bad: ReadonlyArray<readonly [string, unknown, RegExp]> = [
    ["an array", [], /object/],
    ["null", null, /object/],
    ["a name starting with a digit", { "1ui": ["a/**"] }, /not a valid name/],
    ["a name with a space", { "my ui": ["a/**"] }, /not a valid name/],
    ["a name with a quote", { 'a"b': ["a/**"] }, /not a valid name/],
    ["globs that are a string", { ui: "a/**" }, /list of non-empty globs/],
    ["an empty glob", { ui: [""] }, /list of non-empty globs/],
    ["a glob that is not a string", { ui: [1] }, /list of non-empty globs/],
  ];

  it.each(bad)("rejects %s", (_name, value, message) => {
    expect(() => validateNamedPaths(value)).toThrow(NamedPathsError);
    expect(() => validateNamedPaths(value)).toThrow(message);
  });

  it("accepts a name with a dash and an underscore", () => {
    expect(() => validateNamedPaths({ "design-system_v2": ["a/**"] })).not.toThrow();
  });
});

describe("the packages the globs name", () => {
  const cases: ReadonlyArray<readonly [string, Record<string, string[]>, string[]]> = [
    ["a scoped package", { a: ["@acme/ui/**"] }, ["@acme/ui"]],
    ["an unscoped package", { a: ["lodash/**"] }, ["lodash"]],
    ["a deep glob in a package", { a: ["@acme/ui/dist/**/*.js"] }, ["@acme/ui"]],
    ["a wildcard scope names no package", { a: ["@acme/*"] }, []],
    ["a leading wildcard names no package", { a: ["**/ui/**"] }, []],
    ["the same package twice", { a: ["@acme/ui/a/**"], b: ["@acme/ui/b/**"] }, ["@acme/ui"]],
  ];

  it.each(cases)("%s", (_name, groups, expected) => {
    expect(packageNames(groups)).toEqual(expected);
  });
});
