import { describe, expect, it } from "vitest";

import {
  groupFor,
  NamedPathsError,
  packageNames,
  validateNamedPaths,
} from "../src/tagger/named-paths.js";

const ROOT = "/repo/app";

const GROUPS = {
  designSystem: { packages: ["@acme/ui", "lodash"] },
  localUi: ["src/components/ui/**", "src/widgets/*.tsx"],
  mixed: { files: ["lib/**"], packages: ["@acme/icons"] },
  everything: { files: ["src/**"] },
};

describe("which group a file is in", () => {
  const cases: ReadonlyArray<readonly [string, string, string | undefined]> = [
    ["a repo file under a glob", `${ROOT}/src/components/ui/Button.tsx`, "localUi"],
    ["a repo file nested deeper", `${ROOT}/src/components/ui/forms/Field.tsx`, "localUi"],
    ["a single-star glob", `${ROOT}/src/widgets/Clock.tsx`, "localUi"],
    ["a single star does not cross a directory", `${ROOT}/src/widgets/a/Clock.tsx`, "everything"],
    ["a repo file that only the broad group matches", `${ROOT}/src/App.tsx`, "everything"],
    ["a repo file in the files of a mixed group", `${ROOT}/lib/util.tsx`, "mixed"],
    ["a repo file no group matches", `${ROOT}/other/util.tsx`, undefined],
    ["a file outside the root", "/elsewhere/src/components/ui/A.tsx", undefined],
    ["a package file", `${ROOT}/node_modules/@acme/ui/dist/index.mjs`, "designSystem"],
    [
      "a pnpm realpath, by the part after the last node_modules",
      `${ROOT}/node_modules/.pnpm/@acme+ui@1.0.0/node_modules/@acme/ui/dist/index.mjs`,
      "designSystem",
    ],
    ["a story file", `${ROOT}/src/components/ui/Button.stories.tsx`, undefined],
    ["a test file", `${ROOT}/src/components/ui/Button.test.tsx`, undefined],
    ["a spec file", `${ROOT}/src/components/ui/Button.spec.jsx`, undefined],
    ["a file in __tests__", `${ROOT}/src/components/ui/__tests__/Button.tsx`, undefined],
    ["a file in __mocks__", `${ROOT}/src/components/ui/__mocks__/Button.tsx`, undefined],
    ["an unscoped package file", `${ROOT}/node_modules/lodash/index.js`, "designSystem"],
    ["a package of a mixed group", `${ROOT}/node_modules/@acme/icons/a.js`, "mixed"],
    [
      "a nested node_modules, by the innermost package",
      `${ROOT}/node_modules/lodash/node_modules/@acme/ui/a.js`,
      "designSystem",
    ],
    [
      "a nested node_modules whose outer package is named",
      `${ROOT}/node_modules/@acme/ui/node_modules/other/a.js`,
      undefined,
    ],
    ["a story in a package", `${ROOT}/node_modules/@acme/ui/dist/a.stories.js`, undefined],
    ["a file that only has test in its name", `${ROOT}/src/components/ui/Contest.tsx`, "localUi"],
    ["another package", `${ROOT}/node_modules/react/index.js`, undefined],
    ["a scope alone, with no package", `${ROOT}/node_modules/@acme`, undefined],
    [
      "a package whose name only starts the same",
      `${ROOT}/node_modules/@acme/ui-kit/a.js`,
      undefined,
    ],
  ];

  it.each(cases)("%s", (_name, file, expected) => {
    expect(groupFor(GROUPS, file, ROOT)).toBe(expected);
  });

  it("never matches a files glob against a file in node_modules", () => {
    const groups = { all: ["**"], deep: { files: ["node_modules/**", "@acme/ui/**", "**/*.js"] } };

    expect(groupFor(groups, `${ROOT}/node_modules/@acme/ui/dist/a.js`, ROOT)).toBeUndefined();
    expect(groupFor(groups, `${ROOT}/node_modules/lodash/a.js`, ROOT)).toBeUndefined();
    expect(groupFor(groups, `${ROOT}/src/a.js`, ROOT)).toBe("all");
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
    ["a group that is a string", { ui: "a/**" }, /list of globs or an object/],
    ["a group that is null", { ui: null }, /list of globs or an object/],
    ["a group with an unknown key", { ui: { file: ["a"] } }, /not "file"/],
    ["an empty glob", { ui: [""] }, /non-empty globs/],
    ["a glob that is not a string", { ui: [1] }, /non-empty globs/],
    ["files that are a string", { ui: { files: "a" } }, /non-empty globs/],
    ["an empty list", { ui: [] }, /at least one/],
    ["an empty object", { ui: {} }, /at least one/],
    ["two empty lists", { ui: { files: [], packages: [] } }, /at least one/],
    ["packages that are a string", { ui: { packages: "@acme/ui" } }, /list package names/],
    ["a package glob", { ui: { packages: ["@acme/ui/**"] } }, /is a glob/],
    ["a wildcard scope", { ui: { packages: ["@acme/*"] } }, /is a glob/],
    ["a package subpath", { ui: { packages: ["@acme/ui/dist"] } }, /not a package name/],
    ["a scope alone", { ui: { packages: ["@acme"] } }, /not a package name/],
    ["an empty package", { ui: { packages: [""] } }, /not a package name/],
    ["a package that is not a string", { ui: { packages: [1] } }, /not a package name/],
    ["an uppercase package", { ui: { packages: ["Acme"] } }, /not a package name/],
  ];

  it.each(bad)("rejects %s", (_name, value, message) => {
    expect(() => validateNamedPaths(value)).toThrow(NamedPathsError);
    expect(() => validateNamedPaths(value)).toThrow(message);
  });

  const good: ReadonlyArray<readonly [string, unknown]> = [
    ["a name with a dash and an underscore", { "design-system_v2": ["a/**"] }],
    ["a list of globs", { ui: ["src/**"] }],
    ["files only", { ui: { files: ["src/**"] } }],
    ["packages only", { ui: { packages: ["@acme/ui", "lodash", "left-pad.js"] } }],
    ["both lists", { ui: { files: ["src/**"], packages: ["@acme/ui"] } }],
    ["one empty list beside a full one", { ui: { files: [], packages: ["a"] } }],
  ];

  it.each(good)("accepts %s", (_name, value) => {
    expect(() => validateNamedPaths(value)).not.toThrow();
  });
});

describe("the packages the groups name", () => {
  it("is the union of every packages list, once each, in key order", () => {
    expect(
      packageNames({
        a: { packages: ["@acme/ui", "lodash"] },
        b: ["src/**"],
        c: { files: ["lib/**"], packages: ["lodash", "@acme/icons"] },
      }),
    ).toEqual(["@acme/ui", "lodash", "@acme/icons"]);
  });

  it("is empty without packages or groups", () => {
    expect(packageNames({ a: ["src/ui/**"] })).toEqual([]);
    expect(packageNames(undefined)).toEqual([]);
  });
});
