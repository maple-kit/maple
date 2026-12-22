import { afterEach, describe, expect, it, vi } from "vitest";

import { countPaths, outlineNamedPaths, pathRules } from "../src/client/index.js";

afterEach(() => {
  for (const node of document.querySelectorAll("[data-test]")) node.remove();
  document.adoptedStyleSheets = [];
});

function mount(html: string): HTMLElement {
  const root = document.createElement("div");
  root.dataset["test"] = "";
  root.innerHTML = html;
  document.body.append(root);
  return root;
}

const FIXTURE = `
  <button data-maple-path="designSystem">a</button>
  <button data-maple-path="designSystem">b</button>
  <section data-maple-path="localUi">c</section>
  <p>none</p>`;

const rules = (): string =>
  document.adoptedStyleSheets
    .map((sheet) => [...sheet.cssRules].map((r) => r.cssText).join("\n"))
    .join("\n");

describe("countPaths", () => {
  it("counts the elements carrying each group", () => {
    mount(FIXTURE);
    expect(countPaths(document)).toEqual({ designSystem: 2, localUi: 1 });
  });

  it("leaves Maple's own nodes out", () => {
    mount(`<div data-maple-overlay><i data-maple-path="designSystem"></i></div>`);
    expect(countPaths(document)).toEqual({});
  });
});

describe("outlineNamedPaths", () => {
  it("adopts one sheet with a rule per group, in distinct colours", () => {
    mount(FIXTURE);
    const before = document.adoptedStyleSheets.length;
    const outline = outlineNamedPaths({ document });

    expect(document.adoptedStyleSheets).toHaveLength(before + 1);
    const text = rules();
    expect(text).toContain('[data-maple-path="designSystem"]');
    expect(text).toContain('[data-maple-path="localUi"]');
    const colours = document.adoptedStyleSheets
      .flatMap((sheet) => [...sheet.cssRules])
      .map((rule) => (rule as CSSStyleRule).style.outlineColor);
    expect(new Set(colours).size).toBe(2);
    outline.stop();
  });

  it("outlines the elements it names", () => {
    const root = mount(FIXTURE);
    const outline = outlineNamedPaths({ document });
    const first = root.querySelector("button")!;
    expect(getComputedStyle(first).outlineStyle).toBe("solid");
    expect(getComputedStyle(first).outlineWidth).toBe("2px");
    outline.stop();
    expect(getComputedStyle(first).outlineStyle).toBe("none");
  });

  it("takes the sheet off when stopped, and tolerates a second stop", () => {
    mount(FIXTURE);
    const before = document.adoptedStyleSheets.length;
    const outline = outlineNamedPaths({ document });
    outline.stop();
    outline.stop();
    expect(document.adoptedStyleSheets).toHaveLength(before);
  });

  it("reports counts after the page changes, and adds a rule for a new group", async () => {
    const root = mount(FIXTURE);
    const seen: Array<Record<string, number>> = [];
    const outline = outlineNamedPaths({ document, onChange: (counts) => seen.push({ ...counts }) });
    expect(seen.at(-1)).toEqual({ designSystem: 2, localUi: 1 });

    root.insertAdjacentHTML(
      "beforeend",
      `<i data-maple-path="icons"></i><i data-maple-path="icons"></i>`,
    );
    await vi.waitFor(() => expect(seen.at(-1)).toEqual({ designSystem: 2, icons: 2, localUi: 1 }));
    expect(rules()).toContain('[data-maple-path="icons"]');

    root.querySelector("section")!.remove();
    await vi.waitFor(() => expect(seen.at(-1)).toEqual({ designSystem: 2, icons: 2 }));
    expect(rules()).not.toContain("localUi");
    outline.stop();
  });

  it("ignores a change inside Maple's own container", async () => {
    const root = mount(`<div data-maple-overlay></div>`);
    let calls = 0;
    const outline = outlineNamedPaths({ document, onChange: () => (calls += 1) });
    root.firstElementChild!.append(document.createElement("b"));
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    expect(calls).toBe(1);
    outline.stop();
  });
});

describe("path rules", () => {
  it("writes one outline rule per group", () => {
    const rules = pathRules({ designSystem: "#111111", localUi: "#222222" });
    expect(rules.split("\n")).toHaveLength(2);
    expect(rules).toContain('[data-maple-path="designSystem"] { outline: 2px solid #111111');
  });

  it("escapes a name so it cannot end the selector", () => {
    expect(pathRules({ 'a"]{}': "#000000" })).not.toContain('"a"]');
  });
});
