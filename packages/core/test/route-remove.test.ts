import { describe, expect, it } from "vitest";

import { mayRemove } from "../src/ownership.js";
import { createMapleHandler } from "../src/route/index.js";
import { createCommentStore } from "../src/store.js";
import { sampleComment } from "../src/testing/fixtures.js";
import { memoryStore } from "../src/testing/memory-store.js";

import type { IdentityConnector } from "../src/connectors/types.js";
import type { Comment, CommentAuthor } from "../src/types.js";

const BASE = "https://preview.example.com";
const BRANCH = "feat/spacing";

const reviewer: IdentityConnector = {
  name: "test-identity",
  resolveUser: (incoming) => {
    const cookie = incoming.headers["cookie"];
    if (cookie === "session=dana") return Promise.resolve({ id: "u_7", name: "Dana" });
    if (cookie === "session=lee") return Promise.resolve({ id: "u_9", name: "Lee" });
    return Promise.resolve(null);
  },
};

const dana: CommentAuthor = { id: "u_7", name: "Dana", provenance: "server" };

function ask(id: string, cookie?: string): Request {
  const query = new URLSearchParams({ branch: BRANCH });
  return new Request(`${BASE}/api/maple/comments/${id}?${query.toString()}`, {
    method: "DELETE",
    ...(cookie === undefined ? {} : { headers: { cookie } }),
  });
}

async function seeded(options: { withoutRemove?: boolean } = {}) {
  const store = createCommentStore(memoryStore(options));
  const stored = await store.append(sampleComment({ branch: BRANCH, author: dana }));
  return { store, stored };
}

describe("mayRemove", () => {
  const written = (id: string): Pick<Comment, "author"> => ({
    author: { id, name: "Someone", provenance: "server" },
  });

  it.each([
    ["the author", { id: "u_7" }, "u_7", false, true],
    ["another reviewer", { id: "u_9" }, "u_7", false, false],
    ["a guest on a deployment with sign-in", null, "guest", false, false],
    ["a guest on a deployment with none", null, "guest", true, true],
    ["a guest, for a signed-in author's comment", null, "u_7", true, false],
  ] as const)("%s", (...row) => {
    const [, user, author, guests, allowed] = row;
    expect(mayRemove(user, written(author), guests)).toBe(allowed);
  });
});

describe("DELETE /comments/{id}", () => {
  it("lets the author delete, and the comment is gone", async () => {
    const { store, stored } = await seeded();
    const handle = createMapleHandler({ store, identity: reviewer });

    const response = await handle(ask(stored.id, "session=dana"));

    expect(response.status).toBe(200);
    expect((await store.list({ branch: BRANCH })).comments).toEqual([]);
  });

  it("refuses another reviewer and keeps the comment", async () => {
    const { store, stored } = await seeded();
    const handle = createMapleHandler({ store, identity: reviewer });

    const response = await handle(ask(stored.id, "session=lee"));

    expect(response.status).toBe(403);
    expect((await store.list({ branch: BRANCH })).comments).toHaveLength(1);
  });

  it("asks for a sign-in where the deployment has one", async () => {
    const { store, stored } = await seeded();
    const handle = createMapleHandler({ store, identity: reviewer });

    expect((await handle(ask(stored.id))).status).toBe(401);
  });

  it("answers 404 for an id the branch does not hold", async () => {
    const { store } = await seeded();
    const handle = createMapleHandler({ store, identity: reviewer });

    expect((await handle(ask("mem_99", "session=dana"))).status).toBe(404);
  });

  it("answers 501 from a store that cannot delete", async () => {
    const { store, stored } = await seeded({ withoutRemove: true });
    const handle = createMapleHandler({ store, identity: reviewer });

    expect((await handle(ask(stored.id, "session=dana"))).status).toBe(501);
  });

  it("lets the one owner of a local store delete a guest comment", async () => {
    const store = createCommentStore(memoryStore());
    const guest: CommentAuthor = { id: "guest", name: "Guest", provenance: "guest" };
    const stored = await store.append(sampleComment({ branch: BRANCH, author: guest }));
    const handle = createMapleHandler({ store });

    expect((await handle(ask(stored.id))).status).toBe(200);
  });

  it("says in /me whether the store deletes and whether guests may", async () => {
    const { store } = await seeded();
    const handle = createMapleHandler({ store });

    const response = await handle(new Request(`${BASE}/api/maple/me`));

    expect(((await response.json()) as { removal: unknown }).removal).toEqual({
      enabled: true,
      guests: true,
    });
  });
});
