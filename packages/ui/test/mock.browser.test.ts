import { commentModifier } from "@maple-kit/core/client";
import { decodeRecipe } from "@maple-kit/core/mock";
import {
  createInventory,
  createMockClient,
  installMock,
  pathPattern,
  PlanFailedError,
  seenFlags,
} from "@maple-kit/mock";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";

import { Maple } from "../src/maple.js";
import { MapleMock } from "../src/mock/index.js";
import { rememberPick } from "./fixtures.js";
import { offlineFetch } from "./offline.js";

import type { MockPlan, MockPlanState } from "@maple-kit/core/connectors";
import type { IdentityRules, Recipe } from "@maple-kit/core/mock";
import type { MockClient, MockHandle, MockView, PlanLookup } from "@maple-kit/mock";

const LIST = "rest:GET /api/reviews";
const USER = "rest:GET /api/session";
const HERE = "/";

interface Page {
  readonly view: MockView;
  readonly assign: ReturnType<typeof vi.fn>;
  readonly writeText: ReturnType<typeof vi.fn>;
}

/** The real window, except that Apply is heard rather than followed. */
function fakePage(): Page {
  const assign = vi.fn();
  const writeText = vi.fn(() => Promise.resolve());
  const view: MockView = {
    document,
    matchMedia: (query) => window.matchMedia(query),
    getComputedStyle: (element) => window.getComputedStyle(element),
    location: {
      href: `${location.origin}${HERE}`,
      pathname: HERE,
      assign,
      protocol: location.protocol,
    },
    sessionStorage,
    navigator: { clipboard: { writeText } },
    addEventListener: (type, listener, options) => window.addEventListener(type, listener, options),
  };
  return { view, assign, writeText };
}

function handle(recipe?: Recipe): MockHandle {
  const inventory = createInventory();
  for (const key of [LIST, USER]) inventory.record(HERE, { key, status: 200, body: {}, at: 1 });
  return { recipe, inventory, dispose: () => undefined };
}

function roots(): ShadowRoot[] {
  return [...document.querySelectorAll<HTMLElement>("[data-maple-overlay]")].flatMap((host) =>
    host.shadowRoot ? [host.shadowRoot] : [],
  );
}

function find<T extends Element>(selector: string): T | null {
  for (const root of roots()) {
    const found = root.querySelector<T>(selector);
    if (found) return found;
  }
  return null;
}

function buttonNamed(name: string, within: ParentNode | null = find(".mk-mock")) {
  const found = [...(within?.querySelectorAll<HTMLButtonElement>("button") ?? [])].find(
    (button) => button.textContent === name,
  );
  if (!found) throw new Error(`no button named ${name}`);
  return found;
}

const clients: MockClient[] = [];

/** A client the test owns, destroyed after it so no listener outlives it. */
function track(client: MockClient): MockClient {
  clients.push(client);
  return client;
}

beforeEach(async () => {
  sessionStorage.clear();
  localStorage.clear();
  await page.viewport(1100, 760);
});

afterEach(() => {
  for (const client of clients.splice(0)) client.destroy();
  for (const overlay of document.querySelectorAll("[data-maple-overlay]")) overlay.remove();
});

describe("MapleMock on a page with no <Maple />", () => {
  it("draws nothing where no transport is installed", async () => {
    await render(createElement(MapleMock, { defaultOpen: true }));
    await userEvent.keyboard("m");

    expect(document.querySelectorAll("[data-maple-overlay]")).toHaveLength(0);
  });

  it("mounts a shadow host of its own and lists the recorded calls", async () => {
    const client = track(
      createMockClient({ handle: handle(), view: fakePage().view, defaultOpen: true }),
    );
    await render(createElement(MapleMock, { client }));

    await vi.waitFor(() => expect(find(".mk-mock")).not.toBeNull());
    expect(roots()).toHaveLength(1);
    const names = [...(find(".mk-mock-calls")?.querySelectorAll(".mk-mock-name") ?? [])];
    expect(names.map((name) => name.textContent)).toEqual([
      "restGET /api/session",
      "restGET /api/reviews",
    ]);
  });

  it("adopts the box's rules and the tokens, and not the island's", async () => {
    const client = track(
      createMockClient({ handle: handle(), view: fakePage().view, defaultOpen: true }),
    );
    await render(createElement(MapleMock, { client }));
    await vi.waitFor(() => expect(find(".mk-mock")).not.toBeNull());

    const rules = roots()[0]!.adoptedStyleSheets.flatMap((sheet) =>
      [...sheet.cssRules].map((rule) => rule.cssText),
    );
    expect(rules.some((rule) => rule.startsWith(".mk-mock "))).toBe(true);
    expect(rules.some((rule) => rule.includes("--mk-accent"))).toBe(true);
    expect(rules.some((rule) => rule.startsWith(".mk-island"))).toBe(false);
  });
});

/** Opens every folded list in the panel: permissions and flags start folded. */
async function unfold(): Promise<void> {
  await vi.waitFor(() => expect(find(".mk-mock-fold")).not.toBeNull());
  for (const root of roots()) {
    for (const fold of root.querySelectorAll<HTMLButtonElement>(
      '.mk-mock-fold[aria-expanded="false"]',
    )) {
      fold.click();
    }
  }
}

