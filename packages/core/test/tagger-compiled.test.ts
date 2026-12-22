import { transformSync } from "@babel/core";
import { describe, expect, it } from "vitest";

import { mapleTagger } from "../src/tagger/babel.js";

const ROOT = "/repo";
const FILE = `${ROOT}/node_modules/@acme/ui/dist/index.mjs`;
const NAMED = { designSystem: { packages: ["@acme/ui"] } };

function tag(code: string, filename = FILE): string {
  const result = transformSync(code, {
    filename,
    babelrc: false,
    configFile: false,
    sourceType: "module",
    parserOpts: { plugins: ["jsx"] },
    plugins: [[mapleTagger, { root: ROOT, namedPaths: NAMED }]],
  });
  return (result?.code ?? "").replaceAll(/\s+/g, " ");
}

const ATTRIBUTE = `"data-maple-path": "designSystem"`;
const JSX_IMPORT = `import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";`;

describe("compiled jsx calls", () => {
  const cases: ReadonlyArray<readonly [string, string, string]> = [
    [
      "an intrinsic root, with the group last",
      `${JSX_IMPORT} export const A = () => _jsx("button", { className: "a", children: "x" });`,
      `_jsx("button", { className: "a", children: "x", ${ATTRIBUTE} })`,
    ],
    [
      "a null props argument becomes an object",
      `${JSX_IMPORT} export const A = () => _jsx("button", null);`,
      `_jsx("button", { ${ATTRIBUTE} })`,
    ],
    [
      "an undefined props argument becomes an object",
      `${JSX_IMPORT} export const A = () => _jsx("button", void 0);`,
      `_jsx("button", { ${ATTRIBUTE} })`,
    ],
    [
      "a props identifier is spread first",
      `${JSX_IMPORT} export const A = (props) => _jsx("button", props);`,
      `_jsx("button", { ...props, ${ATTRIBUTE} })`,
    ],
    [
      "a composite root",
      `${JSX_IMPORT} export const A = (p) => _jsx(Primitive.Content, { ...p });`,
      `_jsx(Primitive.Content, { ...p, ${ATTRIBUTE} })`,
    ],
    [
      "the key argument is left alone",
      `${JSX_IMPORT} export const A = () => _jsx("li", { children: "x" }, "k");`,
      `_jsx("li", { children: "x", ${ATTRIBUTE} }, "k")`,
    ],
    [
      "a jsxDEV call keeps its trailing arguments",
      `import { jsxDEV } from "react/jsx-dev-runtime"; export const A = () => jsxDEV("li", {}, "k", false, { fileName: "a" }, this);`,
      `jsxDEV("li", { ${ATTRIBUTE} }, "k", false, { fileName: "a" }, this)`,
    ],
    [
      "jsxs with a children array",
      `${JSX_IMPORT} export const A = () => _jsxs("div", { children: [_jsx("b", {}), "t"] });`,
      `_jsxs("div", { children: [_jsx("b", {}), "t"], ${ATTRIBUTE} })`,
    ],
  ];

  it.each(cases)("marks %s", (_name, code, expected) => {
    expect(tag(code)).toContain(expected);
  });

  it("marks the root and not the intrinsic nested in it", () => {
    const output = tag(
      `${JSX_IMPORT} export const A = () => _jsxs("div", { children: [_jsx("b", {}), _jsx("i", {})] });`,
    );

    expect(output.split(ATTRIBUTE)).toHaveLength(2);
    expect(output).toContain(`_jsx("b", {})`);
  });

  it("marks a composite root and the intrinsic under it, since composites are transparent", () => {
    const output = tag(
      `${JSX_IMPORT} export const A = () => _jsx(Card, { children: _jsx("p", {}) });`,
    );

    expect(output.split(ATTRIBUTE)).toHaveLength(3);
  });

  it("does not mark a fragment, but marks its children", () => {
    const output = tag(
      `${JSX_IMPORT} export const A = () => _jsxs(_Fragment, { children: [_jsx("h1", {}), _jsx("p", {})] });`,
    );

    expect(output).toContain(`_jsxs(_Fragment, { children: [_jsx("h1", { ${ATTRIBUTE} })`);
    expect(output.split(ATTRIBUTE)).toHaveLength(3);
  });

  it("treats a callback as its own function, so its top call is a root", () => {
    const output = tag(
      `${JSX_IMPORT} export const A = ({ xs }) => _jsx("ul", { children: xs.map((x) => _jsx("li", {})) });`,
    );

    expect(output).toContain(`_jsx("li", { ${ATTRIBUTE} })`);
    expect(output.split(ATTRIBUTE)).toHaveLength(3);
  });

  it("is idempotent", () => {
    const once = tag(`${JSX_IMPORT} export const A = (p) => _jsx("button", p);`);

    expect(tag(once).split(ATTRIBUTE)).toHaveLength(2);
  });

  it("ignores a call to a function of the same name that is not the import", () => {
    const output = tag(
      `${JSX_IMPORT} export const A = () => { const _jsx = (t) => t; return _jsx("button"); };`,
    );

    expect(output).not.toContain("data-maple-path");
  });
});

