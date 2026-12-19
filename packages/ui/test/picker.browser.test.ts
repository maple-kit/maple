import { commentModifier } from "@maple-kit/core/client";
import { useMapleClient } from "@maple-kit/react";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";

import { MapleRoot } from "../src/index.js";
import {
  CommentButton,
  Header,
  Island,
  IslandContent,
  IslandTrigger,
} from "../src/island/index.js";
import { MaplePicker } from "../src/picker/index.js";
import { offlineFetch } from "./offline.js";

import type { MapleClient } from "@maple-kit/core/client";
import type { ReactElement } from "react";

const BRANCH = "feat/ui-picker";

/** The controller the tree built, so a test can read what a pick did to it. */
let client: MapleClient;

/** A named element to pick, at a known place, tagged as the build would tag it. */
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

function tree(): ReactElement {
  return createElement(
    MapleRoot,
    {
      branch: BRANCH,
      theme: "light",
      options: { fetch: offlineFetch() },
    },
    createElement(Keep),
    createElement(MaplePicker),
    createElement(
      Island,
      null,
      createElement(IslandTrigger),
      createElement(IslandContent, null, createElement(Header, null, createElement(CommentButton))),
    ),
  );
}

const COMMENT = 'button[aria-label="New comment"]';

function root(): ShadowRoot {
  const host = document.querySelector<HTMLElement>("[data-maple-overlay]");
  if (!host?.shadowRoot) throw new Error("no overlay is mounted");
  return host.shadowRoot;
}

function find<T extends Element>(selector: string): T {
  const found = root().querySelector<T>(selector);
  if (!found) throw new Error(`nothing matched ${selector}`);
  return found;
}

/**
 * A pointer event at a point, on whatever is topmost there. The listeners are
 * on the document in the capture phase, and `elementAt` skips the overlay.
 */
function pointer(type: string, x: number, y: number): void {
  topAt(x, y).dispatchEvent(
    new PointerEvent(type, {
      clientX: x,
      clientY: y,
      pointerId: 1,
      buttons: type === "pointerup" ? 0 : 1,
      bubbles: true,
      composed: true,
      cancelable: true,
    }),
  );
}

function clickAt(x: number, y: number): void {
  pointer("pointermove", x, y);
  pointer("pointerdown", x, y);
  pointer("pointerup", x, y);
  topAt(x, y).dispatchEvent(
    new MouseEvent("click", {
      clientX: x,
      clientY: y,
      bubbles: true,
      composed: true,
      cancelable: true,
    }),
  );
}

/**
 * The element a real click would land on, shadow root included: dispatching on
 * the host makes every overlay click look like a click on the page.
 */
function topAt(x: number, y: number): Element {
  const outer = document.elementFromPoint(x, y) ?? document.body;
  if (!outer.matches("[data-maple-overlay]")) return outer;
  return root().elementFromPoint(x, y) ?? outer;
}

/** A tap of this platform's modifier: down and up with nothing between. */
function tap(target: EventTarget = document): void {
  const key = commentModifier();
  const flag = key === "Meta" ? { metaKey: true } : { altKey: true };
  target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, ...flag }));
  target.dispatchEvent(new KeyboardEvent("keyup", { key, bubbles: true }));
}

function press(key: string): void {
  document.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
}

/** The middle of a node, which is where a reviewer aims. */
function middle(node: Element): readonly [number, number] {
  const box = node.getBoundingClientRect();
  return [box.x + box.width / 2, box.y + box.height / 2];
}

/** Arms a pick the way the island does, and waits for the session to be up. */
async function arm(kind: "element" | "region" | "text"): Promise<void> {
  client.arm(kind);
  await vi.waitFor(() => expect(client.getState().pick.armed).toBe(true));
}

beforeEach(async () => {
  localStorage.clear();
  document.documentElement.setAttribute("data-theme", "light");
  await page.viewport(1100, 760);
  await render(tree());
  await vi.waitFor(() => expect(document.querySelector("[data-maple-overlay]")).not.toBeNull());
});

afterEach(() => {
  getSelection()?.removeAllRanges();
  client.destroy();
  document.documentElement.removeAttribute("data-theme");
  for (const node of document.querySelectorAll(".fixture")) node.remove();
  for (const overlay of document.querySelectorAll("[data-maple-overlay]")) overlay.remove();
  document.getSelection()?.removeAllRanges();
});

/** Grabs the controller the root built. Nothing else needs a hook for this. */
function Keep(): null {
  client = useMapleClient();
  return null;
}

/**
 * The gap this part closes: `arm` sets a flag, and until something runs the
 * gesture and opens the composer, the flag is all that happens.
 */