/** Opens a call's menu and takes one of its items. */
async function pickState(row: ParentNode | null, name: string): Promise<void> {
  row?.querySelector<HTMLButtonElement>(".mk-mock-pick")?.click();
  const item = [...(row?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])].find(
    (option) => option.textContent === name,
  );
  if (!item) throw new Error(`no state named ${name}`);
  item.click();
  await vi.waitFor(() => expect(item.getAttribute("aria-checked")).toBe("true"));
}

describe("a call's state, in a menu", () => {
  it.each([1100, 390])("keeps one pick inside its row at %i px, beside the name", async (width) => {
    await page.viewport(width, 760);
    const client = track(
      createMockClient({ handle: handle(), view: fakePage().view, defaultOpen: true }),
    );
    await render(createElement(MapleMock, { client }));
    await vi.waitFor(() => expect(find(".mk-mock-call")).not.toBeNull());

    const row = find(".mk-mock-call")!;
    const edge = row.getBoundingClientRect();
    const pick = row.querySelector(".mk-mock-pick")!.getBoundingClientRect();
    expect(pick.right).toBeLessThanOrEqual(edge.right);
    expect(Math.round(pick.top)).toBeLessThan(Math.round(edge.top) + 12);
    expect(
      row.querySelector(".mk-mock-name")!.getBoundingClientRect().width,
    ).toBeGreaterThanOrEqual(160);
  });

  it("offers Real and every state, starts on Real, and closes on Escape alone", async () => {
    const client = track(
      createMockClient({ handle: handle(), view: fakePage().view, defaultOpen: true }),
    );
    await render(createElement(MapleMock, { client }));
    await vi.waitFor(() => expect(find(".mk-mock-pick")).not.toBeNull());

    find<HTMLButtonElement>(".mk-mock-pick")!.click();
    const menu = find<HTMLElement>(".mk-mock-menu")!;
    await vi.waitFor(() => expect(menu.matches(":popover-open")).toBe(true));
    const items = [...menu.querySelectorAll('[role="menuitemradio"]')];
    expect(items.map((item) => item.textContent)).toEqual([
      "Real",
      "Empty",
      "Error",
      "Forbidden",
      "Loading",
      "One",
      "Many",
      "Long",
      "Sparse",
      "Mixed",
    ]);
    expect(items[0]!.getAttribute("aria-checked")).toBe("true");
    expect(items[0]!.querySelector(".mk-mock-dot")).not.toBeNull();

    await vi.waitFor(() => expect(roots()[0]!.activeElement).toBe(items[0]));
    await userEvent.keyboard("{ArrowDown}");
    expect(roots()[0]!.activeElement).toBe(items[1]);
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(menu.matches(":popover-open")).toBe(false));
    expect(find(".mk-mock")).not.toBeNull();
  });
});

/** A menu holds a scroll listener only while it is open. */
describe("a menu's scroll listener", () => {
  it("is dropped when the menu closes by any route, not only by a scroll", async () => {
    const listeners: AbortSignal[] = [];
    const add: EventTarget["addEventListener"] = Reflect.get(
      EventTarget.prototype,
      "addEventListener",
    );
    const spy = vi.spyOn(EventTarget.prototype, "addEventListener").mockImplementation(function (
      this: EventTarget,
      type,
      listener,
      options,
    ) {
      const signal = typeof options === "object" ? options.signal : undefined;
      if (type === "scroll" && signal) listeners.push(signal);
      add.call(this, type, listener, options);
    });
    try {
      const client = track(
        createMockClient({ handle: handle(), view: fakePage().view, defaultOpen: true }),
      );
      await render(createElement(MapleMock, { client }));
      await vi.waitFor(() => expect(find(".mk-mock-pick")).not.toBeNull());

      find<HTMLButtonElement>(".mk-mock-pick")!.click();
      const menu = find<HTMLElement>(".mk-mock-menu")!;
      await vi.waitFor(() => expect(menu.matches(":popover-open")).toBe(true));
      expect(listeners).toHaveLength(1);
      expect(listeners[0]!.aborted).toBe(false);

      await userEvent.keyboard("{Escape}");
      await vi.waitFor(() => expect(listeners[0]!.aborted).toBe(true));
    } finally {
      spy.mockRestore();
    }
  });
});

/** The DoD's shortcut case: a key typed inside the shadow root is typing. */
describe("the m shortcut inside the shadow root", () => {
  async function mounted() {
    const client = track(createMockClient({ handle: handle(), view: fakePage().view }));
    client.start();
    await render(createElement(MapleMock, { client }));
    return client;
  }

  it("opens the box from the page, focused on its field", async () => {
    await mounted();
    await userEvent.keyboard("m");

    await vi.waitFor(() => expect(find(".mk-mock")).not.toBeNull());
    await vi.waitFor(() => expect(roots()[0]!.activeElement).toBe(find(".mk-mock-field")));
  });

  it("types an m into the box's own field rather than closing it", async () => {
    const client = await mounted();
    await userEvent.keyboard("m");
    await vi.waitFor(() => expect(roots()[0]?.activeElement).toBe(find(".mk-mock-field")));

    await userEvent.keyboard("mm");
    expect(find(".mk-mock")).not.toBeNull();
    expect(client.getState().query).toBe("mm");
  });

  it("closes on Escape, even from the field", async () => {
    await mounted();
    await userEvent.keyboard("m");
    await vi.waitFor(() => expect(roots()[0]?.activeElement).toBe(find(".mk-mock-field")));

    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(find(".mk-mock")).toBeNull());
  });

  it("leaves Escape to the page when the focus is not in the box", async () => {
    await mounted();
    await userEvent.keyboard("m");
    await vi.waitFor(() => expect(find(".mk-mock")).not.toBeNull());
    (document.activeElement as HTMLElement | null)?.blur();
    const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });

    document.body.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
    expect(find(".mk-mock")).not.toBeNull();
  });

  it("ignores m with a modifier", async () => {
    await mounted();
    await userEvent.keyboard("{Meta>}m{/Meta}");
    expect(find(".mk-mock")).toBeNull();
  });
});