describe("compiled createElement calls", () => {
  const cases: ReadonlyArray<readonly [string, string, string]> = [
    [
      "a namespace import",
      `import * as React$1 from "react"; export const A = () => React$1.createElement("button", { type: "button" }, "x");`,
      `React$1.createElement("button", { type: "button", ${ATTRIBUTE} }, "x")`,
    ],
    [
      "a default import",
      `import React from "react"; export const A = () => React.createElement("button", null, "x");`,
      `React.createElement("button", { ${ATTRIBUTE} }, "x")`,
    ],
    [
      "a named import with an alias",
      `import { createElement as h } from "react"; export const A = () => h("button", undefined);`,
      `h("button", { ${ATTRIBUTE} })`,
    ],
    [
      "a call with no props argument",
      `import { createElement } from "react"; export const A = () => createElement("button");`,
      `createElement("button", { ${ATTRIBUTE} })`,
    ],
  ];

  it.each(cases)("marks %s", (_name, code, expected) => {
    expect(tag(code)).toContain(expected);
  });

  it("does not mark a context provider, by member or by name", () => {
    const output = tag(
      `import { jsx } from "react/jsx-runtime"; export const A = () => jsx(Ctx.Provider, { value: 1, children: jsx(ThemeProvider, { children: jsx("div", {}) }) });`,
    );

    expect(output).toContain(`jsx(Ctx.Provider, { value: 1,`);
    expect(output.split(ATTRIBUTE)).toHaveLength(2);
    expect(output).toContain(`jsx("div", { ${ATTRIBUTE} })`);
  });

  it("does not mark React.Fragment", () => {
    const output = tag(
      `import * as React from "react"; export const A = () => React.createElement(React.Fragment, null, React.createElement("p", null));`,
    );

    expect(output).toContain(`React.createElement(React.Fragment, null`);
    expect(output.split(ATTRIBUTE)).toHaveLength(2);
  });

  it("marks only the outer element of a nested createElement", () => {
    const output = tag(
      `import * as React from "react"; export const A = () => React.createElement("div", null, React.createElement("b", null));`,
    );

    expect(output.split(ATTRIBUTE)).toHaveLength(2);
  });

  it("marks the return of each class render", () => {
    const output = tag(
      `import { Component, createElement } from "react"; export class A extends Component { render() { return createElement("div", null, createElement("b", null)); } }`,
    );

    expect(output.split(ATTRIBUTE)).toHaveLength(2);
  });
});

describe("compiled code that is left alone", () => {
  it("does nothing to an unrelated import of the same name", () => {
    const output = tag(`import { jsx } from "other"; export const A = () => jsx("div", null);`);

    expect(output).not.toContain("data-maple-path");
  });

  it("does nothing to a namespace import of the JSX runtime, which is a known limit", () => {
    const output = tag(
      `import * as rt from "react/jsx-runtime"; export const A = () => rt.jsx("div", {});`,
    );

    expect(output).not.toContain("data-maple-path");
  });

  it("does nothing to a package no group names", () => {
    const output = tag(
      `${JSX_IMPORT} export const A = () => _jsx("div", {});`,
      `${ROOT}/node_modules/other/i.mjs`,
    );

    expect(output).not.toContain("data-maple-path");
  });

  it("never writes a source attribute for a dependency", () => {
    const output = tag(`export const A = () => <div />;`);

    expect(output).toContain("data-maple-path");
    expect(output).not.toContain("data-maple-src");
  });
});
