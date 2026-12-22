import { describe, expect, it } from "vitest";

import {
  assignPathColours,
  NAMED_PATHS_SHORTCUT,
  PATH_PALETTE,
  togglesNamedPaths,
} from "../src/client/index.js";
import { MAPLE_DEFAULTS, parseMapleQuery, resolveConfig } from "../src/client/preferences.js";

import type { ShortcutEvent } from "../src/client/index.js";
import type { ConfigInput } from "../src/client/preferences.js";

describe("path colours", () => {
  it("gives the same colours however the names are ordered", () => {
    const names = ["designSystem", "localUi", "charts", "icons"];
    expect(assignPathColours([...names].reverse())).toEqual(assignPathColours(names));
  });

  it("is stable across calls and takes a colour from the palette", () => {
    const first = assignPathColours(["designSystem", "localUi"]);
    expect(assignPathColours(["designSystem", "localUi"])).toEqual(first);
    for (const colour of Object.values(first)) expect(PATH_PALETTE).toContain(colour);
  });

  it.each([2, 5, PATH_PALETTE.length])("keeps %i groups distinct", (count) => {
    const names = Array.from({ length: count }, (_, index) => `group${String(index)}`);
    const colours = Object.values(assignPathColours(names));
    expect(new Set(colours).size).toBe(count);
  });

  it("repeats colours rather than failing past the palette", () => {
    const names = Array.from({ length: PATH_PALETTE.length + 3 }, (_, i) => `g${String(i)}`);
    expect(Object.keys(assignPathColours(names))).toHaveLength(names.length);
  });

  it("gives a few groups the palette's first, most distinct colours", () => {
    expect(assignPathColours(["shared", "local", "app"])).toEqual({
      app: PATH_PALETTE[0],
      local: PATH_PALETTE[1],
      shared: PATH_PALETTE[2],
    });
  });

  it("counts a duplicated name once", () => {
    expect(Object.keys(assignPathColours(["a", "a"]))).toEqual(["a"]);
  });

  it("is empty for no names", () => {
    expect(assignPathColours([])).toEqual({});
  });
});

describe("the d shortcut", () => {
  const press = (overrides: Partial<ShortcutEvent> = {}): ShortcutEvent => ({
    key: "d",
    ...overrides,
  });
  const cases: Array<[string, ShortcutEvent, boolean]> = [
    ["a bare d", press(), true],
    ["an uppercase D", press({ key: "D" }), true],
    ["cmd+d, which bookmarks", press({ metaKey: true }), false],
    ["ctrl+d", press({ ctrlKey: true }), false],
    ["alt+d", press({ altKey: true }), false],
    ["d typed into an input", press({ target: { tagName: "INPUT" } }), false],
    ["d typed into a textarea", press({ target: { tagName: "TEXTAREA" } }), false],
    ["a held d", press({ repeat: true }), false],
    ["d while composing", press({ isComposing: true }), false],
    ["a handled d", press({ defaultPrevented: true }), false],
    ["another key", press({ key: "m" }), false],
  ];

  it.each(cases)("%s toggles = %s", (_name, event, expected) => {
    expect(togglesNamedPaths(event)).toBe(expected);
  });

  it("is the letter d", () => {
    expect(NAMED_PATHS_SHORTCUT).toBe("d");
  });
});

describe("the outline preference", () => {
  it("is off unless something says otherwise", () => {
    expect(MAPLE_DEFAULTS.outlinePaths).toBe(false);
    expect(resolveConfig({}).outlinePaths).toBe(false);
  });

  it.each([
    ["?maple-paths=on", { paths: true }],
    ["?maple-paths=off", { paths: false }],
    ["?maple-paths=yes", {}],
    ["?maple-paths=", {}],
  ])("reads %s as %j", (search, expected) => {
    expect(parseMapleQuery(search)).toEqual(expected);
  });

  it.each<[string, ConfigInput, boolean]>([
    ["the app alone", { props: { outlinePaths: true } }, true],
    [
      "the viewer over the app",
      { stored: { outlinePaths: false }, props: { outlinePaths: true } },
      false,
    ],
    ["the link over the viewer", { query: { paths: true }, stored: { outlinePaths: false } }, true],
    ["a link turning it off", { query: { paths: false }, stored: { outlinePaths: true } }, false],
  ])("takes %s", (_case, input, expected) => {
    expect(resolveConfig(input).outlinePaths).toBe(expected);
  });
});