describe("a link too long for some servers", () => {
  const NOTE = "This link may be too long for some servers.";

  async function copied(count: number): Promise<void> {
    const { view } = fakePage();
    const client = track(createMockClient({ handle: handle(), view, defaultOpen: true }));
    for (let n = 0; n < count; n += 1) client.choose(`trpc:orders.report${String(n)}`, "empty");
    await render(createElement(MapleMock, { client }));
    await vi.waitFor(() => expect(find(".mk-mock")).not.toBeNull());
    buttonNamed("Copy link").click();
    await vi.waitFor(() => expect(buttonNamed("Copied")).toBeDefined());
  }

  it("says so under the buttons when the copied link carries the whole recipe", async () => {
    await copied(60);
    expect(find(".mk-mock-foot .mk-mock-note")?.textContent).toBe(NOTE);
  });

  it("says nothing about a short link", async () => {
    await copied(2);
    expect(find(".mk-mock-note")).toBeNull();
  });
});

describe("picking and applying", () => {
  it("applies a picked state by reloading into a link that carries it", async () => {
    const { assign, view } = fakePage();
    const client = track(createMockClient({ handle: handle(), view, defaultOpen: true }));
    await render(createElement(MapleMock, { client }));
    await vi.waitFor(() => expect(find(".mk-mock")).not.toBeNull());

    expect(buttonNamed("Apply and reload").disabled).toBe(true);
    await pickState(find(".mk-mock-call:last-child"), "Empty");
    buttonNamed("Apply and reload").click();

    const next = new URL(assign.mock.calls[0]?.[0] as string);
    expect(decodeRecipe(next.searchParams.get("maple-mock") ?? "")).toEqual({
      version: 2,
      calls: [{ key: LIST, state: "empty" }],
      route: HERE,
    });
  });

  it("draws a row's name as a label until the row is set, and its choice as the value", async () => {
    const { view } = fakePage();
    const client = track(createMockClient({ handle: handle(), view, defaultOpen: true }));
    await render(createElement(MapleMock, { client }));
    await vi.waitFor(() => expect(find(".mk-mock")).not.toBeNull());
    const row = find<HTMLElement>(".mk-mock-call")!;
    const name = row.querySelector(".mk-mock-name")!;
    const pick = row.querySelector(".mk-mock-pick")!;
    const color = (element: Element) => getComputedStyle(element).color;
    const muted = color(name);
    expect(pick.getAttribute("data-mk-real")).toBe("true");

    await pickState(row, "Empty");
    await vi.waitFor(() => expect(color(name)).not.toBe(muted));
    expect(pick.getAttribute("data-mk-real")).toBe("false");
    expect(pick.textContent).toBe("Empty");
  });

  it("copies a link and a recipe, with no store to post to", async () => {
    const { view, writeText } = fakePage();
    const client = track(createMockClient({ handle: handle(), view, defaultOpen: true }));
    await render(createElement(MapleMock, { client }));
    await vi.waitFor(() => expect(find(".mk-mock")).not.toBeNull());

    await pickState(find(".mk-mock-call"), "Error");
    await vi.waitFor(() => expect(buttonNamed("Copy link").disabled).toBe(false));
    buttonNamed("Copy link").click();
    await vi.waitFor(() => expect(buttonNamed("Copied")).toBeDefined());
    buttonNamed("Copy recipe").click();

    await vi.waitFor(() => expect(writeText).toHaveBeenCalledTimes(2));
    expect(String(writeText.mock.calls[0]?.[0])).toContain("maple-mock=");
    expect(JSON.parse(String(writeText.mock.calls[1]?.[0]))).toMatchObject({
      calls: [{ key: USER, state: "error" }],
    });
  });
});

describe("where each call's shape came from", () => {
  it("tags a row with its rung once the shape is known, and leaves the rest bare", async () => {
    const shaped: MockHandle = {
      ...handle(),
      shape: (key) =>
        key === LIST ? Promise.resolve({ schema: {}, source: "router" as const }) : undefined,
    };
    const client = track(
      createMockClient({ handle: shaped, view: fakePage().view, defaultOpen: true }),
    );
    client.start();
    await render(createElement(MapleMock, { client }));

    await vi.waitFor(() => expect(find(".mk-mock-rung")?.textContent).toBe("Router types"));
    expect(find(".mk-mock-rung")?.closest(".mk-mock-call")?.textContent).toContain("/api/reviews");
    expect(roots()[0]!.querySelectorAll(".mk-mock-rung")).toHaveLength(1);
  });
});

