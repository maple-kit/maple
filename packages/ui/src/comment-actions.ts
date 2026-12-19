/**
 * What a reviewer can do to a comment they are pointing at: copy it as
 * markdown, or delete it. The leaf's menu and the open card both use this, so
 * the words, the permission rule and the confirmation are one implementation.
 */

import { canRemove } from "@maple-kit/core/client";
import { useMaple, useMapleClient } from "@maple-kit/react";
import { createElement, useCallback, useEffect, useRef, useState } from "react";

import { Popup } from "./popup.js";

import type { Comment } from "@maple-kit/core";
import type { ReactElement } from "react";

/** Every word of the two actions. */
export const COMMENT_ACTIONS_COPY = {
  menu: "Comment actions",
  copy: "Copy comment",
  copied: "Copied",
  copyFailed: "Could not copy",
  delete: "Delete comment",
  deleteDraft: "Delete draft",
  confirmTitle: "Delete this comment?",
  confirmBody:
    "It is removed for everyone who can see this review, and it cannot be brought back.",
  confirm: "Delete",
  cancel: "Cancel",
} as const;

/** How long a button says it copied. */
const COPIED_MS = 1600;

/** What a copy came to, which the control that asked says for a moment. */
export type CopyResult = "idle" | "copied" | "failed";

/** Copies one comment as markdown, and says how it went for a moment. */
export function useCopyComment(id: string): { result: CopyResult; copy: () => Promise<void> } {
  const client = useMapleClient();
  const [result, setResult] = useState<CopyResult>("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = useCallback(async () => {
    const markdown = client.commentAsMarkdown(id);
    let outcome: CopyResult = "failed";
    try {
      if (markdown !== undefined) {
        await navigator.clipboard.writeText(markdown);
        outcome = "copied";
      }
    } catch {
      // Refused: no permission, or the page is not focused. The button says so.
    }
    setResult(outcome);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setResult("idle"), COPIED_MS);
  }, [client, id]);

  return { result, copy };
}

/** The button's words for what the last copy came to. */
export function copyLabel(result: CopyResult): string {
  if (result === "copied") return COMMENT_ACTIONS_COPY.copied;
  return result === "failed" ? COMMENT_ACTIONS_COPY.copyFailed : COMMENT_ACTIONS_COPY.copy;
}

/** A comment, and whether this reviewer is offered its deletion. */
export function useRemovable(id: string): { comment: Comment | undefined; removable: boolean } {
  const { comments, removal, user } = useMaple();
  const comment = comments.find((one) => one.id === id);
  return { comment, removable: comment !== undefined && canRemove(removal, user, comment) };
}

/** Deleting a published comment is not undone, so it is asked about first. */
export function DeleteConfirm(props: {
  readonly id: string;
  readonly onClose: () => void;
}): ReactElement {
  const client = useMapleClient();
  const [busy, setBusy] = useState(false);

  const confirm = (): void => {
    setBusy(true);
    // A refusal is already on the controller's error, which the notice says.
    void client.removeComment(props.id).then(props.onClose, props.onClose);
  };

  return createElement(
    Popup,
    { title: COMMENT_ACTIONS_COPY.confirmTitle, onClose: props.onClose },
    createElement("p", null, COMMENT_ACTIONS_COPY.confirmBody),
    createElement(
      "div",
      { className: "mk-popup-actions" },
      createElement(
        "button",
        { type: "button", className: "mk-btn mk-btn-quiet mk-press", onClick: props.onClose },
        COMMENT_ACTIONS_COPY.cancel,
      ),
      createElement(
        "button",
        {
          type: "button",
          className: "mk-btn mk-btn-danger mk-press",
          disabled: busy,
          "aria-busy": busy,
          onClick: confirm,
        },
        COMMENT_ACTIONS_COPY.confirm,
      ),
    ),
  );
}
