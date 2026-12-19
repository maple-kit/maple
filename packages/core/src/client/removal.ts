/**
 * Whether the overlay offers to delete a comment: the store can, and the rule
 * the route enforces says this reviewer may. Asking here only spares a refusal.
 */

import { mayRemove } from "../ownership.js";

import type { Comment, MapleUser } from "../types.js";

/** What `GET /me` says about deleting. */
export interface RemovalConfig {
  /** The store implements `remove`. */
  readonly enabled: boolean;
  /** The deployment has no sign-in, so the guest is the one author there is. */
  readonly guests: boolean;
}

/** True when deleting `comment` is offered to this reviewer. */
export function canRemove(
  removal: RemovalConfig | null,
  user: MapleUser | null,
  comment: Comment,
): boolean {
  return removal?.enabled === true && mayRemove(user, comment, removal.guests);
}