describe("the banner", () => {
  const active: Recipe = { version: 2, calls: [{ key: LIST, state: "empty" }], route: HERE };

  it("is on while a mock is, with Turn off and no dismiss", async () => {
    const { assign, view } = fakePage();
    const client = track(createMockClient({ handle: handle(active), view }));
    await render(createElement(MapleMock, { client }));

    await vi.waitFor(() => expect(find(".mk-mock-banner")).not.toBeNull());
    const banner = find<HTMLElement>(".mk-mock-banner")!;
    expect(banner.textContent).toContain("GET /api/reviews is empty");
    const labels = [...banner.querySelectorAll("button")].map((button) => button.textContent);
    expect(labels).toEqual(["Edit", "Turn off"]);

    buttonNamed("Turn off", banner).click();
    expect(new URL(assign.mock.calls[0]?.[0] as string).searchParams.has("maple-mock")).toBe(false);
  });

  it.each([
    [1100, 12, "left"],
    [360, 56, "centre"],
  ])(
    "docks at %i px %ipx up, on the %s, clear of the top bar and the island",
    async (width, bottom, where) => {
      const size = { width: window.innerWidth, height: window.innerHeight };
      await page.viewport(width, 640);
      try {
        const client = track(createMockClient({ handle: handle(active), view: fakePage().view }));
        await render(createElement(MapleMock, { client }));
        await vi.waitFor(() => expect(find(".mk-mock-banner")).not.toBeNull());

        const box = find(".mk-mock-banner")!.getBoundingClientRect();
        if (where === "left") expect(box.left).toBe(12);
        else expect(Math.abs(box.left - (width - box.right))).toBeLessThanOrEqual(1);
        expect(Math.round(640 - box.bottom)).toBe(bottom);
      } finally {
        await page.viewport(size.width, size.height);
      }
    },
  );

  it("opens the box from Edit, with the mock's calls already chosen", async () => {
    const client = track(createMockClient({ handle: handle(active), view: fakePage().view }));
    await render(createElement(MapleMock, { client }));
    await vi.waitFor(() => expect(find(".mk-mock-banner")).not.toBeNull());

    buttonNamed("Edit", find(".mk-mock-banner")).click();
    await vi.waitFor(() => expect(find(".mk-mock")).not.toBeNull());
    expect(find('.mk-mock-call[data-mk-mocked="true"]')?.textContent).toContain("/api/reviews");
  });
});

/** A tap of this platform's modifier: down and up with nothing between. */
function tapModifier(): void {
  const key = commentModifier();
  const flag = key === "Meta" ? { metaKey: true } : { altKey: true };
  document.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, ...flag }));
  document.dispatchEvent(new KeyboardEvent("keyup", { key, bubbles: true }));
}

describe("Maple.Mock inside <Maple />", () => {
  let installed: MockHandle | undefined;

  afterEach(() => {
    installed?.dispose();
    installed = undefined;
  });

  function maple() {
    return createElement(Maple, {
      branch: "feat/mock",
      theme: "light",
      options: { fetch: offlineFetch() },
    });
  }

  it("is absent where mocking is off", async () => {
    await render(maple());
    await vi.waitFor(() => expect(roots()).toHaveLength(1));
    await userEvent.keyboard("m");

    expect(find(".mk-mock")).toBeNull();
    expect(find('[aria-label="Mock data"]')).toBeNull();
  });

  it("shares the overlay's shadow root where a transport is installed", async () => {
    installed = await openedMaple();

    await userEvent.keyboard("m");
    await vi.waitFor(() => expect(find(".mk-mock")).not.toBeNull());
    expect(roots()).toHaveLength(1);
  });

  it("leaves m to the page while the island is collapsed", async () => {
    installed = installMock({ ignore: () => true });
    await render(maple());
    await vi.waitFor(() => expect(find(".mk-pill")).not.toBeNull());
    const event = new KeyboardEvent("keydown", { key: "m", bubbles: true, cancelable: true });

    document.body.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
    expect(find(".mk-mock")).toBeNull();
  });

  it("opens and closes the box from the island's button", async () => {
    installed = await openedMaple();
    const toggle = () => find<HTMLButtonElement>('[aria-label="Mock data"]')!;
    expect(toggle().getAttribute("aria-expanded")).toBe("false");

    toggle().click();
    await vi.waitFor(() => expect(find(".mk-mock")).not.toBeNull());
    expect(toggle().getAttribute("aria-expanded")).toBe("true");

    toggle().click();
    await vi.waitFor(() => expect(find(".mk-mock")).toBeNull());
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
  });

  it("answers m while a pick is armed, and ends the pick", async () => {
    rememberPick("element");
    installed = installMock({ ignore: () => true });
    await render(maple());
    await vi.waitFor(() => expect(find(".mk-pill")).not.toBeNull());
    tapModifier();
    await vi.waitFor(() => expect(find(".mk-shield")).not.toBeNull());

    await userEvent.keyboard("m");

    await vi.waitFor(() => expect(find(".mk-mock")).not.toBeNull());
    await vi.waitFor(() => expect(find(".mk-shield")).toBeNull());
  });

  async function openedMaple(): Promise<MockHandle> {
    const handle = installMock({ ignore: () => true });
    await render(maple());
    await vi.waitFor(() => expect(find(".mk-pill")).not.toBeNull());
    find<HTMLElement>(".mk-pill")!.click();
    await vi.waitFor(() => expect(find('[aria-label="Mock data"]')).not.toBeNull());
    return handle;
  }

  it("does not start a comment pick when c is typed into the box", async () => {
    installed = await openedMaple();
    await userEvent.keyboard("m");
    await vi.waitFor(() => expect(roots()[0]?.activeElement).toBe(find(".mk-mock-field")));

    await userEvent.keyboard("c");
    expect(find(".mk-shield")).toBeNull();
    expect(find<HTMLInputElement>(".mk-mock-field")?.value).toBe("c");
  });
});

