import { describe, expect, it } from "vitest";

import mapleLoader from "../src/loader/index.js";

import type { LoaderContextLike } from "../src/loader/index.js";

function run(
  source: string,
  resourcePath: string,
  options: ReturnType<NonNullable<LoaderContextLike["getOptions"]>>,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const context: LoaderContextLike = {
      resourcePath,
      async: () => (error, content) => (error ? reject(error) : resolve(content ?? "")),
      getOptions: () => options,
    };
    mapleLoader.call(context, source);
  });
}

describe("the loader", () => {
  const source = `export function Card() { return <div />; }`;
  const options = { root: "/repo", namedPaths: { localUi: ["src/ui/**"] } };

  it("passes namedPaths through, so a matched file carries the group", async () => {
    expect(await run(source, "/repo/src/ui/Card.tsx", options)).toContain(
      `data-maple-path="localUi"`,
    );
  });

  it("leaves a file no group matches without the attribute", async () => {
    expect(await run(source, "/repo/src/Other.tsx", options)).not.toContain("data-maple-path");
  });
});
