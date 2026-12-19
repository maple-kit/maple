/**
 * Who may delete a comment. One rule, shared by the route that enforces it and
 * the overlay that decides whether to offer the action, so the two agree.
 */

import type { Comment, MapleUser } from "./types.js";

/** The author id every comment written without a session carries. */
export const GUEST_AUTHOR_ID = "guest";

/**
 * A signed-in reviewer may delete their own comments. Without a session the
 * only author there is to match is the guest, and only where `guests` says the
 * deployment has no sign-in at all, such as a local store on one machine.
 */
export function mayRemove(
  user: Pick<MapleUser, "id"> | null,
  comment: Pick<Comment, "author">,
  guests: boolean,
): boolean {
  if (user !== null) return comment.author.id === user.id;
  return guests && comment.author.id === GUEST_AUTHOR_ID;
}