/** A plan every call is concerned in, with the given shares. */
function planned(shares: Partial<Record<MockPlanState, number>>): MockPlan {
  const distribution = {
    empty: 0.02,
    error: 0.02,
    forbidden: 0.02,
    loading: 0.02,
    one: 0.02,
    many: 0.02,
    long: 0.02,
    sparse: 0.02,
    mixed: 0.02,
    none: 0.02,
    ...shares,
  };
  const state = (Object.keys(shares)[0] ?? "none") as MockPlanState;
  return {
    state,
    distribution,
    confidence: distribution[state],
    calls: [
      { key: LIST, concerned: true, p: 0.9 },
      { key: USER, concerned: false, p: 0.1 },
    ],
  };
}

describe("the box, reading a sentence", () => {
  async function typed(sentence: string, plan: MockPlan) {
    const fake = fakePage();
    const lookup = vi.fn<PlanLookup>(() => Promise.resolve(plan));
    const client = track(
      createMockClient({
        handle: { ...handle(), plan: lookup },
        view: fake.view,
        defaultOpen: true,
        planDebounceMs: 10,
      }),
    );
    await render(createElement(MapleMock, { client }));
    await vi.waitFor(() => expect(find(".mk-mock-field")).not.toBeNull());
    await userEvent.type(find<HTMLInputElement>(".mk-mock-field")!, sentence);
    return { client, fake, lookup };
  }

  it("puts a clear reading straight into the calls, and Apply carries the sentence", async () => {
    const { client, fake } = await typed("no reviews yet", planned({ empty: 0.8 }));

    await vi.waitFor(() =>
      expect(find(`.mk-mock-call[data-mk-mocked="true"]`)?.textContent).toContain("/api/reviews"),
    );
    // A slow typist gets a reading per pause; Apply carries the last one.
    await vi.waitFor(() => expect(client.getState().request).toBe("no reviews yet"));
    buttonNamed("Apply and reload").click();

    const applied = new URL(String(fake.assign.mock.calls[0]?.[0]));
    expect(decodeRecipe(applied.searchParams.get("maple-mock") ?? "")).toEqual({
      version: 2,
      calls: [{ key: LIST, state: "empty" }],
      route: HERE,
      request: "no reviews yet",
    });
  });

  it("takes the likelier reading when the sentence is torn between two states", async () => {
    await typed("no reviews or broken", planned({ empty: 0.45, error: 0.35 }));

    await vi.waitFor(() =>
      expect(find(`.mk-mock-call[data-mk-mocked="true"]`)?.textContent).toContain("Empty"),
    );
  });

  it("puts the calls back to real when the field is emptied", async () => {
    const { client } = await typed("no reviews yet", planned({ empty: 0.8 }));
    await vi.waitFor(() => expect(client.getState().draft).toHaveLength(1));

    await userEvent.clear(find<HTMLInputElement>(".mk-mock-field")!);
    await vi.waitFor(() => expect(find(`.mk-mock-call[data-mk-mocked="true"]`)).toBeNull());
  });

  it("says so when the sentence names no state, and offers nothing", async () => {
    await typed("make the header blue", planned({ none: 0.7 }));

    await vi.waitFor(() =>
      expect(find(".mk-mock-unnamed")?.textContent).toBe(
        "That doesn't name a state this page's data can be in.",
      ),
    );
    expect(find(`.mk-mock-call[data-mk-mocked="true"]`)).toBeNull();
  });

  it("says what the route left out as a muted line, beside the chip", async () => {
    const warnings = ["flags: planned 100 of 187", "flags: 2 dropped (too many variants)"];
    await typed("no reviews yet", { ...planned({ empty: 0.8 }), warnings });

    await vi.waitFor(() =>
      expect(find(".mk-mock-unnamed")?.textContent).toBe(
        "flags: planned 100 of 187. flags: 2 dropped (too many variants)",
      ),
    );
    expect(find(`.mk-mock-call[data-mk-mocked="true"]`)).not.toBeNull();
  });

  it.each<[string, number | undefined, RegExp]>([
    ["a 403 does not suggest retrying", 403, /refused that\. Set calls below/],
    ["a 500 suggests trying again", 500, /Try again, or set calls below/],
    ["no answer suggests trying again", undefined, /Try again, or set calls below/],
  ])("says so when a plan fails, and %s", async (_name, status, words) => {
    const lookup = vi.fn<PlanLookup>(() => Promise.reject(new PlanFailedError("no", status)));
    const client = track(
      createMockClient({
        handle: { ...handle(), plan: lookup },
        view: fakePage().view,
        defaultOpen: true,
        planDebounceMs: 10,
      }),
    );
    await render(createElement(MapleMock, { client }));
    await vi.waitFor(() => expect(find(".mk-mock-field")).not.toBeNull());
    await userEvent.type(find<HTMLInputElement>(".mk-mock-field")!, "no reviews yet");

    await vi.waitFor(() => expect(find(".mk-mock-unnamed")?.textContent).toMatch(words));
    await pickState(find(".mk-mock-call:last-child"), "Empty");
    expect(client.getState().draft).toHaveLength(1);
  });

  it("shows nothing at all for a plan it is unsure of", async () => {
    const { lookup } = await typed("hmm reviews", planned({ empty: 0.3, error: 0.25 }));

    await vi.waitFor(() => expect(lookup).toHaveBeenCalled());
    await new Promise((settle) => setTimeout(settle, 50));
    expect(find(`.mk-mock-call[data-mk-mocked="true"]`)).toBeNull();
    expect(find(".mk-mock-unnamed")).toBeNull();
  });

  it("sweeps the field's edge while it reads, and the answer moves nothing", async () => {
    const held: { answer?: (plan: MockPlan) => void } = {};
    const later = new Promise<MockPlan>((resolve) => (held.answer = resolve));
    const client = track(
      createMockClient({
        handle: { ...handle(), plan: () => later },
        view: fakePage().view,
        defaultOpen: true,
        planDebounceMs: 10,
      }),
    );
    await render(createElement(MapleMock, { client }));
    await vi.waitFor(() => expect(find(".mk-mock-field")).not.toBeNull());
    await userEvent.type(find<HTMLInputElement>(".mk-mock-field")!, "no reviews yet");
    await vi.waitFor(() =>
      expect(find('[data-mk-thinking="true"][aria-busy="true"]')).not.toBeNull(),
    );
    await Promise.all(
      find(".mk-mock")!
        .getAnimations()
        .map((motion) => motion.finished),
    );
    const top = () => find(".mk-mock-route")!.getBoundingClientRect().top;
    const before = top();

    held.answer?.(planned({ empty: 0.8 }));
    await vi.waitFor(() => expect(find('.mk-mock-call[data-mk-mocked="true"]')).not.toBeNull());
    expect(find('[data-mk-thinking="true"]')).toBeNull();
    expect(top()).toBe(before);
  });

  it("keeps every call listed while it reads a sentence rather than filtering", async () => {
    await typed("no reviews yet", planned({ empty: 0.8 }));

    expect(find(".mk-mock-calls")?.querySelectorAll(".mk-mock-call")).toHaveLength(2);
    expect(find<HTMLInputElement>(".mk-mock-field")?.placeholder).toBe(
      "Say a state, like “no items yet”",
    );
  });
});

