import { useMapleClient } from "@maple-kit/react";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";

import {
  MapleActions,
  MapleAttachments,
  MapleBody,
  MapleComposer,
  MapleTarget,
} from "../src/composer/index.js";
import { MapleRoot } from "../src/index.js";
import {
  CommentButton,
  Header,
  Island,
  IslandContent,
  IslandDrafts,
  IslandTrigger,
} from "../src/island/index.js";
import { MapleMarkLayer } from "../src/marks/index.js";
import { MaplePicker } from "../src/picker/index.js";
import { offlineFetch } from "./offline.js";

import type { MapleClient } from "@maple-kit/core/client";

const BRANCH = "feat/ui-blank-escape";

let client: MapleClient;

function Keep(): null {
  client = useMapleClient();
  return null;
}

function root(): ShadowRoot {
  const host = document.querySelector<HTMLElement>("[data-maple-overlay]");
  if (!host?.shadowRoot) throw new Error("no overlay is mounted");
  return host.shadowRoot;
}

function fixture(): HTMLElement {
  const node = document.createElement("div");
  node.className = "fixture";
  node.setAttribute("data-maple-src", "src/YieldCard.tsx:12:3");
  node.setAttribute("data-maple-name", "YieldCard");
  node.textContent = "The yield on this card is doing too much work.";
  node.style.cssText = "position:absolute;left:80px;top:220px;width:320px;height:120px;";
  document.body.append(node);
  return node;
}

function clickAt(node: Element): void {
  const box = node.getBoundingClientRect();
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  const top = document.elementFromPoint(x, y) ?? document.body;
  const target = top.matches("[data-maple-overlay]") ? (root().elementFromPoint(x, y) ?? top) : top;
  const init = { clientX: x, clientY: y, pointerId: 1, bubbles: true, composed: true };
  target.dispatchEvent(new PointerEvent("pointermove", init));
  target.dispatchEvent(new PointerEvent("pointerdown", { ...init, buttons: 1 }));
  target.dispatchEvent(new PointerEvent("pointerup", init));
  target.dispatchEvent(new MouseEvent("click", { ...init, cancelable: true }));
}

function stored(): string {
  return localStorage.getItem(`maple:drafts:${BRANCH}`) ?? "[]";
}

beforeEach(async () => {
  localStorage.clear();
  document.documentElement.setAttribute("data-theme", "light");
  await page.viewport(1100, 760);
  await render(
    createElement(
      MapleRoot,
      { branch: BRANCH, theme: "light", options: { fetch: offlineFetch() } },
      createElement(Keep),
      createElement(MaplePicker),
      createElement(MapleMarkLayer),
      createElement(
        Island,
        null,
        createElement(IslandTrigger),
        createElement(IslandDrafts),
        createElement(
          IslandContent,
          null,
          createElement(Header, null, createElement(CommentButton)),
        ),
      ),
      createElement(
        MapleComposer,
        null,
        createElement(MapleTarget),
        createElement(MapleBody),
        createElement(MapleAttachments),
        createElement(MapleActions),
      ),
    ),
  );
  await vi.waitFor(() => expect(document.querySelector("[data-maple-overlay]")).not.toBeNull());
  await vi.waitFor(() => expect(client.getState().phase).toBe("ready"));
});

afterEach(() => {
  client.destroy();
  document.documentElement.removeAttribute("data-theme");
  for (const node of document.querySelectorAll(".fixture")) node.remove();
  for (const overlay of document.querySelectorAll("[data-maple-overlay]")) overlay.remove();
});

describe("Escape on a composer nobody wrote in", () => {
  it("leaves no draft, no leaf and no count after an element pick", async () => {
    const node = fixture();
    client.arm("element");
    await vi.waitFor(() => expect(root().querySelector(".mk-shield")).not.toBeNull());
    clickAt(node);
    await vi.waitFor(() => expect(client.getState().composer.open).toBe(true));
    // The page screenshot is claimed on open; it must not make a draft of an empty one.
    await vi.waitFor(() => expect(client.getState().composer.held).toBeDefined());

    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(client.getState().composer.open).toBe(false));

    expect(client.getState().drafts).toEqual([]);
    expect(stored()).not.toContain('"body"');
    expect(root().querySelectorAll(".mk-mark")).toHaveLength(0);
    expect(root().querySelector(".mk-pill-drafts")).toBeNull();
  });
});
