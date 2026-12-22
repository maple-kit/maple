import { describe, expect, it } from "vitest";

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