describe("flags and who the page is told the reviewer is", () => {
  const RULES: IdentityRules = {
    call: USER,
    role: { path: "role", values: ["owner", "barista"] },
    permissions: { path: "grants", values: ["roasts.delete"] },
    requires: {},
  };

  function layered(recipe?: Recipe): MockHandle {
    return { ...handle(recipe), identity: () => Promise.resolve(RULES) };
  }

  it("loads no panel on a page with no rules and no flags", async () => {
    const client = track(
      createMockClient({ handle: handle(), view: fakePage().view, defaultOpen: true }),
    );
    client.start();
    await render(createElement(MapleMock, { client }));
    await vi.waitFor(() => expect(find(".mk-mock")).not.toBeNull());
    expect(find(".mk-mock-layers")).toBeNull();
  });

  it("tags a flag only the server read, and leaves a browser-read one plain", async () => {
    const route = pathPattern(HERE);
    seenFlags().recordUsed({ key: "tier", route, type: "boolean", value: null, source: "server" });
    seenFlags().recordUsed({ key: "new-roaster", route, type: "boolean", value: true });
    const client = track(
      createMockClient({ handle: layered(), view: fakePage().view, defaultOpen: true }),
    );
    client.start();
    await render(createElement(MapleMock, { client }));
    await unfold();

    await vi.waitFor(() => expect(find('[aria-label="tier"]')).not.toBeNull());
    const tag = (key: string) =>
      find(`[aria-label="${key}"]`)?.closest("li")?.querySelector(".mk-mock-codec");
    expect(tag("tier")?.textContent).toBe("server");
    expect(tag("new-roaster")).toBeNull();
    delete (globalThis as Record<symbol, unknown>)[Symbol.for("@maple-kit/mock.flags")];
  });

  it("offers the host's roles, permissions and the page's flags, and applies them", async () => {
    seenFlags().record({ key: "new-roaster", type: "boolean", value: false });
    const { assign, view } = fakePage();
    const client = track(createMockClient({ handle: layered(), view, defaultOpen: true }));
    client.start();
    await render(createElement(MapleMock, { client }));

    await vi.waitFor(() => expect(find('[role="radiogroup"][aria-label="Role"]')).not.toBeNull());
    await unfold();
    await vi.waitFor(() => expect(find('[aria-label="roasts.delete"]')).not.toBeNull());
    const layers = find<HTMLElement>(".mk-mock-layers");
    buttonNamed("barista", layers).click();
    buttonNamed("Granted", find('[aria-label="roasts.delete"]')).click();
    buttonNamed("On", find('[aria-label="new-roaster"]')).click();
    await vi.waitFor(() => expect(buttonNamed("Apply and reload").disabled).toBe(false));
    buttonNamed("Apply and reload").click();

    const next = new URL(assign.mock.calls[0]?.[0] as string);
    expect(decodeRecipe(next.searchParams.get("maple-mock") ?? "")).toEqual({
      version: 2,
      calls: [],
      flags: { "new-roaster": true },
      as: { role: "barista", permissions: { "roasts.delete": true } },
      route: HERE,
    });
  });

  it("scrolls as a whole in a short window rather than squeezing the calls", async () => {
    seenFlags().record({ key: "new-roaster", type: "boolean", value: false });
    const size = { width: window.innerWidth, height: window.innerHeight };
    await page.viewport(560, 420);
    try {
      const client = track(
        createMockClient({ handle: layered(), view: fakePage().view, defaultOpen: true }),
      );
      client.start();
      await render(createElement(MapleMock, { client }));
      await unfold();
      await vi.waitFor(() => expect(find('[aria-label="new-roaster"]')).not.toBeNull());

      const list = find<HTMLElement>(".mk-mock-calls")!;
      const body = find<HTMLElement>(".mk-mock-body")!;
      expect(list.scrollHeight).toBe(list.clientHeight);
      expect(body.scrollHeight).toBeGreaterThan(body.clientHeight);
    } finally {
      await page.viewport(size.width, size.height);
    }
  });

  it("folds permissions and flags to a count, and keeps what the draft sets in sight", async () => {
    seenFlags().record({ key: "new-roaster", type: "boolean", value: false });
    const client = track(
      createMockClient({ handle: layered(), view: fakePage().view, defaultOpen: true }),
    );
    client.start();
    await render(createElement(MapleMock, { client }));
    await vi.waitFor(() => expect(find('[role="radiogroup"][aria-label="Role"]')).not.toBeNull());

    const folds = () => roots().flatMap((root) => [...root.querySelectorAll(".mk-mock-fold")]);
    await vi.waitFor(() =>
      expect(folds().map((fold) => fold.textContent)).toEqual(["Permissions · 1", "Flags · 1"]),
    );
    expect(find('[aria-label="new-roaster"]')).toBeNull();

    client.setFlag("new-roaster", true);
    await vi.waitFor(() => expect(find('[aria-label="new-roaster"]')).not.toBeNull());
    expect(find('[aria-label="roasts.delete"]')).toBeNull();
  });

  it("clamps a 2 KB JSON flag value, opens it on click, and never scrolls the body sideways", async () => {
    const big = {
      rules: Array.from({ length: 70 }, (_, i) => ({ match: `path-${String(i)}/**`, to: "team" })),
    };
    expect(JSON.stringify(big).length).toBeGreaterThan(1500);
    seenFlags().record({ key: "review-routing", type: "object", value: big });
    const size = { width: window.innerWidth, height: window.innerHeight };
    await page.viewport(360, 700);
    try {
      const client = track(
        createMockClient({ handle: layered(), view: fakePage().view, defaultOpen: true }),
      );
      client.start();
      await render(createElement(MapleMock, { client }));
      await unfold();
      await vi.waitFor(() => expect(find(".mk-mock-rung")).not.toBeNull());

      const body = find<HTMLElement>(".mk-mock-body")!;
      const value = find<HTMLElement>('[role="button"].mk-mock-rung')!;
      expect(value.getAttribute("aria-expanded")).toBe("false");
      expect(value.scrollHeight).toBeGreaterThan(value.clientHeight);
      expect(body.scrollWidth).toBeLessThanOrEqual(body.clientWidth);
      expect(value.textContent).toBe(JSON.stringify(big));

      value.click();
      await vi.waitFor(() => expect(value.getAttribute("aria-expanded")).toBe("true"));
      expect(value.textContent).toBe(JSON.stringify(big, null, 2));
      expect(value.scrollHeight).toBeLessThanOrEqual(value.clientHeight);
      expect(body.scrollWidth).toBeLessThanOrEqual(body.clientWidth);

      value.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
      await vi.waitFor(() => expect(value.getAttribute("aria-expanded")).toBe("false"));
    } finally {
      await page.viewport(size.width, size.height);
    }
  });

  it("selects the reviewer's real role, permissions and flags, each marked as real", async () => {
    seenFlags().record({ key: "new-roaster", type: "boolean", value: false });
    const real = layered();
    real.inventory.record(HERE, {
      key: USER,
      status: 200,
      body: { role: "owner", grants: [] },
      at: 2,
    });
    const client = track(
      createMockClient({ handle: real, view: fakePage().view, defaultOpen: true }),
    );
    client.start();
    await render(createElement(MapleMock, { client }));
    await unfold();
    await vi.waitFor(() => expect(find('[aria-label="new-roaster"]')).not.toBeNull());

    const checked = (group: string) =>
      find(`[role="radiogroup"][aria-label="${group}"] [aria-checked="true"]`);
    await vi.waitFor(() => expect(checked("Role")?.textContent).toBe("owner"));
    expect(checked("roasts.delete")?.textContent).toBe("Taken away");
    expect(checked("new-roaster")?.textContent).toBe("Off");
    for (const group of ["Role", "roasts.delete", "new-roaster"]) {
      expect(checked(group)?.querySelector(".mk-mock-dot")).not.toBeNull();
    }
    expect(find('.mk-mock-layers [data-mk-mocked="true"]')).toBeNull();

    buttonNamed("barista", find(".mk-mock-layers")).click();
    await vi.waitFor(() => expect(checked("Role")?.textContent).toBe("barista"));
    buttonNamed("owner", find(".mk-mock-layers")).click();
    await vi.waitFor(() => expect(client.getState().draftAs).toBeUndefined());
  });

  it("says who the page is shown as, that the server still acts as you, and every write", async () => {
    const active: Recipe = { version: 2, calls: [], as: { role: "barista" }, route: HERE };
    const writes = { list: () => [LIST, LIST], subscribe: () => () => undefined };
    const client = track(
      createMockClient({ handle: { ...layered(active), writes }, view: fakePage().view }),
    );
    client.start();
    await render(createElement(MapleMock, { client }));

    await vi.waitFor(() =>
      expect(find(".mk-mock-banner")?.textContent).toContain(
        "Showing as barista. The server still acts as you. 2 writes reached the server as you.",
      ),
    );
  });
});

