import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import { NamedPathsError } from "../src/tagger/named-paths.js";
import { maple } from "../src/vite/index.js";

const CODE = `export function Card() { return <div />; }`;

async function transform(plugin: ReturnType<typeof maple>, id: string): Promise<string> {
  return (await plugin.transform?.(CODE, id))?.code ?? "";
}

describe("the Vite plugin with namedPaths", () => {
  const namedPaths = { localUi: ["src/ui/**"] };

  it("marks a matched file when tagging", async () => {
    const plugin = maple({ tagger: true, root: "/repo", namedPaths });

    expect(await transform(plugin, "/repo/src/ui/Card.tsx?v=1")).toContain(
      `data-maple-path="localUi"`,
    );
  });

  it("marks nothing when tagging is off", async () => {
    const plugin = maple({ root: "/repo", namedPaths });

    expect(await transform(plugin, "/repo/src/ui/Card.tsx")).toBe("");
  });

  it("refuses an invalid group name when it is created", () => {
    expect(() => maple({ tagger: true, namedPaths: { "no good": ["a/**"] } })).toThrow(
      NamedPathsError,
    );
  });
});

describe("the Vite plugin and named packages", () => {
  const project = mkdtempSync(join(tmpdir(), "maple-pkgs-"));
  mkdirSync(join(project, "node_modules", "@acme", "ui"), { recursive: true });
  mkdirSync(join(project, "node_modules", "lodash"), { recursive: true });
  afterAll(() => rmSync(project, { recursive: true, force: true }));

  const namedPaths = { designSystem: ["@acme/ui/**"], localUi: ["src/ui/**"] };

  it("serves a named package through the transform instead of pre-bundling it", () => {
    const plugin = maple({ tagger: true, root: project, namedPaths });

    expect(plugin.config?.()).toEqual({ optimizeDeps: { exclude: ["@acme/ui"] } });
  });

  it("excludes nothing when tagging is off", () => {
    expect("config" in maple({ root: project, namedPaths })).toBe(false);
  });

  it("has no config hook without namedPaths", () => {
    expect("config" in maple({ tagger: true, root: project })).toBe(false);
  });

  it("transforms a named package's compiled file", async () => {
    const plugin = maple({ tagger: true, root: "/repo", namedPaths });
    const code = `import { jsx } from "react/jsx-runtime"; export const A = () => jsx("b", {});`;
    const out = await plugin.transform?.(code, "/repo/node_modules/@acme/ui/dist/a.mjs");

    expect(out?.code).toContain(`"data-maple-path": "designSystem"`);
  });

  it("leaves another package's file alone", async () => {
    const plugin = maple({ tagger: true, root: "/repo", namedPaths });

    expect(
      await plugin.transform?.("export {}", "/repo/node_modules/lodash/a.mjs"),
    ).toBeUndefined();
  });
});
