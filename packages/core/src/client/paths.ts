/**
 * Named paths on the page: one outline colour per group, and a count of each.
 *
 * The build writes `data-maple-path="<group>"` on the root elements of every
 * component from a named group. This reads it back. The outline is one
 * constructed stylesheet in the host document, never a `<style>` or a `cssText`
 * write, so a page with a strict CSP draws it as it draws the rest of Maple.
 * docs/named-paths.md is the feature.
 */

import { OVERLAY_MARKER } from "../anchor/text-position.js";
import { createOverlayStyleSheet } from "../overlay/host.js";
import { PATH_ATTRIBUTE } from "../tagger/attributes.js";

/**
 * Mid-lightness hues that keep their contrast on a light page and a dark one,
 * ordered so that each next colour is far from the ones before it.
 */
export const PATH_PALETTE: readonly string[] = [
  "#0090ff",
  "#f76b15",
  "#8e4ec6",
  "#30a46c",
  "#e5484d",
  "#12a594",
  "#d6a100",
  "#e93d82",
];

/** Group name to colour. */
export type PathColours = Readonly<Record<string, string>>;

/** Group name to how many elements carry it. */
export type PathCounts = Readonly<Record<string, number>>;

/**
 * A colour per name, the same for the same set of names on every load. Names
 * are taken in sorted order and given the palette in its order, so a few
 * groups never land on neighbouring hues. Past the palette's size they repeat.
 */
export function assignPathColours(names: readonly string[]): PathColours {
  const colours: Record<string, string> = {};
  [...new Set(names)].sort(byName).forEach((name, index) => {
    colours[name] = PATH_PALETTE[index % PATH_PALETTE.length] as string;
  });
  return colours;
}

/** Code-unit order, the same in every locale, so a colour never depends on one. */
export function byName(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/** One outline rule per group. Names are escaped, so any name is a safe selector. */
export function pathRules(colours: PathColours): string {
  return Object.entries(colours)
    .map(([name, colour]) => {
      const selector = `[${PATH_ATTRIBUTE}="${CSS.escape(name)}"]`;
      return `${selector} { outline: 2px solid ${colour} !important; outline-offset: -2px !important; }`;
    })
    .join("\n");
}

/** Elements carrying a group name, counted per group, Maple's own nodes left out. */
export function countPaths(root: ParentNode): PathCounts {
  const counts: Record<string, number> = {};
  for (const element of root.querySelectorAll(`[${PATH_ATTRIBUTE}]`)) {
    if (element.closest(`[${OVERLAY_MARKER}]`) !== null) continue;
    const name = element.getAttribute(PATH_ATTRIBUTE) ?? "";
    if (name !== "") counts[name] = (counts[name] ?? 0) + 1;
  }
  return counts;
}

/** What the outline reports, and where it draws. */
export interface OutlineOptions {
  /** The page's document. The sheet is adopted here. */
  readonly document: Document;
  /** Told the groups present and their colours, once at start and after each change. */
  readonly onChange?: (counts: PathCounts, colours: PathColours) => void;
}

/** A running outline. */
export interface Outline {
  /** Takes the stylesheet back off and stops watching. Safe to call twice. */
  stop(): void;
}

function sameCounts(a: PathCounts, b: PathCounts): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]);
}

/**
 * Outlines every group present until stopped. The page is rescanned on DOM
 * mutation, at most once a frame; the sheet is rewritten only when the set of
 * groups changes, and the callback fires only when a count does.
 */
export function outlineNamedPaths(options: OutlineOptions): Outline {
  const { document: page } = options;
  const view = page.defaultView;
  const sheet = createOverlayStyleSheet("");
  page.adoptedStyleSheets = [...page.adoptedStyleSheets, sheet];

  let counts: PathCounts = {};
  let names = "";
  let frame: number | undefined;
  let stopped = false;

  const scan = (first: boolean): void => {
    frame = undefined;
    const next = countPaths(page);
    const sorted = Object.keys(next).sort(byName);
    const colours = assignPathColours(sorted);
    if (sorted.join("\n") !== names) {
      names = sorted.join("\n");
      sheet.replaceSync(pathRules(colours));
    }
    if (first || !sameCounts(counts, next)) {
      counts = next;
      options.onChange?.(next, colours);
    }
  };

  const schedule = (records: readonly MutationRecord[]): void => {
    if (frame !== undefined || records.every((record) => inMaple(record.target))) return;
    frame = view?.requestAnimationFrame(() => scan(false));
  };

  const observer = new MutationObserver(schedule);
  observer.observe(page.documentElement, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: [PATH_ATTRIBUTE],
  });
  scan(true);

  return {
    stop() {
      if (stopped) return;
      stopped = true;
      observer.disconnect();
      if (frame !== undefined) view?.cancelAnimationFrame(frame);
      page.adoptedStyleSheets = page.adoptedStyleSheets.filter((one) => one !== sheet);
    },
  };
}

function inMaple(node: Node): boolean {
  const element = node instanceof Element ? node : node.parentElement;
  return element?.closest(`[${OVERLAY_MARKER}]`) != null;
}