describe("the box, with an identity a server rendered", () => {
  const RENDERED: IdentityRules = {
    role: { values: ["owner", "barista"] },
    requires: {},
    server: { current: { role: "barista" } },
  };
  const rendered = (rules: IdentityRules): MockHandle => ({
    ...handle(),
    identity: () => Promise.resolve(rules),
  });

  it("marks the role as reloading the page, shows the real role, and reloads on a switch", async () => {
    const { assign, view } = fakePage();
    const client = track(createMockClient({ handle: rendered(RENDERED), view, defaultOpen: true }));
    client.start();
    await render(createElement(MapleMock, { client }));

    await vi.waitFor(() => expect(find('[role="radiogroup"][aria-label="Role"]')).not.toBeNull());
    expect(find('[aria-label="Shown as · reloads the page"]')).not.toBeNull();
    expect(client.getState().realAs).toEqual({ role: "barista", permissions: [] });
    expect(assign).not.toHaveBeenCalled();

    buttonNamed("owner", find(".mk-mock-layers")).click();
    await vi.waitFor(() => expect(assign).toHaveBeenCalledOnce());
    const next = new URL(assign.mock.calls[0]?.[0] as string);
    expect(decodeRecipe(next.searchParams.get("maple-mock") ?? "")).toMatchObject({
      as: { role: "owner" },
    });
  });

  it("leaves the switch to Apply, and says nothing of reloading, when a call carries the identity", async () => {
    const { assign, view } = fakePage();
    const called: IdentityRules = {
      call: USER,
      role: { path: "role", values: ["owner", "barista"] },
      requires: {},
    };
    const client = track(createMockClient({ handle: rendered(called), view, defaultOpen: true }));
    client.start();
    await render(createElement(MapleMock, { client }));

    await vi.waitFor(() => expect(find('[role="radiogroup"][aria-label="Role"]')).not.toBeNull());
    expect(find('[aria-label="Shown as"]')).not.toBeNull();
    buttonNamed("owner", find(".mk-mock-layers")).click();
    expect(assign).not.toHaveBeenCalled();
  });
});

