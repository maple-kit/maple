/**
 * `Maple.IslandTrigger`: the pill, and the whole of the island at rest.
 *
 * One number, and it follows the filter: open by default, and the drafts, the
 * resolved or the unpinned when one of those is on. Splitting open into
 * "open · lost" was tried and read as noise. Drafts waiting to be published are
 * not folded in: they sit beside the pill (`IslandDrafts`), where they cannot
 * be mistaken for a comment anyone else can read. The pill is also the island's
 * handle: dragging it moves the island out of the way of the thing under review.
 */

import { useMaple } from "@maple-kit/react";
import { forwardRef } from "react";

import { cx } from "../cx.js";
import { dataAttributes } from "../data.js";
import { renderPart } from "../part.js";
import { countsFor } from "./comments.js";
import { useIsland } from "./context.js";
import { pillLabel, triggerLabel } from "./language.js";
import { Leaf } from "./leaf.js";
import { useSavedDrafts } from "./saved.js";

import type { PartProps } from "../part.js";
import type { ReactNode } from "react";

/** The pill. Its own children replace the leaf and the count. */
export interface IslandTriggerProps extends PartProps {
  readonly children?: ReactNode;
}

const PART = "<Maple.IslandTrigger>";

/** `8 open`, or whatever the filter counts, and the hit area a thumb needs around it. */
export const IslandTrigger = /** @__PURE__ */ forwardRef<HTMLButtonElement, IslandTriggerProps>(
  function IslandTrigger(props, ref) {
    const { asChild, children, className, ...rest } = props;
    const island = useIsland(PART);
    const { comments, filter, openCount, pick, showResolved } = useMaple();
    const drafts = useSavedDrafts();
    const count =
      filter === "all" ? openCount : countsFor(comments, showResolved, drafts.length)[filter];
    const said = pillLabel(filter, count);

    return renderPart(
      "button",
      asChild,
      {
        type: "button",
        ...dataAttributes({ armed: pick.armed }),
        ...rest,
        "aria-controls": island.contentId,
        "aria-expanded": island.phase !== "closed",
        "aria-label": triggerLabel(said),
        className: cx("mk-pill mk-hit", className),
        onClick: () => {
          if (!island.drag.moved()) island.setOpen(island.phase === "closed");
        },
        onPointerDown: island.drag.onPointerDown,
        onPointerMove: island.drag.onPointerMove,
        onPointerUp: island.drag.onPointerUp,
        ref,
      },
      children ?? [
        renderPart(Leaf, false, { key: "leaf", size: 15, className: "mk-logo-leaf" }),
        renderPart("span", false, { key: "count", className: "mk-num" }, said),
      ],
    );
  },
);