describe("an armed pick", () => {
  it("shows the shield for an element, so a click cannot land on the island", async () => {
    await arm("element");
    await vi.waitFor(() => expect(root().querySelector(".mk-shield")).not.toBeNull());

    expect(getComputedStyle(find(".mk-shield")).pointerEvents).toBe("auto");
  });

  it("shows no shield for a passage, because text under one cannot be selected", async () => {
    await arm("text");
    await vi.waitFor(() => expect(root().querySelector(".mk-pick-bar")).not.toBeNull());

    expect(root().querySelector(".mk-shield")).toBeNull();
  });

  it("names the gesture rather than the mode", async () => {
    await arm("region");
    await vi.waitFor(() => expect(root().querySelector(".mk-pick-bar")).not.toBeNull());

    expect(find(".mk-pick-say").textContent).toBe("Drag a box around the area");
  });

  it("opens the composer on what was clicked, and disarms", async () => {
    const node = fixture();
    await arm("element");
    await vi.waitFor(() => expect(root().querySelector(".mk-shield")).not.toBeNull());

    clickAt(...middle(node));

    await vi.waitFor(() => expect(client.getState().composer.open).toBe(true));
    const target = client.getState().composer.target;
    expect(target?.kind).toBe("element");
    expect(target?.anchor.source).toBe("src/YieldCard.tsx:12:3");
    expect(target?.label).toBe("Yield card");
    expect(client.getState().pick.armed).toBe(false);
  });

  it("records the page's shape at pick time, not at send time", async () => {
    const node = fixture();
    await arm("element");
    await vi.waitFor(() => expect(root().querySelector(".mk-shield")).not.toBeNull());

    clickAt(...middle(node));
    await vi.waitFor(() => expect(client.getState().composer.open).toBe(true));

    expect(client.getState().composer.target?.context?.viewportWidth).toBe(1100);
  });

  it("is called off by Escape, leaving the composer shut", async () => {
    await arm("element");
    await vi.waitFor(() => expect(root().querySelector(".mk-shield")).not.toBeNull());

    press("Escape");

    await vi.waitFor(() => expect(client.getState().pick.armed).toBe(false));
    expect(client.getState().composer.open).toBe(false);
    expect(root().querySelector(".mk-shield")).toBeNull();
  });

  it("cycles the three kinds on the modifier tapped again, without going back to the island", async () => {
    tap();
    await vi.waitFor(() => expect(client.getState().pick).toEqual({ armed: true, kind: "text" }));

    tap();
    await vi.waitFor(() => expect(client.getState().pick.kind).toBe("element"));
    tap();
    await vi.waitFor(() => expect(client.getState().pick.kind).toBe("region"));
    tap();
    await vi.waitFor(() => expect(client.getState().pick.kind).toBe("text"));
  });

  it("no longer cycles on t, which is a letter a reviewer types", async () => {
    await arm("element");
    press("t");
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(client.getState().pick.kind).toBe("element");
  });

  it("starts the next comment on the kind the last one was armed as", async () => {
    await arm("region");
    press("Escape");
    await vi.waitFor(() => expect(client.getState().pick.armed).toBe(false));

    tap();
    await vi.waitFor(() => expect(client.getState().pick).toEqual({ armed: true, kind: "region" }));
  });

  it("opens the composer on text selected before c was pressed, as if Maple had picked it", async () => {
    const node = fixture();
    const range = document.createRange();
    range.setStart(node.firstChild!, 4);
    range.setEnd(node.firstChild!, 22);
    getSelection()?.removeAllRanges();
    getSelection()?.addRange(range);

    tap();

    await vi.waitFor(() => expect(client.getState().composer.open).toBe(true));
    const target = client.getState().composer.target;
    expect(target?.kind).toBe("text");
    expect(target?.anchor.quote?.exact).toBe("yield on this card");
    expect(client.getState().pick.armed).toBe(false);
  });

  it("switches kind from the bar as well as from the keyboard", async () => {
    await arm("element");
    await vi.waitFor(() => expect(root().querySelector(".mk-pick-bar")).not.toBeNull());

    const buttons = [...root().querySelectorAll<HTMLButtonElement>(".mk-pick-kind")];
    buttons.find((button) => button.textContent === "region")?.click();

    await vi.waitFor(() => expect(client.getState().pick.kind).toBe("region"));
  });

  it("does not pick the page behind its own bar when the bar is clicked", async () => {
    fixture();
    await arm("element");
    await vi.waitFor(() => expect(root().querySelector(".mk-pick-bar")).not.toBeNull());

    const bar = find<HTMLElement>(".mk-pick-bar");
    const [x, y] = middle(bar);
    clickAt(x, y);

    await vi.waitFor(() => expect(root().querySelector(".mk-pick-bar")).not.toBeNull());
    expect(client.getState().composer.open).toBe(false);
    expect(client.getState().pick.armed).toBe(true);
  });

  it("cancels from the bar, which is the way out for anyone not on a keyboard", async () => {
    await arm("element");
    await vi.waitFor(() => expect(root().querySelector(".mk-pick-stop")).not.toBeNull());

    find<HTMLButtonElement>(".mk-pick-stop").click();

    await vi.waitFor(() => expect(client.getState().pick.armed).toBe(false));
  });
});

