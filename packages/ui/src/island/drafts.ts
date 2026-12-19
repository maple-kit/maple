/**
 * `Maple.IslandDrafts`: the drafts waiting, beside the pill while it is shut.
 *
 * A draft is on this browser and nowhere else, so a reviewer who closes the
 * island and walks away has said nothing to anyone. The pill does not count
 * them; this does, in the one colour that means "needs you", with the way out
 * on it: Publish where a reviewer can, and a look at the list where not.
 */

import { useMaple, useMapleClient } from "@maple-kit/react";
import { createElement, forwardRef } from "react";

import { cx } from "../cx.js";
import { SendIcon } from "../icons/send.js";
import { renderPart } from "../part.js";
import { Spinner } from "../spinner.js";
import { useIsland } from "./context.js";
import { PILL_DRAFTS_COPY } from "./language.js";
import { useSavedDrafts, useSignedOut } from "./saved.js";

import type { PartProps } from "../part.js";
import type { ReactNode } from "react";

/** The segment. Its children replace the two buttons. */
export interface IslandDraftsProps extends PartProps {
  readonly children?: ReactNode;
}

const PART = "<Maple.IslandDrafts>";

/** Drawn only while the island is shut and a saved draft exists. */
export const IslandDrafts = /** @__PURE__ */ forwardRef<HTMLDivElement, IslandDraftsProps>(
  function IslandDrafts(props, ref) {
    const { asChild, children, className, ...rest } = props;
    const island = useIsland(PART);
    const client = useMapleClient();
    const { publishing } = useMaple();
    const drafts = useSavedDrafts();
    const signedOut = useSignedOut();
    if (island.phase !== "closed" || drafts.length === 0) return null;

    const icon = publishing ? createElement(Spinner) : createElement(SendIcon, { size: 13 });
    const review = (): void => {
      client.setFilter("drafts");
      island.setOpen(true);
    };

    return renderPart(
      "div",
      asChild,
      { ...rest, className: cx("mk-pill-drafts", className), role: "group", ref },
      children ?? [
        createElement(
          "button",
          {
            key: "review",
            type: "button",
            className: "mk-pill-drafts-count mk-hit",
            "aria-label": PILL_DRAFTS_COPY.review,
            onClick: review,
          },
          createElement("span", {
            key: "dot",
            className: "mk-pill-drafts-dot",
            "aria-hidden": true,
          }),
          PILL_DRAFTS_COPY.unpublished(drafts.length),
        ),
        signedOut
          ? null
          : createElement(
              "button",
              {
                key: "publish",
                type: "button",
                className: "mk-pill-drafts-publish mk-hit",
                "aria-busy": publishing,
                disabled: publishing,
                onClick: () => void client.publish().catch(() => undefined),
              },
              icon,
              PILL_DRAFTS_COPY.publish,
            ),
      ],
    );
  },
);
