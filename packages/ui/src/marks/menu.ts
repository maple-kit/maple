/**
 * The menu a leaf opens: right-click, or the context-menu key or Shift+F10 on
 * a focused leaf. It is a `role="menu"` of two actions, Copy and Delete, drawn
 * in the overlay's own tokens and opened at the pointer or under the leaf.
 * Deleting a published comment asks first; a draft is only ever on this page,
 * so it goes at once.
 */

import { useMapleClient } from "@maple-kit/react";
import { createElement, useCallback, useEffect, useRef, useState } from "react";

import {
  COMMENT_ACTIONS_COPY,
  copyLabel,
  DeleteConfirm,
  useCopyComment,
  useRemovable,
} from "../comment-actions.js";

import type { KeyboardEvent, MouseEvent, ReactElement, ReactNode } from "react";

/** What the menu is about, and where it opens. */
export interface MenuTarget {
  readonly id: string;
  /** A draft: only on this page, so there is nothing to confirm and nothing to copy. */
  readonly draft: boolean;
  readonly x: number;
  readonly y: number;
  /** Focus returns here when the menu closes. */
  readonly from: HTMLElement | null;
}

/** The handlers a leaf spreads to open the menu, and the menu to draw beside it. */
export interface LeafMenu {
  readonly handlersFor: (id: string, draft: boolean) => LeafMenuHandlers;
  readonly element: ReactNode;
}

/** The two ways in: the pointer, and the keyboard. */
export interface LeafMenuHandlers {
  readonly onContextMenu: (event: MouseEvent<HTMLElement>) => void;
  readonly onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
}

/** True for the two chords that open a context menu from the keyboard. */
export function opensMenu(event: Pick<KeyboardEvent, "key" | "shiftKey">): boolean {
  return event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey);
}

/** Owns the open menu for a layer of leaves, so the layer itself stays small. */
export function useLeafMenu(): LeafMenu {
  const [target, setTarget] = useState<MenuTarget | null>(null);
  const close = useCallback(() => setTarget(null), []);

  const handlersFor = useCallback(
    (id: string, draft: boolean): LeafMenuHandlers => ({
      onContextMenu: (event) => {
        event.preventDefault();
        setTarget({ id, draft, x: event.clientX, y: event.clientY, from: event.currentTarget });
      },
      onKeyDown: (event) => {
        if (!opensMenu(event)) return;
        event.preventDefault();
        const box = event.currentTarget.getBoundingClientRect();
        setTarget({ id, draft, x: box.left, y: box.bottom, from: event.currentTarget });
      },
    }),
    [],
  );

  const element = target === null ? null : createElement(Menu, { key: "menu", target, close });
  return { handlersFor, element };
}

/** Keeps the menu on screen, since a leaf at the edge opens it at the edge. */
function fitted(node: HTMLElement | null, target: MenuTarget): void {
  if (!node) return;
  const view = node.ownerDocument.defaultView;
  const box = node.getBoundingClientRect();
  const left = Math.max(4, Math.min(target.x, (view?.innerWidth ?? 0) - box.width - 4));
  const top = Math.max(4, Math.min(target.y, (view?.innerHeight ?? 0) - box.height - 4));
  node.style.left = `${String(left)}px`;
  node.style.top = `${String(top)}px`;
}

/** The items are buttons in the order shown; the arrows walk them and wrap. */
function walk(event: KeyboardEvent<HTMLElement>): boolean {
  const items = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]')];
  const at = items.indexOf(event.target as HTMLElement);
  const last = items.length - 1;
  const steps: Record<string, number> = {
    ArrowDown: at >= last ? 0 : at + 1,
    ArrowUp: at <= 0 ? last : at - 1,
    Home: 0,
    End: last,
  };
  const next = steps[event.key];
  if (next === undefined) return false;
  items[next]?.focus();
  return true;
}

function Menu(props: { readonly target: MenuTarget; readonly close: () => void }): ReactElement {
  const { target, close } = props;
  const client = useMapleClient();
  const { removable } = useRemovable(target.id);
  const { result, copy } = useCopyComment(target.id);
  const [confirming, setConfirming] = useState(false);
  const menu = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const { from } = target;
    menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const away = (event: Event): void => {
      if (menu.current && !event.composedPath().includes(menu.current)) close();
    };
    const doc = menu.current?.ownerDocument;
    doc?.addEventListener("pointerdown", away, true);
    return () => {
      doc?.removeEventListener("pointerdown", away, true);
      from?.focus();
    };
  }, [close, target]);

  if (confirming) return createElement(DeleteConfirm, { id: target.id, onClose: close });

  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    if (event.key === "Escape" || event.key === "Tab") {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (walk(event)) event.preventDefault();
  };

  const deleting = (): ReactElement | null => {
    if (target.draft) {
      return item(COMMENT_ACTIONS_COPY.deleteDraft, () => {
        client.discardDraft(target.id);
        close();
      });
    }
    if (!removable) return null;
    return item(COMMENT_ACTIONS_COPY.delete, () => setConfirming(true), "mk-menu-danger");
  };

  return createElement(
    "div",
    {
      ref: (node: HTMLDivElement | null) => {
        menu.current = node;
        fitted(node, target);
      },
      className: "mk-menu",
      role: "menu",
      "aria-label": COMMENT_ACTIONS_COPY.menu,
      onKeyDown,
    },
    target.draft ? null : item(copyLabel(result), () => void copy().then(close)),
    deleting(),
  );
}

function item(label: string, onClick: () => void, tone?: string): ReactElement {
  return createElement(
    "button",
    {
      key: label,
      type: "button",
      role: "menuitem",
      className: tone === undefined ? "mk-menu-item" : `mk-menu-item ${tone}`,
      onClick,
    },
    label,
  );
}