/**
 * The inventory gets out of the way when a pick is armed from it, and the
 * picker's own bar speaks instead — but it is still reachable.
 */
describe("the island while a pick is armed", () => {
  it("collapses when a pick is armed from it", async () => {
    client.arm("element");
    client.disarm();
    find<HTMLButtonElement>(".mk-pill").click();
    await vi.waitFor(() => expect(root().querySelector(".mk-card")).not.toBeNull());

    find<HTMLButtonElement>(COMMENT).click();

    await vi.waitFor(() => expect(root().querySelector(".mk-card")).toBeNull());
    expect(client.getState().pick.armed).toBe(true);
    expect(root().querySelector(".mk-shield")).not.toBeNull();
  });

  it("can be opened again while the pick is still armed", async () => {
    find<HTMLButtonElement>(".mk-pill").click();
    await vi.waitFor(() => expect(root().querySelector(".mk-card")).not.toBeNull());
    find<HTMLButtonElement>(COMMENT).click();
    await vi.waitFor(() => expect(root().querySelector(".mk-card")).toBeNull());

    find<HTMLButtonElement>(".mk-pill").click();

    await vi.waitFor(() => expect(root().querySelector(".mk-card")).not.toBeNull());
    expect(client.getState().pick.armed).toBe(true);
  });
});

/**
 * A region is a rectangle over several elements, so what it anchors to is the
 * box that holds the whole of it and the rectangle recorded inside that box.
 */
describe("a region", () => {
  /** A drag inside the fixture, in its own coordinates. */
  async function draw(from: [number, number], to: [number, number]): Promise<void> {
    await arm("region");
    await vi.waitFor(() => expect(root().querySelector(".mk-shield")).not.toBeNull());

    const box = fixture().getBoundingClientRect();
    pointer("pointerdown", box.x + from[0], box.y + from[1]);
    pointer("pointermove", box.x + to[0], box.y + to[1]);
    await vi.waitFor(() => expect(root().querySelector(".mk-band")).not.toBeNull());
    pointer("pointerup", box.x + to[0], box.y + to[1]);
    await vi.waitFor(() => expect(client.getState().composer.open).toBe(true));
  }

  it("draws the band as it is dragged and anchors to the box that holds it", async () => {
    await draw([20, 20], [200, 90]);

    expect(client.getState().composer.target?.kind).toBe("region");
    expect(client.getState().composer.target?.anchor.component).toBe("YieldCard");
    expect(root().querySelector(".mk-band")).toBeNull();
  });

  /** Pixels do not survive a reflow, and a fraction of the box does. */
  it("records the rectangle as fractions of that box, not as pixels", async () => {
    await draw([80, 30], [240, 90]);
    const region = client.getState().composer.target?.anchor.region;

    expect(region).toBeDefined();
    expect(region!.x).toBeCloseTo(80 / 320, 2);
    expect(region!.y).toBeCloseTo(30 / 120, 2);
    expect(region!.width).toBeCloseTo(160 / 320, 2);
    expect(region!.height).toBeCloseTo(60 / 120, 2);
  });

  it("records the elements a rectangle covers, so it can follow them", async () => {
    await draw([4, 4], [316, 116]);
    const { members, region } = client.getState().composer.target!.anchor;

    expect(region).toBeDefined();
    expect(members).toHaveLength(1);
    expect(members![0]!.anchor.component).toBe("YieldCard");
    expect(members![0]!.overlap).toBeGreaterThan(0.9);
  });

  it("records no members for a rectangle that only clips an element", async () => {
    await draw([20, 20], [200, 90]);

    expect(client.getState().composer.target!.anchor.members).toBeUndefined();
  });

  /**
   * `ComposerTarget.label` is the bare name — "the Yield card". Every surface
   * puts its own words round it, so a phrase stored here came back doubled.
   */
  it("stores the name on the target and leaves the phrase to whoever shows it", async () => {
    await draw([20, 20], [200, 90]);
    const { target } = client.getState().composer;

    expect(target?.label).toBe("Yield card");
    expect(target?.label).not.toContain("an area of");
  });
});

