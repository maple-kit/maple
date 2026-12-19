import { createMapleClient } from "@maple-kit/core/client";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";

import { MapleRoot } from "../src/index.js";
import { MapleMarkLayer } from "../src/marks/index.js";
import { createMapleFake, fetchThrough, MAPLE_BASE } from "./msw/composer.js";

import type { Comment } from "@maple-kit/core";
import type { MapleClient } from "@maple-kit/core/client";

const BRANCH = "feat/ui-leaf-menu";

const CONTEXT = {
  url: "https://example.test/dashboard",
  viewportWidth: 1280,
  viewportHeight: 900,
  contentWidth: 1280,
  devicePixelRatio: 2,
  colorScheme: "light",
} as const;

let client: MapleClient;
let fake: ReturnType<typeof createMapleFake>;

function comment(id: string, author: string): Comment {
  return {
    id,
    branch: BRANCH,
    body: `Comment ${id}`,
    status: "open",
    createdAt: "2026-01-04T10:00:00.000Z",
    author: { id: author, name: author, provenance: "server", colorSlot: 2 },
    anchor: { key: id },
    context: CONTEXT,
  };
}

function shadow(): ShadowRoot {
  const host = document.querySelector("[data-maple-overlay]");
  if (!host?.shadowRoot) throw new Error("The overlay never mounted.");
  return host.shadowRoot;
}

function anchored(key: string, top: number): void {
  const node = document.createElement("div");
  node.setAttribute("data-maple-key", key);
  node.className = "fixture";
  node.style.cssText = `position:absolute;left:200px;top:${String(top)}px;width:120px;height:40px`;
  document.body.append(node);
}

async function mount(removal: boolean): Promise<HTMLElement> {
  fake = createMapleFake({ user: { id: "u_7", name: "u_7" }, removal });
  fake.seed(comment("mine", "u_7"), comment("theirs", "u_9"));
  anchored("mine", 100);
  anchored("theirs", 300);
  client = createMapleClient({
    branch: BRANCH,
    basePath: MAPLE_BASE,
    fetch: fetchThrough(fake.handlers),
    debounceMs: 0,
    storage: localStorage,
  });
  client.start();
  await client.load();

  void render(
    createElement(MapleRoot, { branch: BRANCH, client }, createElement(MapleMarkLayer)),
  );
  await vi.waitFor(() => expect(shadow().querySelectorAll(".mk-mark")).toHaveLength(2));
  return marks()[0]!;
}

function marks(): HTMLElement[] {
  return [...shadow().querySelectorAll<HTMLElement>(".mk-mark")];
}

function markOf(id: string): HTMLElement {
  const found = marks().find((node) => node.getAttribute("aria-label")?.includes(id));
  return found ?? marks()[id === "mine" ? 0 : 1]!;
}

function rightClick(node: HTMLElement): void {
  node.dispatchEvent(
    new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 240, clientY: 160 }),
  );
}

function items(): string[] {
  return [...shadow().querySelectorAll(".mk-menu [role=menuitem]")].map((one) => one.textContent);
}

beforeEach(() => localStorage.clear());

afterEach(() => {
  client.destroy();
  vi.restoreAllMocks();
  for (const node of document.querySelectorAll(".fixture, [data-maple-overlay]")) node.remove();
});

describe("a leaf's context menu", () => {
  it("opens on right-click at the pointer, with copy and, for the author, delete", async () => {
    const leaf = await mount(true);

    rightClick(leaf);

    await vi.waitFor(() => expect(items()).toEqual(["Copy comment", "Delete comment"]));
    const menu = shadow().querySelector<HTMLElement>(".mk-menu");
    expect(menu?.getAttribute("role")).toBe("menu");
    expect(Math.round(menu?.getBoundingClientRect().left ?? 0)).toBe(240);
  });

  it("opens from the keyboard on the context-menu key, and Escape closes it", async () => {
    const leaf = await mount(true);
    leaf.focus();

    leaf.dispatchEvent(new KeyboardEvent("keydown", { key: "ContextMenu", bubbles: true }));
    await vi.waitFor(() => expect(items()).toHaveLength(2));
    expect(shadow().activeElement?.textContent).toBe("Copy comment");

    shadow()
      .querySelector(".mk-menu")
      ?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await vi.waitFor(() => expect(shadow().querySelector(".mk-menu")).toBeNull());
  });

  it("opens from Shift+F10 too", async () => {
    const leaf = await mount(true);

    leaf.dispatchEvent(new KeyboardEvent("keydown", { key: "F10", shiftKey: true, bubbles: true }));

    await vi.waitFor(() => expect(items()).toHaveLength(2));
  });

  it("offers no delete on someone else's comment", async () => {
    await mount(true);

    rightClick(markOf("theirs"));

    await vi.waitFor(() => expect(items()).toEqual(["Copy comment"]));
  });

  it("offers no delete where the store cannot delete", async () => {
    const leaf = await mount(false);

    rightClick(leaf);

    await vi.waitFor(() => expect(items()).toEqual(["Copy comment"]));
  });

  it("copies the comment as markdown without downloading anything", async () => {
    const write = vi.fn(() => Promise.resolve());
    vi.spyOn(navigator.clipboard, "writeText").mockImplementation(write);
    const leaf = await mount(true);

    rightClick(leaf);
    await vi.waitFor(() => expect(items()).toHaveLength(2));
    shadow().querySelector<HTMLElement>(".mk-menu-item")?.click();

    await vi.waitFor(() => expect(write).toHaveBeenCalledOnce());
    const [markdown] = write.mock.calls[0] as unknown as [string];
    expect(markdown).toContain("```maple");
    expect(markdown).toContain("Comment mine");
    expect(markdown).not.toContain("Comment theirs");
    await vi.waitFor(() => expect(shadow().querySelector(".mk-menu")).toBeNull());
  });

  it("asks before deleting a published comment, and deletes it on confirm", async () => {
    const leaf = await mount(true);
    rightClick(leaf);
    await vi.waitFor(() => expect(items()).toHaveLength(2));

    shadow().querySelector<HTMLElement>(".mk-menu-danger")?.click();
    await vi.waitFor(() => expect(shadow().querySelector(".mk-popup")).not.toBeNull());
    expect(fake.comments()).toHaveLength(2);

    shadow().querySelector<HTMLElement>(".mk-popup .mk-btn-danger")?.click();

    await vi.waitFor(() => expect(fake.comments().map((one) => one.id)).toEqual(["theirs"]));
    await vi.waitFor(() => expect(marks()).toHaveLength(1));
    expect(shadow().querySelector(".mk-menu")).toBeNull();
  });

  it("deletes nothing when the confirmation is cancelled", async () => {
    const leaf = await mount(true);
    rightClick(leaf);
    await vi.waitFor(() => expect(items()).toHaveLength(2));
    shadow().querySelector<HTMLElement>(".mk-menu-danger")?.click();
    await vi.waitFor(() => expect(shadow().querySelector(".mk-popup")).not.toBeNull());

    const cancel = [...shadow().querySelectorAll<HTMLElement>(".mk-popup .mk-btn")].find(
      (one) => one.textContent === "Cancel",
    );
    cancel?.click();

    await vi.waitFor(() => expect(shadow().querySelector(".mk-popup")).toBeNull());
    expect(fake.comments()).toHaveLength(2);
  });
});
