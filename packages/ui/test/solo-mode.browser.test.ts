import { afterEach, describe, expect, it, vi } from "vitest";

import { cleanup, keep, mount, segment, shadow } from "./pill-fixture.js";

import type { MapleClient } from "@maple-kit/core/client";

let client: MapleClient;

afterEach(() => cleanup(client));

describe("solo mode", () => {
  it("shows no draft state: no segment, no drafts filter, no import or download", async () => {
    client = await mount({ solo: true, open: true });
    keep(client, "first");

    await vi.waitFor(() => expect(client.getState().drafts).toHaveLength(1));
    expect(segment()).toBeNull();
    const options = [...shadow().querySelectorAll<HTMLOptionElement>(".mk-filter-pick option")];
    expect(options.map((one) => one.value)).not.toContain("drafts");
    expect(shadow().querySelector(".mk-transfer")).toBeNull();
  });

  it("has one Save where a comment is written, and no Save as draft", async () => {
    client = await mount({ solo: true });
    client.openComposer({ kind: "element", anchor: { component: "Card" }, label: "the card" });
    client.setBody("Too tight.");

    await vi.waitFor(() => expect(shadow().querySelector(".mk-composer-foot")).not.toBeNull());
    const buttons = [...shadow().querySelectorAll(".mk-composer-foot button")];
    expect(buttons.map((one) => one.textContent)).toEqual(["Save"]);
  });

  it("keeps Save as draft and Publish when solo is off", async () => {
    client = await mount({ solo: false });
    client.openComposer({ kind: "element", anchor: { component: "Card" }, label: "the card" });
    client.setBody("Too tight.");

    await vi.waitFor(() => expect(shadow().querySelector(".mk-composer-foot")).not.toBeNull());
    const buttons = [...shadow().querySelectorAll(".mk-composer-foot button")];
    expect(buttons.map((one) => one.textContent)).toEqual(["Save as draft", "Publish"]);
  });
});
