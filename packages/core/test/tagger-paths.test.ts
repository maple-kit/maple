import { transformSync } from "@babel/core";
import { describe, expect, it } from "vitest";

import { PATH_ATTRIBUTE } from "../src/tagger/attributes.js";
import { mapleTagger } from "../src/tagger/babel.js";
import { NamedPathsError } from "../src/tagger/named-paths.js";

import type { types, Visitor } from "@babel/core";

const ROOT = "/repo";
const NAMED = { localUi: ["src/ui/**"], rest: ["src/**"] };

function tag(
  code: string,
  filename = `${ROOT}/src/ui/Card.tsx`,
  namedPaths: object | null = NAMED,
): string {
  const result = transformSync(code, {
    filename,
    babelrc: false,
    configFile: false,
    parserOpts: { plugins: ["jsx", "typescript"] },
    plugins: [[mapleTagger, { root: ROOT, ...(namedPaths ? { namedPaths } : {}) }]],
  });
  return result?.code ?? "";
}

function elementName(name: types.JSXOpeningElement["name"]): string {
  if (name.type === "JSXIdentifier") return name.name;
  if (name.type === "JSXMemberExpression")
    return `${elementName(name.object)}.${name.property.name}`;
  return `${name.namespace.name}:${name.name.name}`;
}

/** The elements that carry the attribute, as their tag names, in source order. */
function tagged(code: string): string[] {
  const names: string[] = [];
  const collect = (): { visitor: Visitor } => ({
    visitor: {
      JSXOpeningElement(path) {
        const has = path.node.attributes.some(
          (a) => a.type === "JSXAttribute" && a.name.name === PATH_ATTRIBUTE,
        );
        if (has) names.push(elementName(path.node.name));
      },
    },
  });
  transformSync(code, {
    babelrc: false,
    configFile: false,
    parserOpts: { plugins: ["jsx"] },
    plugins: [collect],
  });
  return names;
}

describe("component roots", () => {
  const cases: ReadonlyArray<readonly [string, string, string[]]> = [
    [
      "an intrinsic root only, not its children",
      `function A() { return <div><span /></div>; }`,
      ["div"],
    ],
    [
      "a nested intrinsic under a composite root",
      `function A() { return <Card><p /></Card>; }`,
      ["Card", "p"],
    ],
    [
      "a composite root around an intrinsic one",
      `function A() { return <Dialog.Content><div><b /></div></Dialog.Content>; }`,
      ["Dialog.Content", "div"],
    ],
    ["a composite root alone", `function A() { return <Button />; }`, ["Button"]],
    [
      "each top-level child of a fragment",
      `function A() { return <><h1 /><p><i /></p></>; }`,
      ["h1", "p"],
    ],
    [
      "both branches of a ternary",
      `function A({ x }) { return x ? <div><a /></div> : <section />; }`,
      ["div", "section"],
    ],
    [
      "the right side of a logical return",
      `function A({ x }) { return x && <div><a /></div>; }`,
      ["div"],
    ],
    ["an arrow with an expression body", `const A = () => <div><a /></div>;`, ["div"]],
    ["an arrow with a block body", `const A = () => { return <div><a /></div>; };`, ["div"]],
    [
      "the top element of a map callback, which is its own function",
      `function A({ xs }) { return <ul>{xs.map((x) => <li><b /></li>)}</ul>; }`,
      ["ul", "li"],
    ],
    [
      "a JSX prop value under an intrinsic parent is not a root",
      `function A() { return <label icon={<svg />}><span /></label>; }`,
      ["label"],
    ],
    [
      "a JSX prop value under a composite parent is a root",
      `function A() { return <Btn icon={<svg />} />; }`,
      ["Btn", "svg"],
    ],
    [
      "a fragment element name",
      `function A() { return <React.Fragment><div /></React.Fragment>; }`,
      ["div"],
    ],
    [
      "a context provider, with its child as the root",
      `function A() { return <Ctx.Provider value={1}><div /></Ctx.Provider>; }`,
      ["div"],
    ],
    [
      "a provider by name",
      `function A() { return <ThemeProvider><Card /></ThemeProvider>; }`,
      ["Card"],
    ],
    ["a bare Fragment", `function A() { return <Fragment><div /></Fragment>; }`, ["div"]],
  ];

  it.each(cases)("marks %s", (_name, code, expected) => {
    expect(tagged(tag(code))).toEqual(expected);
  });
});

describe("which group is written", () => {
  const code = `function A() { return <div />; }`;

  it("writes the group name", () => {
    expect(tag(code)).toContain(`${PATH_ATTRIBUTE}="localUi"`);
  });

  it("writes the first group in key order when two match", () => {
    expect(tag(code, undefined, { rest: ["src/**"], localUi: ["src/ui/**"] })).toContain(
      `${PATH_ATTRIBUTE}="rest"`,
    );
  });

  it("takes the files of an object group", () => {
    expect(tag(code, undefined, { ui: { files: ["src/ui/**"] } })).toContain(
      `${PATH_ATTRIBUTE}="ui"`,
    );
  });

  it("writes nothing in a file no group matches", () => {
    expect(tag(code, `${ROOT}/lib/Card.tsx`)).not.toContain(PATH_ATTRIBUTE);
  });

  const skipped = [
    "src/ui/Card.stories.tsx",
    "src/ui/Card.story.tsx",
    "src/ui/Card.test.tsx",
    "src/ui/Card.spec.tsx",
    "src/ui/__tests__/Card.tsx",
    "src/ui/__mocks__/Card.tsx",
  ];

  it.each(skipped)("writes nothing in %s, though a glob covers it", (file) => {
    expect(tag(code, `${ROOT}/${file}`)).not.toContain(PATH_ATTRIBUTE);
  });

  it("writes nothing without namedPaths", () => {
    expect(tag(code, undefined, null)).not.toContain(PATH_ATTRIBUTE);
  });

  it("writes it after the source and name, and after a spread", () => {
    const output = tag(`function Card(p) { return <div {...p} />; }`);
    const at = (name: string) => output.indexOf(name);

    expect(at("data-maple-src")).toBeLessThan(at(PATH_ATTRIBUTE));
    expect(at("data-maple-name")).toBeLessThan(at(PATH_ATTRIBUTE));
    expect(at("{...p}")).toBeLessThan(at(PATH_ATTRIBUTE));
  });

  it("does not repeat itself when run twice", () => {
    const twice = tag(tag(code));
    expect(twice.split(PATH_ATTRIBUTE)).toHaveLength(2);
  });

  it("still writes the source attributes on an unmatched file's intrinsic elements", () => {
    expect(tag(code, `${ROOT}/lib/Card.tsx`)).toContain("data-maple-src");
  });

  it("refuses an invalid group name", () => {
    expect(() => tag(code, undefined, { "bad name": ["a/**"] })).toThrow(NamedPathsError);
  });
});
