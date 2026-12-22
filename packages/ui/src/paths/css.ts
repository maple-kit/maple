/**
 * The named-path chip's rules, adopted by its on-demand chunk.
 *
 * It sits on the vertical edge of the island, on the other side of the screen,
 * so it never covers the trigger. The dot's colour arrives as `--mk-path`.
 */

/** The chip's rules. Adopted into the shadow root by the chip when it loads. */
export function pathsCss(): string {
  return `
.mk-paths {
  position: absolute;
  bottom: 16px;
  left: 16px;
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  max-width: min(420px, calc(100vw - 32px));
  padding: 6px 10px;
  border: 1px solid var(--mk-line-firm);
  border-radius: 8px;
  background: var(--mk-bg);
  box-shadow: var(--mk-sh2);
  color: var(--mk-fg);
  font-size: 12px;
  pointer-events: none;
}

.mk-paths[data-mk-corner$="left"] {
  left: auto;
  right: 16px;
}

.mk-paths[data-mk-corner^="top"] {
  top: 16px;
  bottom: auto;
}

.mk-paths-row {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.mk-paths-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--mk-path);
}

.mk-paths-count {
  color: var(--mk-muted);
  font-variant-numeric: tabular-nums;
}

.mk-paths-empty {
  color: var(--mk-muted);
}
`;
}
