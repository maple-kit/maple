import { createMapleClient } from "@maple-kit/core/client";
import { createElement } from "react";
import { render } from "vitest-browser-react";

import { MapleActions } from "../src/composer/actions.js";
import { MapleComposer } from "../src/composer/composer.js";
import { MapleRoot } from "../src/index.js";
import {
  FilterPick,
  Filters,
  ImportDrafts,
  Island,
  IslandContent,
  IslandDrafts,
  IslandTrigger,
} from "../src/island/index.js";
import { createMapleFake, fetchThrough, MAPLE_BASE } from "./msw/composer.js";

import type { Comment } from "@maple-kit/core";
import type { MapleClient } from "@maple-kit/core/client";

/** The branch the pill and solo-mode suites share. */
export const BRANCH = "feat/ui-pill";

/** The overlay's shadow root. */
export function shadow(): ShadowRoot {
  const host = document.querySelector("[data-maple-overlay]");
  if (!host?.shadowRoot) throw new Error("The overlay never mounted.");
  return host.shadowRoot;
}

function comment(id: string, status: Comment["status"]): Comment {
  return {
    id,
    branch: BRANCH,
    body: `Comment ${id}`,
    status,
    createdAt: "2026-01-04T10:00:00.000Z",
    author: { id: "u_7", name: "Reviewer", provenance: "server" },
    anchor: { key: id },
    context: {
      url: "https://example.test/",
      viewportWidth: 1280,
      viewportHeight: 900,
      contentWidth: 1280,
      devicePixelRatio: 2,
      colorScheme: "light",
    },
  };
}

/** What a suite chooses: whether solo is on, and whether the card starts open. */
export interface MountOptions {
  readonly solo?: boolean;
  readonly open?: boolean;
}

/**
 * Two open comments and one resolved, the pill, the drafts beside it, the card
 * with its filter line and the composer's footer, against a faked route.
 */
export async function mount(options: MountOptions = {}): Promise<MapleClient> {
  const fake = createMapleFake({ user: { id: "u_7", name: "Reviewer" } });
  fake.seed(comment("a", "open"), comment("b", "open"), comment("c", "resolved"));
  const client = createMapleClient({
    branch: BRANCH,
    basePath: MAPLE_BASE,
    fetch: fetchThrough(fake.handlers),
    debounceMs: 0,
    storage: localStorage,
    ...(options.solo === undefined ? {} : { solo: options.solo }),
  });
  client.start();
  await client.load();

  void render(
    createElement(
      MapleRoot,
      { branch: BRANCH, client },
      createElement(
        Island,
        { defaultOpen: options.open === true },
        createElement(IslandDrafts),
        createElement(IslandTrigger),
        createElement(
          IslandContent,
          null,
          createElement(Filters, null, createElement(FilterPick), createElement(ImportDrafts)),
        ),
      ),
      createElement(MapleComposer, null, createElement(MapleActions)),
    ),
  );
  return client;
}

/** Writes a comment and keeps it as a draft. */
export function keep(client: MapleClient, body: string): void {
  client.openComposer({ kind: "element", anchor: { component: body } });
  client.setBody(body);
  client.keepDraft();
}

/** What the pill says. */
export const pill = (): string | null | undefined =>
  shadow().querySelector(".mk-pill .mk-num")?.textContent;

/** The drafts beside the pill, when they are there. */
export const segment = (): Element | null => shadow().querySelector(".mk-pill-drafts");

/** Takes the overlay and its storage down. */
export function cleanup(client: MapleClient): void {
  client.destroy();
  localStorage.clear();
  for (const overlay of document.querySelectorAll("[data-maple-overlay]")) overlay.remove();
}
