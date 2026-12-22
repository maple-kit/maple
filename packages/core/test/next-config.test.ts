import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import { MAPLE_LOADER, MapleConfigError, TAGGED_FILES, withMaple } from "../src/next/index.js";

interface Rules {
  readonly [glob: string]: { loaders?: { loader: string; options?: { root?: string } }[] };
}

function rulesOf(config: Record<string, unknown>): Rules {
  return (config["turbopack"] as { rules?: Rules } | undefined)?.rules ?? {};
}

function stripping(config: Record<string, unknown>): unknown {
  return (config["compiler"] as { reactRemoveProperties?: unknown }).reactRemoveProperties;
}

describe("a preview build", () => {
  const built: Record<string, unknown> = withMaple({}, { preview: true, root: "/repo/app" });

  it("tags every tsx by filename, because a path glob never matches", () => {
    expect(Object.keys(rulesOf(built))).toEqual([TAGGED_FILES]);
    expect(TAGGED_FILES).not.toContain("/");
  });

  it("points the rule at the loader, with the root paths are relative to", () => {
    expect(rulesOf(built)[TAGGED_FILES]?.loaders).toEqual([
      { loader: MAPLE_LOADER, options: { root: "/repo/app" } },
    ]);
  });

  it("does not strip what it just added, which is the whole failure", () => {
    expect(stripping(built)).toBe(false);
  });

  it("tags under webpack too, so the escape hatch is not a silent downgrade", () => {
    const module: { rules: unknown[] } = { rules: [] };
    const hook = built["webpack"] as (
      config: unknown,
      context: unknown,
    ) => {
      module: typeof module;
    };

    expect(hook({ module }, {}).module.rules).toHaveLength(1);
  });

  it("runs the application's own webpack hook first, and keeps what it did", () => {
    const own = withMaple(
      { webpack: () => ({ module: { rules: ["theirs"] } }) },
      { preview: true },
    );
    const hook = own.webpack as (
      config: unknown,
      context: unknown,
    ) => { module: { rules: unknown[] } };

    expect(hook({ module: { rules: [] } }, {}).module.rules[0]).toBe("theirs");
  });

  it("keeps rules the application already had", () => {
    const own = withMaple({ turbopack: { rules: { "*.svg": {} } } }, { preview: true });

    expect(Object.keys(rulesOf(own)).sort((a, b) => a.localeCompare(b))).toEqual([
      "*.svg",
      TAGGED_FILES,
    ]);
  });
});

describe("a preview build with namedPaths", () => {
  const namedPaths = { localUi: ["src/ui/**"] };

  it("hands the groups to the loader", () => {
    const built = withMaple({}, { preview: true, root: "/repo", namedPaths });

    expect(rulesOf(built)[TAGGED_FILES]?.loaders).toEqual([
      { loader: MAPLE_LOADER, options: { root: "/repo", namedPaths } },
    ]);
  });

  it("refuses an invalid group name", () => {
    expect(() => withMaple({}, { preview: true, namedPaths: { "no good": ["a/**"] } })).toThrow(
      /not a valid name/,
    );
  });
});

describe("a preview build naming packages", () => {
  const project = mkdtempSync(join(tmpdir(), "maple-pkgs-"));
  mkdirSync(join(project, "node_modules", "@acme", "ui"), { recursive: true });
  mkdirSync(join(project, "node_modules", "lodash"), { recursive: true });
  afterAll(() => rmSync(project, { recursive: true, force: true }));

  const namedPaths = { designSystem: ["@acme/ui/**", "lodash/**"] };
  const options = { preview: true, root: project, namedPaths } as const;
  const loaders = [{ loader: MAPLE_LOADER, options: { root: project, namedPaths } }];

  it("scopes a rule to each package's files by path condition", () => {
    const rules = rulesOf(withMaple({}, options));

    expect(rules["*.js"]).toEqual([
      { condition: { path: "**/node_modules/@acme/ui/**" }, loaders },
      { condition: { path: "**/node_modules/lodash/**" }, loaders },
    ]);
    expect(rules["*.mjs"]).toEqual(rules["*.js"]);
    expect(rules["*.jsx"]).toEqual(rules["*.js"]);
  });

  it("adds no package rule when no glob names a package", () => {
    const rules = rulesOf(
      withMaple({}, { preview: true, root: project, namedPaths: { a: ["**/ui/**", "src/ui/**"] } }),
    );

    expect(Object.keys(rules)).toEqual([TAGGED_FILES]);
  });

  it("keeps a rule the application has for the same key, beside ours", () => {
    const own = { loaders: ["their-loader"] };
    const rules = rulesOf(withMaple({ turbopack: { rules: { "*.js": own } } }, options));

    expect(rules["*.js"]).toHaveLength(3);
    expect((rules["*.js"] as unknown[])[0]).toBe(own);
  });

  it("appends to a list the application already has", () => {
    const rules = rulesOf(withMaple({ turbopack: { rules: { "*.mjs": ["a", "b"] } } }, options));

    expect((rules["*.mjs"] as unknown[]).slice(0, 2)).toEqual(["a", "b"]);
    expect(rules["*.mjs"]).toHaveLength(4);
  });

  it("adds a webpack rule that includes only those packages", () => {
    const built: Record<string, unknown> = withMaple({}, options);
    const hook = built["webpack"] as (
      config: unknown,
      context: unknown,
    ) => { module: { rules: { test: RegExp; include?: RegExp[] }[] } };
    const added = hook({ module: { rules: [] } }, {}).module.rules[1];

    expect(added?.include?.map((re) => re.test("/r/node_modules/@acme/ui/dist/a.js"))).toEqual([
      true,
      false,
    ]);
    expect(added?.include?.[0]?.test("C:\\r\\node_modules\\@acme\\ui\\a.js")).toBe(true);
    expect(added?.include?.[0]?.test("/r/node_modules/@acme/ui-kit/a.js")).toBe(false);
    expect(added?.test.test("a.mjs")).toBe(true);
    expect(added?.test.test("a.jsx")).toBe(true);
  });
});

describe("every other build", () => {
  const built: Record<string, unknown> = withMaple({}, { preview: false });

  it("adds no rule, so nothing is tagged", () => {
    expect(rulesOf(built)).toEqual({});
  });

  it("strips the attributes by pattern", () => {
    expect(stripping(built)).toEqual({ properties: ["^data-maple-"] });
  });

  it("strips whatever else the application asked for, after Maple's own", () => {
    const own = withMaple({}, { preview: false, removeProperties: ["^data-test"] });

    expect(stripping(own)).toEqual({ properties: ["^data-maple-", "^data-test"] });
  });

  it("leaves a webpack hook it has nothing to add to alone", () => {
    const hook = () => ({});
    expect(withMaple({ webpack: hook }, { preview: false }).webpack).toBe(hook);
  });
});

describe("a config that already owns the stripping", () => {
  it("refuses rather than merging, because two owners is the bug", () => {
    const already = { compiler: { reactRemoveProperties: { properties: ["^data-test"] } } };

    expect(() => withMaple(already, { preview: true })).toThrow(MapleConfigError);
  });

  it("says where to put the patterns instead", () => {
    const already = { compiler: { reactRemoveProperties: false } };

    expect(() => withMaple(already, { preview: false })).toThrow(/removeProperties/);
  });

  it("keeps every other compiler option the application set", () => {
    const built = withMaple({ compiler: { removeConsole: true } }, { preview: true });

    expect((built.compiler as { removeConsole?: boolean }).removeConsole).toBe(true);
  });
});