describe("the box, reading a sentence that names a role or a flag", () => {
  const RULES: IdentityRules = {
    call: USER,
    role: { path: "role", values: ["owner", "barista"] },
    requires: {},
  };

  it("puts a reading's role and flag straight into the panel, and Apply carries them", async () => {
    const fake = fakePage();
    const plan: MockPlan = {
      ...planned({ none: 0.8 }),
      flags: [{ key: "new-roaster", value: false, concerned: true, p: 0.9 }],
      role: { role: "barista", p: 0.9 },
    };
    const client = track(
      createMockClient({
        handle: {
          ...handle(),
          identity: () => Promise.resolve(RULES),
          plan: () => Promise.resolve(plan),
        },
        view: fake.view,
        defaultOpen: true,
        planDebounceMs: 10,
      }),
    );
    client.start();
    await render(createElement(MapleMock, { client }));
    await vi.waitFor(() => expect(find(".mk-mock-layers")).not.toBeNull());
    await userEvent.type(find<HTMLInputElement>(".mk-mock-field")!, "as a barista, no new roaster");

    await vi.waitFor(() => expect(client.getState().request).toBe("as a barista, no new roaster"));
    buttonNamed("Apply and reload").click();

    const applied = new URL(String(fake.assign.mock.calls[0]?.[0]));
    expect(decodeRecipe(applied.searchParams.get("maple-mock") ?? "")).toEqual({
      version: 2,
      calls: [],
      flags: { "new-roaster": false },
      as: { role: "barista" },
      route: HERE,
      request: "as a barista, no new roaster",
    });
  });
});
