import { http, HttpResponse } from "msw";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { canRemove, createMapleClient } from "../src/client/index.js";
import { storedComment } from "../src/testing/fixtures.js";
import { createMapleFake, MAPLE_BASE } from "./msw/maple.js";
import { createTestServer, useTestServer } from "./msw/server.js";

import type { RemovalConfig } from "../src/client/index.js";
import type { MapleFakeOptions } from "./msw/maple.js";

const server = createTestServer();
useTestServer(server, { beforeAll, afterEach, afterAll });

function memoryStorage(): Storage {
  const held = new Map<string, string>();
  return {
    get length() {
      return held.size;
    },
    clear: () => held.clear(),
    getItem: (key: string) => held.get(key) ?? null,
    key: (index: number) => [...held.keys()][index] ?? null,
    removeItem: (key: string) => {
      held.delete(key);
    },
    setItem: (key: string, value: string) => {
      held.set(key, value);
    },
  };
}

const mine = storedComment({
  id: "c_1",
  author: { id: "u_7", name: "Reviewer", provenance: "server" },
});
const theirs = storedComment({
  id: "c_2",
  author: { id: "u_9", name: "Someone", provenance: "server" },
});

async function loaded(options: MapleFakeOptions) {
  const fake = createMapleFake(options);
  fake.seed(mine, theirs);
  server.use(...fake.handlers);
  const maple = createMapleClient({
    branch: "feat/x",
    basePath: MAPLE_BASE,
    storage: memoryStorage(),
    debounceMs: 0,
  });
  await maple.load();
  return { maple, fake };
}

describe("deleting a comment", () => {
  it("removes it from the store and the list, and closes its card", async () => {
    const { maple, fake } = await loaded({ removal: true });
    maple.viewComment("c_1");

    await maple.removeComment("c_1");

    expect(fake.comments().map((one) => one.id)).toEqual(["c_2"]);
    expect(maple.getState().comments.map((one) => one.id)).toEqual(["c_2"]);
    expect(maple.getState().composer.open).toBe(false);
    expect(maple.getState().selected).toBeNull();
  });

  it("keeps the comment and says why when the route refuses", async () => {
    const { maple } = await loaded({ removal: true });

    await expect(maple.removeComment("c_2")).rejects.toThrow();

    expect(maple.getState().comments).toHaveLength(2);
    expect(maple.getState().error).toMatchObject({ during: "remove", kind: "unauthorized" });
  });

  it("keeps the comment when the store cannot delete", async () => {
    const { maple } = await loaded({ removal: false });

    await expect(maple.removeComment("c_1")).rejects.toThrow();

    expect(maple.getState().comments).toHaveLength(2);
    expect(maple.getState().error).toMatchObject({ during: "remove", kind: "store" });
  });

  it("names the branch, because a store lists by it", async () => {
    let asked: string | null = null;
    const { maple } = await loaded({ removal: true });
    server.use(
      http.delete(`${MAPLE_BASE}/comments/:id`, ({ request }) => {
        asked = new URL(request.url).searchParams.get("branch");
        return HttpResponse.json({ branch: "feat/x" });
      }),
    );

    await maple.removeComment("c_1");
    expect(asked).toBe("feat/x");
  });

  it("learns what deleting needs from /me", async () => {
    expect((await loaded({ removal: true })).maple.getState().removal).toEqual({
      enabled: true,
      guests: false,
    });
    expect((await loaded({})).maple.getState().removal).toBeNull();
  });
});

describe("whether a comment is offered for deletion", () => {
  const on: RemovalConfig = { enabled: true, guests: false };
  const guests: RemovalConfig = { enabled: true, guests: true };
  const signedIn = { id: "u_7", name: "Reviewer" };
  const guestComment = storedComment({
    author: { id: "guest", name: "Guest", provenance: "guest" },
  });

  it.each([
    ["the author", on, signedIn, mine, true],
    ["someone else", on, signedIn, theirs, false],
    ["a store that cannot", { enabled: false, guests: false }, signedIn, mine, false],
    ["before /me answered", null, signedIn, mine, false],
    ["a guest where sign-in exists", on, null, guestComment, false],
    ["a guest with no sign-in", guests, null, guestComment, true],
  ] as const)("%s", (...row) => {
    const [, removal, user, comment, offered] = row;
    expect(canRemove(removal, user, comment)).toBe(offered);
  });
});

describe("one comment as markdown", () => {
  it("is the export a pull request carries, for that comment alone", async () => {
    const { maple } = await loaded({ removal: true });

    const markdown = maple.commentAsMarkdown("c_1");

    expect(markdown).toContain("```maple");
    expect(markdown).toContain(mine.body);
    expect(markdown).not.toContain(theirs.id);
  });

  it("is undefined for a comment that is not loaded", async () => {
    const { maple } = await loaded({});
    expect(maple.commentAsMarkdown("nope")).toBeUndefined();
  });
});