describe("the island's comment button", () => {
  const click = () => find<HTMLButtonElement>(COMMENT).click();
  const reopen = async () => {
    find<HTMLButtonElement>(".mk-pill").click();
    await vi.waitFor(() => expect(root().querySelector(".mk-card")).not.toBeNull());
  };

  it("arms the kind armed last, as a tap of the modifier does", async () => {
    client.arm("region");
    client.disarm();
    await reopen();

    click();

    await vi.waitFor(() => expect(client.getState().pick).toEqual({ armed: true, kind: "region" }));
  });

  it("cycles the kind on the next press and follows the armed state in aria-pressed", async () => {
    await reopen();
    expect(find(COMMENT).getAttribute("aria-pressed")).toBe("false");
    click();
    await vi.waitFor(() => expect(client.getState().pick.kind).toBe("text"));
    await vi.waitFor(() => expect(root().querySelector(".mk-card")).toBeNull());

    await reopen();
    expect(find(COMMENT).getAttribute("aria-pressed")).toBe("true");
    click();
    await vi.waitFor(() => expect(client.getState().pick.kind).toBe("element"));
    expect(root().querySelector(".mk-card")).not.toBeNull();

    client.disarm();
    await vi.waitFor(() => expect(find(COMMENT).getAttribute("aria-pressed")).toBe("false"));
  });

  it("stays above the shield, so a pointer reaches it while a pick is armed", async () => {
    client.arm("element");
    await vi.waitFor(() => expect(root().querySelector(".mk-shield")).not.toBeNull());

    const [x, y] = middle(find(".mk-pill"));

    expect(topAt(x, y)).toBe(find(".mk-pill"));
  });
});

/**
 * A command palette: a fixed popover whose search box is focused as it opens,
 * and which closes on a press outside it and when focus leaves it, as Radix does.
 */
describe("a popover with a focused search field", () => {
  function popover(): HTMLElement {
    const box = document.createElement("div");
    box.className = "fixture";
    box.setAttribute("role", "dialog");
    box.style.cssText =
      "position:fixed;left:300px;top:100px;width:320px;height:200px;background:#fff";
    box.innerHTML =
      '<input aria-label="Search">' +
      '<div class="option" data-maple-src="src/Option.tsx:3:1" data-maple-name="Option"' +
      ' style="height:60px;margin-top:20px">Huila</div>';
    document.body.append(box);
    const listening = new AbortController();
    // Deferred, as a real popover's dismiss is: a removal inside blur throws.
    const close = (): void =>
      queueMicrotask(() => {
        listening.abort();
        if (box.isConnected) box.remove();
      });
    const signal = listening.signal;
    document.addEventListener(
      "pointerdown",
      (event) => {
        if (!box.contains(event.target as Node)) close();
      },
      { signal },
    );
    box.addEventListener(
      "focusout",
      (event) => {
        if (!box.contains(event.relatedTarget as Node | null)) close();
      },
      { signal },
    );
    box.querySelector("input")?.focus();
    return box;
  }

  it("is commented on with a second tap, though the field is focused", async () => {
    const field = popover().querySelector("input")!;

    tap(field);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(client.getState().pick.armed).toBe(false);

    tap(field);
    await vi.waitFor(() => expect(client.getState().pick.armed).toBe(true));
  });

  it("targets the option clicked, and leaves the popover open", async () => {
    const box = popover();
    await arm("element");
    await vi.waitFor(() => expect(root().querySelector(".mk-shield")).not.toBeNull());

    clickAt(...middle(box.querySelector(".option")!));

    await vi.waitFor(() => expect(client.getState().composer.open).toBe(true));
    expect(client.getState().composer.target?.anchor.source).toBe("src/Option.tsx:3:1");
    expect(box.isConnected).toBe(true);
  });

  it("targets what was under the pointer at pointerdown, though the page then moves", async () => {
    const box = popover();
    await arm("element");
    await vi.waitFor(() => expect(root().querySelector(".mk-shield")).not.toBeNull());
    const [x, y] = middle(box.querySelector(".option")!);

    pointer("pointerdown", x, y);
    box.remove();
    topAt(x, y).dispatchEvent(
      new MouseEvent("click", {
        clientX: x,
        clientY: y,
        bubbles: true,
        composed: true,
        cancelable: true,
      }),
    );

    await vi.waitFor(() => expect(client.getState().composer.open).toBe(true));
    expect(client.getState().composer.target?.anchor.source).toBe("src/Option.tsx:3:1");
  });
});
