/**
 * `Maple.Actions`: save it as a draft, or publish it. Nothing here throws a draft away.
 *
 * A comment is a draft until it is published, so the quiet control is the
 * usual one: **Save as draft** closes the composer and leaves the comment
 * unsent, on the list and on the page with everything else waiting.
 * **Publish** (or ⌘/Ctrl+Enter in the field) is the deliberate act that puts
 * it in the store. Both are disabled on a blank body. Signed out, there is no
 * Publish: saving is primary and a link says why. Solo has only **Save**.
 */

import { useMaple, useMapleClient } from "@maple-kit/react";
import { createElement, forwardRef, useState } from "react";

import {
  COMMENT_ACTIONS_COPY,
  copyLabel,
  DeleteConfirm,
  useCopyComment,
  useRemovable,
} from "../comment-actions.js";
import { cx } from "../cx.js";
import { CheckIcon, CopyIcon, TrashIcon } from "../icons/index.js";
import { useSignedOut } from "../island/saved.js";
import { StatusButton } from "../island/status-button.js";
import { Slot } from "../slot.js";
import { spun } from "../spinner.js";

import type { AsChildProps } from "../slot.js";
import type { ReactNode } from "react";

/** The footer. `children` lead it: that is where developer detail lands. */
export interface MapleActionsProps extends AsChildProps {
  readonly className?: string;
  readonly children?: ReactNode;
}

/** Closes the composer and keeps what was written, unsent. */
export const SAVE_DRAFT_LABEL = "Save as draft";

/** The verb, because publishing is the act and the comment already exists. */
export const PUBLISH_LABEL = "Publish";

/** Solo mode keeps a comment where it was written, so the act is only saving. */
export const SOLO_SAVE_LABEL = "Save";

/** Said beside Save as draft while publishing needs a sign-in. */
export const SIGN_IN_HINT = { link: "Sign in", rest: " to publish directly" } as const;

/** What a comment already written offers instead: done with it, or not yet. */
export const VIEW_LABELS = {
  close: "Close",
  resolve: "Resolve",
  reopen: "Reopen",
} as const;

/** The two controls, and room beside them for a later one. */
export const MapleActions = /** @__PURE__ */ forwardRef<HTMLElement, MapleActionsProps>(
  function MapleActions(props, ref) {
    const { composer, local, publishing } = useMaple();
    const client = useMapleClient();
    const Element = (props.asChild ? Slot : "footer") as "footer";

    const publish = usePublish();
    const signedOut = useSignedOut() && !local;
    const idleLabel = local ? SOLO_SAVE_LABEL : PUBLISH_LABEL;
    const publishLabel = publishing ? spun(idleLabel) : idleLabel;

    const className = props.className ? `mk-composer-foot ${props.className}` : "mk-composer-foot";

    if (composer.viewing !== undefined) {
      return createElement(
        Element,
        { ref, className },
        props.children,
        createElement(ReadingTools, { id: composer.viewing }),
        createElement("span", { className: "mk-composer-fill" }),
        createElement(Reading, { id: composer.viewing }),
      );
    }

    return createElement(
      Element,
      {
        ref,
        className,
      },
      props.children,
      createElement("span", { className: "mk-composer-fill" }),
      signedOut ? signInHint(client) : null,
      local
        ? null
        : createElement(
            "button",
            {
              type: "button",
              className: cx("mk-btn mk-press", signedOut ? "mk-btn-primary" : "mk-btn-quiet"),
              disabled: composer.body.trim() === "",
              onClick: () => client.keepDraft(),
            },
            SAVE_DRAFT_LABEL,
          ),
      signedOut
        ? null
        : createElement(
            "button",
            {
              type: "button",
              className: "mk-btn mk-btn-primary mk-press",
              disabled: composer.body.trim() === "" || publishing,
              "aria-busy": publishing,
              onClick: publish,
            },
            publishLabel,
          ),
    );
  },
);

/** Muted text with Sign in set in it as a link, in place of the Publish it replaces. */
function signInHint(client: ReturnType<typeof useMapleClient>): ReactNode {
  return createElement(
    "span",
    { className: "mk-composer-hint" },
    createElement(
      "button",
      { type: "button", className: "mk-link", onClick: () => void client.linkGitHub() },
      SIGN_IN_HINT.link,
    ),
    SIGN_IN_HINT.rest,
  );
}

/**
 * Publishes what the composer holds, and the controller uploads its image on
 * the way. The button and ⌘/Ctrl+Enter in the field share it, so the two
 * cannot drift. A failure is already on the controller's error.
 */
export function usePublish(): () => void {
  const client = useMapleClient();

  return () => {
    void client.publish().catch(() => undefined);
  };
}

/** Copy and delete, on the left of the footer, where the comment's own tools belong. */
function ReadingTools(props: { readonly id: string }): ReactNode {
  const { removable } = useRemovable(props.id);
  const { result, copy } = useCopyComment(props.id);
  const [confirming, setConfirming] = useState(false);

  return [
    createElement(
      "button",
      {
        key: "copy",
        type: "button",
        className: "mk-icon-btn mk-press",
        "aria-label": copyLabel(result),
        title: copyLabel(result),
        onClick: () => void copy(),
      },
      createElement(result === "copied" ? CheckIcon : CopyIcon, { size: 14 }),
    ),
    removable
      ? createElement(
          "button",
          {
            key: "delete",
            type: "button",
            className: "mk-icon-btn mk-icon-btn-danger mk-press",
            "aria-label": COMMENT_ACTIONS_COPY.delete,
            title: COMMENT_ACTIONS_COPY.delete,
            onClick: () => setConfirming(true),
          },
          createElement(TrashIcon, { size: 14 }),
        )
      : null,
    confirming
      ? createElement(DeleteConfirm, {
          key: "confirm",
          id: props.id,
          onClose: () => setConfirming(false),
        })
      : null,
  ];
}

/** A comment already written: close it, or move it on. One per comment, see docs/replies. */
function Reading(props: { readonly id: string }): ReactNode {
  const client = useMapleClient();
  const { comment } = useRemovable(props.id);
  const done = comment?.status === "resolved";

  return [
    createElement(
      "button",
      {
        key: "close",
        type: "button",
        className: "mk-btn mk-btn-quiet mk-press",
        onClick: () => client.closeComposer(),
      },
      VIEW_LABELS.close,
    ),
    comment?.status === "orphaned" ? null : moveOn(props.id, done),
  ];
}

/** The one status change a reviewer makes by hand. Resolving is the primary one. */
function moveOn(id: string, done: boolean): ReactNode {
  return createElement(StatusButton, {
    key: "status",
    id,
    done,
    className: done ? undefined : "mk-btn-primary",
  });
}
