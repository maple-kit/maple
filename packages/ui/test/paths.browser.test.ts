import { useMapleClient } from "@maple-kit/react";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";

import { MapleRoot } from "../src/index.js";
import { Header, Island, IslandContent, IslandTrigger, Settings } from "../src/island/index.js";
import { MapleNamedPaths } from "../src/marks/outline.js";
import { offlineFetch } from "./offline.js";

import type { MapleClient, MapleProps } from "@maple-kit/core/client";

const BRANCH = "feat/named-paths";
const ORIGIN = "https://paths.test";
const STORAGE_KEY = `maple:prefs:${ORIGIN}`;
/** Startup reads the page's own origin; only writes follow the client option. */
const READ_KEY = `maple:prefs:${location.origin}`;

let client: MapleClient;

function Keep(): null {
  client = useMapleClient();
  return null;
}

async function mount(props: MapleProps = {}) {
  const page = document.createElement("div");
  page.className = "fixture";
  page.innerHTML = `
    <button data-maple-path="designSystem">a</button>
    <button data-maple-path="designSystem">b</button>
    <section data-maple-path="localUi">c</section>`;
  document.body.append(page);

  const screen = await render(
    createElement(
      MapleRoot,
      { branch: BRANCH, ...props, options: { fetch: offlineFetch(), origin: ORIGIN } },
      createElement(Keep),
      createElement(MapleNamedPaths),
      createElement(
        Island,
        { defaultOpen: true },
        createElement(IslandTrigger),
        createElement(IslandContent, null, createElement(Header, null, createElement(Settings))),
      ),
    ),
  );
  await vi.waitFor(() => expect(overlay()).not.toBeNull());
  return screen;
}

function overlay(): ShadowRoot | null {
  return document.querySelector<HTMLElement>("[data-maple-overlay]")?.shadowRoot ?? null;
}

const legend = (): HTMLElement | null => overlay()?.querySelector<HTMLElement>(".mk-paths") ?? null;

const outlined = (): boolean =>
  document.adoptedStyleSheets.some((sheet) =>
    [...sheet.cssRules].some((rule) => rule.cssText.includes("data-maple-path")),
  );

function press(key: string, init: KeyboardEventInit = {}, target: Element = document.body): void {
  target.dispatchEvent(
    new KeyboardEvent("keydown", { key, bubbles: true, composed: true, ...init }),
  );
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  client.destroy();
  for (const node of document.querySelectorAll(".fixture")) node.remove();
  for (const node of document.querySelectorAll("[data-maple-overlay]")) node.remove();
  history.replaceState(null, "", "/");
  localStorage.clear();
});

describe("named paths", () => {
  it("draws nothing until it is turned on", async () => {
    await mount();
    expect(legend()).toBeNull();
    expect(outlined()).toBe(false);
  });

  it("toggles on a bare d: sheet adopted, legend counted, then both removed", async () => {
    await mount();
    press("d");

    await vi.waitFor(() => expect(legend()).not.toBeNull());
    expect(outlined()).toBe(true);
    const rows = [...legend()!.querySelectorAll(".mk-paths-row")].map((row) => row.textContent);
    expect(rows).toEqual(["designSystem2", "localUi1"]);

    const dots = [...legend()!.querySelectorAll<HTMLElement>(".mk-paths-dot")];
    const colours = dots.map((dot) => dot.style.getPropertyValue("--mk-path"));
    expect(new Set(colours).size).toBe(2);

    press("d");
    await vi.waitFor(() => expect(legend()).toBeNull());
    expect(outlined()).toBe(false);
  });

  it.each([
    ["with a modifier", { metaKey: true }],
    ["with ctrl", { ctrlKey: true }],
    ["held down", { repeat: true }],
  ])("does not toggle %s", async (_name, init) => {
    await mount();
    press("d", init);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(client.getState().outlinePaths).toBe(false);
  });

  it("does not toggle while typing in a field", async () => {
    await mount();
    const input = document.createElement("input");
    input.className = "fixture";
    document.body.append(input);
    press("d", {}, input);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(client.getState().outlinePaths).toBe(false);
  });

  it("updates the counts when the page changes", async () => {
    await mount({ outlinePaths: true });
    await vi.waitFor(() => expect(legend()?.textContent).toContain("localUi1"));

    const extra = document.createElement("i");
    extra.setAttribute("data-maple-path", "localUi");
    document.querySelector(".fixture")!.append(extra);
    await vi.waitFor(() => expect(legend()?.textContent).toContain("localUi2"));
  });

  it("says so when nothing on the page is tagged", async () => {
    await mount({ outlinePaths: true });
    for (const node of document.querySelectorAll("[data-maple-path]")) node.remove();
    await vi.waitFor(() => expect(legend()?.textContent).toContain("No named paths tagged"));
  });

  it("takes the sheet off when Maple unmounts", async () => {
    const screen = await mount({ outlinePaths: true });
    await vi.waitFor(() => expect(outlined()).toBe(true));
    await screen.unmount();
    expect(outlined()).toBe(false);
  });

  it("flips from the switch in the settings and keeps its shortcut for assistive tech", async () => {
    await mount();
    overlay()!.querySelector<HTMLButtonElement>(".mk-iconbtn")!.click();
    await vi.waitFor(() => expect(overlay()!.querySelector(".mk-settings")).not.toBeNull());
    const switches = [...overlay()!.querySelectorAll<HTMLButtonElement>("[role=switch]")];
    const toggle = switches.find((one) => one.getAttribute("aria-keyshortcuts") === "d")!;
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    toggle.click();
    await vi.waitFor(() => expect(legend()).not.toBeNull());
    expect(toggle.getAttribute("aria-checked")).toBe("true");
  });
});

describe("the outline preference", () => {
  it("is remembered per origin", async () => {
    await mount();
    press("d");
    await vi.waitFor(() => expect(client.getState().outlinePaths).toBe(true));
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}")).toMatchObject({
      outlinePaths: true,
    });
  });

  it("starts on from storage", async () => {
    localStorage.setItem(READ_KEY, JSON.stringify({ outlinePaths: true }));
    await mount();
    await vi.waitFor(() => expect(legend()).not.toBeNull());
  });

  it("lets the link beat the stored choice", async () => {
    localStorage.setItem(READ_KEY, JSON.stringify({ outlinePaths: true }));
    history.replaceState(null, "", "/?maple-paths=off");
    await mount();
    expect(client.getState().outlinePaths).toBe(false);
    expect(legend()).toBeNull();
  });

  it("lets the link turn it on", async () => {
    history.replaceState(null, "", "/?maple-paths=on");
    await mount();
    await vi.waitFor(() => expect(legend()).not.toBeNull());
  });
});
