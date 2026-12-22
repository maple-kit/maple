/**
 * `Maple.NamedPaths`: the part `<Maple />` carries, which is only a door. It
 * lives with the marks, the other thing drawn over the page.
 *
 * The chip, its rules and the outline engine are a chunk loaded the first time
 * the outline is on, by the `d` key, the setting, the prop or the link.
 */

import { useMaple } from "@maple-kit/react";
import { createElement, lazy, Suspense } from "react";

const Chip = /** @__PURE__ */ lazy(() =>
  import("../paths/legend.js").then((chunk) => ({ default: chunk.NamedPathsChip })),
);

/** Draws nothing while the outline is off, and loads nothing until it is on. */
export function MapleNamedPaths() {
  const { outlinePaths } = useMaple();
  return outlinePaths ? createElement(Suspense, { fallback: null }, createElement(Chip)) : null;
}
