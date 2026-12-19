import { afterEach, describe, expect, it, vi } from "vitest";

import { cleanup, keep, mount, pill, segment, shadow } from "./pill-fixture.js";

import type { MapleClient } from "@maple-kit/core/client";

let client: MapleClient;

afterEach(() => cleanup(client));

describe("the pill", () => {
  it("follows the filter, and names what it counts", async () => {
    client = await mount();
    await vi.waitFor(() => expect(pill()).toBe("2 open"));

    client.setFilter("resolved");
    await vi.waitFor(() => expect(pill()).toBe("1 resolved"));

    client.setFilter("open");
    await vi.waitFor(() => expect(pill()).toBe("2 open"));
  });

  it("says drafts when the drafts are the filter, with the plural right", async () => {
    client = await mount();
    keep(client, "first");
    client.setFilter("drafts");
    await vi.waitFor(() => expect(pill()).toBe("1 draft"));

    keep(client, "second");
    await vi.waitFor(() => expect(pill()).toBe("2 drafts"));
  });
});

describe("unpublished drafts beside the pill", () => {
  it("are counted apart from the comments, with a Publish on them", async () => {
    client = await mount();
    await vi.waitFor(() => expect(pill()).toBe("2 open"));
    expect(segment()).toBeNull();

    keep(client, "first");
    keep(client, "second");

    await vi.waitFor(() => expect(segment()?.textContent).toContain("2 drafts unpublished"));
    expect(pill()).toBe("2 open");
    expect(segment()?.querySelector(".mk-pill-drafts-publish")?.textContent).toBe("Publish");
  });

  it("publish them in one go, and the segment goes", async () => {
    client = await mount();
    keep(client, "first");
    keep(client, "second");
    await vi.waitFor(() => expect(segment()).not.toBeNull());

    segment()?.querySelector<HTMLButtonElement>(".mk-pill-drafts-publish")?.click();

    await vi.waitFor(() => expect(client.getState().comments).toHaveLength(5));
    await vi.waitFor(() => expect(segment()).toBeNull());
    expect(client.getState().drafts).toHaveLength(0);
  });

  it("open the drafts list from the count", async () => {
    client = await mount();
    keep(client, "first");
    await vi.waitFor(() => expect(segment()).not.toBeNull());

    segment()?.querySelector<HTMLButtonElement>(".mk-pill-drafts-count")?.click();

    await vi.waitFor(() => expect(client.getState().filter).toBe("drafts"));
    expect(shadow().querySelector(".mk-card")).not.toBeNull();
  });
});
