/**
 * The named-path chip, loaded the first time the outline is turned on.
 *
 * It owns the outline while mounted: the page's stylesheet is adopted when it
 * mounts and taken off when it unmounts, and the chip's own rules are adopted
 * into the shadow root alongside. The chip lists each group with its colour
 * and its count.
 */

import { byName, outlineNamedPaths } from "@maple-kit/core/client";
import { createOverlayStyleSheet } from "@maple-kit/core/overlay";
import { useMaple } from "@maple-kit/react";
import { createElement, forwardRef, useEffect, useLayoutEffect, useState } from "react";

import { useMapleUi } from "../context.js";
import { cx } from "../cx.js";
import { pathsCss } from "./css.js";
import { PATHS_COPY } from "./language.js";

import type { PathColours, PathCounts } from "@maple-kit/core/client";
import type { CSSProperties } from "react";

const PART = "<Maple.NamedPaths>";

interface Found {
  readonly counts: PathCounts;
  readonly colours: PathColours;
}

const NONE: Found = { counts: {}, colours: {} };

/** The chip and the outline behind it, loaded the first time the outline is on. */
export const NamedPathsChip = /** @__PURE__ */ forwardRef<
  HTMLDivElement,
  { readonly className?: string }
>(function NamedPathsChip(props, ref) {
  const { className } = props;
  const { container, root } = useMapleUi(PART);
  const { position } = useMaple();
  const [found, setFound] = useState<Found>(NONE);

  useLayoutEffect(() => {
    const sheet = createOverlayStyleSheet(pathsCss());
    root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
    return () => {
      root.adoptedStyleSheets = root.adoptedStyleSheets.filter((one) => one !== sheet);
    };
  }, [root]);

  useEffect(() => {
    const outline = outlineNamedPaths({
      document: container.ownerDocument,
      onChange: (counts, colours) => setFound({ counts, colours }),
    });
    return () => {
      outline.stop();
      setFound(NONE);
    };
  }, [container]);

  const names = Object.keys(found.counts).sort(byName);

  return createElement(
    "div",
    {
      ref,
      role: "status",
      className: cx("mk-paths", className),
      "data-mk-corner": position,
    },
    names.length === 0
      ? createElement("span", { className: "mk-paths-empty" }, PATHS_COPY.none)
      : names.map((name) => row(name, found)),
  );
});

function row(name: string, found: Found) {
  const style = { "--mk-path": found.colours[name] } as CSSProperties;
  return createElement(
    "span",
    { key: name, className: "mk-paths-row" },
    createElement("span", { className: "mk-paths-dot", style, "aria-hidden": "true" }),
    createElement("span", { className: "mk-paths-name" }, name),
    createElement("span", { className: "mk-paths-count" }, String(found.counts[name])),
  );
}
